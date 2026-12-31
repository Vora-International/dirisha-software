#!/usr/bin/env bash
# Starts everything the browser tests need: database, login, mail and the built app on http://localhost:3100
set -e
cd "$(dirname "$0")/.."
pkill -f tests/stack.mjs || true; pkill -f tests/mail.mjs || true; pkill -f "next-server" || true; while curl -s -o /dev/null http://localhost:3100/offline; do sleep 0.3; done; sleep 1
setsid nohup node tests/stack.mjs > /tmp/dirisha-stack.log 2>&1 &
setsid nohup node tests/mail.mjs > /tmp/dirisha-mail.log 2>&1 &
sleep 5
KEY() { node -e "const c=require('crypto'),b=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),h=b({alg:'HS256',typ:'JWT'})+'.'+b({role:'$1'});console.log(h+'.'+c.createHmac('sha256','a-secret-only-for-tests-on-this-computer').update(h).digest('base64url'))"; }
SUPABASE_URL=http://localhost:3099 SUPABASE_PUBLISHABLE_KEY=$(KEY anon) SUPABASE_SECRET_KEY=$(KEY service_role) APP_URL=http://localhost:3100 \
  SMTP_HOST=localhost SMTP_PORT=4465 SMTP_PASS=mail-test NODE_TLS_REJECT_UNAUTHORIZED=0 CRON_SECRET=cron-test \
  DARAJA_URL=http://localhost:3099/daraja AT_URL=http://localhost:3099/at AT_KEY=at-test AT_USER=dirisha AT_FROM=DIRISHA WA_URL=http://localhost:3099/wa WA_TOKEN=wa-test WA_PHONE=1 \
  NODE_OPTIONS="--import $PWD/tests/push-here.mjs" setsid nohup npx next start -p 3100 > /tmp/dirisha-app.log 2>&1 &
sleep 4; curl -s -o /dev/null -w "app %{http_code}\n" http://localhost:3100/sign-in
