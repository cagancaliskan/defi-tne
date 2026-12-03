#!/usr/bin/env tsx
/* The seed runner.

   Every seed file exports `seed(ctx)` and, optionally, `SEED_NAME`. `SEED_ORDER` in
   registry.ts fixes the dependency order for the files that have one; anything else runs
   after, alphabetically. A package adds its scenario by dropping a file in this directory —
   there is no shared list to edit and nothing for ten packages to conflict over.

   Everything runs as app_migrator, which is not BYPASSRLS: 0013 gives it an explicit
   `migrator_all` policy so the seed can write across tenants, and that policy is granted to
   no role that ever serves a request.

   The clock is set FIRST (`ops.clock_override` = the epoch) so that every `ops.now()`
   default inside the seed agrees with every timestamp the seed computes in TypeScript, and
   the process clock is pinned to the same instant (`FixedClock`) for the run.

   ON THE REAL DATE (MOCK_CLOCK≠1; round 3, plan "make it real" Part 4a) the epoch is the most
   recent weekday 09:00 UTC (scenario.ts `epoch()`/`epochAt`, #83), the run is staged exactly as under the demo
   clock — the pin, the area seeds stepping it back and forth — and when the last
   materialised-view refresh is done the pin is REMOVED, so the app and SQL both read the
   real date afterwards (lib/db/client.ts `assertClockCoherent` refuses a left-behind row).
   Under the demo clock the pin stays: it is the demo's clock. Either way the fixtures'
   anchor day (`mock.fixture_anchor`, 1203) is the epoch's calendar day, so the provider
   usage and invoice fixtures are re-dated to it on read (adapters/fixtures/index.ts). */
import 'dotenv/config'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import postgres from 'postgres'
import { demoClockOn, FixedClock, resetClockProvider, setClockProvider } from '../../lib/clock'
import { normaliseDatabaseUrl } from '../../lib/db/urls'
import { isLive } from '../../lib/env/app-env'
import { seedHostOf, seedOnLoopback, seedPasswords } from './passwords'
import { seedPrng, type Prng } from './prng'
import { NOT_A_SEED_FILE, SEED_ORDER } from './registry'
import { epoch, scenario, type Scenario } from './scenario'

export interface SeedContext {
  sql: ReturnType<typeof postgres>
  scenario: Scenario
  /** The epoch — every seeded timestamp is relative to this (ADR-17, ADR-20): CLOCK_EPOCH under
   *  the demo clock, the most recent weekday 09:00 UTC on the real date (scenario.ts `epoch()`, #83). */
  epoch: Date
  rng: Prng
  log: (s: string) => void
}

export interface SeedModule {
  SEED_NAME?: string
  seed: (ctx: SeedContext) => Promise<void>
}

function seedFiles(dir: string): string[] {
  const present = readdirSync(dir)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts'))
    .map((f) => f.replace(/\.ts$/, ''))
    .filter((n) => !NOT_A_SEED_FILE.has(n))
  return orderSeedFiles(present)
}

/** Dependency order: SEED_ORDER first, anything else alphabetically after. Pure. */
export function orderSeedFiles(present: readonly string[]): string[] {
  const ordered = SEED_ORDER.filter((n) => present.includes(n))
  const rest = present.filter((n) => !(SEED_ORDER as readonly string[]).includes(n)).sort()
  return [...ordered, ...rest]
}

export class UnknownSeedError extends Error {
  readonly code = 'unknown_seed'
  constructor(
    readonly unknown: readonly string[],
    readonly known: readonly string[],
  ) {
    super(`db/seed: --only names no seed file: ${unknown.join(', ')} (known: ${known.join(', ')})`)
    this.name = 'UnknownSeedError'
  }
}

/** `--only a,b` narrows the run to those files, still in dependency order. An unknown name is
 *  refused rather than silently running nothing — the wave-2 packages that believed
 *  `--only` existed were in fact running every file. Pure. */
export function selectSeedFiles(ordered: readonly string[], only?: readonly string[]): string[] {
  if (!only || only.length === 0) return [...ordered]
  const unknown = only.filter((n) => !ordered.includes(n))
  if (unknown.length) throw new UnknownSeedError(unknown, ordered)
  return ordered.filter((n) => only.includes(n))
}

