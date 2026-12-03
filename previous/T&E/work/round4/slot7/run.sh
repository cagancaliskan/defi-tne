#!/bin/zsh
# Slot 7 (after L-GATE): STRICT budgets EN + TR (BUDGETS_REPORT unset), a11y, the new journeys (passkey, recovery, csv),
# plus EXTRA="..." spec files; EN first, then TR budgets/smoke/charts.
set -o pipefail
cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai" || exit 1
S="/Users/cagancaliskan/Desktop/T&E/work/round4/slot7"
LOCK="/Users/cagancaliskan/Desktop/T&E/work/round4/e2e-slot.lock"
: > "$S/summary.txt"
say() { echo "$(date +%H:%M:%S) $*" | tee -a "$S/summary.txt" }
mkdir "$LOCK" 2>/dev/null || { say "slot busy"; exit 1; }
export NODE_OPTIONS=--max-old-space-size=3072
npx tsc --noEmit -p . > "$S/tsc.log" 2>&1; rc=$?; say "tsc exit $rc"; [ $rc -ne 0 ] && { rmdir "$LOCK"; exit 1; }
export NODE_OPTIONS=--max-old-space-size=4096
SPECS=(e2e/journeys/budgets.spec.ts e2e/journeys/a11y.spec.ts e2e/journeys/passkey.spec.ts e2e/journeys/recovery.spec.ts e2e/journeys/register.spec.ts e2e/journeys/auth.spec.ts e2e/journeys/account-security.spec.ts e2e/journeys/settings.spec.ts e2e/journeys/landing.spec.ts e2e/journeys/compliance.spec.ts e2e/journeys/halt.spec.ts e2e/journeys/provider.spec.ts e2e/journeys/index.spec.ts e2e/journeys/desk.spec.ts e2e/journeys/smoke.spec.ts)
for f in ${(s: :)EXTRA}; do SPECS+=("$f"); done
EXIST=(); for f in "${SPECS[@]}"; do [ -f "$f" ] && EXIST+=("$f") || say "missing spec: $f"; done
say "EN specs: ${EXIST[*]}"
env -u BUDGETS_REPORT npx playwright test --project=en "${EXIST[@]}" > "$S/en.log" 2>&1; say "EN exit $?"
env -u BUDGETS_REPORT npx playwright test --project=tr e2e/journeys/budgets.spec.ts e2e/journeys/smoke.spec.ts e2e/journeys/charts.spec.ts e2e/journeys/passkey.spec.ts > "$S/tr.log" 2>&1; say "TR exit $?"
rmdir "$LOCK"
(lsof -nP -iTCP:3100 -sTCP:LISTEN >/dev/null && say "WARNING: 3100 still listening") || say "3100 free"
say "done"
