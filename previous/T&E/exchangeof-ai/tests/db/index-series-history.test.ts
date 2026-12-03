/* Who reads which published days, stated in the database (0706_index_series_history.sql,
   widened by 0707_index_history_verified_customers.sql; CHARTS-SPEC §2.4 M-1, §0.1 F-2 and S-1;
   founder answer 1, 25 Sep 2026: decisions/charts-audience.md §4, §9), against a real Postgres
   clone seeded with reference, tenants, auth and the index area.

     M-1   `index.v_series_history` (the SCREEN) returns every published day to a licensed
           organisation (Anadolu Enerji: feed; Bosphorus: terminal), to a PERSON of a verified customer
           organisation (Northwind T2, the personal account T1 — a customer at KYB T1 or higher, not
           suspended), to app_index and to app_regulator — and to every other session (the
           signed-out reader, a provider, a desk seat even with a customer's tenant id, a
           verified customer's session with no person in it) one or two rows per series: the
           latest day and the latest unflagged day. `index.history_visible()` agrees with
           lib/queries/index/public.ts `hasHistoryLicence` for every seeded tenant without a
           person, and with the licence OR domain/identity/kyb.ts `isVerifiedCustomer` with one.
           A T0 customer made by this file follows compliance's tier and the suspension.
     LOCK  `index.v_licensed_history` (0707, the history API's door) returns every day to a
           licensed organisation and nothing to anyone else — a verified customer included (Q-F7);
           app_staff, app_index and app_regulator hold no grant on it.
     F-2   app_tenant and app_staff get 42501 on `v_public_headline` (every day, unlicensed) and on
           `published_series_point` (the percentiles, 0705).
     S-1   the seed leaves Series B at least 30 published days, at least two of them assessments —
           one by count, one by concentration — no day whose print set differs from the day
           before by exactly one print, and every stored value reproducible from its stored inputs.
     READERS  the chart readers and the history route's readers, through the real sessions: a
           licensee's days are the licensee's, a verified customer's chart has every day and its
           API reads none, an unentitled tenant's are the free days whatever the caller asked for;
           `chartableSeriesIn` answers codes, in the caller's own session.
     0709  SECURITY-R2 SEC2-044: the view's rows are 0707's, but `basis_composition`,
           `attribution` and `flag_reason` print only to app_index, app_regulator and a licensed
           tenant, or on a series' latest day — a verified customer's person (Northwind) reads
           NULL in all three on every other day; Anadolu Enerji reads them, and so does the API.
           SEC2-051: `index.history_licensed()` is false for a suspended licensee.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before
   they are imported (dynamic imports in beforeAll). One seeded clone for the whole file. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { id } from '../../db/seed/ids'
import type { KybTier, OrgType } from '../../domain/enums'
import { isVerifiedCustomer } from '../../domain/identity/kyb'
import { withDatabase } from '../../lib/db/migrate'
import { testDatabase } from '../helpers/db'

vi.mock('server-only', () => ({}))

const db = testDatabase('index_series_history')

const SERIES_B = id('index:series:B')
const CODE_B = 'TE.openai_gc.us-east.D2.6-12'
/** Series A, published since the demo set (round 3, Stage 3): the demo seller's capacity has a chart. */
const CODE_A = 'TE.azure_ptu.westeurope.D2.6-12'
const tenant = (k: string) => id(`tenant:${k}`)
const user = (k: string) => id(`user:${k}`)
/** A customer made by this file at T0 — never in the shared seed: the k-rules and the provider
 *  briefing count the seeded customers (decisions/charts-audience.md §9). */
const T0_CUSTOMER = '0e0e0e0e-0707-4707-8707-000000000001'
/** Any person: the database reads only that a session carries one (`core.current_user()`). */
const T0_PERSON = '0e0e0e0e-0707-4707-8707-000000000002'

async function stateOf(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return (e as { code?: string }).code ?? 'no-sqlstate'
  }
}

type Mod = {
  client: typeof import('@/lib/db/client')
  pub: typeof import('@/lib/queries/index/public')
  charts: typeof import('@/lib/queries/charts/index')
  ref: typeof import('@/lib/queries/charts/reference')
  forr: typeof import('@/lib/charts/for')
  sql: typeof import('@/lib/queries/index/sql')
  read: typeof import('@/lib/queries/index/read')
  assessment: typeof import('@/lib/index/assessment')
  jobs: typeof import('@/lib/jobs/index')
}
let m: Mod

/** Rows of v_series_history per series code, as one runtime role in one session. */
async function rowsPerSeries(role: 'app_tenant' | 'app_staff' | 'app_index' | 'app_regulator', ctx: { tenantId?: string | null; userId?: string | null }): Promise<Record<string, number>> {
  const got = await db.as(role, ctx, (tx) => tx<{ code: string; n: number }[]>`SELECT code, count(*)::int AS n FROM index.v_series_history GROUP BY code ORDER BY code`)
  return Object.fromEntries(got.map((r) => [r.code, r.n]))
}

/** Published days per series, the latest revision each, as the migrator (every row). */
let publishedDays: Record<string, number> = {}

