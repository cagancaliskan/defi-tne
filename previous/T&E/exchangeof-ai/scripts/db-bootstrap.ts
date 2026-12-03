#!/usr/bin/env tsx
/* `pnpm tsx scripts/db-bootstrap.ts --tier staging|production [--dry-run]` — make a HOSTED database ready for the app
   (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 13; CONNECT LIST row 1). Run once per database (the
   staging Neon project, the production one, F13), and again whenever it is safe to: every step is idempotent.

   The local databases never need it: docker-compose's init scripts and `pnpm db:migrate` already do steps 1-2 on
   127.0.0.1, and a dev database keeps `app.env` unset (withSession sets it per transaction).

     1. as the ADMIN (DATABASE_ADMIN_URL: Neon's database owner, CREATEROLE; lib/db/migrate.ts adminUrl):
        the extensions and the Turkish collation (db/init/00-extensions.sql), then db/roles.sql and the three login
        roles' passwords from DB_PASSWORD_APP_{LOGIN,AUTH,MIGRATOR} (applyRoles: refused when weak off loopback);
     2. `ALTER DATABASE … SET app.env = '<tier>'`: every connection to this database now starts in its tier, so a
        migration run by the migrator outside withSession knows it — the 1201/1203/1204/1205/1206 guards read it. Where
        the owner is not a superuser the host refuses it (Neon); the database then carries no tier, and the migration
        runner sets the declared one inside each migration's transaction (`--tier` here, APP_TIER in the deploy job);
     3. as the MIGRATOR (DATABASE_MIGRATOR_URL, the direct endpoint): every pending migration (lib/db/migrate.ts);
     4. production only: the mock schema must be gone. On a database bootstrapped before its first migration the guards
        in step 3 dropped it; on one that was migrated BEFORE it was told its tier, the mock schema is still there and
        is dropped here (the migrator owns it), then checked;
     5. a report of what it found — names and counts only, never a URL or a value.

   `--tier` is required and must agree with APP_ENV when APP_ENV is set: the tier of a database is said out loud, not
   inferred. `--dry-run` checks the variables and the passwords and prints the plan without connecting. This is the
   ONE path that drops the mock schema outside a migration (P3-STAGE-A-SPEC "What stage A must NOT do"). */
import 'dotenv/config'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import postgres from 'postgres'

import { adminUrl, applyRoles, isLoopbackUrl, migrate, rolePasswordStatements } from '../lib/db/migrate'
import { databaseUrl } from '../lib/db/urls'
import { TIERS, type Tier } from '../lib/env/app-env'

export type BootstrapReport = {
  tier: Tier
  database: string
  appEnv: string | null
  applied: number
  head: string | null
  mockSchema: 'absent' | 'present' | 'dropped'
}

export type BootstrapOptions = {
  tier: Tier
  /** The migrator's URL for the target database (default: DATABASE_MIGRATOR_URL through lib/db/urls.ts). */
  migratorUrl?: string
  root?: string
  log?: (s: string) => void
}

function conn(url: string) {
  return postgres(url, { max: 1, prepare: false, onnotice: () => {} })
}

/** The database a URL names. */
export function databaseOf(url: string): string {
  return decodeURIComponent(new URL(url).pathname.slice(1))
}

/** Parse `--tier <t>` / `--tier=<t>` and `--dry-run`, and hold the tier to APP_ENV when that is set. Pure. */
export function parseBootstrapArgs(argv: readonly string[], env: Readonly<Record<string, string | undefined>> = process.env): { tier: Tier; dryRun: boolean } {
  let tier: string | undefined
  let dryRun = false
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (a === '--dry-run') dryRun = true
    else if (a === '--tier') tier = argv[++i]
    else if (a.startsWith('--tier=')) tier = a.slice('--tier='.length)
  }
  tier = tier?.trim().toLowerCase()
  if (!tier || !(TIERS as readonly string[]).includes(tier) || tier === 'dev') {
    throw new Error('usage: db-bootstrap --tier staging|production [--dry-run] (a local dev database needs no bootstrap)')
  }
  const declared = (env.APP_ENV ?? '').trim().toLowerCase()
  if (declared && declared !== tier) throw new Error(`db-bootstrap: --tier ${tier} disagrees with APP_ENV=${declared}; say the same tier twice`)
  return { tier: tier as Tier, dryRun }
}

