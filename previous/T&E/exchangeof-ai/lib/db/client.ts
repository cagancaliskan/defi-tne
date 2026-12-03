/* The database connections. Three of them, and never more (ADR-10):

     db          DATABASE_URL           app_login — the runtime connection. It holds no
                                        privileges of its own; every query runs inside
                                        `withSession`, which does `SET LOCAL ROLE` to one
                                        of app_tenant / app_staff / app_index / app_regulator.
     authDb      DATABASE_AUTH_URL      app_auth — Better Auth's own pool, `auth` schema only.
     migratorDb  DATABASE_MIGRATOR_URL  app_migrator — DDL, the seed, and the nightly
                                        materialised-view refresh. Never serves a request.

   Which URL each pool opens, its TLS mode, its Neon endpoint (pooled for the runtime and Better Auth, direct for the
   migrator) and its size are lib/db/urls.ts's (Round 4 · Part 3, lane L8): the Docker-local values in .env are used as
   written; a hosted URL gets `sslmode=verify-full`; a Vercel preview builds its URLs from Neon's PGHOST* and the
   app's own role passwords, never from the branch owner's DATABASE_URL.

   postgres.js is configured so a NUMERIC never becomes a float: `transform` is left alone
   (numerics arrive as strings) and lib/db/numeric.ts turns them into Decimals at the
   Drizzle boundary. `prepare: false` keeps us compatible with a pooler later.

   ADR-17: when MOCK_CLOCK=1 the process clock follows `ops.clock_override`, so that
   `pnpm clock advance` moves TypeScript and SQL together. `loadClockOverride()` is called
   by every entry point that has a database (scripts, jobs, the seed). Without MOCK_CLOCK=1
   the clock is the real date, and `assertClockCoherent()` refuses to boot over a left-behind
   override row (round 3, Part 4a). */
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { demoClockOn, FixedClock, resetClockProvider, setClockProvider } from '@/lib/clock'
import * as schema from '@/lib/db/schema'
import { databaseUrl, poolOptions, type DbConnection } from '@/lib/db/urls'
import { isLive } from '@/lib/env/app-env'

function connect(connection: Exclude<DbConnection, 'admin'>) {
  const { max, idle_timeout, max_lifetime } = poolOptions(connection)
  return postgres(databaseUrl(connection), {
    max,
    // release idle connections: the dev server and short-lived scripts share one Postgres (max_connections 100); on
    // Vercel sooner, so a frozen function instance holds no idle socket for the pooler to cut (lib/db/urls.ts)
    idle_timeout,
    max_lifetime,
    prepare: false,
    onnotice: () => {},
    types: {
      // A bigint identity (ops.audit_event.id) must not silently lose precision.
      bigint: postgres.BigInt,
    },
  })
}

/* Pools live on globalThis, not in module scope: `next dev` compiles route bundles
   separately, each with its own copy of this module, so module-level singletons opened a
   pool of up to 10 per compiled route and exhausted the shared Postgres (max_connections
   100) during wave 2. One process, one set of pools. */
type Pools = {
  sql?: ReturnType<typeof connect>
  authSql?: ReturnType<typeof connect>
  migratorSql?: ReturnType<typeof connect>
}
const pools: Pools = ((globalThis as { __exchangeofAiPools?: Pools }).__exchangeofAiPools ??= {})

/** The raw postgres.js handle for the runtime role. Prefer `db` / `withSession`. */
export function runtimeSql() {
  pools.sql ??= connect('runtime')
  return pools.sql
}

/** The raw handle for Better Auth's role. P2 hands this to the Drizzle adapter. */
export function authSql() {
  pools.authSql ??= connect('auth')
  return pools.authSql
}

/** The raw handle for DDL, the seed and mv refresh. Never used to serve a request. */
export function migratorSql() {
  pools.migratorSql ??= connect('migrator')
  return pools.migratorSql
}

export const db = drizzle(runtimeSql(), { schema, casing: 'snake_case' })
export const authDb = () => drizzle(authSql(), { schema, casing: 'snake_case' })
export const migratorDb = () => drizzle(migratorSql(), { schema, casing: 'snake_case' })

export type Db = typeof db

/** Close every pool this process opened. Scripts and the test global teardown call it. */
export async function closeDb(): Promise<void> {
  await Promise.all([pools.sql?.end({ timeout: 5 }), pools.authSql?.end({ timeout: 5 }), pools.migratorSql?.end({ timeout: 5 })])
  pools.sql = pools.authSql = pools.migratorSql = undefined
}

/* ── the clock override (ADR-17) ─────────────────────────────────────────────────────
   `ops.now()` in SQL reads ops.clock_override; this makes the TypeScript clock read the
   same row, so a seeded demo and `pnpm clock advance` move both sides at once. It is a
   snapshot, refreshed on demand: `clock()` is synchronous by contract.

   Followed when the demo clock is on (MOCK_CLOCK=1) — and, on the real date, for the length
   of a seed run only (`followClockOverride`): the seed pins the row to its epoch and several
   area seeds step it back and forth (`setClock` in db/seed/{market-buyer,provider,transfers}.ts)
   to stage a past; the TypeScript side must step with it in either mode. On globalThis, as
   the pools are, so every compiled copy of this module sees the one switch. */