beforeAll(async () => {
  process.env.DATABASE_URL = withDatabase(process.env.DATABASE_URL as string, db.name)
  const migratorWas = process.env.DATABASE_MIGRATOR_URL as string
  process.env.DATABASE_MIGRATOR_URL = withDatabase(migratorWas, db.name)
  if (process.env.DATABASE_AUTH_URL) process.env.DATABASE_AUTH_URL = withDatabase(process.env.DATABASE_AUTH_URL, db.name)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  const { runSeed } = await import('../../db/seed/index')
  await runSeed({ only: ['reference', 'tenants', 'auth', 'index-area'], log: () => {} })
  m = {
    client: await import('@/lib/db/client'),
    pub: await import('@/lib/queries/index/public'),
    charts: await import('@/lib/queries/charts/index'),
    ref: await import('@/lib/queries/charts/reference'),
    forr: await import('@/lib/charts/for'),
    sql: await import('@/lib/queries/index/sql'),
    read: await import('@/lib/queries/index/read'),
    assessment: await import('@/lib/index/assessment'),
    jobs: await import('@/lib/jobs/index'),
  }
  await m.client.loadClockOverride()
  const got = await db.migrator<{ code: string; n: number }[]>`
    SELECT s.code, count(DISTINCT p.as_of)::int AS n FROM index.series_point p JOIN index.series s ON s.id = p.series_id
     WHERE p.published_at IS NOT NULL AND p.value IS NOT NULL AND p.n_tx > 0 GROUP BY s.code`
  publishedDays = Object.fromEntries(got.map((r) => [r.code, r.n]))
}, 300_000)

afterAll(async () => {
  // The clone is dropped after the file; the T0 organisation is removed first all the same, so no
  // later reader of this clone counts it.
  await db.migrator
    .begin(async (tx) => {
      await tx`DELETE FROM compliance.kyb_check WHERE tenant_id = ${T0_CUSTOMER}`
      await tx`DELETE FROM core.tenant WHERE id = ${T0_CUSTOMER}`
      await tx`DELETE FROM auth.organization WHERE id = ${T0_CUSTOMER}`
    })
    .catch(() => {})
  await m?.client.closeDb()
})