export interface SeedArgs {
  scenario?: string
  only?: string[]
}

/** `--scenario=walkthrough` | `--scenario walkthrough`; `--only register` | `--only=register,desk`
 *  (repeatable). Pure, so tests read it without running a seed. */
export function parseSeedArgs(argv: readonly string[]): SeedArgs {
  const out: SeedArgs = {}
  const take = (flag: string, i: number): { value: string | undefined; skip: number } => {
    const a = argv[i]
    if (a.startsWith(`${flag}=`)) return { value: a.slice(flag.length + 1), skip: 0 }
    if (a === flag) {
      const next = argv[i + 1]
      if (next === undefined || next.startsWith('--')) throw new Error(`db/seed: ${flag} needs a value`)
      return { value: next, skip: 1 }
    }
    return { value: undefined, skip: 0 }
  }
  for (let i = 0; i < argv.length; i++) {
    const sc = take('--scenario', i)
    if (sc.value !== undefined) {
      out.scenario = sc.value
      i += sc.skip
      continue
    }
    const on = take('--only', i)
    if (on.value !== undefined) {
      const names = on.value.split(',').map((x) => x.trim()).filter(Boolean)
      if (!names.length) throw new Error('db/seed: --only needs at least one seed name')
      out.only = [...(out.only ?? []), ...names]
      i += on.skip
    }
  }
  return out
}

/* THE SEED IS A FIXTURE, NOT A MIGRATION (SECURITY-R1 SEC-048). It writes demo accounts that
   share one printed password, pins the business clock, and mints reproducible report links.
   Nothing stopped `pnpm db:seed` against a production database; now it refuses unless the
   operator says so in so many words. "Production" is the LIVE tier, lib/env/app-env.ts `isLive`
   (APP_ENV, trimmed; NODE_ENV only when APP_ENV is unset — the e2e run is NODE_ENV=production,
   APP_ENV=dev), so a staging deployment is seeded with the walkthrough without a confirmation. */
export class SeedRefusedInProductionError extends Error {
  readonly code = 'seed_refused_in_production'
  constructor() {
    super('db/seed: refused — this is the production tier (lib/env/app-env.ts isLive). Set CONFIRM_SEED_PRODUCTION=1 only if seeding demo data here is truly intended.')
    this.name = 'SeedRefusedInProductionError'
  }
}

export function assertSeedAllowed(env: Readonly<Record<string, string | undefined>> = process.env): void {
  // The live tier only (lib/env/app-env.ts): a staging deployment is seeded with the walkthrough.
  if (isLive(env) && env.CONFIRM_SEED_PRODUCTION !== '1') throw new SeedRefusedInProductionError()
  // The production reference set is meant for a live database: it is asked for in so many words in every tier.
  if ((env.SEED_SCENARIO ?? '').trim() === 'production' && env.CONFIRM_SEED_PRODUCTION !== '1') throw new SeedRefusedInProductionError()
}

/* OFF THIS MACHINE (FREE-STACK P6, P7 and P8; the founder, 19 Oct 2026: a fresh password at every reset, the staff and
   regulator seats behind their own). When the migrator URL does not name a loopback host — a hosted database, or no URL
   that parses — the seed refuses, before it opens a connection:
     · MOCK_CLOCK=1. The demo clock's pin would stay in a hosted database that SQL obeys (ops.now()) and the staging app
       does not check at boot (docs/runbooks/go-live.md step 10), so the app and SQL would read two dates;
     · for every scenario that seeds people (all but `production`), a SEED_PASSWORD or SEED_STAFF_PASSWORD that is unset,
       shorter than sixteen characters, the local default (it is in this repository), or the same as the other
       (db/seed/passwords.ts judges them, naming the variable and never the value).
   On loopback nothing changes: the local defaults and the demo clock are what the tests and the e2e run use. */
export class SeedRefusedOffLoopbackError extends Error {
  readonly code = 'seed_refused_off_loopback'
  constructor() {
    super('db/seed: refused — MOCK_CLOCK=1 and the database is not on this machine. The demo clock is a local tool: set MOCK_CLOCK=0 (go-live step 10).')
    this.name = 'SeedRefusedOffLoopbackError'
  }
}

