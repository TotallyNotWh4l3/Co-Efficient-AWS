// Runs the Lambda's Express app on this PC against DynamoDB Local. Never deployed:
// `build:lambda` only bundles lambda.js, and nothing there imports this file.
//   npm run local   (from backend/)   or   npm run dev   (from the repo root)
import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ENDPOINT = "http://localhost:8000";
const PORT = 3001;

// Set before anything else is imported, and always overwritten, so a local run can
// never reach the real AWS table even if this PC has AWS credentials.
Object.assign(process.env, {
    DYNAMO_ENDPOINT: ENDPOINT,
    TABLE_NAME: "coefficient",
    AWS_REGION: "ap-northeast-1",
    AWS_ACCESS_KEY_ID: "local",
    AWS_SECRET_ACCESS_KEY: "local",
    AWS_SESSION_TOKEN: "",
    JWT_SECRET: "local-development-only-secret-not-for-aws",
    ALLOWED_ORIGINS: "http://localhost:5173,http://127.0.0.1:5173",
});

const isDatabaseUp = () => fetch(ENDPOINT).then(() => true, () => false);

async function startDatabase() {
    if (await isDatabaseUp()) return;

    const dir = path.join(here, ".dynamodb");
    if (!existsSync(path.join(dir, "DynamoDBLocal.jar"))) {
        throw new Error(`DynamoDB Local not found. Extract it into ${dir} (see LOCAL.md).`);
    }
    mkdirSync(path.join(dir, "data"), { recursive: true });

    const java = spawn(
        "java",
        ["-Djava.library.path=./DynamoDBLocal_lib", "-jar", "DynamoDBLocal.jar", "-sharedDb", "-dbPath", "data"],
        { cwd: dir, stdio: "ignore" },
    );
    java.on("error", (error) => console.error("[local] Could not run java:", error.message));
    process.on("exit", () => java.kill());
    for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(0));

    for (let attempt = 0; attempt < 60; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        if (await isDatabaseUp()) return;
    }
    throw new Error("DynamoDB Local did not start. Java 17 or newer is required.");
}

// Same keys and index as infra/template.yaml.
async function createTable() {
    const { DynamoDBClient, CreateTableCommand } = await import("@aws-sdk/client-dynamodb");
    const attribute = (AttributeName) => ({ AttributeName, AttributeType: "S" });
    const keys = (hash, range) => [
        { AttributeName: hash, KeyType: "HASH" },
        { AttributeName: range, KeyType: "RANGE" },
    ];

    try {
        await new DynamoDBClient({ endpoint: ENDPOINT }).send(
            new CreateTableCommand({
                TableName: process.env.TABLE_NAME,
                BillingMode: "PAY_PER_REQUEST",
                AttributeDefinitions: ["pk", "sk", "gsi1pk", "gsi1sk"].map(attribute),
                KeySchema: keys("pk", "sk"),
                GlobalSecondaryIndexes: [
                    {
                        IndexName: "gsi1",
                        KeySchema: keys("gsi1pk", "gsi1sk"),
                        Projection: { ProjectionType: "ALL" },
                    },
                ],
            }),
        );
    } catch (error) {
        if (error.name !== "ResourceInUseException") throw error;
    }
}

// Test accounts for this PC only (not the school users in seedUsers.config.js).
async function seed() {
    const { default: User } = await import("./modules/auth/User.js");
    const { default: Password } = await import("./shared/utils/password.js");
    const { seedLocations } = await import("./shared/db/seedLocations.js");
    const { seedThemes } = await import("./shared/db/seedThemes.js");

    for (const [name, role] of [["admin", "admin"], ["user", "user"]]) {
        if (await User.findByUsername(name)) continue;
        await User.create(name, await Password.hashPassword("localpass"), role);
    }
    await seedLocations();
    await seedThemes();
}

await startDatabase();
await createTable();
await seed();

const { app } = await import("./lambda.js");
const { startWeatherScheduler } = await import("./modules/weather/weatherScheduler.js");

app.listen(PORT, () => {
    console.log(`[local] API on http://localhost:${PORT}/api  (login: admin / localpass)`);
    startWeatherScheduler();
});
