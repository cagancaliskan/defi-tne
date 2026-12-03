#!/bin/zsh
# Slot 5 (after W1a): the journeys W1a touched, EN — auth/settings/account/authority/personal/compliance/admin/market + smoke (P17/P10 rows).
set -o pipefail
cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai" || exit 1
S="/Users/cagancaliskan/Desktop/T&E/work/round4/slot5"
LOCK="/Users/cagancaliskan/Desktop/T&E/work/round4/e2e-slot.lock"
: > "$S/summary.txt"
say() { echo "$(date +%H:%M:%S) $*" | tee -a "$S/summary.txt" }
mkdir "$LOCK" 2>/dev/null || { say "slot busy"; exit 1; }
export NODE_OPTIONS=--max-old-space-size=3072
npx tsc --noEmit -p . > "$S/tsc.log" 2>&1; rc=$?; say "tsc exit $rc"; [ $rc -ne 0 ] && { rmdir "$LOCK"; exit 1; }
export NODE_OPTIONS=--max-old-space-size=4096
SPECS=(e2e/journeys/auth.spec.ts e2e/journeys/settings.spec.ts e2e/journeys/account-security.spec.ts e2e/journeys/authority.spec.ts e2e/journeys/personal.spec.ts e2e/journeys/compliance.spec.ts e2e/journeys/admin.spec.ts e2e/journeys/market-happy.spec.ts e2e/journeys/workspace.spec.ts e2e/journeys/rfq.spec.ts e2e/journeys/buyer-confirm.spec.ts e2e/journeys/try-book.spec.ts e2e/journeys/halt.spec.ts e2e/journeys/market-seller.spec.ts e2e/journeys/smoke.spec.ts e2e/journeys/home.spec.ts)
EXIST=(); for f in "${SPECS[@]}"; do [ -f "$f" ] && EXIST+=("$f") || say "missing spec: $f"; done
say "EN specs: ${EXIST[*]}"
npx playwright test --project=en "${EXIST[@]}" > "$S/en.log" 2>&1; say "EN exit $?"
rmdir "$LOCK"
(lsof -nP -iTCP:3100 -sTCP:LISTEN >/dev/null && say "WARNING: 3100 still listening") || say "3100 free"
say "done"