describe('M-1 · who reads which published days', () => {
  it('the seed publishes a history for Series B, ten days for A (the demo set, Stage 3), and a short one for C', () => {
    expect(publishedDays[CODE_B]).toBeGreaterThanOrEqual(30)
    expect(publishedDays[CODE_A]).toBe(10)
    expect(publishedDays['TE.neocloud_top.us-east.D2.0-3']).toBe(2)
  })

  it('the signed-out reader, a provider, a desk seat and a verified customer with no person each see one or two rows per series', async () => {
    const sessions = [
      await rowsPerSeries('app_tenant', { tenantId: null, userId: null }),
      await rowsPerSeries('app_tenant', { tenantId: tenant('provider-azure'), userId: user('provider-azure-authority') }),
      await rowsPerSeries('app_staff', { tenantId: null, userId: user('staff-desk') }),
      // C10: a desk seat with a tenant id set is still staff — the licence and the verification are a tenant's.
      await rowsPerSeries('app_staff', { tenantId: tenant('anadolu-enerji'), userId: user('staff-desk') }),
      await rowsPerSeries('app_staff', { tenantId: tenant('northwind'), userId: user('staff-desk') }),
      // A tenant-scoped read with no person (a job, asTenantId) does not open the verified path.
      await rowsPerSeries('app_tenant', { tenantId: tenant('northwind'), userId: null }),
    ]
    for (const s of sessions) {
      expect(Object.keys(s).sort()).toEqual(Object.keys(publishedDays).sort())
      for (const n of Object.values(s)) {
        expect(n).toBeGreaterThanOrEqual(1)
        expect(n).toBeLessThanOrEqual(2)
      }
    }
  })

  it('the free rows are exactly the latest day and the latest unflagged day', async () => {
    const got = await db.as('app_tenant', { tenantId: null }, (tx) =>
      tx<{ as_of: string; flagged: boolean }[]>`SELECT to_char(as_of, 'YYYY-MM-DD') AS as_of, flagged FROM index.v_series_history WHERE code = ${CODE_B} ORDER BY as_of`)
    const [latest] = await db.migrator<{ as_of: string }[]>`
      SELECT to_char(max(as_of), 'YYYY-MM-DD') AS as_of FROM index.series_point WHERE series_id = ${SERIES_B} AND published_at IS NOT NULL`
    // Series B's last day is an index day: the latest day IS the latest unflagged day.
    expect(got).toEqual([{ as_of: latest!.as_of, flagged: false }])
  })

  it('Anadolu Enerji (feed) and Bosphorus (terminal) see every published day', async () => {
    expect(await rowsPerSeries('app_tenant', { tenantId: tenant('anadolu-enerji'), userId: user('anadolu-enerji-owner') })).toEqual(publishedDays)
    expect(await rowsPerSeries('app_tenant', { tenantId: tenant('bosphorus'), userId: user('bosphorus-owner') })).toEqual(publishedDays)
  })

  it('a person of a verified customer (Northwind T2, the personal account T1, no licence) sees every published day (founder answer 1)', async () => {
    expect(await rowsPerSeries('app_tenant', { tenantId: tenant('northwind'), userId: user('northwind-owner') })).toEqual(publishedDays)
    expect(await rowsPerSeries('app_tenant', { tenantId: tenant('personal-tr'), userId: user('personal-tr-owner') })).toEqual(publishedDays)
  })

  it('a T0 customer sees the free days; after compliance grants T1 every day; once suspended the free days again', async () => {
    // The organisation and its tenant row in one transaction, as createTenant() makes them (ADR-11).
    await db.migrator.begin(async (tx) => {
      await tx`INSERT INTO auth.organization (id, name, slug) VALUES (${T0_CUSTOMER}, 'Zero Tier Test Ltd', 'zero-tier-0707')`
      await tx`
        INSERT INTO core.tenant (id, slug, display_name, org_type, kyb_tier, jurisdiction, tax_residency, registered_address, primary_timezone)
        VALUES (${T0_CUSTOMER}, 'zero-tier-0707', 'Zero Tier Test Ltd', 'customer', 'T0', 'GB', 'GB',
                ${tx.json({ line1: '1 Test Street', city: 'London', postcode: 'EC1A 1AA', country: 'GB' })}, 'Europe/London')`
    })
    const person = { tenantId: T0_CUSTOMER, userId: T0_PERSON }
    const days = async () => (await rowsPerSeries('app_tenant', person))[CODE_B]!
    expect(await days()).toBeLessThanOrEqual(2)
    // The gate follows compliance's tier: a check that grants T1 is what opens it.
    await db.migrator`INSERT INTO compliance.kyb_check (tenant_id, tier_requested, tier_granted, status) VALUES (${T0_CUSTOMER}, 'T1', 'T1', 'cleared')`
    expect(await days()).toBe(publishedDays[CODE_B])
    await db.migrator`UPDATE core.tenant SET admin_suspended_at = now(), admin_suspended_reason = 'test: 0707 suspension' WHERE id = ${T0_CUSTOMER}`
    expect(await days()).toBeLessThanOrEqual(2)
  })

  it('the tenant cannot raise its own tier: the gate reads compliance’s column, which app_tenant cannot write', async () => {
    const nw = { tenantId: tenant('northwind'), userId: user('northwind-owner') }
    expect(await stateOf(db.as('app_tenant', nw, (tx) => tx`UPDATE core.tenant SET kyb_tier = 'T3' WHERE id = ${tenant('northwind')}`))).toBe('42501')
    expect(
      await stateOf(db.as('app_tenant', nw, (tx) => tx`INSERT INTO compliance.kyb_check (tenant_id, tier_requested, tier_granted, status) VALUES (${tenant('northwind')}, 'T3', 'T3', 'cleared')`)),
    ).not.toBeNull()
  })

  it('the index administrator and the regulator see every published day', async () => {
    expect(await rowsPerSeries('app_index', { userId: user('index-admin') })).toEqual(publishedDays)
    expect(await rowsPerSeries('app_regulator', { userId: user('regulator-reader') })).toEqual(publishedDays)
  })

  it('holds one row per day — the latest published revision — and only real observations', async () => {
    const [dup] = await db.as('app_regulator', {}, (tx) => tx<{ n: number }[]>`
      SELECT count(*)::int AS n FROM (SELECT series_id, as_of FROM index.v_series_history GROUP BY 1, 2 HAVING count(*) > 1) d`)
    expect(dup!.n).toBe(0)
    const [revised] = await db.as('app_regulator', {}, (tx) => tx<{ revision_no: number; value: string }[]>`
      SELECT revision_no, value::text AS value FROM index.v_series_history WHERE code = ${CODE_B} ORDER BY as_of DESC LIMIT 1`)
    expect(revised!.revision_no).toBe(1)
    const [bad] = await db.as('app_regulator', {}, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM index.v_series_history WHERE value IS NULL OR n_tx <= 0`)
    expect(bad!.n).toBe(0)
  })

  it('index.history_visible() agrees with hasHistoryLicence for every seeded tenant', async () => {
    const tenants = await db.migrator<{ id: string; slug: string }[]>`SELECT id::text, slug FROM core.tenant WHERE org_type IN ('customer', 'provider') ORDER BY slug`
    // the demo set's four customers and its provider (round 3, Stage 3), beside this file's T0 one
    expect(tenants.filter((t) => t.id !== T0_CUSTOMER)).toHaveLength(5)
    const licensed: string[] = []
    for (const t of tenants) {
      const [db1] = await db.as('app_tenant', { tenantId: t.id }, (tx) => tx<{ v: boolean; l: boolean }[]>`SELECT index.history_visible() AS v, index.history_licensed() AS l`)
      const app = await m.pub.hasHistoryLicence(t.id, null)
      expect(db1!.v, t.slug).toBe(app)
      expect(db1!.l, t.slug).toBe(app)
      if (app) licensed.push(t.id)
    }
    expect(licensed.sort()).toEqual([tenant('bosphorus'), tenant('anadolu-enerji')].sort())
  })

  it('with a person: history_visible() is the licence OR a verified customer, for every seeded tenant — the app’s isVerifiedCustomer and the database agree', async () => {
    const tenants = await db.migrator<{ id: string; slug: string; org_type: OrgType; kyb_tier: KybTier; suspended: boolean }[]>`
      SELECT id::text, slug, org_type::text AS org_type, kyb_tier::text AS kyb_tier, admin_suspended_at IS NOT NULL AS suspended
        FROM core.tenant WHERE org_type IN ('customer', 'provider') AND id <> ${T0_CUSTOMER} ORDER BY slug`
    const opened: string[] = []
    for (const t of tenants) {
      const [row] = await db.as('app_tenant', { tenantId: t.id, userId: T0_PERSON }, (tx) =>
        tx<{ v: boolean; c: boolean; l: boolean }[]>`SELECT index.history_visible() AS v, index.history_verified_customer() AS c, index.history_licensed() AS l`)
      const verified = isVerifiedCustomer({ orgType: t.org_type, kybTier: t.kyb_tier }) && !t.suspended
      expect(row!.c, t.slug).toBe(verified)
      expect(row!.v, t.slug).toBe(row!.l || verified)
      if (row!.v) opened.push(t.slug)
    }
    // Every seeded customer is at T1 or higher; no provider is a customer.
    expect(opened.sort()).toEqual(tenants.filter((t) => t.org_type === 'customer').map((t) => t.slug).sort())
  })

  it('history_visible() is true for app_index and app_regulator, and false for every staff session, the signed-out reader and a tenant read with no person', async () => {
    const as = async (role: 'app_tenant' | 'app_staff' | 'app_index' | 'app_regulator', tenantId: string | null, userId: string | null = null) =>
      (await db.as(role, { tenantId, userId }, (tx) => tx<{ v: boolean }[]>`SELECT index.history_visible() AS v`))[0]!.v
    expect(await as('app_index', null)).toBe(true)
    expect(await as('app_regulator', null)).toBe(true)
    expect(await as('app_staff', null)).toBe(false)
    expect(await as('app_staff', tenant('anadolu-enerji'))).toBe(false)
    // C10 and answer 5: a staff read that sets a verified customer's tenant id, with a person, is still staff.
    expect(await as('app_staff', tenant('northwind'), user('staff-desk'))).toBe(false)
    expect(await as('app_tenant', null)).toBe(false)
    expect(await as('app_tenant', tenant('northwind'))).toBe(false)
    expect(await as('app_tenant', tenant('northwind'), user('northwind-owner'))).toBe(true)
  })
})

describe('F-2 · no every-day read around the view', () => {
  it('app_tenant and app_staff get 42501 on v_public_headline and on published_series_point', async () => {
    for (const view of ['v_public_headline', 'published_series_point']) {
      const q = `SELECT count(*) FROM index.${view}`
      expect(await stateOf(db.as('app_tenant', { tenantId: tenant('anadolu-enerji') }, (tx) => tx.unsafe(q))), `${view} as a licensee`).toBe('42501')
      expect(await stateOf(db.as('app_tenant', { tenantId: null }, (tx) => tx.unsafe(q))), `${view} signed out`).toBe('42501')
      expect(await stateOf(db.as('app_staff', { userId: user('staff-desk') }, (tx) => tx.unsafe(q))), `${view} as staff`).toBe('42501')
    }
  })

  it('LOCK: v_licensed_history is the licence alone — every day to Anadolu Enerji, nothing to Northwind or the signed-out reader; no grant for staff, index or regulator', async () => {
    const count = async (ctx: { tenantId: string | null; userId: string | null }) =>
      (await db.as('app_tenant', ctx, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM index.v_licensed_history WHERE code = ${CODE_B}`))[0]!.n
    expect(await count({ tenantId: tenant('anadolu-enerji'), userId: user('anadolu-enerji-owner') })).toBe(publishedDays[CODE_B])
    expect(await count({ tenantId: tenant('northwind'), userId: user('northwind-owner') })).toBe(0)
    expect(await count({ tenantId: null, userId: null })).toBe(0)
    const q = 'SELECT count(*) FROM index.v_licensed_history'
    expect(await stateOf(db.as('app_staff', { tenantId: tenant('anadolu-enerji'), userId: user('staff-desk') }, (tx) => tx.unsafe(q)))).toBe('42501')
    expect(await stateOf(db.as('app_index', { userId: user('index-admin') }, (tx) => tx.unsafe(q)))).toBe('42501')
    expect(await stateOf(db.as('app_regulator', { userId: user('regulator-reader') }, (tx) => tx.unsafe(q)))).toBe('42501')
    const [r] = await db.migrator<Record<string, boolean>[]>`
      SELECT has_table_privilege('app_tenant', 'index.v_licensed_history', 'INSERT') AS t_write,
             EXISTS (SELECT 1 FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
                      WHERE p.oid = 'index.history_verified_customer()'::regprocedure AND x.grantee = 0) AS public_exec,
             (SELECT prosecdef FROM pg_proc WHERE oid = 'index.history_verified_customer()'::regprocedure) AS definer,
             (SELECT proconfig FROM pg_proc WHERE oid = 'index.history_verified_customer()'::regprocedure) = ARRAY['search_path=pg_catalog, pg_temp'] AS pinned`
    expect(r).toEqual({ t_write: false, public_exec: false, definer: true, pinned: true })
  })

  it('app_index and app_regulator keep v_public_headline; PUBLIC holds nothing on the new view or the licence function', async () => {
    const [r] = await db.migrator<Record<string, boolean>[]>`
      SELECT has_table_privilege('app_index', 'index.v_public_headline', 'SELECT') AS i,
             has_table_privilege('app_regulator', 'index.v_public_headline', 'SELECT') AS r,
             has_table_privilege('app_tenant', 'index.v_series_history', 'SELECT') AS t_hist,
             has_table_privilege('app_staff', 'index.v_series_history', 'SELECT') AS s_hist,
             has_table_privilege('app_tenant', 'index.v_series_history', 'INSERT') AS t_write,
             EXISTS (SELECT 1 FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
                      WHERE p.oid = 'index.history_licensed()'::regprocedure AND x.grantee = 0) AS public_exec,
             (SELECT prosecdef FROM pg_proc WHERE oid = 'index.history_licensed()'::regprocedure) AS definer,
             (SELECT proconfig FROM pg_proc WHERE oid = 'index.history_licensed()'::regprocedure) = ARRAY['search_path=pg_catalog, pg_temp'] AS pinned`
    expect(r).toEqual({ i: true, r: true, t_hist: true, s_hist: true, t_write: false, public_exec: false, definer: true, pinned: true })
  })
})

