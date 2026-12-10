// 天気データモデル (DynamoDB) — キャッシュ、クレーム管理
//   WEATHER / META#<locationId>   small: freshness + fetch claim (read often, cheap)
//   WEATHER / DATA#<locationId>   the forecast, gzip-compressed (~80 KB JSON -> ~8 KB)
// DynamoDB bills capacity by item size, so the big payload is kept apart from the metadata
// that the scheduler and the claim lock touch several times an hour.
// Rows come back in the same snake_case shape the SQLite version returned.
import zlib from "node:zlib";
import {
    DeleteCommand,
    GetCommand,
    QueryCommand,
    TransactWriteCommand,
    UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { db, TABLE } from "../../shared/aws/dynamo.js";

const PK = "WEATHER";
const metaKey = (locationId) => ({ pk: PK, sk: `META#${locationId}` });
const dataKey = (locationId) => ({ pk: PK, sk: `DATA#${locationId}` });

const pack = (payload) => zlib.gzipSync(JSON.stringify(payload));
const unpack = (bytes) => JSON.parse(zlib.gunzipSync(Buffer.from(bytes)).toString("utf8"));

function toMeta(item) {
    return {
        location_id: item.locationId,
        weather_timestamp: item.weatherTimestamp ?? "",
        data_timestamp_utc: item.dataTimestampUtc ?? null,
        fetched_at: item.fetchedAt ?? null,
        fetch_claimed_at: item.fetchClaimedAt ?? null,
    };
}

const isConditionFailure = (error) => error.name === "ConditionalCheckFailedException";

/** Metadata only (no forecast): enough to judge freshness. */
async function findMetaByLocationId(locationId) {
    const result = await db.send(
        new GetCommand({ TableName: TABLE, Key: metaKey(locationId), ConsistentRead: true }),
    );
    return result.Item ? toMeta(result.Item) : null;
}

async function findByLocationId(locationId) {
    const [meta, data] = await Promise.all([
        db.send(new GetCommand({ TableName: TABLE, Key: metaKey(locationId), ConsistentRead: true })),
        db.send(new GetCommand({ TableName: TABLE, Key: dataKey(locationId), ConsistentRead: true })),
    ]);
    if (!meta.Item) return null;

    return {
        ...toMeta(meta.Item),
        // A claim with no data yet leaves an empty payload, as the SQL placeholder row did.
        payload: data.Item?.payloadGz ? unpack(data.Item.payloadGz) : {},
    };
}

// Every location currently holding a cached forecast — i.e. the set of
// locations someone has actually requested weather for at least once.
// Used by weatherScheduler to know what's worth proactively refreshing.
async function findAllCachedLocationIds() {
    const ids = [];
    let start;
    do {
        const page = await db.send(
            new QueryCommand({
                TableName: TABLE,
                KeyConditionExpression: "pk = :pk AND begins_with(sk, :meta)",
                ExpressionAttributeValues: { ":pk": PK, ":meta": "META#" },
                ProjectionExpression: "locationId",
                ExclusiveStartKey: start,
            }),
        );
        ids.push(...page.Items.map((item) => item.locationId));
        start = page.LastEvaluatedKey;
    } while (start);
    return ids;
}

/**
 * Upserts the single cached forecast for a location — we only ever need the
 * latest, not a history. Also clears any fetch claim, since a successful write
 * means the refetch this claim was guarding has completed.
 */
async function upsert(locationId, weatherTimestamp, payload) {
    await db.send(
        new TransactWriteCommand({
            TransactItems: [
                {
                    Put: {
                        TableName: TABLE,
                        Item: {
                            ...metaKey(locationId),
                            locationId,
                            weatherTimestamp,
                            dataTimestampUtc: payload?._dataTimestampUtc ?? null,
                            fetchedAt: new Date().toISOString(),
                            // no fetchClaimedAt: writing the whole item releases the claim
                        },
                    },
                },
                {
                    Put: {
                        TableName: TABLE,
                        Item: { ...dataKey(locationId), locationId, payloadGz: pack(payload) },
                    },
                },
            ],
        }),
    );
    return 1;
}

/**
 * Atomic compare-and-swap claim: succeeds (true) only if no claim exists yet, or the
 * existing claim is older than claimTimeoutSeconds. Fails (false) if someone else's
 * claim is still active, meaning the caller lost the race and should not also fetch.
 * Works even before any forecast has been stored (it creates the metadata item).
 */
async function claim(locationId, claimTimeoutSeconds) {
    const now = new Date();
    const cutoff = new Date(now.getTime() - claimTimeoutSeconds * 1000).toISOString();
    try {
        await db.send(
            new UpdateCommand({
                TableName: TABLE,
                Key: metaKey(locationId),
                UpdateExpression: "SET locationId = :id, fetchClaimedAt = :now",
                ConditionExpression: "attribute_not_exists(fetchClaimedAt) OR fetchClaimedAt < :cutoff",
                ExpressionAttributeValues: {
                    ":id": locationId,
                    ":now": now.toISOString(),
                    ":cutoff": cutoff,
                },
            }),
        );
        return true;
    } catch (error) {
        if (isConditionFailure(error)) return false;
        throw error;
    }
}

async function releaseClaim(locationId) {
    try {
        await db.send(
            new UpdateCommand({
                TableName: TABLE,
                Key: metaKey(locationId),
                UpdateExpression: "REMOVE fetchClaimedAt",
                ConditionExpression: "attribute_exists(pk)",
            }),
        );
        return 1;
    } catch (error) {
        if (isConditionFailure(error)) return 0;
        throw error;
    }
}

async function deleteByLocationId(locationId) {
    const existed = await findMetaByLocationId(locationId);
    await Promise.all([
        db.send(new DeleteCommand({ TableName: TABLE, Key: metaKey(locationId) })),
        db.send(new DeleteCommand({ TableName: TABLE, Key: dataKey(locationId) })),
    ]);
    return existed ? 1 : 0;
}

export default {
    findByLocationId,
    findMetaByLocationId,
    findAllCachedLocationIds,
    upsert,
    claim,
    releaseClaim,
    deleteByLocationId,
};
