#!/bin/zsh
# The Playwright slot, run by the main session (subagents are denied the e2e DB). One build per invocation; EN then TR.
set -o pipefail
cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai" || exit 1
S="/Users/cagancaliskan/Desktop/T&E/work/round4/slot1"
: > $S/summary.txt
say() { echo "$(date +%H:%M:%S) $*" | tee -a $S/summary.txt }
mkdir "/Users/cagancaliskan/Desktop/T&E/work/round4/e2e-slot.lock" 2>/dev/null || { say "slot busy"; exit 1; }
export NODE_OPTIONS=--max-old-space-size=3072
npx tsc --noEmit -p . > $S/tsc.log 2>&1; rc=$?; say "tsc exit $rc"; [ $rc -ne 0 ] && { rmdir "/Users/cagancaliskan/Desktop/T&E/work/round4/e2e-slot.lock"; exit 1; }
pnpm db:e2e:create > $S/e2e-create.log 2>&1; say "db:e2e:create exit $?"
export NODE_OPTIONS=--max-old-space-size=4096
# STRICT budgets (BUDGETS_REPORT unset) + the Wave 1 specs + the R1 journeys, EN, one build
npx playwright test --project=en e2e/journeys/budgets.spec.ts e2e/journeys/a11y.spec.ts e2e/journeys/viewport.spec.ts e2e/journeys/landing.spec.ts e2e/journeys/auth.spec.ts e2e/journeys/home.spec.ts e2e/journeys/smoke.spec.ts e2e/journeys/staff-header.spec.ts e2e/journeys/rfq.spec.ts e2e/journeys/wants.spec.ts e2e/journeys/market-happy.spec.ts e2e/journeys/compliance.spec.ts e2e/journeys/halt.spec.ts e2e/journeys/desk-enquiries.spec.ts e2e/journeys/admin.spec.ts e2e/journeys/index.spec.ts e2e/journeys/full-lifecycle.spec.ts > $S/en.log 2>&1; say "EN exit $?"
npx playwright test --project=tr e2e/journeys/budgets.spec.ts e2e/journeys/landing.spec.ts e2e/journeys/auth.spec.ts > $S/tr.log 2>&1; say "TR exit $?"
rmdir "/Users/cagancaliskan/Desktop/T&E/work/round4/e2e-slot.lock"
(lsof -nP -iTCP:3100 -sTCP:LISTEN >/dev/null && say "WARNING: 3100 still listening") || say "3100 free"
say "done"
