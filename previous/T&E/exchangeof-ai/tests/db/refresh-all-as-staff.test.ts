/* 1019 · the runtime without the migrator (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 13; CONNECT LIST
   row 1). The deployed runtime holds app_login and app_auth and nothing else, so the two nightly jobs that used the
   migrator reach its rights through SECURITY DEFINER doors that app_staff alone may call:

     1  ops.refresh_all() — a definer owned by the migrator, pinned search_path, EXECUTE app_staff only; staff refreshes
        every matview and stamps ops.matview_refresh; a tenant, the index and the regulator are refused 42501; the
        `reapply-after: 0014` line is there, so a `pnpm db:reset` cannot turn it back into an invoker function;
     2  ops.retention_purge(jsonb) — staff deletes exactly what is past its cutoff; a cutoff younger than its store's
        floor, an unknown or a missing key, and a signed-in person are refused; a tenant cannot call it;
     3  ops.migration_head() — the latest applied migration and the count, for /api/health; staff only;
     4  the two JOBS run with NO migrator connection at all: lib/jobs/register.ts refreshMaterialisedViews and
        lib/jobs/retention.ts retention(), with DATABASE_MIGRATOR_URL pointed at a closed port. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'refresh_all_as_staff'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

async function failure(p: Promise<unknown>): Promise<{ code: string; message: string } | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { code?: string; message?: string; cause?: { code?: string; message?: string } }
    return { code: err.code ?? err.cause?.code ?? 'error', message: `${err.message ?? ''} ${err.cause?.message ?? ''}` }
  }
}

const OTHERS = ['app_tenant', 'app_index', 'app_regulator'] as const
const DAY = 86_400_000

/** Cutoffs exactly at each store's floor, from an instant (ms). */
function cutoffsAt(nowMs: number) {
  const back = (days: number) => new Date(nowMs - days * DAY).toISOString()
  return {
    at: new Date(nowMs).toISOString(),
    idempotencyKey: back(2),
    rateLimitBucket: back(1),
    rateLimitBucketDays: 1,
    outbox: back(90),
    rejectedWaitlist: back(180),
    lead: back(365),
    pendingPricesSubscriber: back(7),
    webhookEvent: back(90),
  }
}

let savedMigrator: string | undefined
let savedRuntime: string | undefined
let client: typeof import('@/lib/db/client') | undefined

beforeAll(() => {
  savedMigrator = process.env.DATABASE_MIGRATOR_URL
  savedRuntime = process.env.DATABASE_URL
})

afterAll(async () => {
  await client?.closeDb()
  process.env.DATABASE_MIGRATOR_URL = savedMigrator
  process.env.DATABASE_URL = savedRuntime
})

