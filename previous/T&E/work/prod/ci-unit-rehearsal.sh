#!/bin/zsh
# Rehearse GitHub's `ci` unit job on this Mac: a fresh, migrated, EMPTY database (exchangeof_ai_ci), no .env loaded by the
# tests (DOTENV_CONFIG_PATH points nowhere), and only the CI-only values the workflow sets. Drops exchangeof_ai_ci at the end.
cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai" || exit 1
DB=exchangeof_ai_ci
eval "$(node -e '
const fs=require("fs");const env=Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>/^[A-Z_]+=/.test(l)).map(l=>{const i=l.indexOf("=");return [l.slice(0,i),l.slice(i+1).replace(/^"|"$/g,"")]}));
for(const k of ["DATABASE_URL","DATABASE_MIGRATOR_URL","DATABASE_SUPERUSER_URL","DATABASE_AUTH_URL"]){ if(env[k]) console.log(`export ${k}=${JSON.stringify(env[k].replace(/\/exchangeof_ai_demo(\?|$)/,"/'$DB'$1"))}`) }
')"
SU=$(docker exec exchangeof-ai-db printenv POSTGRES_USER)
docker exec exchangeof-ai-db psql -q -U "$SU" -d postgres -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB" || exit 1
docker exec -i exchangeof-ai-db psql -q -U "$SU" -d "$DB" < db/init/00-extensions.sql || exit 1
NODE_OPTIONS=--max-old-space-size=3072 pnpm db:migrate 2>&1 | tail -2
env SEED_SCENARIO=gate MOCK_CLOCK=1 CLOCK_EPOCH=2026-09-14T09:00:00Z NODE_OPTIONS=--max-old-space-size=3072 pnpm db:seed 2>&1 | tail -3
env DOTENV_CONFIG_PATH=/nonexistent/.env CI=1 NODE_OPTIONS=--max-old-space-size=3072 \
  BETTER_AUTH_SECRET=ci-only-not-a-secret-0123456789abcdef \
  REPORT_TOKEN_PEPPER=ci-only-pepper-not-a-secret-0123456789abc CRON_SECRET=ci-only-cron-secret-not-a-secret-0123456789 \
  UBO_NAME_KEY=ci-only-ubo-name-key-not-a-secret-0123456789 \
  pnpm test > /tmp/ci-unit-rehearsal.log 2>&1; rc=$?
echo "pnpm test exit $rc"
sed -E 's/\x1b\[[0-9;]*m//g' /tmp/ci-unit-rehearsal.log | grep -E '^ FAIL |Test Files|Tests  ' | sed -E 's/ \[.*//' | sort -u | head -30
docker exec exchangeof-ai-db psql -q -U "$SU" -d postgres -c "DROP DATABASE IF EXISTS $DB" && echo "dropped $DB"
