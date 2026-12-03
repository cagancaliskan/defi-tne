/* The publication API (05 §5; PRD §2.11.2; 20 §9) — the machine surface and its licence gate.

   Pinned here:
     · the body shape `{value, unit, tier_composition_pct, contributor_count, n_tx, n_pairs,
       flagged, methodology_version, observed_at}`; numbers are STRINGS at full stored
       precision with the unit in its own field; every body — including every refusal —
       carries `methodology_version`;
     · below threshold the point is labelled an assessment (04 §8.3);
     · nothing party-level leaves: no seller, buyer, contributor or pair field (20 §9);
     · the current-day headline is free; any other day and `/history` answer 402 with the
       licence tiers unless the caller's organisation holds a licence row — a verified customer
       who sees the chart on screen included (founder answer 1; Q-F7: machine access stays
       licensed) — and an impersonated or held session is refused like an unlicensed caller, its
       seat's licence never read (lib/index/api.ts `licenceSeatOf`);
     · the restatement feed publishes old value, new value and the reason (04 §8.5).

   The queries and the session are replaced: this is a test of the route handlers and the
   serialisers, not of Postgres. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PublicPoint, Restatement } from '@/lib/queries/index/public'

const state: {
  session: { userId: string; organizationId: string | null; impersonatedBy?: string | null; hold?: 'mfa_enrolment' | 'trading_prohibition' | null } | null
  licensed: boolean
  points: PublicPoint[]
  /** Which organisation each day read ran as (CHARTS-SPEC M-1: the caller's own session). */
  readAs: (string | null)[]
} = {
  session: null,
  licensed: false,
  points: [],
  readAs: [],
}

const point = (over: Partial<PublicPoint> = {}): PublicPoint => ({
  id: 'p-1',
  code: 'TE.openai_gc.us-east.D2.6-12',
  displayName: 'OpenAI GC · US-East · D2 · 6-12 months',
  instrument: 'openai_gc',
  region: 'us-east',
  dataClass: 'D2',
  tenorBucket: '6-12',
  unit: 'per_unit',
  seriesState: 'published',
  suspendedAt: null,
  delistedAt: null,
  asOf: '2026-09-13',
  revisionNo: 0,
  value: '0.6253562500',
  currency: 'USD',
  nTx: 7,
  nPairs: 7,
  counterparties: 12,
  basisComposition: { desk_brokered: '0.8571', venue_print: '0.1429' },
  flagged: false,
  flagReason: null,
  attribution: { pricing: '0.0007735', mix: '0', composition: '0', previous_as_of: '2026-09-12' },
  methodologyVersion: 'ref-v0',
  publishedAt: '2026-09-13T18:00:00.000Z',
  revisedAt: null,
  ...over,
})

vi.mock('@/lib/auth/session', () => ({ getSession: async () => state.session }))
vi.mock('@/lib/log', () => ({ log: { error: () => {}, warn: () => {}, info: () => {} } }))
vi.mock('@/lib/queries/index/public', () => ({
  currentHeadline: async (key: string) => state.points.filter((p) => p.code === key).sort((a, b) => b.asOf.localeCompare(a.asOf))[0] ?? null,
  pointOn: async (reader: { tenantId: string; userId: string | null } | null, key: string, asOf: string) => {
    state.readAs.push(reader?.tenantId ?? null)
    const mine = state.points.filter((p) => p.code === key).sort((a, b) => b.asOf.localeCompare(a.asOf))
    const got = mine.find((p) => p.asOf === asOf) ?? null
    return { point: got, isCurrent: !!got && mine[0]?.asOf === asOf }
  },
  history: async (tenantId: string, _userId: string | null, key: string) => {
    state.readAs.push(tenantId)
    return state.points.filter((p) => p.code === key)
  },
  hasHistoryLicence: async (tenantId: string) => {
    state.readAs.push(`licence:${tenantId}`)
    return state.licensed
  },
  restatements: async (): Promise<Restatement[]> => [
    {
      id: 'r-1', code: 'TE.openai_gc.us-east.D2.6-12', unit: 'per_unit', asOf: '2026-09-13', oldValue: '0.6253562500', newValue: '0.6243562500',
      currency: 'USD', reason: 'data error: one print entered the window twice', publishedAt: '2026-09-14T07:00:00.000Z', methodologyVersion: 'ref-v0',
    },
  ],
}))

const { toApiPoint, licenceRequiredBody, answerPointOn, licenceSeatOf } = await import('@/lib/index/api')
const pointRoute = await import('@/app/api/v1/index/[series]/[date]/route')
const historyRoute = await import('@/app/api/v1/index/[series]/history/route')
const restatementsRoute = await import('@/app/api/v1/index/restatements/route')

