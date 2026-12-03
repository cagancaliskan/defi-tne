#!/usr/bin/env bash
# go-live step 12: the clock (a Cloudflare Worker, ops/clock-worker). The founder runs it once, after making a free
# Cloudflare account. It prints no secret: CRON_SECRET goes from ~/.exchangeofai/staging.env straight into the Worker.
#   1. sign in to Cloudflare (the browser opens; approve there)  2. deploy the Worker  3. give it CRON_SECRET
# The Worker calls /api/jobs/due without the secret until step 3 lands, and gets 401: harmless.
set -euo pipefail
FILE="$HOME/.exchangeofai/staging.env"
W=(npx --yes wrangler@4.149.0)
cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/ops/clock-worker"

CRON_SECRET=$(grep '^CRON_SECRET=' "$FILE" | head -1 | cut -d= -f2-)
[ -n "$CRON_SECRET" ] || { echo "CRON_SECRET is empty in $FILE. Nothing was done."; exit 1; }

echo "1/3 Cloudflare sign-in"
if "${W[@]}" whoami 2>/dev/null | grep -qi "logged in"; then
  echo "  ok      already signed in"
else
  echo "  your browser opens: approve wrangler there, then come back here"
  "${W[@]}" login
fi

echo "2/3 the Worker exchangeof-ai-clock (one trigger every minute; APP_URL https://exchangeof.ai)"
"${W[@]}" deploy

echo "3/3 CRON_SECRET onto the Worker (the same value Vercel holds; not printed)"
printf '%s' "$CRON_SECRET" | "${W[@]}" secret put CRON_SECRET
unset CRON_SECRET

echo "Done. Within 30 minutes the Worker calls /api/jobs/due; tell Claude, who checks the job runs."
