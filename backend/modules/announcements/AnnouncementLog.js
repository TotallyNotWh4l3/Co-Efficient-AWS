// お知らせログモデル (DynamoDB)
//   ANNLOG#<announcementId> / <createdAt ISO>#<uuid>   one row per change
// Rows are written together with the announcement change (see Announcement.js), so a
// change and its audit entry always succeed or fail as one.
import crypto from "node:crypto";
import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import { db, TABLE } from "../../shared/aws/dynamo.js";

const AnnouncementLog = {
    /** A DynamoDB transaction item (Put) for one log row; Announcement.js adds it to its write. */
    putItem({ announcementId, action, actor, before, after }) {
        const createdAt = new Date().toISOString();
        const sk = `${createdAt}#${crypto.randomUUID()}`;
        return {
            Put: {
                TableName: TABLE,
                Item: {
                    pk: `ANNLOG#${Number(announcementId)}`,
                    sk,
                    id: sk,
                    announcementId: Number(announcementId),
                    action,
                    actor: { id: actor.id, name: actor.name, role: actor.role },
                    before: before ?? null,
                    after: after ?? null,
                    createdAt,
                },
            },
        };
    },

    /** Full history for one announcement — admin-only view. */
    async listForAnnouncement(announcementId) {
        if (!Number.isInteger(Number(announcementId))) return [];

        const items = [];
        let start;
        do {
            const page = await db.send(
                new QueryCommand({
                    TableName: TABLE,
                    KeyConditionExpression: "pk = :pk",
                    ExpressionAttributeValues: { ":pk": `ANNLOG#${Number(announcementId)}` },
                    ExclusiveStartKey: start,
                    ConsistentRead: true,
                }),
            );
            items.push(...page.Items);
            start = page.LastEvaluatedKey;
        } while (start);

        return items.map(({ pk, sk, ...log }) => log);
    },
};

export default AnnouncementLog;
