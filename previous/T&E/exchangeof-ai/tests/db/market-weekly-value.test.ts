/* The Market workspace's weekly VALUE (plan v4.2 §9.3; migration 0043;
   lib/queries/market/activity.ts).

   One clone of the migrated template, business clock pinned at Monday 14 Sep 2026 09:00Z.

     FRESH   before any fixture or refresh: the view is empty, its stamp is absent, and
             weeklyValue says "not yet refreshed" with no points — never a made-up date.
     WORLDS  five weeks of executed slices on azure_foundry, one per k-rule case:
               24 Aug  6 sellers, the largest at exactly 30 %        → a value (the bound is ≤)
               31 Aug  5 sellers, 20 % each (USD)                    → a value
                       1 seller (TRY), the same week                 → withheld, judged apart
               07 Sep  4 sellers, 5 slices, largest 25 %             → withheld (sellers, not slices)
               14 Sep  6 sellers, one at 31 %                        → withheld (share)
             then ops.refresh_all(). Asserts the view as app_tenant (identical for every tenant
             and for none — a REFERENCE relation), the matview behind it 42501, the columns
             (no count since 0051 — SECURITY-R2 SEC2-042 — and no party, rate, tenant_id or k
             diagnostics), the grants, the stamp, weeklyValue's window and shape, and that every
             `reapply-after: 0014` file re-run (what scripts/db-reset.ts does after 0014) leaves
             the refresh and the view correct.

   The application module reads DATABASE_URL at import, so the clone's URLs are installed
   before it is imported (dynamic import in beforeAll), as in tests/db/market-instruments. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { dec } from '@/domain/decimal'
import type { TenantContext } from '@/lib/auth/session'
import { testDatabase, type Sql } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant, type TenantRow } from '../helpers/factories'

const db = testDatabase('market_weekly_value')

const EPOCH = '2026-09-14T09:00:00.000Z'
const LATER = '2026-09-15T09:00:00.000Z'
const MIGRATIONS = join(__dirname, '..', '..', 'db', 'migrations')

async function stateOf(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return (e as { code?: string }).code ?? 'no-sqlstate'
  }
}

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

function superuserOnClone(): string {
  if (process.env.DATABASE_SUPERUSER_URL) return onClone(process.env.DATABASE_SUPERUSER_URL)
  const u = new URL(process.env.DATABASE_MIGRATOR_URL as string)
  u.username = 'postgres'
  u.password = 'postgres'
  u.pathname = `/${db.name}`
  return u.toString()
}

async function setClock(iso: string): Promise<void> {
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${iso}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
}

const refresh = (sql: Sql) => sql`SELECT ops.refresh_all()`

type Activity = typeof import('@/lib/queries/market/activity')
let activity: Activity

/** A customer context for the tenant session; the view is reference data, so any will do. */
const asCtx = (t: TenantRow | { id: string }): TenantContext => ({
  tenantId: t.id,
  orgType: 'customer',
  dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2,
  role: 'buyer_officer',
  kybTier: 'T2',
  userId: '00000000-0000-4000-8000-000000000002',
})
const NOBODY = { id: '00000000-0000-4000-8000-000000000001' }

beforeAll(async () => {
  Object.assign(process.env, {
    DATABASE_URL: onClone(process.env.DATABASE_URL),
    DATABASE_MIGRATOR_URL: onClone(process.env.DATABASE_MIGRATOR_URL),
    DATABASE_AUTH_URL: onClone(process.env.DATABASE_AUTH_URL),
    DATABASE_SUPERUSER_URL: superuserOnClone(),
  })
  activity = await import('@/lib/queries/market/activity')
  await setClock(EPOCH)
}, 60_000)

/* ── FRESH ────────────────────────────────────────────────────────────────────────────── */