describe('S-1 · the seeded history is computed, and cannot be differenced one print at a time', () => {
  type Day = { id: string; as_of: string; n_tx: number; flagged: boolean; flag_reason: string | null; max_pair_share: string; max_contributor_share: string; inputs: string[] | null }
  let days: Day[] = []

  beforeAll(async () => {
    days = await db.migrator<Day[]>`
      SELECT d.id::text, to_char(d.as_of, 'YYYY-MM-DD') AS as_of, d.n_tx, d.flagged, d.flag_reason,
             d.max_pair_share::text AS max_pair_share, d.max_contributor_share::text AS max_contributor_share,
             (SELECT array_agg(i.market_reference_id::text ORDER BY i.market_reference_id) FROM index.series_point_input i
               WHERE i.series_point_id = d.id AND i.included) AS inputs
        FROM (SELECT DISTINCT ON (p.as_of) p.* FROM index.series_point p
               WHERE p.series_id = ${SERIES_B} AND p.published_at IS NOT NULL
               ORDER BY p.as_of, p.revision_no DESC) d
       ORDER BY d.as_of`
  })

  it('Series B: at least 30 published days', () => {
    expect(days.length).toBeGreaterThanOrEqual(30)
  })

  it('at least two assessments: one flagged by count, one by concentration with enough prints', () => {
    const flagged = days.filter((d) => d.flagged)
    expect(flagged.length).toBeGreaterThanOrEqual(2)
    expect(flagged.some((d) => d.n_tx < 5 && (d.flag_reason ?? '').includes('n_tx_below_min'))).toBe(true)
    expect(flagged.some((d) => d.n_tx >= 5 && /contributor_share_exceeded|pair_share_exceeded/.test(d.flag_reason ?? '') && !(d.flag_reason ?? '').includes('n_tx_below_min'))).toBe(true)
  })

  it('no day’s included print set differs from the previous published day’s by exactly one print', () => {
    for (let i = 1; i < days.length; i++) {
      const a = new Set(days[i - 1]!.inputs ?? [])
      const b = new Set(days[i]!.inputs ?? [])
      const diff = [...a].filter((x) => !b.has(x)).length + [...b].filter((x) => !a.has(x)).length
      expect(diff, `${days[i - 1]!.as_of} → ${days[i]!.as_of}`).not.toBe(1)
    }
  })

  it('every stored point of Series B reproduces from its stored inputs (the nightly recompute’s own check)', async () => {
    const diverged = await m.sql.asIndex(user('index-admin'), async (tx) => {
      const out: string[] = []
      const params = m.assessment.methodologyParams('ref-v0', (await m.read.methodologies(tx)).find((x) => x.version === 'ref-v0')?.params ?? null)
      const points = await db.migrator<{ id: string }[]>`SELECT id::text FROM index.series_point WHERE series_id = ${SERIES_B} AND published_at IS NOT NULL`
      for (const p of points) {
        const stored = (await m.read.pointById(tx, p.id))!
        const trail = await m.read.storedInputs(tx, p.id)
        const re = m.assessment.fromStoredInputs(trail.rows, trail.decisions, params.caps).draft
        const cmp = m.jobs.compareRecompute(stored, { value: re.value, nTx: re.nTx, nPairs: re.nPairs, flagged: re.flagged })
        if (cmp.diverged) out.push(`${stored.asOf} r${stored.revisionNo}: ${cmp.reasons.join(',')}`)
      }
      return out
    })
    expect(diverged).toEqual([])
  })
})