const params = <T,>(p: T) => ({ params: Promise.resolve(p) })
const req = new Request('http://127.0.0.1/api')

beforeEach(() => {
  state.session = null
  state.licensed = false
  state.readAs = []
  state.points = [point({ asOf: '2026-09-11', id: 'p-0', value: '0.6215000000' }), point()]
})

describe('the body of a published point', () => {
  it('carries every field 05 §5 names, numbers as strings with the unit apart', () => {
    const body = toApiPoint(point())
    expect(body).toMatchObject({
      value: '0.6253562500',
      unit: 'per_unit',
      contributor_count: 12,
      n_tx: 7,
      n_pairs: 7,
      flagged: false,
      label: 'index',
      methodology_version: 'ref-v0',
      observed_at: '2026-09-13T18:00:00.000Z',
    })
    expect(typeof body.value).toBe('string')
    expect(body.tier_composition_pct).toEqual({ desk_brokered: '85.71', venue_print: '14.29' })
    expect(body.attribution).toEqual({ pricing: '0.0007735', mix: '0', composition: '0' })
  })

  it('labels a flagged point an assessment (04 §8.3)', () => {
    const body = toApiPoint(point({ flagged: true, flagReason: 'n_tx_below_min' }))
    expect(body.label).toBe('assessment')
    expect(body.flag_reason).toBe('n_tx_below_min')
  })

  it('never carries a party field (20 §9)', () => {
    const keys = Object.keys(toApiPoint(point())).join(' ')
    expect(keys).not.toMatch(/seller|buyer|contributor_tenant|pair_key|party|rate_p10|p90/)
  })

  it('the licence refusal names the four tiers from the sourced facts and is marked later', () => {
    const body = licenceRequiredBody('ref-v0')
    expect(body.error).toBe('licence_required')
    expect(body.methodology_version).toBe('ref-v0')
    expect(body.tiers.map((t) => t.kind)).toEqual(['terminal', 'feed', 'redistribution', 'settlement'])
    expect(body.tiers.every((t) => typeof t.price === 'string' && t.source.length > 0)).toBe(true)
    expect(body.status).toBe('later')
  })
})

describe('GET /api/v1/index/{series}/{date}', () => {
  it('serves the current-day headline without a licence', async () => {
    const res = await pointRoute.GET(req, params({ series: 'TE.openai_gc.us-east.D2.6-12', date: '2026-09-13' }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.value).toBe('0.6253562500')
    expect(body.methodology_version).toBe('ref-v0')
  })

  it('`latest` is the current-day headline', async () => {
    const res = await pointRoute.GET(req, params({ series: 'TE.openai_gc.us-east.D2.6-12', date: 'latest' }))
    expect((await res.json()).as_of).toBe('2026-09-13')
  })

  it('refuses an earlier day with 402 and the tiers when the caller holds no licence', async () => {
    const res = await pointRoute.GET(req, params({ series: 'TE.openai_gc.us-east.D2.6-12', date: '2026-09-11' }))
    expect(res.status).toBe(402)
    const body = await res.json()
    expect(body.error).toBe('licence_required')
    expect(body.methodology_version).toBe('ref-v0')
  })

  it('serves the earlier day to a licensed organisation', async () => {
    state.session = { userId: 'u', organizationId: 'lakeshore' }
    state.licensed = true
    const res = await pointRoute.GET(req, params({ series: 'TE.openai_gc.us-east.D2.6-12', date: '2026-09-11' }))
    expect(res.status).toBe(200)
    expect((await res.json()).value).toBe('0.6215000000')
  })

  it('404 for an unknown series and 400 for a malformed date — both still carry the field', async () => {
    const missing = await pointRoute.GET(req, params({ series: 'TE.nope', date: 'latest' }))
    expect(missing.status).toBe(404)
    expect(await missing.json()).toHaveProperty('methodology_version')
    const bad = await pointRoute.GET(req, params({ series: 'TE.openai_gc.us-east.D2.6-12', date: '13-09-2026' }))
    expect(bad.status).toBe(400)
  })

  it('F-2b: an unpublished earlier day is 402 for an unlicensed caller, never a 404 that gives the calendar away', async () => {
    const res = await pointRoute.GET(req, params({ series: 'TE.openai_gc.us-east.D2.6-12', date: '2026-09-12' }))
    expect(res.status).toBe(402)
    expect((await res.json()).error).toBe('licence_required')
    expect(res.headers.get('cache-control')).toBe('private, no-store')
  })

  it('F-2b: a licensee still gets 404 for a day that was not published', async () => {
    state.session = { userId: 'u', organizationId: 'lakeshore' }
    state.licensed = true
    const res = await pointRoute.GET(req, params({ series: 'TE.openai_gc.us-east.D2.6-12', date: '2026-09-12' }))
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'not_found', methodology_version: 'ref-v0' })
  })
})