export function assertSeedTarget(env: Readonly<Record<string, string | undefined>> = process.env): void {
  if (seedOnLoopback(env)) return
  if ((env.MOCK_CLOCK ?? '').trim() === '1') throw new SeedRefusedOffLoopbackError()
  if ((env.SEED_SCENARIO ?? 'default').trim() !== 'production') seedPasswords(env, false)
}

/** True when the seed's database is a hosted one (not loopback), for the run's own log line. */
function hostedTarget(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return seedHostOf(env) !== undefined && !seedOnLoopback(env)
}

/* THE PRODUCTION REFERENCE SET (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 13; scenario.ts). Only the
   reference file runs, and it seeds only what is cited (db/seed/reference.ts); no clock is pinned (a live database
   refuses ops.clock_override, 0001, and the real date is the only one), no fixture anchor is written (production has
   no mock schema), and no organisation or person is made — `pnpm te org create` makes the first one. */
export const PRODUCTION_SEED_FILES = ['reference'] as const

/** The files a run seeds: every file (or `--only`) for the demo scenarios; the reference file alone for production. */
export function filesForScenario(s: Scenario, ordered: readonly string[], only?: readonly string[]): string[] {
  if (s !== 'production') return selectSeedFiles(ordered, only)
  const files = selectSeedFiles(ordered, only?.length ? only : PRODUCTION_SEED_FILES)
  const extra = files.filter((f) => !(PRODUCTION_SEED_FILES as readonly string[]).includes(f))
  if (extra.length) throw new UnknownSeedError(extra, PRODUCTION_SEED_FILES)
  return files
}

export async function runSeed(opts: { dir?: string; log?: (s: string) => void; only?: readonly string[] } = {}): Promise<void> {
  const log = opts.log ?? ((s: string) => console.log(s))
  assertSeedAllowed()
  const dir = opts.dir ?? join(process.cwd(), 'db', 'seed')
  const raw = (process.env.DATABASE_MIGRATOR_URL ?? '').trim()
  if (!raw) throw new Error('db/seed: DATABASE_MIGRATOR_URL is not set — copy .env.example to .env and run `pnpm db:up`.')
  // Off this machine: no demo clock, and both passwords from the shell (FREE-STACK P6, P7, P8). Before any connection.
  assertSeedTarget()
  if (hostedTarget()) log(`  seed: a hosted database — no demo clock${(process.env.SEED_SCENARIO ?? '').trim() === 'production' ? '' : '; SEED_PASSWORD and SEED_STAFF_PASSWORD judged, printed by name only'}`)
  // A hosted database (the production reference set) is reached over verify-full on its direct endpoint (lib/db/urls.ts).
  const url = normaliseDatabaseUrl(raw, 'migrator')

  // Resolve the file list before opening a connection: an unknown --only name fails fast.
  const chosen = scenario()
  const files = filesForScenario(chosen, seedFiles(dir), opts.only)
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} })
  const ctx: SeedContext = { sql, scenario: chosen, epoch: epoch(), rng: seedPrng(), log }
  if (chosen === 'production') {
    try {
      await runProductionSeed(ctx, dir, files)
    } finally {
      await sql.end({ timeout: 5 })
    }
    return
  }
  const demo = demoClockOn()
  // Lazily: lib/db/client opens its pools on import, and the pure helpers above are imported
  // by tests that have no database.
  const { followClockOverride } = await import('../../lib/db/client')

  try {
    // The clock, before anything else. `app.env = dev` is what ops.clock_override's trigger
    // demands, and it is transaction-local so it cannot leak into a runtime connection.
    await sql.begin(async (tx) => {
      await tx`SELECT set_config('app.env', 'dev', true), set_config('app.now', ${ctx.epoch.toISOString()}, true)`
      await tx`
        INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${ctx.epoch}, now())
        ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at, set_at = now()
      `
    })
    // …and the process clock with it. The application code the area seeds call reads
    // `clock()`; on the real date nothing else would pin it, and their `setClock` steps go
    // through loadClockOverride, which follows the row for this run in either mode.
    const pinned = ctx.epoch.toISOString()
    setClockProvider(() => new FixedClock(pinned))
    followClockOverride(true)
    log(`  seed: clock pinned to ${pinned} (scenario ${ctx.scenario}, ${demo ? 'demo clock' : 'real date — the pin is removed at the end'}, SEED_RNG ${process.env.SEED_RNG ?? '20260914'})`)
    if (opts.only?.length) log(`  seed: --only ${files.join(', ')} (the files they depend on are assumed seeded)`)

    await writeFixtureAnchor(sql, ctx.epoch, log)

    for (const name of files) {
      const file = join(dir, `${name}.ts`)
      if (!existsSync(file)) continue
      const mod = (await import(file)) as SeedModule
      if (typeof mod.seed !== 'function') {
        log(`  seed: ${name} exports no seed() — skipped`)
        continue
      }
      const started = performance.now()
      await mod.seed(ctx)
      log(`  seed: ${name} done (${Math.round(performance.now() - started)} ms)`)
    }

    /* ONE MORE REFRESH, LAST (22 Sep 2026). db/seed/register.ts refreshes the materialised
       views during the register step, before market-seller, market-buyer and transfers insert
       a single slice — so a fresh seed stamped `ops.matview_refresh` at the epoch over an
       EMPTY market.mv_weekly_dashboard, and the Market workspace's activity chart (0042) had
       nothing to draw until `pnpm jobs run nightly_refresh`. The stamp was true and the demo
       was blank. Refreshing once after every file is what a real night would have done; the
       upsert into ops.matview_refresh keeps a re-seed idempotent. */
    await sql`select ops.refresh_all()`
    log('  seed: materialised views refreshed after the last file')

    /* THE REAL DATE TAKES OVER (round 3, Part 4a). Without MOCK_CLOCK=1 the pin was scaffolding
       for the run: removed here, after the last refresh (which stamps ops.matview_refresh at
       ops.now()), so SQL falls back to app.now / the wall clock — the same instant the app
       reads. Under the demo clock it stays: it is the demo's clock. */
    if (!demo) {
      await sql.begin(async (tx) => {
        await tx`SELECT set_config('app.env', 'dev', true)`
        await tx`DELETE FROM ops.clock_override`
      })
      log('  seed: demo-clock pin removed — the business clock is the real date')
    }
  } finally {
    followClockOverride(false)
    resetClockProvider()
    await sql.end({ timeout: 5 })
  }
}

