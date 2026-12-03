/* Database tests against a real Postgres (`pnpm db:up` first). One Postgres for the run,
   template-cloned per file by P1's global setup; single fork so the clone/drop sequence is
   serial and `SET LOCAL ROLE` assertions cannot interleave. `pnpm test:db`. */
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  // `cn` is the class merger with the type roles registered (lib/cn.ts); tsconfig.json aliases it the same way.
  resolve: { alias: [{ find: /^@\/(.*)$/, replacement: `${root}$1` }, { find: /^cn$/, replacement: `${root}lib/cn.ts` }] },
  test: {
    include: ['tests/db/**/*.test.ts'],
    environment: 'node',
    // The demo clock is a test pin (round 3: the app runs on the real date unless MOCK_CLOCK=1).
    env: { MOCK_CLOCK: '1', CLOCK_EPOCH: process.env.CLOCK_EPOCH ?? '2026-09-14T09:00:00Z' },
    globalSetup: ['./tests/helpers/global-setup.ts'],
    pool: 'forks',
    // vitest ≥3 spelling of `poolOptions.forks.singleFork: true`
    fileParallelism: false,
    maxWorkers: 1,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
})
