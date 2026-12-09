// ユーザー設定モデル (DynamoDB): SETTINGS#<userId> / #
import { DeleteCommand, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { db, TABLE } from "../../shared/aws/dynamo.js";

const key = (userId) => ({ pk: `SETTINGS#${Number(userId)}`, sk: "#" });

async function findByUserId(userId) {
    const { Item } = await db.send(
        new GetCommand({ TableName: TABLE, Key: key(userId), ConsistentRead: true }),
    );
    if (!Item) return null;
    return {
        user_id: Number(userId),
        settings: JSON.parse(Item.settings_json),
        updated_at: Item.updated_at,
    };
}

async function upsert(userId, settings) {
    await db.send(
        new PutCommand({
            TableName: TABLE,
            Item: {
                ...key(userId),
                settings_json: JSON.stringify(settings),
                updated_at: new Date().toISOString(),
            },
        }),
    );
    return 1;
}

async function deleteByUserId(userId) {
    await db.send(new DeleteCommand({ TableName: TABLE, Key: key(userId) }));
}

export default { findByUserId, upsert, deleteByUserId };
