#!/bin/zsh
# Slot 8 (after the Part 2 FIX lane AND Part 3 L1): the FULL EN journey set strict (BUDGETS_REPORT unset) incl. a11y,
# then TR budgets/smoke/charts/passkey. L1 touched adapters, env tiers, the i18n fallback and personal texts, so everything runs.
set -o pipefail
cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai" || exit 1
S="/Users/cagancaliskan/Desktop/T&E/work/round4/slot8"
LOCK="/Users/cagancaliskan/Desktop/T&E/work/round4/e2e-slot.lock"
: > "$S/summary.txt"
say() { echo "$(date +%H:%M:%S) $*" | tee -a "$S/summary.txt" }
mkdir "$LOCK" 2>/dev/null || { say "slot busy"; exit 1; }
export NODE_OPTIONS=--max-old-space-size=3072
npx tsc --noEmit -p . > "$S/tsc.log" 2>&1; rc=$?; say "tsc exit $rc"; [ $rc -ne 0 ] && { rmdir "$LOCK"; exit 1; }
export NODE_OPTIONS=--max-old-space-size=4096
env -u BUDGETS_REPORT npx playwright test --project=en --project=a11y > "$S/en.log" 2>&1; say "EN+a11y exit $?"
env -u BUDGETS_REPORT npx playwright test --project=tr e2e/journeys/budgets.spec.ts e2e/journeys/smoke.spec.ts e2e/journeys/charts.spec.ts e2e/journeys/passkey.spec.ts e2e/journeys/personal.spec.ts > "$S/tr.log" 2>&1; say "TR exit $?"
rmdir "$LOCK"
(lsof -nP -iTCP:3100 -sTCP:LISTEN >/dev/null && say "WARNING: 3100 still listening") || say "3100 free"
say "done"
