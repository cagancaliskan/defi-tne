/* Charts spec §2.7-1, §7.2 — no field beyond the reader's entitlement reaches the client.

   A field that reaches a client component is published in the flight payload. So every reader is
   run here against a stubbed transaction that returns OVER-WIDE rows — the percentiles, the
   parties, the pair key, the rank mix, the attribution, the concentration shares, a tenant id and
   a user id beside the real columns — and the points that come out must carry exactly their
   type's keys:

     FixingPoint  {t, v, n, cp, pairs, flagged, publishedAt, revisedAt, mv}
     StaffPoint   the same + {createdAt, lo, hi} — index and regulator only
     CountPoint   {t, c, open}
     StepPoint    {from, to, v, kind, basis, at}

   and a whole payload built by `chartFor` for a non-index audience must hold none of the §7.2
   keys anywhere in its JSON — the `customer` audience (a verified customer without a licence,
   founder answer 1, 25 Sep 2026) exactly as the `licensee` one. The sessions each reader opens are
   recorded too: a tenant's days are read in its own tenant session, an index seat's as the
   reader, the series record as the anonymous reader — never a staff session. And the stamped
   image stays a licensee's (`capabilitiesFor`, Q-F7). */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { COUNT_POINT_KEYS, FIXING_POINT_KEYS, STAFF_POINT_KEYS, STEP_POINT_KEYS } from '@/lib/charts/types'

// ── the stubbed database ──────────────────────────────────────────────────────────────────

/** Every key that must never reach a customer payload (spec §7.2), as the over-wide row carries it. */
const LEAKS = {
  value_p10: '0.5000000000',
  value_p90: '0.7000000000',
  seller_tenant_id: 'seller-tenant',
  buyer_tenant_id: 'buyer-tenant',
  tenant_id: 'some-tenant',
  pair_key: 'pair-key',
  contributor_tenant_id: 'contributor',
  attribution: { pricing: '0.001', mix: '0', composition: '0' },
  basis_composition: { desk_brokered: '1.0000' },
  max_pair_share: '0.4000',
  max_contributor_share: '0.3000',
  face_value: '1000000.00',
  seller_count: 5,
  max_seller_share: '0.3',
  userId: 'user-id',
}

const fixingRow = (t: string, v: string) => ({
  t, v, n: 7, cp: 12, pairs: 7, flagged: false, publishedAt: `${t}T18:00:00.000Z`, revisedAt: null, mv: 'ref-v0',
  // columns a view might grow, and every party field
  lo: '0.6100000000', hi: '0.6400000000', createdAt: `${t}T17:00:00.000Z`,
  ...LEAKS,
})

const DAYS = ['2026-09-08', '2026-09-09', '2026-09-10', '2026-09-11', '2026-09-12', '2026-09-13']

const META = {
  id: '11111111-2222-4333-8444-555555555555', code: 'TE.openai_gc.us-east.D2.6-12', name: 'OpenAI GC · US-East · D2 · 6-12 months',
  instrument: 'openai_gc', region: 'us-east', dataClass: 'D2', unit: 'per_unit', currency: 'USD', state: 'published', suspendedOn: null, delistedOn: null,
  observedAt: '2026-09-13T18:00:00.000Z', ...LEAKS,
}

/** The SQL text of a drizzle query, parameters as `?`. */
function textOf(q: unknown): string {
  const chunks = (q as { queryChunks?: unknown[] }).queryChunks ?? []
  return chunks
    .map((c) => {
      if (c && typeof c === 'object' && Array.isArray((c as { value?: unknown }).value)) return ((c as { value: string[] }).value).join('')
      if (c && typeof c === 'object' && 'queryChunks' in c) return textOf(c)
      return '?'
    })
    .join('')
}

