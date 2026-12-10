// Prints one user's saved dashboard layout as plain JSON.
// Usage (from the backend folder, needs AWS CLI credentials):
//   $env:AWS_REGION = "ap-northeast-1"
//   node scripts/exportDashboard.js 1 | Out-File -Encoding utf8 dashboard.json
// The user id defaults to 1 (admin). pk, sk and version are left out because they are
// storage details, not part of the layout.
import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { db, TABLE } from "../shared/aws/dynamo.js";

const userId = Number(process.argv[2] ?? 1);

const { Item } = await db.send(
    new GetCommand({
        TableName: TABLE,
        Key: { pk: `DASHBOARD#${userId}`, sk: "#" },
        ConsistentRead: true,
    }),
);

if (!Item) {
    console.error(`No saved dashboard for user ${userId}.`);
    process.exit(1);
}

const { pk, sk, version, ...dashboard } = Item;
console.log(JSON.stringify(dashboard, null, 2));