describe('the readers, through the real sessions', () => {
  it('the history route’s reader: a licensee gets every day; a verified customer without a licence gets none (the second lock, Q-F7)', async () => {
    const lake = await m.pub.history(tenant('anadolu-enerji'), user('anadolu-enerji-owner'), CODE_B, 1000)
    expect(lake).toHaveLength(publishedDays[CODE_B]!)
    expect(await m.pub.history(tenant('northwind'), user('northwind-owner'), CODE_B, 1000)).toEqual([])
    expect(await m.pub.history(tenant('provider-azure'), user('provider-azure-authority'), CODE_B, 1000)).toEqual([])
  })

  it('pointOn: an earlier day for a licensee, nothing for an unlicensed organisation or the anonymous reader', async () => {
    const early = (await db.migrator<{ d: string }[]>`SELECT to_char(min(as_of), 'YYYY-MM-DD') AS d FROM index.series_point WHERE series_id = ${SERIES_B} AND published_at IS NOT NULL`)[0]!.d
    expect((await m.pub.pointOn({ tenantId: tenant('anadolu-enerji'), userId: user('anadolu-enerji-owner') }, CODE_B, early)).point?.asOf).toBe(early)
    expect((await m.pub.pointOn({ tenantId: tenant('northwind'), userId: user('northwind-owner') }, CODE_B, early)).point).toBeNull()
    expect((await m.pub.pointOn(null, CODE_B, early)).point).toBeNull()
    // The headline is still free for everyone.
    const head = await m.pub.currentHeadline(CODE_B)
    expect(head?.nTx).toBe(7)
    expect(head?.counterparties).toBe(12)
    expect((await m.pub.publishedSeries()).map((p) => p.code)).toContain(CODE_B)
  })

  it('fixingHistory: every day for the licensee and for a verified customer, ascending, as FixingPoints; the free days only for a provider', async () => {
    const lake = await m.charts.fixingHistory({ kind: 'tenant', tenantId: tenant('anadolu-enerji'), userId: user('anadolu-enerji-owner') }, CODE_B)
    expect(lake.points).toHaveLength(publishedDays[CODE_B]!)
    expect(lake.truncated).toBe(false)
    for (let i = 1; i < lake.points.length; i++) expect(lake.points[i]!.t > lake.points[i - 1]!.t).toBe(true)
    expect(Object.keys(lake.points[0]!).sort()).toEqual(['cp', 'flagged', 'mv', 'n', 'pairs', 'publishedAt', 'revisedAt', 't', 'v'])
    expect(lake.points.filter((p) => p.flagged).length).toBeGreaterThanOrEqual(2)
    // A verified customer's chart reader: every day (founder answer 1).
    const north = await m.charts.fixingHistory({ kind: 'tenant', tenantId: tenant('northwind'), userId: user('northwind-owner') }, SERIES_B)
    expect(north.points).toHaveLength(publishedDays[CODE_B]!)
    // Even a reader that skipped the entitlement gets the free days only: the database decides.
    const provider = await m.charts.fixingHistory({ kind: 'tenant', tenantId: tenant('provider-azure'), userId: user('provider-azure-authority') }, SERIES_B)
    expect(provider.points.length).toBeLessThanOrEqual(2)
  })

  it('chartableSeriesIn: in a verified customer’s own session, the codes with six varied days; in a stranger’s, none', async () => {
    const codes = [CODE_B, 'TE.neocloud_top.us-east.D2.0-3', 'TE.not.a.series', 'bad,code']
    const north = await m.sql.asTenant(tenant('northwind'), user('northwind-owner'), (tx) => m.charts.chartableSeriesIn(tx, codes))
    expect([...north]).toEqual([CODE_B]) // Series C has two days: thin, so no link
    // Series A's ten published days vary: it charts (the demo seller's capacity, Stage 3).
    expect([...(await m.sql.asTenant(tenant('northwind'), user('northwind-owner'), (tx) => m.charts.chartableSeriesIn(tx, [CODE_A])))]).toEqual([CODE_A])
    expect([...(await m.sql.asPublicReader((tx) => m.charts.chartableSeriesIn(tx, codes)))]).toEqual([])
    expect([...(await m.sql.asTenant(tenant('provider-azure'), user('provider-azure-authority'), (tx) => m.charts.chartableSeriesIn(tx, codes)))]).toEqual([])
    expect([...(await m.sql.asTenant(tenant('northwind'), user('northwind-owner'), (tx) => m.charts.chartableSeriesIn(tx, [])))]).toEqual([])
  })

  it('chartFor: the licensee’s payload, the index’s staff layers, the desk refused', async () => {
    const ctx = { tenantId: tenant('anadolu-enerji'), orgType: 'customer', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, role: 'owner', kybTier: 'T2', userId: user('anadolu-enerji-owner') } as const
    const licensee = { kind: 'tenant', tenantId: tenant('anadolu-enerji'), userId: user('anadolu-enerji-owner'), orgType: 'customer', orgName: 'Anadolu Enerji A.Ş.', verified: true, historyLicence: true, marketSeat: true, canVerify: true, ctx } as const
    const r = await m.forr.chartFor(licensee, { id: 'index.fixing', key: SERIES_B })
    if (!r.ok) throw new Error(`refused: ${r.refused}`)
    expect(r.payload).toMatchObject({ audience: 'licensee', code: CODE_B, provider: 'openai', unit: 'per_unit', decimals: 4, currency: 'USD', truncated: false, windowDaysByVersion: {} })
    expect(r.payload.points).toHaveLength(publishedDays[CODE_B]!)
    expect(r.payload.events.filter((e) => e.kind === 'revision')).toHaveLength(1)
    expect(r.payload.observedAt).toBe(r.payload.points.at(-1)!.publishedAt)

    const list = await m.forr.chartFor(licensee, { id: 'ref.list_rate', key: CODE_B })
    if (!list.ok) throw new Error(`refused: ${list.refused}`)
    expect(list.payload.points.map((p) => [p.v, p.kind, p.basis])).toEqual([['1.0000000000', 'posted', 'list']])

    const cmp = await m.forr.comparableFor(licensee, r.payload)
    expect(cmp.map((c) => c.code)).toContain('TE.neocloud_top.us-east.D2.0-3')
    expect(cmp.map((c) => c.code)).not.toContain(CODE_B)

    const index = { kind: 'index', userId: user('index-admin'), role: 'index_admin' } as const
    const ix = await m.forr.chartFor(index, { id: 'index.fixing', key: CODE_B })
    if (!ix.ok) throw new Error(`refused: ${ix.refused}`)
    expect(ix.payload.windowDaysByVersion).toEqual({ 'ref-v0': 30 })
    const { staff, sample } = await m.forr.indexOverlaysFor(index, CODE_B)
    if (!staff.ok || !sample.ok) throw new Error('refused')
    expect(staff.payload.points.every((p) => p.lo !== null && p.hi !== null)).toBe(true)
    expect(sample.payload.points).toHaveLength(staff.payload.points.length)
    // Series A is published since the demo set (Stage 3): the staff layers read it, and the
    // licensee's chart carries every one of its days.
    const a = await m.forr.indexOverlaysFor(index, id('index:series:A'))
    expect(a.staff.ok).toBe(true)
    const ra = await m.forr.chartFor(licensee, { id: 'index.fixing', key: id('index:series:A') })
    if (!ra.ok) throw new Error(`refused: ${ra.refused}`)
    expect(ra.payload.points).toHaveLength(publishedDays[CODE_A]!)

    expect(await m.forr.chartFor({ kind: 'staff', userId: user('staff-desk') }, { id: 'index.fixing', key: CODE_B })).toEqual({ ok: false, refused: 'customers_only' })

    // Founder answer 1: Northwind, verified and unlicensed, gets the customer audience with every day.
    const nctx = { tenantId: tenant('northwind'), orgType: 'customer', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, role: 'owner', kybTier: 'T2', userId: user('northwind-owner') } as const
    const customer = { kind: 'tenant', tenantId: tenant('northwind'), userId: user('northwind-owner'), orgType: 'customer', orgName: 'Northwind Systems Inc', verified: true, historyLicence: false, marketSeat: true, canVerify: true, ctx: nctx } as const
    const c = await m.forr.chartFor(customer, { id: 'index.fixing', key: CODE_B })
    if (!c.ok) throw new Error(`refused: ${c.refused}`)
    expect(c.payload.audience).toBe('customer')
    expect(c.payload.points).toHaveLength(publishedDays[CODE_B]!)
    expect(m.forr.capabilitiesFor(customer, c, { surface: 'series' })).toMatchObject({ technical: true, snapshot: false, stamp: null })
  })
})