/** One over-wide answer per query the chart readers send. */
function answer(sql: string): object[] {
  if (/from index\.published_revision/.test(sql)) return [{ t: '2026-09-13', reason: 'data error: corrected from the evidence pack', ...LEAKS }]
  if (/from index\.methodology/.test(sql)) return [{ version: 'ref-v0', params: { assessment_window_days: 30 }, ...LEAKS }]
  if (/from index\.series s where/.test(sql)) return [META]
  if (/from index\.series_point p/.test(sql)) return [...DAYS].reverse().map((t, i) => ({ ...fixingRow(t, '0.62'), publishedAt: i === 0 ? null : `${t}T18:00:00.000Z` }))
  if (/row_number\(\)/.test(sql)) {
    return [
      { ...fixingRow('2026-09-13', '2.3800000000'), code: 'TE.neocloud_top.us-east.D2.0-3', name: 'Neocloud', instrument: 'neocloud_top', unit: '$/GPU-hr', currency: 'USD', rn: 1 },
      { ...fixingRow('2026-09-12', '2.3500000000'), code: 'TE.neocloud_top.us-east.D2.0-3', name: 'Neocloud', instrument: 'neocloud_top', unit: '$/GPU-hr', currency: 'USD', rn: 2 },
      { ...fixingRow('2026-09-13', '0.6253562500'), code: META.code, name: META.name, instrument: 'openai_gc', unit: 'per_unit', currency: 'USD', rn: 1 },
    ]
  }
  if (/from index\.v_series_history h/.test(sql) && /h\.display_name as name/.test(sql)) return [META]
  if (/from index\.v_series_history h/.test(sql)) return [...DAYS].reverse().map((t) => fixingRow(t, '0.6253562500'))
  if (/from register\.instrument_list_rate/.test(sql)) {
    return [{ from: '2026-01-01', to: null, v: '1.0000000000', basis: 'list', at: '2026-01-01T00:00:00.000Z', region: 'us-east', rowUnit: 'USD', rowCurrency: 'USD', estimated: false, ...LEAKS }]
  }
  throw new Error(`payload-keys: no stub for ${sql.slice(0, 120)}`)
}

const opened: string[] = []
const stubTx = { execute: async (q: unknown) => answer(textOf(q)) }

vi.mock('server-only', () => ({}))
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => { throw new Error('no database') },
  authSql: () => { throw new Error('no database') },
  migratorSql: () => { throw new Error('no database') },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/db/withSession', () => ({
  DB_ROLE_BY_ORG_TYPE: { customer: 'app_tenant', provider: 'app_tenant', te_staff: 'app_staff', benchmark_admin: 'app_index', regulator_readonly: 'app_regulator' },
  withSession: async (ctx: { orgType: string; tenantId: string | null }, fn: (tx: unknown) => unknown) => {
    opened.push(`${ctx.orgType}:${ctx.tenantId ?? 'none'}`)
    return fn(stubTx)
  },
  withStaff: () => { throw new Error('a chart reader opened a staff session') },
  withIndex: () => { throw new Error('a chart reader opened withIndex') },
  withRegulator: () => { throw new Error('a chart reader opened withRegulator') },
}))
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class NotSignedIn extends Error {},
  NotPermitted: class NotPermitted extends Error {},
  getSession: async () => null,
  activeTenant: () => null,
}))
vi.mock('@/lib/queries/index/public', () => ({ hasHistoryLicence: async () => false }))
vi.mock('@/lib/queries/market-buyer/instruments', () => ({
  weeklyActivity: async (_ctx: unknown, provider: string) => ({
    provider,
    points: [
      { weekStart: '2026-08-31', slicesExecuted: 6, ...LEAKS },
      { weekStart: '2026-09-07', slicesExecuted: 9, ...LEAKS },
    ],
    refreshedAt: '2026-09-14T02:00:00.000Z',
  }),
}))

const { setClockProvider, FixedClock } = await import('@/lib/clock')
setClockProvider(() => new FixedClock('2026-09-14T09:00:00.000Z'))

const idx = await import('@/lib/queries/charts/index')
const ref = await import('@/lib/queries/charts/reference')
const { chartFor, comparableFor, activityFor, indexOverlaysFor, capabilitiesFor } = await import('@/lib/charts/for')
type Viewer = import('@/lib/charts/entitlement').Viewer

const CTX = { tenantId: 'lakeshore', orgType: 'customer', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, role: 'owner', kybTier: 'T1', userId: 'u-lakeshore' } as const
const LICENSEE: Viewer = { kind: 'tenant', tenantId: 'lakeshore', userId: 'u-lakeshore', orgType: 'customer', orgName: 'Lakeshore Analytics Ltd', verified: true, historyLicence: true, marketSeat: true, canVerify: true, ctx: CTX }
const NW_CTX = { ...CTX, tenantId: 'northwind', userId: 'u-northwind', kybTier: 'T2' } as const
/** Founder answer 1: a verified customer without a licence. */
const CUSTOMER: Viewer = { kind: 'tenant', tenantId: 'northwind', userId: 'u-northwind', orgType: 'customer', orgName: 'Northwind Systems Inc', verified: true, historyLicence: false, marketSeat: true, canVerify: true, ctx: NW_CTX }
const INDEX: Viewer = { kind: 'index', userId: 'u-index', role: 'index_admin' }