type ClockFollow = { seed?: boolean }
const follow: ClockFollow = ((globalThis as { __exchangeofAiClockFollow?: ClockFollow }).__exchangeofAiClockFollow ??= {})

/** db/seed/index.ts only: follow ops.clock_override for the run even when MOCK_CLOCK≠1. */
export function followClockOverride(on: boolean): void {
  follow.seed = on
}

/** SQLSTATE 42P01, undefined_table: the ONE failure the clock-override reads excuse (debt #37, Round 4 ·
 *  Part 2). A database that has no `ops.clock_override` yet (a fresh template, a migration run in
 *  progress) has no override, which is a true answer. Every other failure — a refused connection, a
 *  permission error, a timeout — is NOT "no override": reading it that way would run TypeScript on the
 *  real date against SQL on a pinned one, the exact incoherence `assertClockCoherent` exists to stop.
 *  The error may arrive wrapped (drizzle puts the driver's error on `cause`), so the chain is walked. */
export function isMissingRelation(error: unknown): boolean {
  for (let e: unknown = error, depth = 0; e && typeof e === 'object' && depth < 4; e = (e as { cause?: unknown }).cause, depth++) {
    if ((e as { code?: unknown }).code === '42P01') return true
  }
  return false
}

export async function loadClockOverride(): Promise<string | null> {
  const demo = demoClockOn()
  if (!demo && !follow.seed) return null
  const sql = migratorSql()
  const rows = await sql<{ now_at: Date }[]>`SELECT now_at FROM ops.clock_override LIMIT 1`.catch((e: unknown) => {
    if (isMissingRelation(e)) return []
    throw e
  })
  const at = rows[0]?.now_at
  if (!at) {
    // The seed keeps its own FixedClock(epoch) when the row is momentarily absent.
    if (demo && process.env.CLOCK_EPOCH) setClockProvider(() => new FixedClock(process.env.CLOCK_EPOCH as string))
    return null
  }
  const iso = at.toISOString()
  setClockProvider(() => new FixedClock(iso))
  return iso
}

/** Drop the override and go back to CLOCK_EPOCH / the system clock (tests). */
export function unloadClockOverride(): void {
  resetClockProvider()
}

/* ── one clock, not two (round 3, plan "make it real" Part 4a) ────────────────────────
   On the real date `clock()` is the system clock and withSession hands it to SQL as
   `app.now` — but `ops.now()` reads a stored override FIRST (0001). A database seeded under
   the demo clock, or one whose seed died before it removed its pin, keeps that row, and a
   real-date process on it would run TypeScript today and SQL on the pinned day: every
   expiry, hold and deadline judged on two different dates. So a process that is about to
   serve or run jobs refuses to start until the row is gone. Called from instrumentation.ts
   `register()` (never during `next build`) and scripts/jobs.ts. Production never checks:
   the demo clock does not exist there (lib/clock.ts) and the trigger refuses the row. A
   database with no `ops.clock_override` table yet (42P01) has no row to judge; any other read
   failure is thrown, so a process never starts on a clock it could not check (debt #37). */
export class ClockIncoherentError extends Error {
  readonly code = 'clock_incoherent'
  constructor(readonly overrideAt: string) {
    super(
      `The database holds a demo-clock override (ops.clock_override = ${overrideAt}) but MOCK_CLOCK is not 1, ` +
        'so SQL would run on the pinned day while the app runs on the real date. ' +
        'Run `pnpm clock reset`, or `CONFIRM_DB_RESET=1 pnpm db:reset` to re-date the data (or set MOCK_CLOCK=1 for the demo clock).',
    )
    this.name = 'ClockIncoherentError'
  }
}

/** The one read the check makes, on any postgres.js handle (the runtime pool, or a test's clone).
    It selects TEXT, not timestamptz: the runtime pool is wrapped by drizzle (`db` above), whose
    postgres-js driver swaps the timestamp parsers for a pass-through, so a timestamptz would
    arrive as a string there and as a Date on a plain handle. */
type ClockReader = (q: string) => PromiseLike<readonly { now_at: string }[]>

export async function assertClockCoherent(
  opts: { sql?: { unsafe: ClockReader }; env?: Readonly<Record<string, string | undefined>> } = {},
): Promise<void> {
  const env = opts.env ?? process.env
  if (isLive(env)) return
  if (demoClockOn(env)) return
  const sql: { unsafe: ClockReader } = opts.sql ?? runtimeSql()
  let at: string | undefined
  try {
    at = (
      await sql.unsafe(
        `SELECT to_char(now_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS now_at FROM ops.clock_override LIMIT 1`,
      )
    )[0]?.now_at
  } catch (e) {
    if (isMissingRelation(e)) return
    throw e
  }
  if (at) throw new ClockIncoherentError(at)
}