export async function bootstrapDatabase(opts: BootstrapOptions): Promise<BootstrapReport> {
  const log = opts.log ?? ((s: string) => console.log(s))
  const root = opts.root ?? process.cwd()
  const migratorUrl = opts.migratorUrl ?? databaseUrl('migrator')
  const database = databaseOf(migratorUrl)
  if (!/^[A-Za-z0-9_]+$/.test(database)) throw new Error('db-bootstrap: the database name must be letters, digits and underscores')
  const admin = adminUrl(migratorUrl)

  // 1 · extensions, roles, passwords (the passwords are judged before anything runs: applyRoles).
  const su = conn(admin)
  try {
    await su.unsafe(readFileSync(join(root, 'db', 'init', '00-extensions.sql'), 'utf8'))
    log('  bootstrap: extensions and the tr_tr collation present')
  } finally {
    await su.end({ timeout: 5 })
  }
  await applyRoles(join(root, 'db', 'roles.sql'), log, migratorUrl)

  // 2 · the tier, on the database itself (a new session reads it; the running ones keep theirs). A host whose owner is not
  //     a superuser refuses it (PG15+ "permission denied to set parameter", SQLSTATE 42501: Neon, 20 Oct 2026); there
  //     the database carries no tier, and every migration sets the declared one inside its own transaction (lib/db/migrate.ts),
  //     as every app transaction already does (withSession).
  const su2 = conn(admin)
  let onDatabase = true
  try {
    await su2.unsafe(`ALTER DATABASE "${database}" SET app.env = '${opts.tier}'`)
    log(`  bootstrap: ${database} runs as app.env = ${opts.tier}`)
  } catch (err) {
    if ((err as { code?: string }).code !== '42501') throw err
    onDatabase = false
    log(`  bootstrap: the owner may not set app.env on ${database} (not a superuser); each migration and each transaction sets ${opts.tier} itself`)
  } finally {
    await su2.end({ timeout: 5 })
  }

  // 3 · the migrations, as the migrator (a fresh connection: it starts in the tier step 2 set, or is told it).
  const result = await migrate({ migrationsDir: join(root, 'db', 'migrations'), rolesPath: join(root, 'db', 'roles.sql'), migratorUrl, log, tier: opts.tier })

  // 4 · production carries no mock schema.
  const m = conn(migratorUrl)
  let mockSchema: BootstrapReport['mockSchema'] = 'absent'
  let appEnvSetting: string | null = null
  let head: string | null = null
  let applied = 0
  try {
    const [present] = await m<{ present: boolean }[]>`SELECT to_regnamespace('mock') IS NOT NULL AS present`
    if (present?.present) {
      if (opts.tier === 'production') {
        await m.unsafe('DROP SCHEMA mock CASCADE')
        const [after] = await m<{ present: boolean }[]>`SELECT to_regnamespace('mock') IS NOT NULL AS present`
        if (after?.present) throw new Error('db-bootstrap: the mock schema is still present after the drop')
        mockSchema = 'dropped'
        log('  bootstrap: the mock schema was present (migrated before its tier was set) and is dropped')
      } else mockSchema = 'present'
    }
    const [env] = await m<{ v: string | null }[]>`SELECT nullif(current_setting('app.env', true), '') AS v`
    appEnvSetting = env?.v ?? null
    const [h] = await m<{ head: string | null; applied: number }[]>`SELECT max(filename) AS head, count(*)::int AS applied FROM ops.schema_migration`
    head = h?.head ?? null
    applied = h?.applied ?? 0
  } finally {
    await m.end({ timeout: 5 })
  }
  if (onDatabase ? appEnvSetting !== opts.tier : appEnvSetting !== null) {
    throw new Error(`db-bootstrap: a new session on ${database} reads app.env = ${appEnvSetting ?? '(unset)'}, not ${onDatabase ? opts.tier : '(unset)'}`)
  }
  const report: BootstrapReport = { tier: opts.tier, database, appEnv: appEnvSetting, applied, head, mockSchema }
  log(`  bootstrap: done — ${applied} migrations (head ${head ?? 'none'}, ${result.applied.length} applied now), mock schema ${mockSchema}`)
  return report
}

async function main(): Promise<void> {
  const { tier, dryRun } = parseBootstrapArgs(process.argv.slice(2))
  const migratorUrl = databaseUrl('migrator')
  const admin = adminUrl(migratorUrl)
  // The passwords are judged now, whether or not this is a dry run: a weak one stops here, by name.
  rolePasswordStatements(isLoopbackUrl(admin))
  if (dryRun) {
    console.log(`  bootstrap (dry run): ${databaseOf(migratorUrl)} as ${tier} — extensions, roles and passwords, app.env, migrations${tier === 'production' ? ', then no mock schema' : ''}. Nothing was changed.`)
    return
  }
  await bootstrapDatabase({ tier })
}

const isEntrypoint = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]
if (isEntrypoint) {
  main().then(
    () => process.exit(0),
    (err: unknown) => {
      console.error(`\n  db-bootstrap failed: ${err instanceof Error ? err.message : String(err)}\n`)
      process.exit(1)
    },
  )
}
