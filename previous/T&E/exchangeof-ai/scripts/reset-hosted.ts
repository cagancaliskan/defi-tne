#!/usr/bin/env tsx
/* `pnpm exec tsx scripts/reset-hosted.ts --export <folder> [--host <host>] [--db <name>]` — the reset before each
   investor meeting, on the hosted database (FREE-STACK P7; the founder, 19 Oct 2026: "a full reset before each
   meeting; one site (strangers' contact and waitlist rows exported before each reset)"; go-live step 15).

   WHAT IT REFUSES, before it opens a connection (planHostedReset, pure):
     · without CONFIRM_DB_RESET=1, exactly;
     · with MOCK_CLOCK=1: the demo clock's pin would stay in a database the staging app does not check;
     · with APP_ENV set to a hosted tier: in this shell the seed runs as the development tier (go-live step 10 unsets
       it; the database still says `staging` for itself), or the seeded report link would open nothing;
     · unless the database it would reset is the one it was told about: the host and the database name of
       DATABASE_MIGRATOR_URL must equal the allow-list, given by `--host` and `--db` or by RESET_ALLOWED_HOST and
       RESET_ALLOWED_DB (both, and the same if both are given). Exact: no wildcard, no list. The host is the DIRECT
       endpoint; a Neon pooled host (`-pooler`) counts as its direct one, so DATABASE_URL may keep its pooled host.
       Every other database URL this run can reach — DATABASE_URL, DATABASE_AUTH_URL, DATABASE_ADMIN_URL,
       DATABASE_SUPERUSER_URL, or one derived from PGHOST — must name the same host and database, so a local `.env`
       that leaked into the shell cannot aim a step of the run at another database;
     · without `--export <folder>` outside the repository (scripts/lib/outside-repo.ts);
     · when the seed would refuse afterwards (db/seed/index.ts assertSeedAllowed, assertSeedTarget: SEED_PASSWORD and
       SEED_STAFF_PASSWORD from the shell, at least sixteen characters, not the local default, different) — asked
       first, so a refused seed never leaves an emptied database.
   and, still before any write, the admin connection and the three role passwords migrate() will need (applyRoles).

   WHAT IT DOES, as the role DATABASE_MIGRATOR_URL logs in as (app_migrator, which owns the tables: core.lead FORCES
   row-level security, migration 0914, and app_migrator reads it through its own `migrator_all` policy, as it reads
   core.waitlist_entry — no policy is changed and no definer function is needed):
     1. in ONE transaction: lock core.lead and core.waitlist_entry against writes, read every row of both (every
        column, as JSON), write them as JSON lines to a new file in the export folder (readable by its owner only, never
        overwriting one), read the file back, then truncate (scripts/lib/reset.ts, the path `pnpm db:reset` takes). A
        failure anywhere rolls the truncate back, and a message sent from /contact meanwhile waits for the lock rather
        than falling between the export and the truncate;
     2. migrate, then seed the `walkthrough` scenario (scripts/lib/reset.ts: lib/db/migrate.ts, db/seed/index.ts);
     3. check that no clock pin is left (ops.clock_override is empty), and print the commands for the two books
        (scripts/credentials-book.ts: --out for the investors, --staff-out for you).
   It never drops a database or a schema (work/demo/demo-drop.ts would; this is not that). It prints names and counts,
   never a URL, a host or a value. If it stops half-way after step 1, run it again to the end: the export of the second
   run is of an emptied table, and the first file is the one to keep. */
import 'dotenv/config'
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import postgres from 'postgres'

import { assertSeedAllowed, assertSeedTarget } from '../db/seed/index'
import { clock } from '../lib/clock'
import { adminUrl, isLoopbackUrl, rolePasswordStatements } from '../lib/db/migrate'
import { neonEndpoint, normaliseDatabaseUrl, resolveDatabaseUrl, type DbConnection } from '../lib/db/urls'
import { outsideRepository, REPOSITORY_ROOT, type OutsideOptions } from './lib/outside-repo'
import { migrateAndSeed, truncateForReset } from './lib/reset'

type Env = Readonly<Record<string, string | undefined>>

/** The scenario a hosted reset seeds: the investor walk, always. */
export const HOSTED_RESET_SCENARIO = 'walkthrough'

