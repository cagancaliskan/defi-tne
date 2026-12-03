#!/bin/zsh
# Rebuild the founder's demo database clean on the real date: drop → create+migrate → seed walkthrough → repark.
set -e
cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai"
W="/Users/cagancaliskan/Desktop/T&E/work/demo"
grep -q "^MOCK_CLOCK=0" .env || { echo ".env is not on the real date"; exit 1 }
export NODE_OPTIONS=--max-old-space-size=3072
npx tsx $W/demo-drop.ts
npx tsx $W/demo-db-create.ts 2>&1 | tail -3
MOCK_CLOCK=0 SEED_SCENARIO=walkthrough npx tsx scripts/seed.ts --scenario=walkthrough 2>&1 | tail -4
pnpm walkthrough --repark 2>&1 | tail -4
echo "demo rebuild done"
