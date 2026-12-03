#!/bin/zsh
# ONE `pnpm test:db` AT A TIME on this machine. vitest.db.config.ts's globalSetup DROPS and rebuilds the
# template exchangeof_ai_tpl and drops "abandoned" clones, so two runs at once destroy each other.
# usage: dbtest.sh <vitest file or pattern> [...]   (waits for the lock up to 40 min; a dead holder's lock is cleared)
LOCK="/Users/cagancaliskan/Desktop/T&E/work/round4/db-test.lock"
E2E="/Users/cagancaliskan/Desktop/T&E/work/round4/e2e-slot.lock"
cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai" || exit 1
waited=0
while true; do
  if [ -d "$E2E" ]; then :
  elif mkdir "$LOCK" 2>/dev/null; then break
  elif [ -f "$LOCK/pid" ] && ! kill -0 "$(cat "$LOCK/pid")" 2>/dev/null; then rm -rf "$LOCK"; continue
  fi
  if [ $waited -ge 2400 ]; then echo "dbtest: still locked after 40 min (db lock pid $(cat "$LOCK/pid" 2>/dev/null); e2e slot $([ -d "$E2E" ] && echo held || echo free)) — giving up"; exit 2; fi
  python3 -c 'import time; time.sleep(20)'; waited=$((waited+20))
done
echo $$ > "$LOCK/pid"
trap 'rm -rf "$LOCK"' EXIT INT TERM
export NODE_OPTIONS=--max-old-space-size=3072
echo "dbtest: lock taken after ${waited}s → vitest db: $*"
npx vitest run --config vitest.db.config.ts "$@"
