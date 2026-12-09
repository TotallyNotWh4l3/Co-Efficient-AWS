// Small shared lists (themes, locations): every record lives under one pk.
import { DeleteCommand, GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { db, TABLE } from "./dynamo.js";

export function collection(pk) {
    const key = (id) => ({ pk, sk: String(id) });
    const strip = (item) => {
        if (!item) return null;
        const { pk: _pk, sk: _sk, ...record } = item;
        return record;
    };

    return {
        key,
        async get(id) {
            const result = await db.send(
                new GetCommand({ TableName: TABLE, Key: key(id), ConsistentRead: true }),
            );
            return strip(result.Item);
        },
        // Built-in records first, then oldest first.
        async list() {
            const items = [];
            let start;
            do {
                const page = await db.send(
                    new QueryCommand({
                        TableName: TABLE,
                        KeyConditionExpression: "pk = :pk",
                        ExpressionAttributeValues: { ":pk": pk },
                        ExclusiveStartKey: start,
                        ConsistentRead: true,
                    }),
                );
                items.push(...page.Items.map(strip));
                start = page.LastEvaluatedKey;
            } while (start);
            return items.sort(
                (a, b) => b.builtIn - a.builtIn || a.createdAt.localeCompare(b.createdAt),
            );
        },
        async remove(id) {
            await db.send(new DeleteCommand({ TableName: TABLE, Key: key(id) }));
        },
    };
}