describe('1 · ops.refresh_all() is a staff door', () => {
  it('is SECURITY DEFINER, owned by the migrator, search_path pinned, EXECUTE for app_staff alone', async () => {
    const [p] = await db.admin<{ definer: boolean; config: string[] | null; owner: string; public_exec: boolean }[]>`
      SELECT p.prosecdef AS definer, p.proconfig AS config, pg_get_userbyid(p.proowner) AS owner,
             has_function_privilege('public', p.oid, 'EXECUTE') AS public_exec
        FROM pg_proc p WHERE p.oid = 'ops.refresh_all()'::regprocedure`
    expect(p).toMatchObject({ definer: true, owner: 'app_migrator', public_exec: false })
    expect(p!.config).toContain('search_path=pg_catalog, pg_temp')
  })

  it('staff refreshes every matview and stamps the refresh; nobody else may', async () => {
    await db.as('app_staff', {}, (tx) => tx`SELECT ops.refresh_all()`)
    const stamps = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.matview_refresh WHERE relation IN ('market.mv_weekly_value', 'register.mv_committed_position', 'desk.mv_pipeline')`
    expect(stamps[0]!.n).toBe(3)
    for (const role of OTHERS) expect((await failure(db.as(role, {}, (tx) => tx`SELECT ops.refresh_all()`)))?.code, role).toBe('42501')
  })

  it('stays a definer after a reset: 1019 carries the reapply-after line scripts/db-reset.ts looks for', () => {
    const sql = readFileSync(join(process.cwd(), 'db', 'migrations', '1019_runtime_without_migrator.sql'), 'utf8')
    expect(sql).toMatch(/^-- reapply-after: 0014\b/m)
  })
})

describe('2 · ops.retention_purge(jsonb)', () => {
  it('deletes what is past the cutoffs and keeps the rest', async () => {
    const tag = Math.random().toString(36).slice(2, 8)
    await db.migrator`
      INSERT INTO ops.outbox_message (channel, to_address, subject, body, queued_at) VALUES
        ('email', ${`old-${tag}@example.com`}, 's', 'b', now() - interval '120 days'),
        ('email', ${`recent-${tag}@example.com`}, 's', 'b', now() - interval '30 days')`
    const out = await db.as('app_staff', {}, async (tx) => {
      const [{ n }] = await tx<{ n: Date }[]>`SELECT ops.now() AS n`
      const [r] = await tx<{ deleted: Record<string, number> }[]>`SELECT ops.retention_purge(${JSON.stringify(cutoffsAt(n.getTime()))}::text::jsonb) AS deleted`
      return r!.deleted
    })
    expect(Object.keys(out).sort()).toEqual(['idempotencyKey', 'lead', 'outbox', 'pendingPricesSubscriber', 'rateLimitBucket', 'rejectedWaitlist', 'webhookEvent'])
    expect(Number(out.outbox)).toBeGreaterThanOrEqual(1)
    const left = await db.migrator<{ to_address: string }[]>`SELECT to_address FROM ops.outbox_message WHERE to_address LIKE ${`%-${tag}@example.com`}`
    expect(left.map((r) => r.to_address)).toEqual([`recent-${tag}@example.com`])
  })

  it('refuses a cutoff younger than its floor, an unknown or missing key, and a signed-in person', async () => {
    const call = (mutate: (c: Record<string, unknown>) => Record<string, unknown>, ctx: { userId?: string } = {}) =>
      db.as('app_staff', ctx, async (tx) => {
        const [{ n }] = await tx<{ n: Date }[]>`SELECT ops.now() AS n`
        return tx`SELECT ops.retention_purge(${JSON.stringify(mutate(cutoffsAt(n.getTime())))}::text::jsonb)`
      })
    const young = await failure(call((c) => ({ ...c, outbox: new Date(new Date(c.at as string).getTime() - 89 * DAY).toISOString() })))
    expect(young?.message).toMatch(/retention_purge_floor/)
    expect((await failure(call((c) => ({ ...c, rateLimitBucketDays: 0 }))))?.message).toMatch(/retention_purge_floor/)
    expect((await failure(call((c) => ({ ...c, extra: 'x' }))))?.message).toMatch(/unknown key extra/)
    const withoutLead = (c: Record<string, unknown>) => {
      const d = { ...c }
      delete d.lead
      return d
    }
    expect((await failure(call(withoutLead)))?.message).toMatch(/missing key lead/)
    const person = await failure(call((c) => c, { userId: '00000000-0000-4000-8000-000000000001' }))
    expect(person?.code).toBe('42501')
    for (const role of OTHERS) expect((await failure(db.as(role, {}, (tx) => tx`SELECT ops.retention_purge('{}'::jsonb)`)))?.code, role).toBe('42501')
  })
})

describe('3 · ops.migration_head()', () => {
  it('answers the latest applied migration and the count to staff, and to nobody else', async () => {
    const files = readdirSync(join(process.cwd(), 'db', 'migrations')).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort()
    const [h] = await db.as('app_staff', {}, (tx) => tx<{ o_head: string; o_applied: number }[]>`SELECT * FROM ops.migration_head()`)
    expect(h).toEqual({ o_head: files[files.length - 1], o_applied: files.length })
    for (const role of OTHERS) expect((await failure(db.as(role, {}, (tx) => tx`SELECT * FROM ops.migration_head()`)))?.code, role).toBe('42501')
  })
})

describe('4 · the two jobs run with no migrator connection at all', () => {
  it('nightly_refresh and retention succeed while DATABASE_MIGRATOR_URL points at a closed port', async () => {
    process.env.DATABASE_URL = onClone(savedRuntime)
    process.env.DATABASE_MIGRATOR_URL = 'postgres://app_migrator:app_migrator@127.0.0.1:1/nowhere?sslmode=disable'
    client = await import('@/lib/db/client')
    const { refreshMaterialisedViews } = await import('@/lib/jobs/register')
    const { retention } = await import('@/lib/jobs/retention')
    expect(await refreshMaterialisedViews()).toBe(true)
    const r = await retention()
    expect(r.kind).toBe('retention')
    expect(Object.keys(r.detail.deleted).sort()).toEqual(['idempotencyKey', 'lead', 'outbox', 'pendingPricesSubscriber', 'rateLimitBucket', 'rejectedWaitlist', 'webhookEvent'])
  }, 60_000)
})