describe('a migrated, unseeded, unrefreshed database', () => {
  it('reads an empty view and no stamp — weeklyValue is "not yet refreshed", never a made-up date', async () => {
    const rows = await db.as('app_tenant', { tenantId: NOBODY.id }, (tx) => tx`SELECT * FROM market.v_weekly_value`)
    expect(rows.length).toBe(0)
    const stamp = await db.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM ops.matview_refresh WHERE relation IN ('market.v_weekly_value', 'market.mv_weekly_value')`
    expect(stamp[0].n).toBe(0)
    expect(await activity.weeklyValue(asCtx(NOBODY), 'azure_foundry', 12)).toEqual({ provider: 'azure_foundry', points: [], refreshedAt: null })
  })
})

/* ── WORLDS ───────────────────────────────────────────────────────────────────────────── */

let usdBuyer: TenantRow
let tryBuyer: TenantRow
const sellers: TenantRow[] = []

/** One seller, one executed slice per entry of `units` (each on its own listing), all executed
 *  at `executedAt`. Face value per slice = units × 120 (the factory's committed rate). */
async function sells(currency: 'USD' | 'TRY', executedAt: string, units: string[]): Promise<void> {
  const tr = currency === 'TRY' ? ({ jurisdiction: 'TR', taxResidency: 'TR' } as const) : {}
  const seller = await makeTenant(db, { kybTier: 'T2', ...tr })
  sellers.push(seller)
  const rule = await makeInstrumentRule(db)
  const commitment = await makeCommitment(db, seller.id)
  const ids: string[] = []
  for (const u of units) {
    const listing = await makeListing(db, seller.id, commitment, rule, {
      state: 'listed',
      units: u,
      settlementCurrency: currency,
      ...(currency === 'TRY' ? { jurisdictionPair: 'TR-TR', book: 'try_domestic' } : {}),
    })
    ids.push(await makeSlice(db, listing, seller.id, (currency === 'TRY' ? tryBuyer : usdBuyer).id, { state: 'executed', units: u }))
  }
  await db.admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica')
    await tx`UPDATE market.slice SET executed_at = ${executedAt}::timestamptz WHERE id = ANY (${ids}::uuid[])`
  })
}

type ViewRow = { week_start: string; provider: string; currency: string; face_value: string | null; withheld: boolean }
const readView = (tenantId: string | null) =>
  db.as('app_tenant', { tenantId }, (tx) =>
    tx<ViewRow[]>`SELECT to_char(week_start, 'YYYY-MM-DD') AS week_start, provider::text AS provider, currency,
                         face_value::text AS face_value, withheld
                    FROM market.v_weekly_value ORDER BY 1, 3`,
  )

/** The expected rows, face value compared as a Decimal (the view's scale is the product's). */
const EXPECTED: { week_start: string; currency: string; face_value: string | null; withheld: boolean }[] = [
  { week_start: '2026-08-24', currency: 'USD', face_value: '12000', withheld: false },
  { week_start: '2026-08-31', currency: 'TRY', face_value: null, withheld: true },
  { week_start: '2026-08-31', currency: 'USD', face_value: '60000', withheld: false },
  { week_start: '2026-09-07', currency: 'USD', face_value: null, withheld: true },
  { week_start: '2026-09-14', currency: 'USD', face_value: null, withheld: true },
]

function expectRows(rows: ViewRow[]): void {
  expect(rows.map((r) => ({ ...r, face_value: r.face_value === null ? null : dec(r.face_value).toString() }))).toEqual(
    EXPECTED.map((e) => ({ ...e, provider: 'azure_foundry' })),
  )
}

describe('market.v_weekly_value (0043, 0051) — the value only inside the house k, and no count', () => {
  beforeAll(async () => {
    usdBuyer = await makeTenant(db, { kybTier: 'T2' })
    tryBuyer = await makeTenant(db, { kybTier: 'T2', jurisdiction: 'TR', taxResidency: 'TR' })
    // 24 Aug — six sellers, the largest at exactly 30 % (30 of 100 units): passes, ≤ is the bound.
    await sells('USD', '2026-08-25T10:00:00Z', ['30.000000'])
    for (let i = 0; i < 5; i++) await sells('USD', '2026-08-26T10:00:00Z', ['14.000000'])
    // 31 Aug — five sellers at 20 % each in USD; one lone seller in TRY the same week.
    for (let i = 0; i < 5; i++) await sells('USD', '2026-09-01T10:00:00Z', ['100.000000'])
    await sells('TRY', '2026-09-02T10:00:00Z', ['100.000000'])
    // 07 Sep — four sellers, five slices (one seller sells twice), largest share 25 %.
    await sells('USD', '2026-09-08T10:00:00Z', ['50.000000', '50.000000'])
    for (let i = 0; i < 3; i++) await sells('USD', '2026-09-09T10:00:00Z', ['100.000000'])
    // 14 Sep — six sellers, one at 31 % (31 of 100 units).
    await sells('USD', '2026-09-14T07:00:00Z', ['31.000000'])
    for (let i = 0; i < 5; i++) await sells('USD', '2026-09-14T08:00:00Z', ['13.800000'])
  }, 180_000)

  it('stays empty until the refresh materialises it (the matview is a snapshot, not a live view)', async () => {
    expect(await readView(usdBuyer.id)).toEqual([])
  })

  it('reads identically as every tenant and as no tenant: value only where ≥ 5 sellers and ≤ 30 %', async () => {
    await refresh(db.migrator)
    for (const t of [usdBuyer.id, tryBuyer.id, sellers[0].id, sellers[sellers.length - 1].id, null]) {
      expectRows(await readView(t))
    }
  })

  it('the matview agrees with market.v_weekly_activity on the slice count of every week it prints (one refresh, one snapshot)', async () => {
    // Read under the matview (staff), because the tenant view withholds a failing week's count.
    const value = await db.migrator<{ w: string; n: number }[]>`SELECT to_char(week_start, 'YYYY-MM-DD') AS w, sum(slices_executed)::int AS n FROM market.mv_weekly_value GROUP BY 1 ORDER BY 1`
    const counts = await db.as('app_tenant', { tenantId: usdBuyer.id }, async (tx) =>
      tx<{ w: string; n: number | null }[]>`SELECT to_char(week_start, 'YYYY-MM-DD') AS w, slices_executed AS n FROM market.v_weekly_activity ORDER BY 1`,
    )
    // 0045 (SECURITY-R1 SEC-021 / F-4): the tenant's count prints only where the whole week
    // clears the house k in every currency; otherwise it is withheld (NULL) — never a
    // different number. Here only 24 Aug clears it.
    expect(counts.map((c) => c.w)).toEqual(value.map((v) => v.w))
    for (const c of counts) if (c.n !== null) expect(c.n).toBe(value.find((v) => v.w === c.w)?.n)
    expect(counts.filter((c) => c.n === null).map((c) => c.w)).toEqual(['2026-08-31', '2026-09-07', '2026-09-14'])
  })

  it('a withheld week prints no value, and no row prints a per-currency count (0051, SEC2-042) — a thin book is never named by its count', async () => {
    const rows = await db.as('app_tenant', { tenantId: usdBuyer.id }, async (tx) =>
      tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.v_weekly_value WHERE withheld AND face_value IS NOT NULL`,
    )
    expect(rows[0].n).toBe(0)
    const count = await stateOf(db.as('app_tenant', { tenantId: usdBuyer.id }, (tx) => tx`SELECT slices_executed FROM market.v_weekly_value LIMIT 1`))
    expect(count).toBe('42703')
  })

  it('withholds on the seller count, not the slice count: four sellers with five slices stay withheld', async () => {
    const [mv] = await db.migrator<{ slices_executed: number; seller_count: number; share: string }[]>`
      SELECT slices_executed, seller_count, max_seller_share::text AS share
        FROM market.mv_weekly_value WHERE week_start = '2026-09-07'`
    expect(mv.slices_executed).toBe(5)
    expect(mv.seller_count).toBe(4)
    expect(dec(mv.share).toString()).toBe('0.25')
  })

  it('withholds on the share: six sellers, one at 31 %', async () => {
    const [mv] = await db.migrator<{ seller_count: number; share: string }[]>`
      SELECT seller_count, max_seller_share::text AS share FROM market.mv_weekly_value WHERE week_start = '2026-09-14'`
    expect(mv.seller_count).toBe(6)
    expect(dec(mv.share).toString()).toBe('0.31')
  })

  it('exposes week, provider, currency, value and the withheld flag — no count (0051), party, rate, tenant_id or k diagnostics', async () => {
    const cols = await db.migrator<{ column_name: string; data_type: string }[]>`
      SELECT column_name, data_type FROM information_schema.columns
       WHERE table_schema = 'market' AND table_name = 'v_weekly_value' ORDER BY ordinal_position`
    expect(cols.map((c) => c.column_name)).toEqual(['week_start', 'provider', 'currency', 'face_value', 'withheld'])
    expect(Object.fromEntries(cols.map((c) => [c.column_name, c.data_type]))).toMatchObject({
      week_start: 'date',
      currency: 'text',
      face_value: 'numeric',
      withheld: 'boolean',
    })
  })

  it('keeps the matview behind it closed to app_tenant (42501)', async () => {
    const code = await stateOf(db.as('app_tenant', { tenantId: usdBuyer.id }, (tx) => tx`SELECT 1 FROM market.mv_weekly_value LIMIT 1`))
    expect(code).toBe('42501')
    const one = await stateOf(db.as('app_tenant', { tenantId: usdBuyer.id }, (tx) => tx`SELECT seller_count FROM market.mv_weekly_value LIMIT 1`))
    expect(one).toBe('42501')
  })

  it('runs as its owner — no security_invoker — and both relations are owned by the migrator', async () => {
    const rows = await db.migrator<{ rel: string; reloptions: string[] | null; owner: string; relkind: string }[]>`
      SELECT c.relnamespace::regnamespace::text || '.' || c.relname AS rel, c.reloptions, c.relowner::regrole::text AS owner, c.relkind::text AS relkind
        FROM pg_class c WHERE c.oid IN ('market.v_weekly_value'::regclass, 'market.mv_weekly_value'::regclass) ORDER BY 1`
    expect(rows.map((r) => [r.rel, r.relkind, r.owner])).toEqual([
      ['market.mv_weekly_value', 'm', 'app_migrator'],
      ['market.v_weekly_value', 'v', 'app_migrator'],
    ])
    expect((rows[1].reloptions ?? []).some((o) => o.startsWith('security_invoker'))).toBe(false)
  })

  it('grants the view to app_tenant, app_staff and app_regulator (SELECT only), the matview to staff and regulator only, and nothing to app_index', async () => {
    const [g] = await db.migrator<Record<string, boolean>[]>`
      SELECT has_table_privilege('app_tenant', 'market.v_weekly_value', 'SELECT') AS t_view,
             has_table_privilege('app_staff', 'market.v_weekly_value', 'SELECT') AS s_view,
             has_table_privilege('app_regulator', 'market.v_weekly_value', 'SELECT') AS r_view,
             has_table_privilege('app_index', 'market.v_weekly_value', 'SELECT') AS i_view,
             has_table_privilege('app_tenant', 'market.v_weekly_value', 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') AS t_write,
             has_table_privilege('app_tenant', 'market.mv_weekly_value', 'SELECT') AS t_mv,
             has_table_privilege('app_staff', 'market.mv_weekly_value', 'SELECT') AS s_mv,
             has_table_privilege('app_regulator', 'market.mv_weekly_value', 'SELECT') AS r_mv,
             has_table_privilege('app_index', 'market.mv_weekly_value', 'SELECT') AS i_mv`
    expect(g).toEqual({ t_view: true, s_view: true, r_view: true, i_view: false, t_write: false, t_mv: false, s_mv: true, r_mv: true, i_mv: false })
  })

  it('stamps the matview and the view at ops.now(), beside every stamp 0042 writes, and moves them on the next refresh', async () => {
    const stamps = await db.as('app_tenant', { tenantId: tryBuyer.id }, (tx) =>
      tx<{ relation: string; at: string }[]>`
        SELECT relation, to_char(refreshed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS at
          FROM ops.matview_refresh ORDER BY relation`)
    expect(stamps.map((s) => s.relation)).toEqual([
      'desk.mv_pipeline',
      'market.mv_market_five',
      'market.mv_weekly_dashboard',
      'market.mv_weekly_value',
      'market.v_weekly_activity',
      'market.v_weekly_value',
      'register.mv_committed_position',
      'register.mv_consumption_path',
      'register.mv_effective_price',
      'register.mv_stranding',
    ])
    expect(new Set(stamps.map((s) => s.at))).toEqual(new Set([EPOCH]))
    const write = await stateOf(db.as('app_tenant', { tenantId: usdBuyer.id }, (tx) =>
      tx`UPDATE ops.matview_refresh SET refreshed_at = now() WHERE relation = 'market.v_weekly_value'`))
    expect(write).toBe('42501')
  })
})

