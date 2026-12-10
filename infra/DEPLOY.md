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
- Working on AWS: every module (auth, users, settings, dashboard, themes, locations, geocoding, schedule, announcements, weather, transit) plus live updates (`/api/events`). server.js and the SQLite scripts no longer work for the ported modules.
- Live updates use polling, not SSE: every write stores an event in DynamoDB (kept ~1 hour, deleted by the table's TTL), and each open browser tab polls `GET /api/events` (default every 10s, paused while the tab is hidden). Set `VITE_POLL_INTERVAL_MS` in Amplify to change it (minimum 2000).
- **Free-tier budget:** Lambda's always-free allowance is 1,000,000 requests/month, and every poll is one request. Requests/month ≈ open visible tabs × (3600 / interval seconds) × hours open per month. Example: 10 people, 8 h/day, 22 days, every 10 s = 10 × 360 × 176 ≈ 634,000. 20 such people go over; raise the interval to 15-20s or expect pennies (about $0.20 per extra million).
- Two EventBridge rules invoke the same function with `{"jobs": [...]}`; `backend/jobs.js` runs them: hourly `announcement-archive` (auto-archives announcements older than 30 days) and `weather-refresh` at minutes 1, 2, 3, 16, 17, 18, 31, 32, 33, 46, 47, 48 (about 8,600 invocations/month; the 2nd and 3rd attempt of each slot only matter when Open-Meteo is late, and cost one small read otherwise). Add future scheduled work in jobs.js plus a rule in the template.
- Transit timetables are not in a database: `npm run build:lambda` first runs `scripts/bundleTransit.js`, which embeds `backend/data/transit/*.json` (files starting with `_` are skipped) in the Lambda bundle (~120 KB). **To change a timetable: edit the JSON, rebuild, and re-upload the function code** (stack deploy not needed). Validation problems show up at `GET /api/transit/errors` (managers) and the file is skipped. Locally, `node server.js` still reads the folder directly. The generated file `backend/modules/transit/transitData.generated.js` is git-ignored.
- Weather: the forecast (~70-80 KB as JSON) is stored gzip-compressed, and the live `weather:updated` event is only a small "new data" signal; each open weather widget then re-fetches the forecast from the cache.
- /api/schedule/sync reads the whole schedule partition. Fine for a small team; don't poll it every few seconds.
- The login rate limit is kept in memory, so it is per Lambda instance and resets.
- The table is kept if the stack is deleted.
