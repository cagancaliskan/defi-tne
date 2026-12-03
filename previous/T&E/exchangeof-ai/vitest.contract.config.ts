/* Vendor contract tests: `pnpm test:contract` (Round 4 · Part 3 · Stage A, lane L1; plan "Tests"). Each vendor's tests
   live in tests/contract/<vendor>/ and replay scrubbed sandbox recordings through adapters/shared/http.ts
   (tests/contract/_harness, tests/contract/README.md). No database, no network: a replayed run never connects, and
   `CONTRACT_LIVE=1` (nightly, staging keys) is the only way a run reaches a sandbox. */
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  resolve: { alias: [{ find: /^@\/(.*)$/, replacement: `${root}$1` }, { find: /^cn$/, replacement: `${root}lib/cn.ts` }] },
  test: {
    include: ['tests/contract/**/*.test.ts'],
    environment: 'node',
    env: { MOCK_CLOCK: '1', CLOCK_EPOCH: process.env.CLOCK_EPOCH ?? '2026-09-14T09:00:00Z' },
    testTimeout: 30_000,
  },
})
