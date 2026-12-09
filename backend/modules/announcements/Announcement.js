// アナウンスメントモデル (DynamoDB) — CRUD、アーカイブ、ソフト削除、ログ記録
//   ANNOUNCEMENTS / ID#<12-digit id>   announcement record
//   COUNTER / ANNOUNCEMENT             last issued numeric id
//
// Sparse index gsi1 (shared with schedule) keeps the lists cheap:
//   active   -> gsi1pk "ANNOUNCEMENTS#ACTIVE",   gsi1sk "<pinned 0|1>#<createdAt>#<id>"
//               read newest-first, so pinned come first and then newest
//   archived -> gsi1pk "ANNOUNCEMENTS#ARCHIVED", gsi1sk "<archivedAt>#<id>"
//   deleted  -> not in the index at all
// Every change is written in one transaction together with its audit-log row.
import { GetCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { db, TABLE } from "../../shared/aws/dynamo.js";
import AnnouncementLog from "./AnnouncementLog.js";

const PK = "ANNOUNCEMENTS";
const ACTIVE = "ANNOUNCEMENTS#ACTIVE";
const ARCHIVED = "ANNOUNCEMENTS#ARCHIVED";
const ARCHIVE_AFTER_DAYS = 30; // tweak as needed, or move to shared/constants
const SYSTEM_ACTOR = { id: 0, name: "System (auto-archive)", role: "system" };

const pad = (id) => String(id).padStart(12, "0");
const key = (id) => ({ pk: PK, sk: `ID#${pad(id)}` });
const isValidId = (id) => Number.isInteger(Number(id)) && Number(id) > 0;

function indexKeys(a) {
    if (a.isDeleted) return {};
    if (a.isArchived) return { gsi1pk: ARCHIVED, gsi1sk: `${a.archivedAt}#${pad(a.id)}` };
    return { gsi1pk: ACTIVE, gsi1sk: `${a.isPinned ? 1 : 0}#${a.createdAt}#${pad(a.id)}` };
}

function toAnnouncement(item) {
    if (!item) return null;
    const { pk, sk, gsi1pk, gsi1sk, ...announcement } = item;
    return announcement;
}

async function queryAll(params, limit = null) {
    const items = [];
    let start;
    do {
        const page = await db.send(
            new QueryCommand({
                TableName: TABLE,
                ExclusiveStartKey: start,
                ...(limit ? { Limit: limit - items.length } : {}),
                ...params,
            }),
        );
        items.push(...page.Items);
        start = page.LastEvaluatedKey;
    } while (start && (!limit || items.length < limit));
    return items.map(toAnnouncement);
}

const fromIndex = (partition, { newestFirst, limit = null }) =>
    queryAll(
        {
            IndexName: "gsi1",
            KeyConditionExpression: "gsi1pk = :pk",
            ExpressionAttributeValues: { ":pk": partition },
            ScanIndexForward: !newestFirst,
        },
        limit,
    );

/**
 * Writes the new record and its log row together. `condition` guards against racing with
 * another change (e.g. deleted while being edited); returns false if the guard failed.
 */
async function save(next, { action, actor, before, condition, values }) {
    try {
        await db.send(
            new TransactWriteCommand({
                TransactItems: [
                    {
                        Put: {
                            TableName: TABLE,
                            Item: { ...key(next.id), ...indexKeys(next), ...next },
                            ConditionExpression: condition,
                            ...(values ? { ExpressionAttributeValues: values } : {}),
                        },
                    },
                    AnnouncementLog.putItem({
                        announcementId: next.id,
                        action,
                        actor,
                        before,
                        after: next,
                    }),
                ],
            }),
        );
        return true;
    } catch (error) {
        if (error.CancellationReasons?.some((r) => r.Code === "ConditionalCheckFailed")) {
            return false;
        }
        throw error;
    }
}

const Announcement = {
    /** Last N active (non-deleted, non-archived) announcements, pinned first, then newest. */
    async listRecent(limit = 5) {
        const max = Number.isInteger(limit) && limit > 0 ? limit : 5;
        return fromIndex(ACTIVE, { newestFirst: true, limit: max });
    },

    /** All active announcements (for full dashboard list / filtering client-side). */
    async listActive() {
        return fromIndex(ACTIVE, { newestFirst: true });
    },

    /** Archived announcements (separate archive view), most recently archived first. */
    async listArchived() {
        return fromIndex(ARCHIVED, { newestFirst: true });
    },

    /**
     * Anything updated after `sinceIso`, including deleted/archived rows. Reads the whole
     * partition, so keep it off any tight loop (live updates use /api/events instead).
     */
    async listUpdatedSince(sinceIso) {
        const all = await queryAll({
            KeyConditionExpression: "pk = :pk",
            ExpressionAttributeValues: { ":pk": PK },
            ConsistentRead: true,
        });
        return all
            .filter((a) => a.updatedAt > sinceIso)
            .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
    },

    async findById(id) {
        if (!isValidId(id)) return null;
        const result = await db.send(
            new GetCommand({ TableName: TABLE, Key: key(id), ConsistentRead: true }),
        );
        return toAnnouncement(result.Item);
    },

    async create({ title, titleJa, content, contentJa, categories, isPinned, author }) {
        const cats = categories && categories.length ? categories : ["general"];

        const counter = await db.send(
            new UpdateCommand({
                TableName: TABLE,
                Key: { pk: "COUNTER", sk: "ANNOUNCEMENT" },
                UpdateExpression: "ADD lastId :one",
                ExpressionAttributeValues: { ":one": 1 },
                ReturnValues: "UPDATED_NEW",
            }),
        );
        const now = new Date().toISOString();

        const created = {
            id: counter.Attributes.lastId,
            title,
            titleJa: titleJa || title,
            content,
            contentJa: contentJa || content,
            categories: cats,
            isPinned: cats.includes("urgent") ? true : !!isPinned,
            authorId: author.id,
            author: author.name,
            authorRole: author.role,
            isEdited: false,
            isDeleted: false,
            deletedAt: null,
            isArchived: false,
            archivedAt: null,
            createdAt: now,
            updatedAt: now,
        };
        await save(created, {
            action: "create",
            actor: author,
            before: null,
            condition: "attribute_not_exists(pk)",
        });
        return created;
    },

    /** Only the author (own posts) or an admin may call this — enforced in controller. */
    async update(id, changes, actor) {
        const before = await Announcement.findById(id);
        if (!before || before.isDeleted) return null;

        const next = {
            ...before,
            title: changes.title ?? before.title,
            titleJa: changes.titleJa ?? before.titleJa,
            content: changes.content ?? before.content,
            contentJa: changes.contentJa ?? before.contentJa,
            categories: changes.categories ?? before.categories,
            isPinned: changes.categories?.includes("urgent")
                ? true
                : !!(changes.isPinned ?? before.isPinned),
            isEdited: true,
            updatedAt: new Date().toISOString(),
        };

        const saved = await save(next, {
            action: "edit",
            actor,
            before,
            condition: "attribute_exists(pk) AND isDeleted = :no",
            values: { ":no": false },
        });
        return saved ? next : null;
    },

    /** Soft delete — row stays for audit/log/sync purposes, hidden from normal views. */
    async softDelete(id, actor) {
        const before = await Announcement.findById(id);
        if (!before || before.isDeleted) return null;

        const now = new Date().toISOString();
        const next = { ...before, isDeleted: true, deletedAt: now, updatedAt: now };

        const saved = await save(next, {
            action: "delete",
            actor,
            before,
            condition: "attribute_exists(pk) AND isDeleted = :no",
            values: { ":no": false },
        });
        return saved ? next : null;
    },

    async archive(id, actor = null) {
        const before = await Announcement.findById(id);
        if (!before || before.isArchived) return null;

        const now = new Date().toISOString();
        const next = { ...before, isArchived: true, archivedAt: now, updatedAt: now };

        const saved = await save(next, {
            action: "archive",
            actor: actor || SYSTEM_ACTOR,
            before,
            condition: "attribute_exists(pk) AND isArchived = :no",
            values: { ":no": false },
        });
        return saved ? next : null;
    },

    async restore(id, actor) {
        const before = await Announcement.findById(id);
        if (!before || !before.isArchived) return null;

        const next = {
            ...before,
            isArchived: false,
            archivedAt: null,
            updatedAt: new Date().toISOString(),
        };

        const saved = await save(next, {
            action: "restore",
            actor,
            before,
            condition: "attribute_exists(pk) AND isArchived = :yes",
            values: { ":yes": true },
        });
        return saved ? next : null;
    },

    /**
     * Auto-archive everything older than ARCHIVE_AFTER_DAYS. Called by the scheduled job.
     * Only active announcements are looked at, and auto-archive keeps that set small.
     */
    async autoArchiveStale(now = new Date()) {
        const cutoff = new Date(now.getTime() - ARCHIVE_AFTER_DAYS * 86400000).toISOString();
        const stale = (await Announcement.listActive()).filter((a) => a.createdAt <= cutoff);

        const archived = [];
        for (const item of stale) {
            const result = await Announcement.archive(item.id);
            if (result) archived.push(result);
        }
        return archived;
    },
};

export default Announcement;