describe('0709 · SEC2-044 — the licensed per-day columns follow the licence, not the rows', () => {
  type Fields = { code: string; as_of: string; latest: boolean; flagged: boolean; mix: unknown; attribution: unknown; reason: string | null }
  /** Every row of v_series_history as one session, with whether it is its series' latest day. */
  const fieldsAs = (role: 'app_tenant' | 'app_staff' | 'app_index' | 'app_regulator', ctx: { tenantId?: string | null; userId?: string | null }) =>
    db.as(role, ctx, (tx) =>
      tx<Fields[]>`
        SELECT h.code, to_char(h.as_of, 'YYYY-MM-DD') AS as_of, h.as_of = max(h.as_of) OVER (PARTITION BY h.series_id) AS latest,
               h.flagged, h.basis_composition AS mix, h.attribution, h.flag_reason AS reason
          FROM index.v_series_history h ORDER BY h.code, h.as_of`)

  it('keeps v_public_headline’s columns, name for name, type for type and in order', async () => {
    const cols = async (view: string) =>
      (await db.migrator<{ c: string }[]>`
        SELECT column_name || ':' || data_type AS c FROM information_schema.columns
         WHERE table_schema = 'index' AND table_name = ${view} ORDER BY ordinal_position`).map((r) => r.c)
    const headline = await cols('v_public_headline')
    expect(headline.length).toBeGreaterThan(20)
    expect(await cols('v_series_history')).toEqual(headline)
    expect(await cols('v_licensed_history')).toEqual(headline)
  })

  it('a verified customer’s person (Northwind, no licence) reads every day and NULL in the three fields on every day but the latest', async () => {
    const rows = await fieldsAs('app_tenant', { tenantId: tenant('northwind'), userId: user('northwind-owner') })
    expect(rows.filter((r) => r.code === CODE_B)).toHaveLength(publishedDays[CODE_B]!)
    const history = rows.filter((r) => !r.latest)
    expect(history.length).toBeGreaterThan(20)
    for (const r of history) expect({ mix: r.mix, attribution: r.attribution, reason: r.reason }, `${r.code} ${r.as_of}`).toEqual({ mix: null, attribution: null, reason: null })
    // The latest day is the free headline, and it has always carried them.
    for (const r of rows.filter((x) => x.latest)) {
      expect(r.mix, r.code).not.toBeNull()
      expect(r.attribution, r.code).not.toBeNull()
    }
  })

  it('the licensee (Anadolu Enerji), the index and the regulator read the three fields on every day', async () => {
    for (const [role, ctx] of [
      ['app_tenant', { tenantId: tenant('anadolu-enerji'), userId: user('anadolu-enerji-owner') }],
      ['app_index', { userId: user('index-admin') }],
      ['app_regulator', { userId: user('regulator-reader') }],
    ] as const) {
      const rows = await fieldsAs(role, ctx)
      expect(rows.filter((r) => r.code === CODE_B), role).toHaveLength(publishedDays[CODE_B]!)
      for (const r of rows) {
        expect(r.mix, `${role} ${r.code} ${r.as_of}`).not.toBeNull()
        expect(r.attribution, `${role} ${r.code} ${r.as_of}`).not.toBeNull()
        if (r.flagged) expect(r.reason, `${role} ${r.code} ${r.as_of}`).not.toBeNull()
      }
      // Series B carries flagged days, so the reason column is exercised, not vacuous.
      expect(rows.some((r) => r.flagged && r.reason !== null), role).toBe(true)
    }
  })

  it('a desk seat that set the licensee’s tenant id is still staff: no licensed field off the latest day', async () => {
    const rows = await fieldsAs('app_staff', { tenantId: tenant('anadolu-enerji'), userId: user('staff-desk') })
    for (const r of rows.filter((x) => !x.latest)) expect({ mix: r.mix, attribution: r.attribution, reason: r.reason }, `${r.code} ${r.as_of}`).toEqual({ mix: null, attribution: null, reason: null })
  })

  it('the history API’s door keeps them for the licensee, and the free headline keeps them for everyone', async () => {
    const lake = await m.pub.history(tenant('anadolu-enerji'), user('anadolu-enerji-owner'), CODE_B, 1000)
    expect(lake).toHaveLength(publishedDays[CODE_B]!)
    for (const p of lake) {
      expect(p.basisComposition, p.asOf).not.toBeNull()
      expect(p.attribution, p.asOf).not.toBeNull()
    }
    const head = await m.pub.currentHeadline(CODE_B)
    expect(head?.basisComposition).not.toBeNull()
    expect(head?.attribution).not.toBeNull()
  })
})

