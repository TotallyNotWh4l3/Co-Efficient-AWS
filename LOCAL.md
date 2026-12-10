# Running locally

Local runs use their own database on your PC. They don't touch AWS or the deployed data.

## One-time setup

1. Install Java 17 or newer (`java -version` to check).
2. Download [DynamoDB Local](https://d1ni2b6xgvw0s0.cloudfront.net/v2.x/dynamodb_local_latest.zip)
   (linked from the [AWS guide](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DynamoDBLocal.DownloadingAndRunning.html))
   and extract it into `backend/.dynamodb/`, so that `backend/.dynamodb/DynamoDBLocal.jar` exists.
3. From the repo root:

```powershell
npm install
npm install --prefix backend
npm install --prefix frontend
```

## Every time

```powershell
npm run dev
```

Open http://localhost:5173 and log in as `admin` / `localpass` (or `user` / `localpass`).

- Frontend changes appear immediately; backend changes restart the API.
- To reset the local data, stop everything and delete `backend/.dynamodb/data/`.
