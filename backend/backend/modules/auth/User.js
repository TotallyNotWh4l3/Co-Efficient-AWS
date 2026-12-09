// ユーザーモデル (DynamoDB)
//   USERS / ID#<id>          user record
//   USERNAME#<name> / #      username -> id (keeps usernames unique)
//   COUNTER / USER           last issued numeric id
import {
    GetCommand,
    QueryCommand,
    TransactWriteCommand,
    UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { db, TABLE } from "../../shared/aws/dynamo.js";

const userKey = (id) => ({ pk: "USERS", sk: `ID#${Number(id)}` });
const nameKey = (username) => ({ pk: `USERNAME#${username}`, sk: "#" });

function toRow(item) {
    if (!item) return undefined;
    const { pk, sk, ...row } = item;
    return row;
}

async function get(Key) {
    const result = await db.send(new GetCommand({ TableName: TABLE, Key, ConsistentRead: true }));
    return result.Item;
}

async function allRows() {
    const items = [];
    let start;
    do {
        const page = await db.send(
            new QueryCommand({
                TableName: TABLE,
                KeyConditionExpression: "pk = :pk",
                ExpressionAttributeValues: { ":pk": "USERS" },
                ExclusiveStartKey: start,
                ConsistentRead: true,
            }),
        );
        items.push(...page.Items);
        start = page.LastEvaluatedKey;
    } while (start);
    return items.map(toRow);
}

async function findById(id) {
    if (!Number.isInteger(Number(id))) return undefined;
    return toRow(await get(userKey(id)));
}

async function findByUsername(username) {
    const lock = await get(nameKey(username));
    return lock ? findById(lock.userId) : undefined;
}

async function findFirstByRole(role) {
    const rows = await allRows();
    return rows.filter((u) => u.role === role).sort((a, b) => a.id - b.id)[0];
}

async function findAll() {
    const rows = await allRows();
    return rows
        .map(({ password_hash, ...user }) => user)
        .sort((a, b) => a.username.localeCompare(b.username));
}

// Throws an error with code "USERNAME_TAKEN" if the name is already used.
async function create(username, passwordHash, role = "user") {
    const counter = await db.send(
        new UpdateCommand({
            TableName: TABLE,
            Key: { pk: "COUNTER", sk: "USER" },
            UpdateExpression: "ADD lastId :one",
            ExpressionAttributeValues: { ":one": 1 },
            ReturnValues: "UPDATED_NEW",
        }),
    );
    const id = counter.Attributes.lastId;

    try {
        await db.send(
            new TransactWriteCommand({
                TransactItems: [
                    {
                        Put: {
                            TableName: TABLE,
                            Item: { ...nameKey(username), userId: id },
                            ConditionExpression: "attribute_not_exists(pk)",
                        },
                    },
                    {
                        Put: {
                            TableName: TABLE,
                            Item: {
                                ...userKey(id),
                                id,
                                username,
                                password_hash: passwordHash,
                                role,
                                created_at: new Date().toISOString(),
                            },
                        },
                    },
                ],
            }),
        );
    } catch (error) {
        if (error.CancellationReasons?.[0]?.Code === "ConditionalCheckFailed") {
            throw Object.assign(new Error("Username already exists."), { code: "USERNAME_TAKEN" });
        }
        throw error;
    }

    return id;
}

// Returns the number of rows changed (0 or 1), like the SQL version.
async function setField(id, field, value) {
    if (!Number.isInteger(Number(id))) return 0;
    try {
        await db.send(
            new UpdateCommand({
                TableName: TABLE,
                Key: userKey(id),
                UpdateExpression: "SET #f = :v",
                ExpressionAttributeNames: { "#f": field },
                ExpressionAttributeValues: { ":v": value },
                ConditionExpression: "attribute_exists(pk)",
            }),
        );
        return 1;
    } catch (error) {
        if (error.name === "ConditionalCheckFailedException") return 0;
        throw error;
    }
}

const updateRole = (id, role) => setField(id, "role", role);
const updatePassword = (id, hash) => setField(id, "password_hash", hash);

// Also removes the username lock and settings (replaces ON DELETE CASCADE).
async function deleteById(id) {
    const user = await findById(id);
    if (!user) return 0;

    await db.send(
        new TransactWriteCommand({
            TransactItems: [
                { Delete: { TableName: TABLE, Key: userKey(id) } },
                { Delete: { TableName: TABLE, Key: nameKey(user.username) } },
                { Delete: { TableName: TABLE, Key: { pk: `SETTINGS#${user.id}`, sk: "#" } } },
                { Delete: { TableName: TABLE, Key: { pk: `DASHBOARD#${user.id}`, sk: "#" } } },
            ],
        }),
    );
    return 1;
}

export default {
    findById,
    findByUsername,
    findFirstByRole,
    findAll,
    create,
    updateRole,
    updatePassword,
    deleteById,
};
