#!/usr/bin/env tsx
/* `pnpm tsx scripts/db-reset.ts` — bring the database back to a freshly-seeded state
   WITHOUT dropping the volume.

   `pnpm db:reset` in package.json runs `db:down && db:up && db:migrate && db:seed`, which
   destroys the compose volume. That is right on a developer's own machine and wrong while
   the founder's preview and ten build packages share one container, so this script does
   the same job the safe way: truncate every table in the nine schemas (plus any a later
   package added), re-apply migrations, re-seed. The rule seeds from 0014 come back because
   the migration re-runs; the scenario comes back because the seed is idempotent.

   It refuses outright unless CONFIRM_DB_RESET=1 is set, because a truncate is a truncate.

   `--e2e` aims it at the end-to-end run's own database (E2E_DATABASE_URL and its migrator /
   superuser / auth variants, default `exchangeof_ai_e2e`; scripts/lib/e2e-database.ts) and
   refuses any database whose name does not end in `_e2e`. e2e/fixtures/db.ts passes it. */
import 'dotenv/config'
import './lib/e2e-flag' // `--e2e`: reset exchangeof_ai_e2e (E2E_DATABASE_URL …), not the preview database
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import postgres from 'postgres'
import { parseSeedArgs, runSeed } from '../db/seed/index'
import { migrate } from '../lib/db/migrate'

const SCHEMAS = ['auth', 'core', 'register', 'desk', 'market', 'index', 'compliance', 'ledger', 'ops']

/** Tables whose rows are written by a migration's own INSERT (static reference data) — never truncated. */
const MIGRATION_SEEDED = ['market.listing_transition', 'market.slice_transition', 'mock.sanctions_list']

/** Migrations after 0014 that build on its objects, by their `-- reapply-after: 0014` line. */
function reapplyAfter0014(dir: string): string[] {
  return readdirSync(dir)
    .filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f) && f > '0014')
    .filter((f) => /^-- reapply-after: 0014\b/m.test(readFileSync(join(dir, f), 'utf8')))
    .sort()
}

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

  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} })
  try {
    const rows = await sql<{ q: string }[]>`
      SELECT format('%I.%I', n.nspname, c.relname) AS q
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind = 'r'
         AND n.nspname NOT IN ('pg_catalog', 'information_schema')
         AND n.nspname <> 'public'
         AND c.relname <> 'schema_migration'
         -- Rows a migration INSERTs (not a seed) are reference data: truncating them and
         -- re-running only 0014 left the transition matrices (0007) and the sanctions
         -- fixture lists (1201) empty, so every lifecycle move on a reset database was
         -- refused 'transition_not_in_matrix' (P6, 15 Sep).
         AND format('%I.%I', n.nspname, c.relname) <> ALL(${MIGRATION_SEEDED}::text[])
    `
    if (rows.length) {
      await sql.unsafe(`TRUNCATE ${rows.map((r) => r.q).join(', ')} RESTART IDENTITY CASCADE`)
      console.log(`  db-reset: truncated ${rows.length} tables`)
    }
    // The rule seeds (0014) live in a migration, so re-applying it brings them back.
    await sql`DELETE FROM ops.schema_migration WHERE filename LIKE '0014%'`
    // …but 0014 re-creates its matviews with DROP … CASCADE and re-declares
    // ops.refresh_all(), which silently undid 0042 on every reset (the workspace's activity
    // view vanished and the refresh stopped stamping — 22 Sep 2026). A later migration that
    // builds on 0014's objects says so with a `-- reapply-after: 0014` line and is re-run
    // with it; `migrate()` applies pending files in filename order, so it lands after 0014.
    const reapply = reapplyAfter0014(join(process.cwd(), 'db', 'migrations'))
    if (reapply.length) {
      await sql`DELETE FROM ops.schema_migration WHERE filename = ANY(${reapply}::text[])`
      console.log(`  db-reset: re-applying after 0014: ${reapply.join(', ')}`)
    }
  } finally {
    await sql.end({ timeout: 5 })
  }

  await migrate({ migrationsDir: join(process.cwd(), 'db', 'migrations'), rolesPath: join(process.cwd(), 'db', 'roles.sql') })
  // `pnpm db:reset --scenario=walkthrough [--only …]` — the same flags as `pnpm db:seed`
  const args = parseSeedArgs(process.argv.slice(2))
  if (args.scenario) process.env.SEED_SCENARIO = args.scenario
  await runSeed({ only: args.only })
  console.log(`  db-reset: done (schemas ${SCHEMAS.join(', ')})`)
}

main().catch((err: unknown) => {
  console.error(`\n  db-reset failed: ${err instanceof Error ? err.message : String(err)}\n`)
  process.exit(1)
})
