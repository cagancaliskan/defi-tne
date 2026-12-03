/* Helpers for `tests/perimeter/**` — one file per invariant (plan "Non-negotiable
   invariants"), run by `pnpm test:perimeter` (and by `pnpm test`, which includes the
   directory).

   A perimeter test asserts an invariant at every layer it lives in, and each layer has its
   own door here:

     · SOURCE  `repoFiles()` / `read()` — the static half: a grep over the tree that proves no
               file does the forbidden thing (a `new Date()` outside lib/clock, a state
               column written outside the transition service).
     · CATALOG `catalog(fn)` — the named CHECK, trigger, policy or grant that carries the
               invariant, read from pg_catalog of the walkthrough database.
     · PROBE   `probe(fn)` — the invariant FIRING: a statement that must be refused, run
               inside a transaction that is always rolled back, so it can be pointed at the
               founder's walkthrough database without leaving a trace. `asRole(...)` runs the
               same inside `SET LOCAL ROLE` with the session GUCs, the way withSession does.
     · DATA    `catalog(fn)` again — the seeded walkthrough rows themselves obey the rule.

   The database layers need `DATABASE_URL` (loaded from `.env`); without it (a CI unit job)
   they are skipped with `describeDb`, and the source layer still runs. */
import 'dotenv/config'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import postgres from 'postgres'
import { describe } from 'vitest'

export type Sql = ReturnType<typeof postgres>

export const ROOT = join(__dirname, '..', '..')
export const HAS_DB = !!process.env.DATABASE_URL && !!process.env.DATABASE_MIGRATOR_URL

/** `describe` when a database is configured, `describe.skip` otherwise. */
export const describeDb: typeof describe = (HAS_DB ? describe : describe.skip) as typeof describe

function superuser(): string {
  const explicit = process.env.DATABASE_SUPERUSER_URL
  if (explicit) return explicit
  const u = new URL(process.env.DATABASE_MIGRATOR_URL as string)
  u.username = 'postgres'
  u.password = 'postgres'
  return u.toString()
}

let pool: Sql | undefined
function connection(): Sql {
  pool ??= postgres(superuser(), { max: 2, prepare: false, onnotice: () => {}, idle_timeout: 5 })
  return pool
}

/** Read-only queries against the walkthrough database (catalog + data). */
export async function catalog<T>(fn: (sql: Sql) => Promise<T>): Promise<T> {
  return (await connection().begin('read only', (tx) => fn(tx as unknown as Sql))) as T
}

class Rollback extends Error {
  constructor(readonly value: unknown) {
    super('perimeter probe: rolled back')
  }
}

/** Run `fn` in a transaction that is ALWAYS rolled back; returns what `fn` returned. */
export async function probe<T>(fn: (sql: Sql) => Promise<T>): Promise<T> {
  try {
    await connection().begin(async (tx) => {
      throw new Rollback(await fn(tx as unknown as Sql))
    })
  } catch (e) {
    if (e instanceof Rollback) return e.value as T
    throw e
  }
  throw new Error('unreachable')
}

export type RuntimeRole = 'app_tenant' | 'app_staff' | 'app_compliance' | 'app_index' | 'app_regulator' | 'app_migrator'

/** `probe`, as a runtime role with the session GUCs set (lib/db/withSession.ts's four lines). */
export async function asRole<T>(role: RuntimeRole, ctx: { tenantId?: string | null; userId?: string | null; env?: string }, fn: (sql: Sql) => Promise<T>): Promise<T> {
  return probe(async (tx) => {
    await tx.unsafe(`SET LOCAL ROLE ${role}`)
    await tx`SELECT set_config('app.tenant_id', ${ctx.tenantId ?? ''}, true), set_config('app.user_id', ${ctx.userId ?? ''}, true), set_config('app.env', ${ctx.env ?? 'test'}, true)`
    return fn(tx)
  })
}

/** The SQLSTATE and constraint a statement is refused with, or null if it succeeded. Runs
 *  inside a savepoint so the surrounding probe can keep going. */
export async function refusal(tx: Sql, statement: (sql: Sql) => Promise<unknown>): Promise<{ code: string; constraint: string | null; message: string } | null> {
  try {
    const withSavepoint = tx as unknown as { savepoint: (fn: (sp: Sql) => Promise<unknown>) => Promise<unknown> }
    await withSavepoint.savepoint(async (sp) => {
      await statement(sp)
    })
    return null
  } catch (e) {
    const err = e as { code?: string; constraint_name?: string; message?: string }
    if (!err.code) throw e
    return { code: err.code, constraint: err.constraint_name ?? null, message: err.message ?? '' }
  }
}

export async function closePerimeterDb(): Promise<void> {
  await pool?.end({ timeout: 5 })
  pool = undefined
}

// ── source ────────────────────────────────────────────────────────────────────────────

const SKIP_DIRS = new Set(['node_modules', '.next', '.git', '.generated', 'test-results', 'playwright-report', '.blobs', '.audit-ship', 'coverage'])

/** Every file under `dirs` (repo-relative) with one of `exts`, repo-relative paths. */
export function repoFiles(dirs: string[], exts = ['.ts', '.tsx']): string[] {
  const out: string[] = []
  const walk = (abs: string) => {
    for (const name of readdirSync(abs)) {
      if (SKIP_DIRS.has(name)) continue
      const p = join(abs, name)
      const st = statSync(p)
      if (st.isDirectory()) walk(p)
      else if (exts.some((e) => name.endsWith(e))) out.push(relative(ROOT, p))
    }
  }
  for (const d of dirs) {
    try {
      walk(join(ROOT, d))
    } catch {
      /* a directory that does not exist has no violations */
    }
  }
  return out.sort()
}

export function read(file: string): string {
  return readFileSync(join(ROOT, file), 'utf8')
}

/** Source with comments removed (line and block), so a rule quoted in a comment is not a hit. */
export function code(file: string): string {
  return read(file)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
}

/** Named database objects, for catalog assertions. */
export async function constraintNames(table: string): Promise<string[]> {
  return catalog(async (sql) =>
    (await sql<{ conname: string }[]>`SELECT conname FROM pg_constraint WHERE conrelid = ${table}::regclass`).map((r) => r.conname),
  )
}

export async function triggerNames(table: string): Promise<string[]> {
  return catalog(async (sql) =>
    (await sql<{ tgname: string }[]>`SELECT tgname FROM pg_trigger WHERE tgrelid = ${table}::regclass AND NOT tgisinternal`).map((r) => r.tgname),
  )
}
