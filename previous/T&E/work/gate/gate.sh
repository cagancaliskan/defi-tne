#!/bin/zsh
# The ONE end-of-round gate (see memory exchangeof-ai-gate-procedure). Logs + summary.txt here. Never prints .env values.
# Round 4 additions: env:check (names only), migration-lint, contract replay, strict budgets (BUDGETS_REPORT unset), the slot lock.
# Run ONLY when no lane is running (the e2e seed runs from source).
set -o pipefail
cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai" || exit 1
G="/Users/cagancaliskan/Desktop/T&E/work/gate"
run() { local name=$1; shift; echo "== $name: $*" | tee -a $G/summary.txt; "$@" > $G/$name.log 2>&1; local rc=$?; echo "   -> $name exit $rc" | tee -a $G/summary.txt; return $rc; }
: > $G/summary.txt
export NODE_OPTIONS=--max-old-space-size=3072
run gen pnpm gen
run lint-copy pnpm lint:copy
run lint-fmt pnpm lint:fmt
run lint-enums pnpm lint:enums
run lint-tokens pnpm lint:tokens
run lint-density pnpm lint:density
run lint-schema pnpm lint:schema
run env-check pnpm env:check
run migration-lint npx tsx scripts/migration-lint.ts
run typecheck pnpm typecheck
run eslint pnpm lint
run golden pnpm test:golden
run contract-replay pnpm test:contract
run vitest-db npx vitest run --config vitest.db.config.ts
run db-e2e-create pnpm db:e2e:create
export NODE_OPTIONS=--max-old-space-size=4096
# STRICT budgets (Round 4 Part 1 made them pass): BUDGETS_REPORT stays UNSET
mkdir "/Users/cagancaliskan/Desktop/T&E/work/round4/e2e-slot.lock" 2>/dev/null
run e2e-all env -u BUDGETS_REPORT npx playwright test --project=en --project=tr --project=a11y
rmdir "/Users/cagancaliskan/Desktop/T&E/work/round4/e2e-slot.lock" 2>/dev/null
export NODE_OPTIONS=--max-old-space-size=3072
run reset npx tsx "/Users/cagancaliskan/Desktop/T&E/work/round3-gate/reset-e2e.ts"
eval "$(node -e '
const fs=require("fs");const env=Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>/^[A-Z_]+=/.test(l)).map(l=>{const i=l.indexOf("=");return [l.slice(0,i),l.slice(i+1).replace(/^"|"$/g,"")]}));
for(const k of ["DATABASE_URL","DATABASE_MIGRATOR_URL","DATABASE_SUPERUSER_URL","DATABASE_AUTH_URL"]){ if(env[k]) console.log(`export ${k}=${JSON.stringify(env[k].replace(/\/exchangeof_ai_demo(\?|$)/,"/exchangeof_ai_e2e$1"))}`) }
')"
run vitest-unit npx vitest run --config vitest.config.ts
MOCK_CLOCK=1 CLOCK_EPOCH=2026-09-14T09:00:00Z run walkthrough-doc pnpm exec tsx scripts/walkthrough.ts --e2e --write-doc
echo "== done $(date)" | tee -a $G/summary.txt
