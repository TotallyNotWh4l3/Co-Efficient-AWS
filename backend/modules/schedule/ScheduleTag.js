// スケジュールタグモデル (DynamoDB)
//   SCHEDULETAGS / <tag id>   { id, color, created_at, updated_at }
// Same snake_case fields the SQLite version returned, so the frontend is unchanged.
import { DeleteCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { db, TABLE } from "../../shared/aws/dynamo.js";

const PK = "SCHEDULETAGS";

const strip = ({ pk, sk, ...tag }) => tag;

const ScheduleTag = {
    async listAll() {
        const items = [];
        let start;
        do {
            const page = await db.send(
                new QueryCommand({
                    TableName: TABLE,
                    KeyConditionExpression: "pk = :pk",
                    ExpressionAttributeValues: { ":pk": PK },
                    ExclusiveStartKey: start,
                    ConsistentRead: true,
                }),
            );
            items.push(...page.Items.map(strip));
            start = page.LastEvaluatedKey;
        } while (start);
        return items.sort((a, b) => a.created_at.localeCompare(b.created_at));
    },

    /** Upsert: same id updates the color (keeping created_at) instead of erroring. */
    async upsert(id, color) {
        const now = new Date().toISOString();
        const result = await db.send(
            new UpdateCommand({
                TableName: TABLE,
                Key: { pk: PK, sk: id },
                UpdateExpression:
                    "SET id = :id, color = :color, updated_at = :now, created_at = if_not_exists(created_at, :now)",
                ExpressionAttributeValues: { ":id": id, ":color": color, ":now": now },
                ReturnValues: "ALL_NEW",
            }),
        );
        return strip(result.Attributes);
    },

    async remove(id) {
        const result = await db.send(
            new DeleteCommand({
                TableName: TABLE,
                Key: { pk: PK, sk: id },
                ReturnValues: "ALL_OLD",
            }),
        );
        return !!result.Attributes;
    },
};

export default ScheduleTag;
