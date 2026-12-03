/* WHAT `GET /api/health` ANSWERS (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 13; CONNECT LIST rows 1,
   2 and 36 — the status page shows it, scripts/smoke.ts checks it after every deploy).

   Names and words only, never a value: the tier; whether the database answered (a `select` through withSession as
   app_staff, so the pool, the SET ROLE and the GUCs are what is proved, not just a socket); the latest applied migration
   by filename and how many are applied (`ops.migration_head()`, migration 1019 — the runtime cannot read
   ops.schema_migration); and each adapter's MODE word (adapters/select.ts `adapterModes`: mock, real, first_party,
   qualified, or refused). No URL, no key, no host, no version string a stranger could use.

     ok        the database answered and every adapter switch is readable
     degraded  the database answered, and some adapter is refused in this tier (a switch missing or invalid in staging;
               a mock in production) — the site serves every page that does not need it (adapters/index.ts)
     down      the database did not answer within three seconds

   One reading is kept for ten seconds per process, so a burst of requests (a status page, a load balancer, a stranger)
   asks the database once. */
import { sql } from 'drizzle-orm'

import { ADAPTER_NAMES, adapterModes, type AdapterMode, type AdapterName } from '@/adapters/select'
import { withStaff } from '@/lib/db/withSession'
import { appEnv, type Tier } from '@/lib/env/app-env'
import { log } from '@/lib/log'

export type HealthStatus = 'ok' | 'degraded' | 'down'

export type Health = {
  status: HealthStatus
  tier: Tier
  database: 'ok' | 'unreachable'
  migrations: { head: string | null; applied: number | null }
  adapters: Record<AdapterName, AdapterMode | 'refused'>
}

const DB_TIMEOUT_MS = 3_000
const KEEP_MS = 10_000

type Probe = { head: string | null; applied: number | null }

/** The status word from the two facts it depends on. Pure. */
export function healthStatus(database: Health['database'], adapters: Health['adapters']): HealthStatus {
  if (database !== 'ok') return 'down'
  return ADAPTER_NAMES.some((n) => adapters[n] === 'refused') ? 'degraded' : 'ok'
}

async function probeDatabase(): Promise<Probe | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), DB_TIMEOUT_MS)
  })
  const probe = withStaff({ userId: null, role: null }, async (tx) => {
    const r = (await tx.execute(sql`select o_head, o_applied from ops.migration_head()`)) as unknown as { o_head: string | null; o_applied: number | string | null }[]
    const row = r[0]
    return { head: row?.o_head ?? null, applied: row?.o_applied === null || row?.o_applied === undefined ? null : Number.parseInt(String(row.o_applied), 10) }
  }).catch((e: unknown) => {
    log.warn('ops.health.database_unreachable', { error: e })
    return null
  })
  try {
    return await Promise.race([probe, timeout])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

type Kept = { at: number; value: Health }
const kept: { last?: Kept } = ((globalThis as { __exchangeofAiHealth?: { last?: Kept } }).__exchangeofAiHealth ??= {})

/** The current reading (at most ten seconds old). Never throws. */
export async function readHealth(env: Readonly<Record<string, string | undefined>> = process.env): Promise<Health> {
  // A monotonic timer for the cache, not business time: a pinned demo clock must not keep one reading for ever.
  const now = performance.now()
  if (kept.last && now - kept.last.at >= 0 && now - kept.last.at < KEEP_MS) return kept.last.value
  const probe = await probeDatabase()
  const adapters = adapterModes(env)
  const database = probe ? 'ok' : 'unreachable'
  const value: Health = {
    status: healthStatus(database, adapters),
    tier: appEnv(env),
    database,
    migrations: probe ?? { head: null, applied: null },
    adapters,
  }
  kept.last = { at: now, value }
  return value
}

/** Tests only: forget the kept reading. */
export function forgetHealthForTests(): void {
  kept.last = undefined
}