/** The two tables of strangers' rows, exported before the truncate (the founder's line: contact and waitlist). */
export const EXPORTED_TABLES = [
  { table: 'core.lead', order: 'created_at, id' },
  { table: 'core.waitlist_entry', order: 'requested_at, id' },
] as const

export type HostedResetRefusal =
  | 'usage'
  | 'not_confirmed'
  | 'mock_clock'
  | 'app_env'
  | 'no_allow_list'
  | 'allow_list_not_exact'
  | 'allow_list_disagrees'
  | 'no_migrator_url'
  | 'host_not_allowed'
  | 'database_not_allowed'
  | 'no_export'

export class HostedResetRefusedError extends Error {
  readonly code = 'hosted_reset_refused'
  constructor(
    readonly reason: HostedResetRefusal,
    detail: string,
  ) {
    super(`reset-hosted: refused — ${detail}`)
    this.name = 'HostedResetRefusedError'
  }
}

const USAGE = 'usage: reset-hosted --export <folder outside the repository> [--host <direct host>] [--db <database>] (or RESET_ALLOWED_HOST and RESET_ALLOWED_DB)'

export type ResetArgs = { export?: string; host?: string; db?: string }

/** `--export`, `--host`, `--db`, each as `--flag value` or `--flag=value`. Anything else is refused. Pure. */
export function parseResetArgs(argv: readonly string[]): ResetArgs {
  const out: ResetArgs = {}
  const flags = { '--export': 'export', '--host': 'host', '--db': 'db' } as const
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    const eq = a.indexOf('=')
    const name = (eq > 0 ? a.slice(0, eq) : a) as keyof typeof flags
    const key = flags[name]
    if (!key) throw new HostedResetRefusedError('usage', `unknown argument ${a} (the scenario is always ${HOSTED_RESET_SCENARIO}). ${USAGE}`)
    let v: string | undefined
    if (eq > 0) v = a.slice(eq + 1)
    else {
      v = argv[i + 1]
      if (v === undefined || v.startsWith('--')) throw new HostedResetRefusedError('usage', `${name} needs a value. ${USAGE}`)
      i++
    }
    out[key] = v
  }
  return out
}

function value(v: string | undefined): string | undefined {
  const t = (v ?? '').trim()
  return t === '' ? undefined : t
}

/** One allow-list entry from its flag or its variable: required, the same if both are given, one exact value. */
function allowed(flag: string, fromFlag: string | undefined, variable: string, env: Env): string {
  const f = value(fromFlag)
  const e = value(env[variable])
  if (f && e && f !== e) throw new HostedResetRefusedError('allow_list_disagrees', `${flag} and ${variable} name different values; give one, or the same in both.`)
  const v = f ?? e
  if (!v) throw new HostedResetRefusedError('no_allow_list', `${flag} (or ${variable}) is not set: say which database may be reset. ${USAGE}`)
  if (/[*?%,\s[\]]/.test(v)) throw new HostedResetRefusedError('allow_list_not_exact', `${flag} (or ${variable}) must be one exact value: no wildcard, no list.`)
  return v
}

