/* THE RESET'S THREE STEPS, shared by `pnpm db:reset` (scripts/db-reset.ts, this machine and the e2e database) and the
   hosted reset (scripts/reset-hosted.ts, FREE-STACK P7). Moved here unchanged from scripts/db-reset.ts:

     1. truncate every table the seed rebuilds — every table in every schema but `public`, except the migration ledger
        and the tables a migration's own INSERT fills (reference data) — and take 0014 and every later migration that
        builds on its objects (`-- reapply-after: 0014`) out of the ledger, so step 2 re-runs them;
     2. migrate (lib/db/migrate.ts: the roles, then every pending file in filename order — 0014 and the reapply files);
     3. seed the scenario (db/seed/index.ts runSeed; idempotent, so the scenario comes back whole).

   Nothing here drops a database or a schema. Step 1 takes the connection it is given, so the hosted reset can run it
   inside the transaction that exported strangers' rows first. */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type postgres from 'postgres'

import { runSeed } from '../../db/seed/index'
import { migrate } from '../../lib/db/migrate'

type Sql = ReturnType<typeof postgres>

export const RESET_SCHEMAS = ['auth', 'core', 'register', 'desk', 'market', 'index', 'compliance', 'ledger', 'ops'] as const

/** Tables whose rows are written by a migration's own INSERT (static reference data) — never truncated. */
export const MIGRATION_SEEDED = ['market.listing_transition', 'market.slice_transition', 'mock.sanctions_list'] as const

/** Migrations after 0014 that build on its objects, by their `-- reapply-after: 0014` line. */
export function reapplyAfter0014(dir: string): string[] {
  return readdirSync(dir)
    .filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f) && f > '0014')
    .filter((f) => /^-- reapply-after: 0014\b/m.test(readFileSync(join(dir, f), 'utf8')))
    .sort()
}

/** Step 1 on `sql` (a connection, or a transaction cast to one). Returns how many tables were truncated. */
export async function truncateForReset(sql: Sql, opts: { migrationsDir: string; log?: (s: string) => void }): Promise<{ tables: number; reapply: string[] }> {
  const log = opts.log ?? ((s: string) => console.log(s))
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
       AND format('%I.%I', n.nspname, c.relname) <> ALL(${[...MIGRATION_SEEDED]}::text[])
  `
  if (rows.length) {
    await sql.unsafe(`TRUNCATE ${rows.map((r) => r.q).join(', ')} RESTART IDENTITY CASCADE`)
    log(`  db-reset: truncated ${rows.length} tables`)
  }
  // The rule seeds (0014) live in a migration, so re-applying it brings them back.
  await sql`DELETE FROM ops.schema_migration WHERE filename LIKE '0014%'`
  // …but 0014 re-creates its matviews with DROP … CASCADE and re-declares
  // ops.refresh_all(), which silently undid 0042 on every reset (the workspace's activity
  // view vanished and the refresh stopped stamping — 22 Sep 2026). A later migration that
  // builds on 0014's objects says so with a `-- reapply-after: 0014` line and is re-run
  // with it; `migrate()` applies pending files in filename order, so it lands after 0014.
  const reapply = reapplyAfter0014(opts.migrationsDir)
  if (reapply.length) {
    await sql`DELETE FROM ops.schema_migration WHERE filename = ANY(${reapply}::text[])`
    log(`  db-reset: re-applying after 0014: ${reapply.join(', ')}`)
  }
  return { tables: rows.length, reapply }
}

/** Steps 2 and 3: migrate DATABASE_MIGRATOR_URL's database, then seed `scenario` (or SEED_SCENARIO when none is given). */
export async function migrateAndSeed(opts: { root: string; scenario?: string; only?: readonly string[] }): Promise<void> {
  await migrate({ migrationsDir: join(opts.root, 'db', 'migrations'), rolesPath: join(opts.root, 'db', 'roles.sql') })
  if (opts.scenario) process.env.SEED_SCENARIO = opts.scenario
  await runSeed({ only: opts.only })
}
