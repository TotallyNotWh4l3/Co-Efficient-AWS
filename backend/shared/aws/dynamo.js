// DynamoDB client. One table, keys: pk (partition) + sk (sort).
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

// DYNAMO_ENDPOINT is only for testing against a local emulator.
const client = new DynamoDBClient(
    process.env.DYNAMO_ENDPOINT ? { endpoint: process.env.DYNAMO_ENDPOINT } : {},
);

export const db = DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true },
});

export const TABLE = process.env.TABLE_NAME || "coefficient";