const keysOf = (o: object) => Object.keys(o).sort()
const sorted = (k: readonly string[]) => [...k].sort()

/** Every §7.2 key, as it would appear in a serialised payload. */
const BANNED = ['value_p10', 'value_p90', '"lo"', '"hi"', 'seller', 'buyer', 'tenant_id', 'pair_key', 'contributor', 'attribution', 'basis_composition', 'max_pair_share', 'max_contributor_share', 'face_value', 'seller_count', 'max_seller_share', 'userId']

beforeEach(() => {
  opened.length = 0
})

describe('each reader returns exactly its point type’s keys from an over-wide row', () => {
  it('fixingHistory → FixingPoint, read in the licensee’s own tenant session', async () => {
    const { points, truncated } = await idx.fixingHistory({ kind: 'tenant', tenantId: 'lakeshore', userId: 'u-lakeshore' }, META.code)
    expect(points).toHaveLength(DAYS.length)
    for (const p of points) expect(keysOf(p)).toEqual(sorted(FIXING_POINT_KEYS))
    expect(points.map((p) => p.t)).toEqual(DAYS) // ascending
    expect(truncated).toBe(false)
    expect(opened).toEqual(['customer:lakeshore'])
  })

  it('fixingHistory caps at the newest `cap` days and says so', async () => {
    const { points, truncated } = await idx.fixingHistory({ kind: 'regulator', userId: 'u-reg', role: 'reader' }, META.code, 4)
    expect(points.map((p) => p.t)).toEqual(DAYS.slice(-4))
    expect(truncated).toBe(true)
    expect(opened).toEqual(['regulator_readonly:none'])
  })

  it('staffPoints → StaffPoint (lo/hi/createdAt only here), as the index reader', async () => {
    const { points } = await idx.staffPoints({ userId: 'u-index', role: 'index_admin', orgType: 'benchmark_admin' }, META.id)
    expect(points.length).toBeGreaterThan(0)
    for (const p of points) expect(keysOf(p)).toEqual(sorted(STAFF_POINT_KEYS))
    expect(opened).toEqual(['benchmark_admin:none'])
  })

  it('comparableSeries → last/prev are FixingPoints; nothing else rides along', async () => {
    const got = await idx.comparableSeries({ kind: 'tenant', tenantId: 'lakeshore', userId: 'u-lakeshore' })
    expect(got.map((r) => r.code)).toEqual(['TE.neocloud_top.us-east.D2.0-3', META.code])
    for (const r of got) {
      expect(keysOf(r)).toEqual(['code', 'currency', 'instrument', 'last', 'name', 'prev', 'unit'])
      expect(keysOf(r.last)).toEqual(sorted(FIXING_POINT_KEYS))
      if (r.prev) expect(keysOf(r.prev)).toEqual(sorted(FIXING_POINT_KEYS))
    }
    expect(got[0]!.prev?.t).toBe('2026-09-12')
    expect(got[1]!.prev).toBeNull()
  })

  it('listRateSteps → StepPoint, in the tenant session, the kind from the basis', async () => {
    const steps = await ref.listRateSteps(CTX, 'openai_gc', 'us-east', 'per_unit', 'USD')
    expect(steps).toEqual([{ from: '2026-01-01', to: null, v: '1.0000000000', kind: 'posted', basis: 'list', at: '2026-01-01T00:00:00.000Z' }])
    expect(keysOf(steps[0]!)).toEqual(sorted(STEP_POINT_KEYS))
    expect(opened).toEqual(['customer:lakeshore'])
  })

  it('a list-rate row in another unit is a different quantity: left out, never converted', async () => {
    expect(await ref.listRateSteps(CTX, 'openai_gc', 'us-east', '$/PTU-mo', 'USD')).toEqual([])
  })

  it('sameQuantity: the instrument’s rate unit, or a commitment’s own currency per unit', () => {
    expect(ref.sameQuantity('PTU-month', 'USD', '$/PTU-mo')).toBe(true)
    expect(ref.sameQuantity('GPU-hour', 'USD', '$/GPU-hr')).toBe(true)
    expect(ref.sameQuantity('USD', 'USD', 'per_unit')).toBe(true)
    expect(ref.sameQuantity('PTU-month', 'USD', 'per_unit')).toBe(false)
    expect(ref.sameQuantity('USD', 'USD', '$/PTU-mo')).toBe(false)
  })

  it('stepKind: list → posted, derived → derived, an [EST] source → estimate', () => {
    expect(ref.stepKind('list', false)).toBe('posted')
    expect(ref.stepKind('derived', false)).toBe('derived')
    expect(ref.stepKind('list', true)).toBe('estimate')
  })
})

