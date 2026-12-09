# Deploying the API (PowerShell)

Copy these files over the new AWS repo (not the LAN repo), then:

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
- Only auth, users and settings work. server.js and the SQLite scripts no longer work for these modules.
- The login rate limit is kept in memory, so it is per Lambda instance and resets.
- The table is kept if the stack is deleted.
