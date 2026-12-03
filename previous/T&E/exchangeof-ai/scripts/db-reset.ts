#!/usr/bin/env tsx
/* `pnpm tsx scripts/db-reset.ts` — bring the database back to a freshly-seeded state
   WITHOUT dropping the volume.

   `pnpm db:reset` in package.json runs `db:down && db:up && db:migrate && db:seed`, which
   destroys the compose volume. That is right on a developer's own machine and wrong while
   the founder's preview and ten build packages share one container, so this script does
   the same job the safe way: truncate every table in the nine schemas (plus any a later
   package added), re-apply migrations, re-seed. The rule seeds from 0014 come back because
   the migration re-runs; the scenario comes back because the seed is idempotent. The three
   steps live in scripts/lib/reset.ts, which the hosted reset (scripts/reset-hosted.ts) shares.

   It refuses outright unless CONFIRM_DB_RESET=1 is set, because a truncate is a truncate.

   THIS MACHINE ONLY (FREE-STACK P7, 19 Oct 2026). It refuses a migrator URL that does not name a
   loopback host: a hosted database is reset by scripts/reset-hosted.ts, which checks an
   allow-list and exports strangers' contact and waitlist rows before it truncates. And the
   seed's own refusals (db/seed/index.ts assertSeedAllowed, assertSeedTarget) are asked before
   the truncate, so a seed that would refuse never leaves an emptied database behind.

   `--e2e` aims it at the end-to-end run's own database (E2E_DATABASE_URL and its migrator /
   superuser / auth variants, default `exchangeof_ai_e2e`; scripts/lib/e2e-database.ts) and
   refuses any database whose name does not end in `_e2e`. e2e/fixtures/db.ts passes it. */
import 'dotenv/config'
import './lib/e2e-flag' // `--e2e`: reset exchangeof_ai_e2e (E2E_DATABASE_URL …), not the preview database
import { join } from 'node:path'
import postgres from 'postgres'
import { assertSeedAllowed, assertSeedTarget, parseSeedArgs } from '../db/seed/index'
import { seedOnLoopback } from '../db/seed/passwords'
import { migrateAndSeed, RESET_SCHEMAS, truncateForReset } from './lib/reset'

async function main() {
  if (process.env.CONFIRM_DB_RESET !== '1') {
    console.error(
      '\n  db-reset: refused.\n' +
        '  This truncates every table in the shared development database.\n' +
        '  Re-run with CONFIRM_DB_RESET=1 if that is what you want.\n',
    )
    process.exit(1)
  }
  const url = process.env.DATABASE_MIGRATOR_URL
  if (!url) throw new Error('db-reset: DATABASE_MIGRATOR_URL is not set.')
  if (!seedOnLoopback(process.env)) {
    throw new Error('db-reset: refused — DATABASE_MIGRATOR_URL does not name this machine. A hosted database is reset by scripts/reset-hosted.ts (go-live step 15).')
  }
  // `pnpm db:reset --scenario=walkthrough [--only …]` — the same flags as `pnpm db:seed`, read before anything is touched.
  const args = parseSeedArgs(process.argv.slice(2))
  if (args.scenario) process.env.SEED_SCENARIO = args.scenario
  assertSeedAllowed()
  assertSeedTarget()

  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} })
  try {
    await truncateForReset(sql, { migrationsDir: join(process.cwd(), 'db', 'migrations') })
  } finally {
    await sql.end({ timeout: 5 })
  }

  await migrateAndSeed({ root: process.cwd(), only: args.only })
  console.log(`  db-reset: done (schemas ${RESET_SCHEMAS.join(', ')})`)
}

main().catch((err: unknown) => {
  console.error(`\n  db-reset failed: ${err instanceof Error ? err.message : String(err)}\n`)
  process.exit(1)
})