/** The production reference set: the reference file on the real date, then one refresh. Nothing pinned, nothing mocked. */
async function runProductionSeed(ctx: SeedContext, dir: string, files: readonly string[]): Promise<void> {
  ctx.log(`  seed: the production reference set on ${ctx.epoch.toISOString()} (no clock pin, no organisation, no synthetic FX)`)
  for (const name of files) {
    const mod = (await import(join(dir, `${name}.ts`))) as SeedModule
    await mod.seed(ctx)
    ctx.log(`  seed: ${name} done`)
  }
  await ctx.sql`select ops.refresh_all()`
  ctx.log('  seed: materialised views refreshed; next, `pnpm te org create` makes the first organisation')
}

/* THE FIXTURES' ANCHOR DAY (round 3, Part 4a; lane L3's migration 1203). The provider usage and
   invoice fixtures are dated around 2026-09-14; adapters/fixtures/index.ts moves every date by
   `anchored_on − 2026-09-14` on read, so a real-date seed's register replays usage that ends
   where its epoch is. The epoch's calendar day, UTC. Written only when the table exists: 1203
   creates it (and only outside production) — a database not yet migrated to 1203 keeps no
   anchor, which the reader treats as no shift. */
async function writeFixtureAnchor(sql: ReturnType<typeof postgres>, at: Date, log: (s: string) => void): Promise<void> {
  const day = at.toISOString().slice(0, 10)
  const [t] = await sql<{ present: boolean }[]>`SELECT to_regclass('mock.fixture_anchor') IS NOT NULL AS present`
  if (!t?.present) {
    // TODO(1203): drop this branch once every database has migration 1203_mock_fixture_anchor_provider_record.
    log('  seed: mock.fixture_anchor is missing (migration 1203 not applied) — fixtures read unshifted')
    return
  }
  await sql`
    INSERT INTO mock.fixture_anchor (id, anchored_on) VALUES (true, ${day}::date)
    ON CONFLICT (id) DO UPDATE SET anchored_on = EXCLUDED.anchored_on
  `
  log(`  seed: fixtures anchored to ${day}`)
}
