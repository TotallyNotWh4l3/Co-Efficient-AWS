// テーマモデル (DynamoDB): THEMES / <id>
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { db, TABLE } from "../../shared/aws/dynamo.js";
import { collection } from "../../shared/aws/collection.js";

const themes = collection("THEMES");

async function put(record, condition) {
    await db.send(
        new PutCommand({
            TableName: TABLE,
            Item: { ...record, ...themes.key(record.id) },
            ConditionExpression: condition,
        }),
    );
}

const findAll = () => themes.list();
const findById = (id) => themes.get(id);

// Fails if the id already exists, so a client-supplied id can't overwrite a theme.
async function create({ id, userId, name, builtIn = false, basedOn = null, appearance }) {
    await put(
        { id, userId, name, builtIn, basedOn, appearance, createdAt: new Date().toISOString() },
        "attribute_not_exists(pk)",
    );
    return id;
}

async function update(id, updates, allowBuiltIn = false) {
    const existing = await themes.get(id);
    if (!existing || (existing.builtIn && !allowBuiltIn)) return 0;
    if (updates.name === undefined && updates.appearance === undefined) return 0;

    await put(
        {
            ...existing,
            name: updates.name ?? existing.name,
            appearance: updates.appearance ?? existing.appearance,
        },
        "attribute_exists(pk)",
    );
    return 1;
}

async function deleteById(id) {
    const existing = await themes.get(id);
    if (!existing || existing.builtIn) return 0;
    await themes.remove(id);
    return 1;
}

export default { findAll, findById, create, update, deleteById };
