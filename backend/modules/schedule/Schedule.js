// スケジュールモデル (DynamoDB)
//   SCHEDULE / ID#<12-digit id>   event record
//   COUNTER / SCHEDULE            last issued numeric id
//
// Active (not deleted) events also carry gsi1pk/gsi1sk so date queries are cheap:
//   gsi1pk = "SCHEDULE", gsi1sk = "<eventDate>#<eventTime>#<12-digit id>"
// Soft-deleting an event removes those two attributes, so it drops out of the index.
import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { db, TABLE } from "../../shared/aws/dynamo.js";

const PK = "SCHEDULE";
const pad = (id) => String(id).padStart(12, "0");
const key = (id) => ({ pk: PK, sk: `ID#${pad(id)}` });
const gsiKeys = (e) => ({ gsi1pk: PK, gsi1sk: `${e.eventDate}#${e.eventTime}#${pad(e.id)}` });

function toEvent(item) {
    if (!item) return null;
    const { pk, sk, gsi1pk, gsi1sk, ...event } = item;
    return event;
}

const isValidId = (id) => Number.isInteger(Number(id)) && Number(id) > 0;

// Reads every page of a query (DynamoDB returns at most 1 MB per call).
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
    return items.map(toEvent);
}

// condition is optional: with none, every active event comes back in date/time order.
// (DynamoDB rejects empty strings in key conditions, so never pass "" as a bound.)
const byDate = (condition, values, limit = null) =>
    queryAll(
        {
            IndexName: "gsi1",
            KeyConditionExpression: condition ? `gsi1pk = :pk AND ${condition}` : "gsi1pk = :pk",
            ExpressionAttributeValues: { ":pk": PK, ...values },
        },
        limit,
    );

const Schedule = {
    async listActive() {
        return byDate(null, {});
    },

    async listToday(todayIso) {
        return Schedule.listInRange(todayIso, todayIso);
    },

    async listUpcoming(todayIso, limit = null) {
        const max = Number.isInteger(limit) && limit > 0 ? limit : null;
        return byDate("gsi1sk >= :from", { ":from": todayIso }, max);
    },

    /** Range query for Relative view's rolling window. Both ends inclusive. */
    async listInRange(startIso, endIso) {
        // Multi-day events can start before the window, so query by start date up to
        // endIso, then drop the ones that finished before startIso.
        // "~" sorts after "#", so every time on endIso is included.
        const events = await byDate("gsi1sk <= :b", { ":b": `${endIso}~` });
        return events.filter((e) => (e.endDate || e.eventDate) >= startIso);
    },

    /**
     * Everything changed after sinceIso, including soft-deleted events (so clients can
     * remove them). Reads the whole partition: fine for a small team, but keep it off
     * any tight polling loop.
     */
    async listUpdatedSince(sinceIso) {
        const all = await queryAll({
            KeyConditionExpression: "pk = :pk",
            ExpressionAttributeValues: { ":pk": PK },
            ConsistentRead: true,
        });
        return all
            .filter((e) => e.updatedAt > sinceIso)
            .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
    },

    async findById(id) {
        if (!isValidId(id)) return null;
        const result = await db.send(
            new GetCommand({ TableName: TABLE, Key: key(id), ConsistentRead: true }),
        );
        return toEvent(result.Item);
    },

    async create(input) {
        const { title, subtitle, description, eventDate, eventTime, tags, author } = input;
        const { endDate, endTime } = input;
        const counter = await db.send(
            new UpdateCommand({
                TableName: TABLE,
                Key: { pk: "COUNTER", sk: "SCHEDULE" },
                UpdateExpression: "ADD lastId :one",
                ExpressionAttributeValues: { ":one": 1 },
                ReturnValues: "UPDATED_NEW",
            }),
        );
        const id = counter.Attributes.lastId;
        const now = new Date().toISOString();

        const event = {
            id,
            title,
            subtitle: subtitle || null,
            description: description || null,
            eventDate,
            eventTime,
            endDate: endDate || eventDate,
            endTime: endTime || eventTime,
            tags: tags || [],
            authorId: author.id,
            author: author.name,
            authorRole: author.role,
            isEdited: false,
            isDeleted: false,
            deletedAt: null,
            createdAt: now,
            updatedAt: now,
        };
        await db.send(
            new PutCommand({
                TableName: TABLE,
                Item: { ...key(id), ...gsiKeys(event), ...event },
            }),
        );
        return event;
    },

    async update(id, changes) {
        const before = await Schedule.findById(id);
        if (!before || before.isDeleted) return null;

        const next = {
            ...before,
            title: changes.title ?? before.title,
            subtitle: changes.subtitle ?? before.subtitle,
            description: changes.description ?? before.description,
            eventDate: changes.eventDate || before.eventDate, // "" would break the index key
            eventTime: changes.eventTime || before.eventTime,
            endDate: changes.endDate || before.endDate || changes.eventDate || before.eventDate,
            endTime: changes.endTime || before.endTime || changes.eventTime || before.eventTime,
            tags: changes.tags ?? before.tags,
            isEdited: true,
            updatedAt: new Date().toISOString(),
        };

        try {
            await db.send(
                new PutCommand({
                    TableName: TABLE,
                    Item: { ...key(id), ...gsiKeys(next), ...next },
                    // Don't resurrect an event that was deleted while we were editing.
                    ConditionExpression: "attribute_exists(pk) AND isDeleted = :no",
                    ExpressionAttributeValues: { ":no": false },
                }),
            );
        } catch (error) {
            if (error.name === "ConditionalCheckFailedException") return null;
            throw error;
        }
        return next;
    },

    async softDelete(id) {
        if (!isValidId(id)) return null;
        const now = new Date().toISOString();
        try {
            const result = await db.send(
                new UpdateCommand({
                    TableName: TABLE,
                    Key: key(id),
                    UpdateExpression:
                        "SET isDeleted = :yes, deletedAt = :now, updatedAt = :now REMOVE gsi1pk, gsi1sk",
                    ConditionExpression: "attribute_exists(pk) AND isDeleted = :no",
                    ExpressionAttributeValues: { ":yes": true, ":no": false, ":now": now },
                    ReturnValues: "ALL_NEW",
                }),
            );
            return toEvent(result.Attributes);
        } catch (error) {
            if (error.name === "ConditionalCheckFailedException") return null;
            throw error;
        }
    },
};

export default Schedule;
