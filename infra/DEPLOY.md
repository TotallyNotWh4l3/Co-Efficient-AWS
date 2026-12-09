# Deploying the API (PowerShell)

Copy these files over the new AWS repo (not the LAN repo), then:

## Order matters when the template changes
The stack has a DynamoDB index (`gsi1`, schedule + announcements), a TTL setting on the table, and an hourly EventBridge rule. Run step 2 (stack deploy)
BEFORE step 3 (code upload), or schedule queries fail with a ValidationException. Adding the index
to the existing table is an in-place update (the table and its data are kept); it can take a few
minutes to become ACTIVE.

## 1. Build
    cd backend
    npm ci
    npm run build:lambda
    Compress-Archive -Path dist/index.mjs -DestinationPath dist/function.zip -Force

## 2. Create the stack (once)
    $secret = node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
    aws cloudformation deploy --template-file ../infra/template.yaml --stack-name coefficient --capabilities CAPABILITY_IAM --parameter-overrides "JwtSecret=$secret"

## 3. Upload the code (repeat after each backend change)
    aws lambda update-function-code --function-name coefficient-api --zip-file fileb://dist/function.zip

## 4. Create the first admin
    $env:AWS_REGION = "ap-northeast-1"
    node scripts/createUser.js <username> <password>

## 5. Get the API URL
    aws cloudformation describe-stacks --stack-name coefficient --query "Stacks[0].Outputs[0].OutputValue" --output text

In Amplify set VITE_API_URL to that URL + `api` (the URL already ends in /), then redeploy the frontend.

## 6. Allow the Amplify domain (no trailing slash)
    aws cloudformation deploy --template-file ../infra/template.yaml --stack-name coefficient --capabilities CAPABILITY_IAM --parameter-overrides "AllowedOrigins=https://co-efficient-aws.amplify.app"

## Notes
- Working on AWS: auth, users, settings, dashboard, themes, locations, geocoding, schedule, announcements, plus live updates (`/api/events`). Still SQLite-only (not mounted): weather, transit. server.js and the SQLite scripts no longer work for the ported modules.
- Live updates use polling, not SSE: every write stores an event in DynamoDB (kept ~1 hour, deleted by the table's TTL), and each open browser tab polls `GET /api/events` (default every 10s, paused while the tab is hidden). Set `VITE_POLL_INTERVAL_MS` in Amplify to change it (minimum 2000).
- **Free-tier budget:** Lambda's always-free allowance is 1,000,000 requests/month, and every poll is one request. Requests/month ≈ open visible tabs × (3600 / interval seconds) × hours open per month. Example: 10 people, 8 h/day, 22 days, every 10 s = 10 × 360 × 176 ≈ 634,000. 20 such people go over; raise the interval to 15-20s or expect pennies (about $0.20 per extra million).
- An EventBridge rule runs the same function hourly; `backend/jobs.js` handles it (auto-archives announcements older than 30 days). Add future scheduled work (weather refresh) there.
- /api/schedule/sync reads the whole schedule partition. Fine for a small team; don't poll it every few seconds.
- The login rate limit is kept in memory, so it is per Lambda instance and resets.
- The table is kept if the stack is deleted.
