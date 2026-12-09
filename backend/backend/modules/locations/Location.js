// ロケーションモデル (DynamoDB)
//   LOCATIONS / <id>             location record
//   LOCATIONNAME#<name> / #      keeps names unique
import { TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { db, TABLE } from "../../shared/aws/dynamo.js";
import { collection } from "../../shared/aws/collection.js";

const locations = collection("LOCATIONS");
const nameKey = (name) => ({ pk: `LOCATIONNAME#${name}`, sk: "#" });

const claimName = (name) => ({
    Put: { TableName: TABLE, Item: nameKey(name), ConditionExpression: "attribute_not_exists(pk)" },
});
const putRecord = (record) => ({
    Put: { TableName: TABLE, Item: { ...record, ...locations.key(record.id) } },
});

async function write(TransactItems) {
    try {
        await db.send(new TransactWriteCommand({ TransactItems }));
    } catch (error) {
        if (error.CancellationReasons?.some((r) => r.Code === "ConditionalCheckFailed")) {
            // Same message SQLite used; the controller checks for it.
            throw new Error("UNIQUE constraint failed: locations.name");
        }
        throw error;
    }
}

const findAll = () => locations.list();
const findById = (id) => locations.get(id);
const findAllByUserId = async (userId) =>
    (await locations.list()).filter((l) => l.userId === userId);

async function create(location) {
    const { id, userId, name, latitude, longitude, timezone = "Asia/Tokyo", builtIn = false } = location;
    const record = {
        id, userId, name, latitude, longitude, timezone, builtIn,
        createdAt: new Date().toISOString(),
    };
    await write([claimName(name), putRecord(record)]);
    return id;
}

async function update(id, updates) {
    const existing = await locations.get(id);
    if (!existing) return 0;

    const next = { ...existing };
    for (const field of ["name", "latitude", "longitude", "timezone"]) {
        if (updates[field] !== undefined) next[field] = updates[field];
    }

    const items = [putRecord(next)];
    if (next.name !== existing.name) {
        items.push(claimName(next.name), {
            Delete: { TableName: TABLE, Key: nameKey(existing.name) },
        });
    }
    await write(items);
    return 1;
}

async function deleteById(id) {
    const existing = await locations.get(id);
    if (!existing || existing.builtIn) return 0;
    await write([
        { Delete: { TableName: TABLE, Key: locations.key(id) } },
        { Delete: { TableName: TABLE, Key: nameKey(existing.name) } },
    ]);
    return 1;
}

export default { findAllByUserId, findAll, findById, create, update, deleteById };
