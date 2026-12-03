/* Unit + action tests: pure TypeScript, no database. `pnpm test`. */
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  // `cn` is the class merger with the type roles registered (lib/cn.ts); tsconfig.json aliases it the same way.
  resolve: { alias: [{ find: /^@\/(.*)$/, replacement: `${root}$1` }, { find: /^cn$/, replacement: `${root}lib/cn.ts` }] },
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/actions/**/*.test.ts', 'tests/perimeter/**/*.test.ts'],
    environment: 'node',
    // The demo clock is a test pin (round 3: the app runs on the real date unless MOCK_CLOCK=1).
    env: { MOCK_CLOCK: '1', CLOCK_EPOCH: process.env.CLOCK_EPOCH ?? '2026-09-14T09:00:00Z' },
    // The golden test runs under node:test via tsx so it can be re-run under LC_ALL.
    exclude: ['tests/golden/**', 'tests/db/**', 'node_modules/**'],
    coverage: { provider: 'v8', include: ['domain/**', 'lib/**'], exclude: ['lib/db/schema/**'] },
  },
})