/* ── the read path ─────────────────────────────────────────────────────────────────────── */

describe('weeklyValue(ctx, provider, weeks) — the tenant session over the view', () => {
  it('returns the window ending in the current ISO week, week then currency, value as a decimal string or null', async () => {
    const r = await activity.weeklyValue(asCtx(usdBuyer), 'azure_foundry', 4)
    expect(r.provider).toBe('azure_foundry')
    expect(r.refreshedAt).toBe(EPOCH)
    expect(r.points.map((p) => ({ ...p, faceValue: p.faceValue === null ? null : dec(p.faceValue).toString() }))).toEqual(
      EXPECTED.map((e) => ({ weekStart: e.week_start, currency: e.currency, faceValue: e.face_value, withheld: e.withheld })),
    )
    for (const p of r.points) {
      // No count leaves this read (SEC2-042): the weekly count is weeklyActivity's alone.
      expect(Object.keys(p).sort()).toEqual(['currency', 'faceValue', 'weekStart', 'withheld'])
      if (p.faceValue !== null) expect(p.faceValue).toMatch(/^\d+(\.\d+)?$/)
      expect(p.withheld).toBe(p.faceValue === null)
    }
  })

  it('narrows to the current week, and to nothing for a provider with no executed slice', async () => {
    const one = await activity.weeklyValue(asCtx(tryBuyer), 'azure_foundry', 1)
    expect(one.points.map((p) => [p.weekStart, p.currency, p.withheld])).toEqual([['2026-09-14', 'USD', true]])
    const three = await activity.weeklyValue(asCtx(tryBuyer), 'azure_foundry', 3)
    expect(three.points.map((p) => p.weekStart)).toEqual(['2026-08-31', '2026-08-31', '2026-09-07', '2026-09-14'])
    const vertex = await activity.weeklyValue(asCtx(tryBuyer), 'google_vertex', 12)
    expect(vertex).toEqual({ provider: 'google_vertex', points: [], refreshedAt: EPOCH })
  })

  it('carries the stamp of a later refresh, and never a withheld value', async () => {
    await setClock(LATER)
    await refresh(db.migrator)
    const r = await activity.weeklyValue(asCtx(NOBODY), 'azure_foundry', 12)
    expect(r.refreshedAt).toBe(LATER)
    expect(r.points.filter((p) => p.withheld).every((p) => p.faceValue === null)).toBe(true)
    await setClock(EPOCH)
  })
})

