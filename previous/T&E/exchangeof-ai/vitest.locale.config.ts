/* The one database test that does not use the migrated template: tests/db/numeric-locale.test.ts
   talks to its own Debian tr_TR.UTF-8 Postgres (docker compose profile `tr-locale`, port 5434;
   debt register #15). No globalSetup — nothing here may build, drop or clone `exchangeof_ai_tpl`,
   so it can run beside the development database without touching it. The CI job `db-tr-locale`
   runs `pnpm exec vitest run --config vitest.locale.config.ts`. Locally, prefer
   `pnpm test:db`, which includes the file and skips it when the profile is down. */
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  resolve: { alias: [{ find: /^@\/(.*)$/, replacement: `${root}$1` }, { find: /^cn$/, replacement: `${root}lib/cn.ts` }] },
  test: {
    include: ['tests/db/numeric-locale.test.ts'],
    environment: 'node',
    reporters: ['verbose'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
})
