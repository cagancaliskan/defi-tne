#!/bin/zsh
# Slot 4: the one patched journey (auth payout hold, EN) then the Part 1 after-sweep (wave0.sh → sweep-out/r4-after).
set -o pipefail
cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai" || exit 1
S="/Users/cagancaliskan/Desktop/T&E/work/round4/slot4"
LOCK="/Users/cagancaliskan/Desktop/T&E/work/round4/e2e-slot.lock"
: > "$S/summary.txt"
say() { echo "$(date +%H:%M:%S) $*" | tee -a "$S/summary.txt" }
mkdir "$LOCK" 2>/dev/null || { say "slot busy"; exit 1; }
export NODE_OPTIONS=--max-old-space-size=4096
npx playwright test --project=en e2e/journeys/auth.spec.ts -g "24-hour hold" > "$S/auth.log" 2>&1; say "auth rerun exit $?"
rmdir "$LOCK"
(lsof -nP -iTCP:3100 -sTCP:LISTEN >/dev/null && say "WARNING: 3100 still listening after playwright") || say "3100 free"
mkdir "$LOCK" 2>/dev/null || { say "slot busy before sweep"; exit 1; }
"/Users/cagancaliskan/Desktop/T&E/work/round4/wave0.sh" sweep-out/r4-after > "$S/sweep-wrapper.log" 2>&1; say "sweep exit $?"
rmdir "$LOCK"
ls "sweep-out/r4-after" 2>/dev/null | wc -l | xargs -I{} echo "$(date +%H:%M:%S) after-sweep areas: {}" | tee -a "$S/summary.txt"
(lsof -nP -iTCP:3100 -sTCP:LISTEN >/dev/null && say "WARNING: 3100 still listening") || say "3100 free"
say "done"