describe('0709 · SEC2-051 — a suspended licensee is not licensed', () => {
  it('history_licensed() is false while Anadolu Enerji is suspended: the free days on screen, nothing through the API’s door', async () => {
    const lake = { tenantId: tenant('anadolu-enerji'), userId: user('anadolu-enerji-owner') }
    const licensed = async () => (await db.as('app_tenant', lake, (tx) => tx<{ l: boolean }[]>`SELECT index.history_licensed() AS l`))[0]!.l
    const apiRows = async () => (await db.as('app_tenant', lake, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM index.v_licensed_history WHERE code = ${CODE_B}`))[0]!.n
    expect(await licensed()).toBe(true)
    try {
      await db.migrator`UPDATE core.tenant SET admin_suspended_at = now(), admin_suspended_reason = 'test: 0709 suspension' WHERE id = ${tenant('anadolu-enerji')}`
      expect(await licensed()).toBe(false)
      expect(await apiRows()).toBe(0)
      // Anadolu Enerji is also a customer at T1+, and 0707's verified path honours the suspension too.
      expect((await rowsPerSeries('app_tenant', lake))[CODE_B]).toBeLessThanOrEqual(2)
    } finally {
      await db.migrator`UPDATE core.tenant SET admin_suspended_at = NULL, admin_suspended_reason = NULL WHERE id = ${tenant('anadolu-enerji')}`
    }
    expect(await licensed()).toBe(true)
    expect(await apiRows()).toBe(publishedDays[CODE_B])
  })

  it('history_licensed() stays a pinned SECURITY DEFINER that PUBLIC cannot call', async () => {
    const [r] = await db.migrator<Record<string, unknown>[]>`
      SELECT (SELECT prosecdef FROM pg_proc WHERE oid = 'index.history_licensed()'::regprocedure) AS definer,
             (SELECT proconfig FROM pg_proc WHERE oid = 'index.history_licensed()'::regprocedure) = ARRAY['search_path=pg_catalog, pg_temp'] AS pinned,
             EXISTS (SELECT 1 FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
                      WHERE p.oid = 'index.history_licensed()'::regprocedure AND x.grantee = 0) AS public_exec`
    expect(r).toEqual({ definer: true, pinned: true, public_exec: false })
  })
})