/* ── re-applying after 0014 ───────────────────────────────────────────────────────────── */

describe('0043 under scripts/db-reset.ts (0014 → every `reapply-after: 0014` file, in order)', () => {
  const marked = readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .filter((f) => /^-- reapply-after: 0014\b/m.test(readFileSync(join(MIGRATIONS, f), 'utf8')))

  it('carries the marker, and runs after 0042', () => {
    expect(marked).toEqual(expect.arrayContaining(['0042_market_weekly_activity.sql', '0043_market_weekly_value.sql']))
    expect(marked.indexOf('0043_market_weekly_value.sql')).toBeGreaterThan(marked.indexOf('0042_market_weekly_activity.sql'))
  })

  it('leaves the refresh, the view and the grants correct when 0042 and then 0043 run again', async () => {
    for (const f of marked) {
      const text = readFileSync(join(MIGRATIONS, f), 'utf8')
      await db.migrator.begin((tx) => tx.unsafe(text))
    }
    const [fn] = await db.migrator<{ src: string }[]>`SELECT prosrc AS src FROM pg_proc WHERE oid = 'ops.refresh_all()'::regprocedure`
    expect(fn.src).toContain('REFRESH MATERIALIZED VIEW market.mv_weekly_value')
    expect(fn.src).toContain('REFRESH MATERIALIZED VIEW market.mv_weekly_dashboard')
    expect(fn.src).toContain("'market.v_weekly_value'")
    await refresh(db.migrator)
    expectRows(await readView(usdBuyer.id))
    const code = await stateOf(db.as('app_tenant', { tenantId: usdBuyer.id }, (tx) => tx`SELECT 1 FROM market.mv_weekly_value LIMIT 1`))
    expect(code).toBe('42501')
  })
})
