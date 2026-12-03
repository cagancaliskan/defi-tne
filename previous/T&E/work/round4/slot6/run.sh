#!/bin/zsh
# Slot 6 (after W1b): the EN journeys (all customer/staff ones) + budgets in REPORT mode (for L-GATE's rows).
set -o pipefail
cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai" || exit 1
S="/Users/cagancaliskan/Desktop/T&E/work/round4/slot6"
LOCK="/Users/cagancaliskan/Desktop/T&E/work/round4/e2e-slot.lock"
: > "$S/summary.txt"
say() { echo "$(date +%H:%M:%S) $*" | tee -a "$S/summary.txt" }
mkdir "$LOCK" 2>/dev/null || { say "slot busy"; exit 1; }
export NODE_OPTIONS=--max-old-space-size=3072
npx tsc --noEmit -p . > "$S/tsc.log" 2>&1; rc=$?; say "tsc exit $rc"; [ $rc -ne 0 ] && { rmdir "$LOCK"; exit 1; }
export NODE_OPTIONS=--max-old-space-size=4096
SPECS=(e2e/journeys/personal.spec.ts e2e/journeys/index.spec.ts e2e/journeys/full-lifecycle.spec.ts e2e/journeys/landing.spec.ts e2e/journeys/register.spec.ts e2e/journeys/provider.spec.ts e2e/journeys/desk.spec.ts e2e/journeys/desk-enquiries.spec.ts e2e/journeys/market-happy.spec.ts e2e/journeys/market-seller.spec.ts e2e/journeys/rfq.spec.ts e2e/journeys/buyer-confirm.spec.ts e2e/journeys/try-book.spec.ts e2e/journeys/compliance.spec.ts e2e/journeys/halt.spec.ts e2e/journeys/admin.spec.ts e2e/journeys/auth.spec.ts e2e/journeys/settings.spec.ts e2e/journeys/account-security.spec.ts e2e/journeys/authority.spec.ts e2e/journeys/home.spec.ts e2e/journeys/charts.spec.ts e2e/journeys/spend.spec.ts e2e/journeys/reports.spec.ts e2e/journeys/commitment-form.spec.ts e2e/journeys/terms-check.spec.ts e2e/journeys/wants.spec.ts e2e/journeys/front-door.spec.ts e2e/journeys/solo.spec.ts e2e/journeys/workspace.spec.ts e2e/journeys/activity.spec.ts e2e/journeys/provenance.spec.ts e2e/journeys/redirects.spec.ts e2e/journeys/staff-header.spec.ts e2e/journeys/viewport.spec.ts e2e/journeys/bootstrap.spec.ts e2e/journeys/smoke.spec.ts)
EXIST=(); for f in "${SPECS[@]}"; do [ -f "$f" ] && EXIST+=("$f") || say "missing spec: $f"; done
say "EN specs: ${#EXIST[@]}"
npx playwright test --project=en "${EXIST[@]}" > "$S/en.log" 2>&1; say "EN journeys exit $?"
BUDGETS_REPORT=1 npx playwright test --project=en e2e/journeys/budgets.spec.ts > "$S/budgets-report.log" 2>&1; say "budgets report exit $?"
rmdir "$LOCK"
(lsof -nP -iTCP:3100 -sTCP:LISTEN >/dev/null && say "WARNING: 3100 still listening") || say "3100 free"
say "done"