describe('GET /api/v1/index/{series}/history — licence-gated', () => {
  it('is 402 with the tiers for a signed-out caller', async () => {
    const res = await historyRoute.GET(req, params({ series: 'TE.openai_gc.us-east.D2.6-12' }))
    expect(res.status).toBe(402)
    expect((await res.json()).tiers).toHaveLength(4)
  })

  it('is 402 for a signed-in organisation without a licence row, never an empty list', async () => {
    state.session = { userId: 'u', organizationId: 'northwind' }
    const res = await historyRoute.GET(req, params({ series: 'TE.openai_gc.us-east.D2.6-12' }))
    expect(res.status).toBe(402)
  })

  it('returns every day with methodology_version for a licensee', async () => {
    state.session = { userId: 'u', organizationId: 'lakeshore' }
    state.licensed = true
    const res = await historyRoute.GET(req, params({ series: 'TE.openai_gc.us-east.D2.6-12' }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.methodology_version).toBe('ref-v0')
    expect(body.points).toHaveLength(2)
    // M-1: the days are read in the caller's own tenant session, so the database checks the licence too.
    expect(state.readAs).toEqual(['licence:lakeshore', 'lakeshore'])
  })

  it('is 402 for a verified customer without a licence: the chart is on screen, the machine feed is licensed (Q-F7)', async () => {
    // Northwind: a customer at T2, no licence row — sees every day on /series, gets 402 here.
    state.session = { userId: 'u', organizationId: 'northwind' }
    const res = await historyRoute.GET(req, params({ series: 'TE.openai_gc.us-east.D2.6-12' }))
    expect(res.status).toBe(402)
    expect(state.readAs).toEqual(['licence:northwind'])
  })

  it('an impersonated or held session is refused before its seat’s licence is read — even a licensee’s seat', async () => {
    state.licensed = true
    for (const session of [
      { userId: 'ops-admin-1', organizationId: 'lakeshore', impersonatedBy: 'ops-admin-1' },
      { userId: 'u', organizationId: 'lakeshore', hold: 'mfa_enrolment' as const },
      { userId: 'u', organizationId: 'lakeshore', hold: 'trading_prohibition' as const },
    ]) {
      state.session = session
      state.readAs = []
      const res = await historyRoute.GET(req, params({ series: 'TE.openai_gc.us-east.D2.6-12' }))
      expect(res.status, JSON.stringify(session)).toBe(402)
      expect((await res.json()).error).toBe('licence_required')
      expect(state.readAs, JSON.stringify(session)).toEqual([])
    }
  })
})

describe('licenceSeatOf — whose licence a request may use', () => {
  it('the caller’s own active organisation, in a session that is the person’s own and holds something', () => {
    expect(licenceSeatOf(null)).toBeNull()
    expect(licenceSeatOf({ userId: 'u', organizationId: null, impersonatedBy: null })).toBeNull()
    expect(licenceSeatOf({ userId: 'u', organizationId: 'lakeshore', impersonatedBy: null })).toEqual({ tenantId: 'lakeshore', userId: 'u' })
    expect(licenceSeatOf({ userId: 'u', organizationId: 'lakeshore', impersonatedBy: 'ops-admin-1' })).toBeNull()
    expect(licenceSeatOf({ userId: 'u', organizationId: 'lakeshore', impersonatedBy: null, hold: 'mfa_enrolment' })).toBeNull()
    expect(licenceSeatOf({ userId: 'u', organizationId: 'lakeshore', impersonatedBy: null, hold: 'trading_prohibition' })).toBeNull()
  })
})

describe('GET /api/v1/index/restatements', () => {
  it('publishes old value, new value and the reason (04 §8.5)', async () => {
    const res = await restatementsRoute.GET()
    const body = await res.json()
    expect(body.methodology_version).toBe('ref-v0')
    expect(body.restatements[0]).toMatchObject({ old_value: '0.6253562500', new_value: '0.6243562500', reason: 'data error: one print entered the window twice' })
  })
})

/* CHARTS-SPEC §0.1 F-2b — the per-date answer checks the licence BEFORE it reads any day other
   than the current headline's. The route used to read first, so an unlicensed caller learned
   which days were published from 404 vs 402. `answerPointOn` is the decision; the route
   (app/api/v1/**, SEC-L6) hands it the request. */
describe('answerPointOn — the licence before the read (F-2b)', () => {
  const SERIES = 'TE.openai_gc.us-east.D2.6-12'
  function deps(licensed: boolean) {
    const reads: string[] = []
    return {
      reads,
      d: {
        currentHeadline: async (key: string) => {
          reads.push(`headline:${key}`)
          return key === SERIES ? point() : null
        },
        pointOn: async (_key: string, date: string) => {
          reads.push(`day:${date}`)
          const got = date === '2026-09-11' ? point({ asOf: '2026-09-11', value: '0.6215000000' }) : null
          return { point: got, isCurrent: false }
        },
        licensed: async () => licensed,
      },
    }
  }

  it('without a licence, any other valid day is 402 with the tiers — published or not — and no day is read', async () => {
    for (const date of ['2026-09-11', '2026-09-12', '2019-01-01']) {
      const { d, reads } = deps(false)
      const a = await answerPointOn(SERIES, date, d)
      expect(a.status).toBe(402)
      expect(a.body).toMatchObject({ error: 'licence_required', methodology_version: 'ref-v0' })
      expect(reads.filter((r) => r.startsWith('day:'))).toEqual([])
    }
  })

  it('the headline’s own day is free, answered from the headline — never a day read', async () => {
    const { d, reads } = deps(false)
    const a = await answerPointOn(SERIES, '2026-09-13', d)
    expect(a.status).toBe(200)
    expect(a.body).toMatchObject({ as_of: '2026-09-13', value: '0.6253562500' })
    expect(reads).toEqual([`headline:${SERIES}`])
  })

  it('with a licence the day is read: 200 for a published day, 404 (with methodology_version) for one that is not', async () => {
    const hit = deps(true)
    expect(await answerPointOn(SERIES, '2026-09-11', hit.d)).toMatchObject({ status: 200, body: { as_of: '2026-09-11', value: '0.6215000000' } })
    const miss = deps(true)
    expect(await answerPointOn(SERIES, '2026-09-12', miss.d)).toEqual({ status: 404, body: { error: 'not_found', methodology_version: 'ref-v0' } })
  })

  it('`latest`, a malformed date and an unknown series answer before any licence is asked', async () => {
    const { d, reads } = deps(false)
    expect((await answerPointOn(SERIES, 'latest', d)).status).toBe(200)
    expect(await answerPointOn(SERIES, '13-09-2026', d)).toEqual({ status: 400, body: { error: 'invalid_date', methodology_version: null } })
    expect(await answerPointOn('TE.nope', '2026-09-11', d)).toEqual({ status: 404, body: { error: 'not_found', methodology_version: null } })
    expect(reads.filter((r) => r.startsWith('day:'))).toEqual([])
  })

  it('with no deps it reads through lib/queries/index/public and the session (the route’s wiring)', async () => {
    expect((await answerPointOn(SERIES, '2026-09-11')).status).toBe(402)
    state.session = { userId: 'u', organizationId: 'lakeshore' }
    state.licensed = true
    expect(await answerPointOn(SERIES, '2026-09-11')).toMatchObject({ status: 200, body: { value: '0.6215000000' } })
    // M-1: the licensed day is read in the caller's own tenant session, never the anonymous one.
    expect(state.readAs).toEqual(['licence:lakeshore', 'lakeshore'])
  })

  it('a verified customer without a licence: the current day free, any other day 402 (Q-F7)', async () => {
    state.session = { userId: 'u', organizationId: 'northwind' }
    expect((await answerPointOn(SERIES, 'latest')).status).toBe(200)
    expect((await answerPointOn(SERIES, '2026-09-13')).status).toBe(200)
    expect(await answerPointOn(SERIES, '2026-09-11')).toMatchObject({ status: 402, body: { error: 'licence_required' } })
    expect(state.readAs).toEqual(['licence:northwind'])
  })

  it('an impersonated session in a licensee’s seat is the signed-out caller: 402 for an earlier day, no licence read, no day read', async () => {
    state.session = { userId: 'ops-admin-1', organizationId: 'lakeshore', impersonatedBy: 'ops-admin-1' }
    state.licensed = true
    expect(await answerPointOn(SERIES, '2026-09-11')).toMatchObject({ status: 402, body: { error: 'licence_required' } })
    expect((await answerPointOn(SERIES, 'latest')).status).toBe(200)
    expect(state.readAs).toEqual([])
  })
})
