#!/bin/zsh
# Round 4 · Part 1: a screenshot sweep of the GATE seed on a production build, port 3100, pinned clock.
# usage: wave0.sh <out-dir under the repo, e.g. sweep-out/r4-before>
set -o pipefail
OUT=${1:-sweep-out/r4-before}
cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai" || exit 1
W="/Users/cagancaliskan/Desktop/T&E/work"
: > $W/round4/sweep-summary.txt
say() { echo "$(date +%H:%M:%S) $*" | tee -a $W/round4/sweep-summary.txt }
export NODE_OPTIONS=--max-old-space-size=3072
pnpm db:e2e:create > $W/round4/sweep-e2e-create.log 2>&1; say "db:e2e:create exit $?"
npx tsx $W/round3-gate/reset-e2e.ts > $W/round4/sweep-reset.log 2>&1; say "reset exit $?"
eval "$(node -e '
const fs=require("fs");const env=Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>/^[A-Z_]+=/.test(l)).map(l=>{const i=l.indexOf("=");return [l.slice(0,i),l.slice(i+1).replace(/^"|"$/g,"")]}));
for(const k of ["DATABASE_URL","DATABASE_MIGRATOR_URL","DATABASE_SUPERUSER_URL","DATABASE_AUTH_URL"]){ if(env[k]) console.log(`export ${k}=${JSON.stringify(env[k].replace(/\/exchangeof_ai_demo(\?|$)/,"/exchangeof_ai_e2e$1"))}`) }
')"
export APP_ENV=dev BETTER_AUTH_URL=http://localhost:3100 NEXT_PUBLIC_APP_URL=http://localhost:3100 LOG_REDACT=1
export MOCK_PROVIDERS=1 MOCK_SECRET_STORE=1 MOCK_KYB=1 MOCK_SANCTIONS=1 MOCK_DOMAIN_PROOF=1 MOCK_LIVENESS=1 MOCK_ESIGN=1 MOCK_PAYMENTS=1 MOCK_INVOICING=1 MOCK_MAILER=1 MOCK_PAGER=1 MOCK_FX=1 MOCK_BLOBS=1 MOCK_ATTESTATION=1 MOCK_CLOCK=1 CLOCK_EPOCH=2026-09-14T09:00:00Z
pnpm ports 3100 > $W/round4/sweep-ports.log 2>&1; say "ports exit $?"
export NODE_OPTIONS=--max-old-space-size=4096
pnpm build > $W/round4/sweep-build.log 2>&1; rc=$?; say "build exit $rc"; [ $rc -ne 0 ] && exit 1
pnpm start -p 3100 > $W/round4/sweep-server.log 2>&1 &
SRV=$!
say "server pid $SRV"
for i in $(seq 1 60); do curl -s -o /dev/null -w "%{http_code}" http://localhost:3100/en/login | grep -q 200 && break; sleep 2; done
say "server up"
pnpm sweep --base http://localhost:3100 --seats primary --sizes 1440,390 --themes light,dark --locales en,tr --out $OUT > $W/round4/sweep.log 2>&1; say "sweep exit $?"
kill $SRV 2>/dev/null; sleep 2; pkill -f "next start -p 3100" 2>/dev/null; sleep 1
(lsof -nP -iTCP:3100 -sTCP:LISTEN >/dev/null && say "WARNING: 3100 still listening") || say "3100 free"
say "done → $OUT"
