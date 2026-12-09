// ===================================================
// ファイル名: SSEController.js
// 概要: リアルタイム配信 (AWS版 / ポーリング方式)
//       旧: 接続中のクライアントへ SSE で直接書き込んでいた。
//       新: broadcast() はイベントを DynamoDB に書き込み、フロントエンドが
//           GET /api/events をポーリングして受け取る (sse/eventsRoutes.js)。
//       コントローラー側の呼び出し (broadcast / broadcastToUser) は変更なし。
//
//   EVENTS / <13桁のミリ秒>#<uuid>   { type, data(JSON文字列), userId?, ttl }
//   userId が無いイベントは全員向け、有るイベントはそのユーザーだけに配信。
// ===================================================
import crypto from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { db, TABLE } from "../shared/aws/dynamo.js";

const PK = "EVENTS";

// How far back a client may resume. Older than this -> it must reload its data instead.
export const RETENTION_MS = 30 * 60 * 1000;
const ITEM_TTL_SECONDS = 60 * 60; // DynamoDB TTL deletes the rows later (needs the table's TTL setting)
const FIRST_POLL_LOOKBACK_MS = 10 * 1000; // a client's very first poll replays the last few seconds
// Each reply hands back a cursor slightly in the past. Two Lambdas writing in the same instant
// can commit out of order; the overlap makes sure a late write is still picked up (clients
// de-duplicate by event id).
const OVERLAP_MS = 5 * 1000;
const PAGE_SIZE = 100;
const MAX_PAGES = 3;

const pad = (ms) => String(Math.max(0, Math.floor(ms))).padStart(13, "0");
const msOf = (sk) => Number(sk.slice(0, 13));

// ---- Publishing -------------------------------------------------------------------------
// Lambda may freeze the moment the response is sent, so a write that is still in flight then
// can stall or get lost. Controllers call broadcast() without awaiting, so each request
// collects its writes here and trackEvents() holds the response until they finish.
const requestScope = new AsyncLocalStorage();

function track(promise) {
    requestScope.getStore()?.push(promise);
    return promise;
}

/** Express middleware: delay the response until this request's events are stored. */
export function trackEvents(req, res, next) {
    const pending = [];
    const originalEnd = res.end;
    res.end = function end(...args) {
        if (pending.length === 0) return originalEnd.apply(this, args);
        Promise.allSettled(pending).then(() => originalEnd.apply(this, args));
        return this;
    };
    requestScope.run(pending, next);
}

// Never rejects: a failed event must not turn a successful save into an error.
async function publish(type, payload, userId = null) {
    const now = Date.now();
    try {
        await db.send(
            new PutCommand({
                TableName: TABLE,
                Item: {
                    pk: PK,
                    sk: `${pad(now)}#${crypto.randomUUID()}`,
                    type,
                    data: JSON.stringify(payload ?? null),
                    ...(userId === null ? {} : { userId: Number(userId) }),
                    ttl: Math.floor(now / 1000) + ITEM_TTL_SECONDS,
                },
            }),
        );
    } catch (error) {
        console.error(`[events] failed to publish ${type}:`, error);
    }
}

/** Event for every connected user (shared data: schedule, announcements, themes...). */
export function broadcast(type, payload) {
    return track(publish(type, payload));
}

/** Event for one user only (their own dashboard in other tabs/devices). */
export function broadcastToUser(userId, type, payload) {
    return track(publish(type, payload, userId));
}

// ---- Reading ----------------------------------------------------------------------------
/**
 * @param {{ userId: number|string, cursor: number|null }} args  cursor = value from the last reply
 * @returns {{ events: {id,type,data}[], cursor: number, more: boolean, resync: boolean, serverTime: number }}
 */
export async function readEvents({ userId, cursor }) {
    const now = Date.now();
    const uid = Number.isInteger(Number(userId)) ? Number(userId) : -1;
    const after = Number.isFinite(cursor) ? Math.min(cursor, now) : now - FIRST_POLL_LOOKBACK_MS;

    if (after < now - RETENTION_MS) {
        return { events: [], cursor: now - OVERLAP_MS, more: false, resync: true, serverTime: now };
    }

    const events = [];
    let start;
    let pages = 0;
    do {
        const page = await db.send(
            new QueryCommand({
                TableName: TABLE,
                KeyConditionExpression: "pk = :pk AND sk > :after",
                FilterExpression: "attribute_not_exists(userId) OR userId = :uid",
                ExpressionAttributeValues: { ":pk": PK, ":after": pad(after), ":uid": uid },
                ExclusiveStartKey: start,
                Limit: PAGE_SIZE,
            }),
        );
        for (const item of page.Items) {
            events.push({ id: item.sk, type: item.type, data: item.data });
        }
        start = page.LastEvaluatedKey;
        pages += 1;
    } while (start && pages < MAX_PAGES);

    const more = Boolean(start);
    return {
        events,
        cursor: more ? msOf(start.sk) : now - OVERLAP_MS,
        more,
        resync: false,
        serverTime: now,
    };
}
