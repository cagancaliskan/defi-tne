#!/bin/zsh
set -o pipefail
cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai" || exit 1
S="/Users/cagancaliskan/Desktop/T&E/work/round4/slot9"
LOCK="/Users/cagancaliskan/Desktop/T&E/work/round4/e2e-slot.lock"
: > "$S/summary.txt"
say() { echo "$(date +%H:%M:%S) $*" | tee -a "$S/summary.txt" }
mkdir "$LOCK" 2>/dev/null || { say "slot busy"; exit 1; }
export NODE_OPTIONS=--max-old-space-size=4096
env -u BUDGETS_REPORT BUDGETS_ONLY=S38 npx playwright test --project=en --project=tr e2e/journeys/budgets.spec.ts > "$S/budgets.log" 2>&1; say "budgets S38 EN+TR exit $?"
env -u BUDGETS_REPORT npx playwright test --project=en e2e/journeys/index.spec.ts > "$S/index.log" 2>&1; say "index.spec EN exit $?"
env -u BUDGETS_REPORT npx playwright test --project=en --project=tr e2e/journeys/smoke.spec.ts -g "sheet:propose" > "$S/smoke.log" 2>&1; say "smoke propose EN+TR exit $?"
rmdir "$LOCK"
(lsof -nP -iTCP:3100 -sTCP:LISTEN >/dev/null && say "WARNING: 3100 still listening") || say "3100 free"
say "done"