/** The host (a Neon pooled endpoint read as its direct one, lower case) and the database a URL names. */
export function targetOf(url: string): { host: string; database: string } {
  const u = new URL(url)
  return { host: neonEndpoint(u.hostname.toLowerCase(), false), database: decodeURIComponent(u.pathname.replace(/^\//, '')) }
}

/** The connections lib/db/urls.ts resolves, each of which this run may open (the seed's area files open the pools). */
const CONNECTIONS: readonly DbConnection[] = ['migrator', 'runtime', 'auth', 'admin']

function variableOf(connection: DbConnection): string {
  return { runtime: 'DATABASE_URL', auth: 'DATABASE_AUTH_URL', migrator: 'DATABASE_MIGRATOR_URL', admin: 'DATABASE_ADMIN_URL' }[connection]
}

export type HostedResetPlan = {
  /** DATABASE_MIGRATOR_URL as the run connects with it (lib/db/urls.ts: the direct endpoint, verify-full off loopback). */
  migratorUrl: string
  database: string
  /** The export folder, absolute and outside the repository. */
  exportDir: string
}

/**
 * Every refusal of the hosted reset, judged on `argv` and `env` before anything connects. Pure but for following links
 * under the export folder. Throws HostedResetRefusedError (or the seed's own refusal) naming variables, never a value.
 */
export function planHostedReset(argv: readonly string[], env: Env, opts: OutsideOptions = {}): HostedResetPlan {
  const args = parseResetArgs(argv)
  if (env.CONFIRM_DB_RESET !== '1') throw new HostedResetRefusedError('not_confirmed', 'this truncates every table of the hosted database. Re-run with CONFIRM_DB_RESET=1 if that is what you want.')
  if ((env.MOCK_CLOCK ?? '').trim() === '1') throw new HostedResetRefusedError('mock_clock', 'MOCK_CLOCK=1. The demo clock is a local tool; the hosted reset runs on the real date (MOCK_CLOCK=0).')
  const tier = (env.APP_ENV ?? '').trim().toLowerCase()
  if (tier !== '' && tier !== 'dev') {
    throw new HostedResetRefusedError('app_env', 'APP_ENV is set to a hosted tier in this shell. The seed runs as the development tier here (go-live step 10: unset APP_ENV); the database keeps its own tier.')
  }

  const host = allowed('--host', args.host, 'RESET_ALLOWED_HOST', env).toLowerCase()
  const database = allowed('--db', args.db, 'RESET_ALLOWED_DB', env)
  if (host !== neonEndpoint(host, false)) {
    throw new HostedResetRefusedError('allow_list_not_exact', '--host (or RESET_ALLOWED_HOST) names a pooled endpoint (-pooler): give the direct host, the one DATABASE_MIGRATOR_URL names.')
  }

  const rawMigrator = value(env.DATABASE_MIGRATOR_URL)
  if (!rawMigrator) throw new HostedResetRefusedError('no_migrator_url', 'DATABASE_MIGRATOR_URL is not set (go-live step 5: app_migrator on the direct endpoint).')
  const migratorUrl = normaliseDatabaseUrl(rawMigrator, 'migrator')

  // Every database URL this run can reach, by the variable that names it: the migrator's first.
  const reached: { variable: string; url: string }[] = [{ variable: 'DATABASE_MIGRATOR_URL', url: migratorUrl }]
  for (const connection of CONNECTIONS) {
    const r = resolveDatabaseUrl(connection, env)
    if (r) reached.push({ variable: r.source === 'neon_branch' ? `the URL PGHOST derives for ${connection}` : variableOf(connection), url: r.url })
  }
  const superuser = value(env.DATABASE_SUPERUSER_URL)
  if (superuser) reached.push({ variable: 'DATABASE_SUPERUSER_URL', url: superuser })
  for (const { variable, url } of reached) {
    let t: { host: string; database: string }
    try {
      t = targetOf(url)
    } catch {
      throw new HostedResetRefusedError('host_not_allowed', `${variable} is not a URL.`)
    }
    const leak = variable === 'DATABASE_MIGRATOR_URL' ? '' : ' If your local .env leaked into this shell, export DOTENV_CONFIG_PATH=/dev/null first (go-live step 9).'
    if (t.host !== host) throw new HostedResetRefusedError('host_not_allowed', `${variable} names a host that is not the allowed one (--host or RESET_ALLOWED_HOST).${leak}`)
    if (t.database !== database) throw new HostedResetRefusedError('database_not_allowed', `${variable} names a database that is not the allowed one (--db or RESET_ALLOWED_DB).${leak}`)
  }

  if (!value(args.export)) throw new HostedResetRefusedError('no_export', `--export <folder> is required: strangers' contact and waitlist rows are written there before anything is deleted. ${USAGE}`)
  const exportDir = outsideRepository(args.export!, '--export', opts)

  // The seed's own refusals, asked now: on this database, with this scenario (db/seed/index.ts).
  const seedEnv = { ...env, SEED_SCENARIO: HOSTED_RESET_SCENARIO }
  assertSeedAllowed(seedEnv)
  assertSeedTarget(seedEnv)
  return { migratorUrl, database, exportDir }
}

/** The export's file name: `contact-and-waitlist-<UTC stamp>.jsonl`, one per run. */
export function exportFileName(at: Date): string {
  return `contact-and-waitlist-${at.toISOString().replace(/\.\d{3}Z$/, 'Z').replace(/[-:]/g, '')}.jsonl`
}

type Sql = ReturnType<typeof postgres>

/** Every row of the two tables, each line `{"table": "core.lead", "row": {…every column…}}`, in a stable order. */
async function exportLines(sql: Sql): Promise<{ lines: string[]; counts: Record<string, number> }> {
  const lines: string[] = []
  const counts: Record<string, number> = {}
  for (const { table, order } of EXPORTED_TABLES) {
    const rows = await sql.unsafe<{ line: string }[]>(`SELECT jsonb_build_object('table', '${table}', 'row', to_jsonb(t))::text AS line FROM ${table} t ORDER BY ${order}`)
    for (const r of rows) lines.push(r.line)
    counts[table] = rows.length
  }
  return { lines, counts }
}

/** Write the export (a new file, readable by its owner only) and read it back: the truncate waits for this. */
function writeExport(file: string, lines: readonly string[]): void {
  const text = lines.length ? `${lines.join('\n')}\n` : ''
  writeFileSync(file, text, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
  chmodSync(file, 0o600)
  const back = readFileSync(file, 'utf8')
  const read = back === '' ? [] : back.replace(/\n$/, '').split('\n')
  if (read.length !== lines.length || read.some((l, i) => l !== lines[i])) throw new Error('reset-hosted: the export file does not read back as written; nothing was deleted')
  for (const l of read) JSON.parse(l)
}

async function main(): Promise<void> {
  const log = (s: string) => console.log(s)
  const plan = planHostedReset(process.argv.slice(2), process.env)
  process.env.SEED_SCENARIO = HOSTED_RESET_SCENARIO
  // Still before any write: the admin connection and the three role passwords migrate() will need (lib/db/migrate.ts).
  rolePasswordStatements(isLoopbackUrl(adminUrl()))
  log(`  reset-hosted: ${plan.database} is the allowed database — export, truncate, migrate, seed ${HOSTED_RESET_SCENARIO}`)

  mkdirSync(plan.exportDir, { recursive: true, mode: 0o700 })
  const file = join(plan.exportDir, exportFileName(clock().now()))
  const sql = postgres(plan.migratorUrl, { max: 1, prepare: false, onnotice: () => {} })
  try {
    await sql.begin(async (tx) => {
      const t = tx as unknown as Sql
      await t`SET LOCAL lock_timeout = '30s'`
      // SHARE blocks writers and lets readers on: nothing new lands between the read and the truncate.
      await t.unsafe(`LOCK TABLE ${EXPORTED_TABLES.map((x) => x.table).join(', ')} IN SHARE MODE`)
      const { lines, counts } = await exportLines(t)
      writeExport(file, lines)
      log(`  reset-hosted: exported ${counts['core.lead']} contact message(s) and ${counts['core.waitlist_entry']} waitlist entr${counts['core.waitlist_entry'] === 1 ? 'y' : 'ies'} to ${file} — keep it: it is the only copy`)
      await truncateForReset(t, { migrationsDir: join(REPOSITORY_ROOT, 'db', 'migrations'), log })
    })
  } finally {
    await sql.end({ timeout: 5 })
  }

  await migrateAndSeed({ root: REPOSITORY_ROOT, scenario: HOSTED_RESET_SCENARIO })

  const check = postgres(plan.migratorUrl, { max: 1, prepare: false, onnotice: () => {} })
  try {
    const [pin] = await check<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.clock_override`
    if ((pin?.n ?? 0) !== 0) throw new Error('reset-hosted: a clock pin is left in ops.clock_override after the seed. Run the reset again, to the end (go-live step 10).')
  } finally {
    await check.end({ timeout: 5 })
  }
  log('  reset-hosted: done — no clock pin left. Next, the books, in this shell (the same SEED_PASSWORD and SEED_STAFF_PASSWORD):')
  log('    pnpm exec tsx scripts/credentials-book.ts --out <a folder for the investors\' book> --staff-out <another folder, for your own sheet>')
  log('  Both folders outside the repository and apart. Hand over only the investors\' book; the new password ends the last one.')
}

const isEntrypoint = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]
if (isEntrypoint) {
  main().then(
    () => process.exit(0),
    (err: unknown) => {
      console.error(`\n  reset-hosted failed: ${err instanceof Error ? err.message : String(err)}\n`)
      process.exit(1)
    },
  )
}