describe('a whole payload carries nothing beyond its audience (spec §7.2)', () => {
  const PAYLOAD_KEYS = ['audience', 'code', 'currency', 'decimals', 'events', 'grain', 'id', 'instrument', 'method', 'name', 'observedAt', 'points', 'provider', 'region', 'spans', 'truncated', 'unit', 'windowDaysByVersion']

  it('the licensee’s index.fixing payload: the exact payload keys, FixingPoints, none of the §7.2 keys', async () => {
    const r = await chartFor(LICENSEE, { id: 'index.fixing', key: META.code })
    if (!r.ok) throw new Error(`refused: ${r.refused}`)
    expect(keysOf(r.payload)).toEqual(PAYLOAD_KEYS)
    expect(r.payload).toMatchObject({ id: 'index.fixing', audience: 'licensee', code: META.code, instrument: 'openai_gc', provider: 'openai', unit: 'per_unit', decimals: 4, currency: 'USD', method: '#ref-v0', grain: 'day', truncated: false })
    for (const p of r.payload.points) expect(keysOf(p)).toEqual(sorted(FIXING_POINT_KEYS))
    const json = JSON.stringify(r.payload)
    for (const k of BANNED) expect(json, k).not.toContain(k)
    // The licensee cannot read the signed methodology record: nothing is said about the window.
    expect(r.payload.windowDaysByVersion).toEqual({})
    expect(r.payload.events).toEqual([{ t: '2026-09-13', kind: 'revision', reason: 'data error: corrected from the evidence pack' }])
    // The days in the licensee's tenant session; the series record and the restatement feed as the anonymous reader.
    expect(opened.filter((o) => o.startsWith('customer:lakeshore'))).toHaveLength(1)
    expect(opened.every((o) => o === 'customer:lakeshore' || o === 'customer:none')).toBe(true)
  })

  it('the compared series list and the activity pane carry nothing beyond their types either', async () => {
    const cmp = await comparableFor(LICENSEE, { code: META.code })
    expect(cmp.map((c) => c.code)).toEqual(['TE.neocloud_top.us-east.D2.0-3'])
    expect(keysOf(cmp[0]!)).toEqual(['code', 'currency', 'instrument', 'last', 'name', 'prev', 'provider', 'unit'])
    expect(cmp[0]).toMatchObject({ provider: 'together', unit: '$/GPU-hr' })
    for (const k of BANNED) expect(JSON.stringify(cmp), k).not.toContain(k)

    const primary = await chartFor(LICENSEE, { id: 'index.fixing', key: META.code })
    if (!primary.ok) throw new Error('refused')
    const act = await activityFor(LICENSEE, primary.payload)
    if (!act.ok) throw new Error(`refused: ${act.refused}`)
    for (const p of act.payload.points) expect(keysOf(p)).toEqual(sorted(COUNT_POINT_KEYS))
    expect(act.payload).toMatchObject({ id: 'market.activity.count', audience: 'market', provider: 'openai', unit: 'count', decimals: 0, currency: null, grain: 'week', observedAt: '2026-09-14T02:00:00.000Z' })
    // The week holding today is open; a week the view does not hold is zero, never invented otherwise.
    expect(act.payload.points.at(-1)).toEqual({ t: '2026-09-14', c: 0, open: true })
    expect(act.payload.points.find((p) => p.t === '2026-09-07')).toEqual({ t: '2026-09-07', c: 9, open: false })
    for (const k of BANNED) expect(JSON.stringify(act.payload), k).not.toContain(k)

    const list = await chartFor(LICENSEE, { id: 'ref.list_rate', key: META.code })
    if (!list.ok) throw new Error(`refused: ${list.refused}`)
    expect(list.payload).toMatchObject({ id: 'ref.list_rate', audience: 'tenant', grain: 'step', method: '#corridor' })
    for (const k of BANNED) expect(JSON.stringify(list.payload), k).not.toContain(k)
  })

  it('lo, hi and createdAt reach only the index audience’s staff payload', async () => {
    const { staff, sample } = await indexOverlaysFor(INDEX, META.code)
    if (!staff.ok || !sample.ok) throw new Error('refused')
    expect(staff.payload.audience).toBe('index')
    for (const p of staff.payload.points) expect(keysOf(p)).toEqual(sorted(STAFF_POINT_KEYS))
    for (const p of sample.payload.points) expect(keysOf(p)).toEqual(sorted(COUNT_POINT_KEYS))
    // Even behind the barrier, no party, pair or rank-mix field: only the three staff keys are added.
    const json = JSON.stringify(staff.payload)
    for (const k of BANNED.filter((k) => k !== '"lo"' && k !== '"hi"')) expect(json, k).not.toContain(k)
    // An index seat reads the signed methodology: the window is stated from the record.
    expect(staff.payload.windowDaysByVersion).toEqual({ 'ref-v0': 30 })
    // A draft day's prints-in-window count is not final.
    expect(sample.payload.points.at(-1)).toMatchObject({ t: '2026-09-13', open: true })
  })

  it('the verified customer’s index.fixing payload: the same keys as the licensee’s, audience `customer`, read in its own tenant session', async () => {
    const r = await chartFor(CUSTOMER, { id: 'index.fixing', key: META.code })
    if (!r.ok) throw new Error(`refused: ${r.refused}`)
    expect(keysOf(r.payload)).toEqual(PAYLOAD_KEYS)
    expect(r.payload).toMatchObject({ id: 'index.fixing', audience: 'customer', code: META.code, provider: 'openai', decimals: 4, currency: 'USD', grain: 'day' })
    expect(r.payload.points).toHaveLength(DAYS.length)
    for (const p of r.payload.points) expect(keysOf(p)).toEqual(sorted(FIXING_POINT_KEYS))
    const json = JSON.stringify(r.payload)
    for (const k of BANNED) expect(json, k).not.toContain(k)
    expect(r.payload.windowDaysByVersion).toEqual({})
    expect(opened.filter((o) => o === 'customer:northwind')).toHaveLength(1)
    expect(opened.every((o) => o === 'customer:northwind' || o === 'customer:none')).toBe(true)

    // The compared list, the activity pane and the list rate are the customer's as they are the licensee's.
    const cmp = await comparableFor(CUSTOMER, { code: META.code })
    expect(cmp.map((c) => c.code)).toEqual(['TE.neocloud_top.us-east.D2.0-3'])
    const act = await activityFor(CUSTOMER, r.payload)
    if (!act.ok) throw new Error(`refused: ${act.refused}`)
    expect(act.payload.audience).toBe('market')
    const list = await chartFor(CUSTOMER, { id: 'ref.list_rate', key: META.code })
    if (!list.ok) throw new Error(`refused: ${list.refused}`)
    expect(list.payload.audience).toBe('tenant')
    for (const k of BANNED) expect(JSON.stringify([cmp, act.payload, list.payload]), k).not.toContain(k)
  })

  it('Save and Copy image (the stamp) are a licensee’s alone; a verified customer gets Technical without them (Q-F7, C14)', async () => {
    const lic = await chartFor(LICENSEE, { id: 'index.fixing', key: META.code })
    const cus = await chartFor(CUSTOMER, { id: 'index.fixing', key: META.code })
    expect(capabilitiesFor(LICENSEE, lic, { surface: 'series' })).toMatchObject({ technical: true, snapshot: true, stamp: { licensedTo: 'Lakeshore Analytics Ltd' }, band: false })
    expect(capabilitiesFor(CUSTOMER, cus, { surface: 'series' })).toMatchObject({ technical: true, snapshot: false, stamp: null, band: false })
    expect(capabilitiesFor(CUSTOMER, cus, { surface: 'series' }).viewerKey).not.toBeNull()
  })

  it('a refused viewer reads nothing at all, and is told why in its own words', async () => {
    const refused: [Viewer, string][] = [
      [{ kind: 'public' }, 'customers_only'],
      [{ kind: 'staff', userId: 'u-desk' }, 'customers_only'],
      [{ kind: 'acting', userId: 'u-ops' }, 'acting'],
      [{ kind: 'held', userId: 'u', hold: 'mfa_enrolment', verified: true }, 'two_step_required'],
      [{ ...CUSTOMER, verified: false }, 'verification_required'],
      [{ ...LICENSEE, orgType: 'provider', verified: false, historyLicence: false, marketSeat: false }, 'customers_only'],
    ]
    for (const [v, why] of refused) {
      expect(await chartFor(v, { id: 'index.fixing', key: META.code })).toEqual({ ok: false, refused: why })
      expect(await comparableFor(v, { code: META.code })).toEqual([])
    }
    expect(await chartFor(INDEX, { id: 'ref.list_rate', key: META.code })).toEqual({ ok: false, refused: 'barrier' })
    expect(await chartFor(INDEX, { id: 'market.activity.count', key: META.code })).toEqual({ ok: false, refused: 'barrier' })
    expect(opened).toEqual([])
  })
})
