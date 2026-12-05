#!/usr/bin/env bash
# Runs Slither over every production contract of contracts/contracts, one entry file at a time, with the
# compiler settings of hardhat.config.ts (solc 0.8.28, optimizer 200 runs, evm cancun). Triage of the
# results: docs/STATIC-ANALYSIS.md.
#
# Needs: pip install slither-analyzer solc-select && solc-select install 0.8.28 && solc-select use 0.8.28
# Run from the repo root after `pnpm install`:  bash contracts/scripts/slither.sh [out-dir]
set -uo pipefail

cd "$(dirname "$0")/.."
root="$(cd .. && pwd)"
out="${1:-$root/.tne/slither}"
mkdir -p "$out"

files=$(find contracts -name '*.sol' -not -path '*/interfaces/*' -not -path '*/mocks/*' -not -name 'MockTeleporter*' | sort)
for f in $files; do
  name="$(basename "$f" .sol)"
  rm -f "$out/$name.json"
  slither "$f" \
    --solc-remaps "@openzeppelin/=node_modules/@openzeppelin/" \
    --solc-args "--optimize --optimize-runs 200 --evm-version cancun --allow-paths $root" \
    --exclude-dependencies \
    --json "$out/$name.json" >"$out/$name.txt" 2>&1
  summary=$(grep -o '[0-9]* contracts with [0-9]* detectors), [0-9]* result(s)' "$out/$name.txt" || echo 'FAILED: see the .txt file')
  echo "$name: $summary"
done
echo "Reports: $out"
