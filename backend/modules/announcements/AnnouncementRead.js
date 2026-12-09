// お知らせ既読モデル (DynamoDB)
//   ANNREAD#<userId> / <12-digit announcementId>   { readAt }
// One small partition per user, so "what has this user read" is a single query.
import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { db, TABLE } from "../../shared/aws/dynamo.js";
import Announcement from "./Announcement.js";

const partition = (userId) => `ANNREAD#${Number(userId)}`;

async function readIdsFor(userId) {
    const ids = new Set();
    let start;
    do {
        const page = await db.send(
            new QueryCommand({
                TableName: TABLE,
                KeyConditionExpression: "pk = :pk",
                ExpressionAttributeValues: { ":pk": partition(userId) },
                ProjectionExpression: "sk",
                ExclusiveStartKey: start,
                ConsistentRead: true,
            }),
        );
        for (const item of page.Items) ids.add(Number(item.sk));
        start = page.LastEvaluatedKey;
    } while (start);
    return ids;
}

const AnnouncementRead = {
    /**
     * Mark one announcement as read by one user. Idempotent (the first read time is kept).
     * Returns false if the announcement doesn't exist (the SQL version failed on its foreign key).
     */
    async markRead(announcementId, userId) {
        const announcement = await Announcement.findById(announcementId);
        if (!announcement) return false;

        try {
            await db.send(
                new PutCommand({
                    TableName: TABLE,
                    Item: {
                        pk: partition(userId),
                        sk: String(announcement.id).padStart(12, "0"),
                        readAt: new Date().toISOString(),
                    },
                    ConditionExpression: "attribute_not_exists(pk)",
                }),
            );
        } catch (error) {
            if (error.name !== "ConditionalCheckFailedException") throw error;
        }
        return true;
    },

    /** Set of announcement IDs this user has already read, scoped to a given ID list. */
    async getReadIds(userId, announcementIds) {
        if (!announcementIds || announcementIds.length === 0) return new Set();
        const wanted = new Set(announcementIds.map(Number));
        const read = await readIdsFor(userId);
        return new Set([...read].filter((id) => wanted.has(id)));
    },

    /** Convenience: stamp `isRead` onto a list of already-parsed announcement objects. */
    async attachReadState(announcements, userId) {
        if (!userId) return announcements.map((a) => ({ ...a, isRead: false }));

        const readIds = await AnnouncementRead.getReadIds(
            userId,
            announcements.map((a) => a.id),
        );
        return announcements.map((a) => ({ ...a, isRead: readIds.has(a.id) }));
    },

    async unreadCount(userId) {
        const [active, read] = await Promise.all([
            Announcement.listActive(),
            readIdsFor(userId),
        ]);
        return active.filter((a) => !read.has(a.id)).length;
    },
};

export default AnnouncementRead;
