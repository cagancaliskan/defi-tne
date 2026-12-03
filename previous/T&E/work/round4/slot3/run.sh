#!/bin/zsh
# Slot 2 (after Wave 2): strict budgets for every row EN+TR, the regression journeys, smoke, a11y, plus EXTRA=... journey files.
set -o pipefail
cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai" || exit 1
S="/Users/cagancaliskan/Desktop/T&E/work/round4/slot3"
LOCK="/Users/cagancaliskan/Desktop/T&E/work/round4/e2e-slot.lock"
: > "$S/summary.txt"
say() { echo "$(date +%H:%M:%S) $*" | tee -a "$S/summary.txt" }
mkdir "$LOCK" 2>/dev/null || { say "slot busy"; exit 1; }
export NODE_OPTIONS=--max-old-space-size=3072
npx tsc --noEmit -p . > "$S/tsc.log" 2>&1; rc=$?; say "tsc exit $rc"; [ $rc -ne 0 ] && { rmdir "$LOCK"; exit 1; }
pnpm db:e2e:create > "$S/e2e-create.log" 2>&1; say "db:e2e:create exit $?"
export NODE_OPTIONS=--max-old-space-size=4096
EN_SPECS=(e2e/journeys/budgets.spec.ts e2e/journeys/a11y.spec.ts e2e/journeys/smoke.spec.ts e2e/journeys/full-lifecycle.spec.ts e2e/journeys/index.spec.ts e2e/journeys/market-happy.spec.ts e2e/journeys/charts.spec.ts e2e/journeys/viewport.spec.ts e2e/journeys/workspace.spec.ts e2e/journeys/provider.spec.ts e2e/journeys/spend.spec.ts e2e/journeys/register.spec.ts e2e/journeys/landing.spec.ts e2e/journeys/auth.spec.ts e2e/journeys/home.spec.ts e2e/journeys/settings.spec.ts)
for f in ${(s: :)EXTRA}; do EN_SPECS+=("$f"); done
say "EN specs: ${EN_SPECS[*]}"
npx playwright test --project=en "${EN_SPECS[@]}" > "$S/en.log" 2>&1; say "EN exit $?"
npx playwright test --project=tr e2e/journeys/budgets.spec.ts e2e/journeys/smoke.spec.ts e2e/journeys/charts.spec.ts > "$S/tr.log" 2>&1; say "TR exit $?"
rmdir "$LOCK"
(lsof -nP -iTCP:3100 -sTCP:LISTEN >/dev/null && say "WARNING: 3100 still listening") || say "3100 free"
say "done"
