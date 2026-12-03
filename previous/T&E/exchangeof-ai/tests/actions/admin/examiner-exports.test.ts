/* The examiner's files and the examiner's zeros (Wave 6, W6-L3, 26 Sep 2026; w6-staff-merges.md
   §6.8, §6.12, §9.1 `records-zeros` — its Admin › Audit and Regulator › Transfers half).

     · GET /api/regulator/[view] — signed out 401 (e2e/routes.ts sweeps exactly that), the
       regulator's area refused 403 with nothing read, a seat that is not the regulator's 403, an
       unknown view 404; Transfers is one row per slice state AND per exit, with 0 where no slice
       is — the same rows the page draws (`everySliceState`);
     · GET /[locale]/admin/audit/export — 401, the area's 403 before any chain is read, an
       unknown or repeated view 400 (never another view's rows under its name), and Chains carry
       the STORED nightly verdict, never a recomputation (SEC-016);
     · the CSV itself — RFC 4180 lines, codes as headers, formula cells neutralised (SEC-046). */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SLICE_STATE } from '@/domain/enums'

const state = vi.hoisted(() => ({
  session: null as null | { userId: string; orgType: string },
  refused: false,
  reads: [] as string[],
}))

vi.mock('@/lib/db/client', () => ({ loadClockOverride: async () => null, runtimeSql: () => { throw new Error('no database') } }))
vi.mock('@/lib/auth/session', () => ({ getSession: async () => state.session }))
vi.mock('@/components/auth/customer-gate', () => ({ areaRefusedInHandler: async () => state.refused }))
vi.mock('@/lib/queries/dashboard', () => ({
  marketFiveForRegulator: async () => {
    state.reads.push('five')
    const o = (v: string) => ({ value: v, unit: 'count', decimals: 0, observedAt: '2026-09-26T09:00:00.000Z', quality: 'measured', sourceKind: 'derived', method: '#dashboard' })
    return { asOf: null, listingsAttested: o('21'), slicesMatched: o('3'), slicesConsented: o('2'), slicesExecuted: o('7'), slicesPrinted: o('4') }
  },
}))
vi.mock('@/lib/queries/admin/regulator', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/queries/admin/regulator')>()
  const obs = (v: string) => ({ value: v, unit: 'count' as const, decimals: 0, observedAt: '2026-09-26T09:00:00.000Z', quality: 'measured' as const, sourceKind: 'derived' as const, method: '#dashboard' as const })
  return {
    everySliceState: real.everySliceState,
    regulatorSliceSummary: async () => {
      state.reads.push('slices')
      return [{ state: 'settled', count: obs('4') }, { state: 'matched', count: obs('3') }]
    },
    regulatorTenants: async () => {
      state.reads.push('tenants')
      return [{ id: 't1', slug: 'northwind', displayName: '=HYPERLINK("x")', orgType: 'customer', kybTier: 'T2', createdAt: '2025-08-10T00:00:00.000Z', suspended: false }]
    },
    regulatorSeries: async () => [],
    regulatorHalts: async () => [],
  }
})
vi.mock('@/lib/queries/admin/audit', () => ({
  lastAuditVerdicts: async () => {
    state.reads.push('verdicts')
    return { verifiedAt: '2026-09-26T03:00:00.000Z', byChain: { a: { ok: true, events: 3, breaks: 0, firstBreakId: null } } }
  },
  listChains: async () => {
    state.reads.push('chains')
    const o = (v: string) => ({ value: v, unit: 'count', decimals: 0, observedAt: '2026-09-26T09:00:00.000Z', quality: 'measured', sourceKind: 'derived', method: '#dashboard' })
    return [
      { chainKey: 'a', tenantName: null, events: o('3'), lastAt: '2026-09-26T08:00:00.000Z', lastHash: 'abc' },
      { chainKey: 'b', tenantName: 'Northwind Systems Inc', events: o('0'), lastAt: null, lastHash: 'def' },
    ]
  },
  barrierCrossingAttempts: async () => [],
  impersonationLog: async () => [],
  verifyOneChain: async () => {
    throw new Error('a download must never rehash a chain')
  },
}))

const regulator = await import('@/app/api/regulator/[view]/route')
const audit = await import('@/app/[locale]/(staff)/admin/audit/export/route')
const { everySliceState } = await import('@/lib/queries/admin/regulator')
const { csvOf } = await import('@/components/admin/csv')

const READER = { userId: 'r1', orgType: 'regulator_readonly' }
const OPS = { userId: 'o1', orgType: 'te_staff' }
const view = (v: string) => ({ params: Promise.resolve({ view: v }) })
const lines = async (res: Response) => (await res.text()).split('\r\n').filter((l) => l !== '')

beforeEach(() => {
  state.session = READER
  state.refused = false
  state.reads = []
})

describe('everySliceState — every state and every exit, zeros included', () => {
  it('draws one row per SLICE_STATE in the enum order, 0 where no slice is, and keeps an unknown state after them', () => {
    const obs = (v: string) => ({ value: v, unit: 'count' as const, decimals: 0, observedAt: 'x', quality: 'measured' as const, sourceKind: 'derived' as const, method: '#dashboard' as const })
    const rows = everySliceState([{ state: 'refunded', count: obs('2') }, { state: 'future_state', count: obs('1') }], '2026-09-26T09:00:00.000Z')
    expect(rows.map((r) => r.state)).toEqual([...SLICE_STATE, 'future_state'])
    expect(rows.find((r) => r.state === 'refunded')!.count.value).toBe('2')
    expect(rows.find((r) => r.state === 'failed_execution')!.count.value).toBe('0')
  })
})

describe('GET /api/regulator/[view]', () => {
  it('answers 401 signed out and 403 refused, reading nothing', async () => {
    state.session = null
    expect((await regulator.GET(new Request('https://x/api/regulator/activity'), view('activity'))).status).toBe(401)
    state.session = READER
    state.refused = true
    expect((await regulator.GET(new Request('https://x/api/regulator/activity'), view('activity'))).status).toBe(403)
    state.refused = false
    state.session = OPS
    expect((await regulator.GET(new Request('https://x/api/regulator/activity'), view('activity'))).status).toBe(403)
    expect(state.reads).toEqual([])
  })

  it('answers 404 for a view the page does not have', async () => {
    expect((await regulator.GET(new Request('https://x/api/regulator/everything'), view('everything'))).status).toBe(404)
  })

  it('writes Transfers as every state with its count, zeros included', async () => {
    const res = await regulator.GET(new Request('https://x/api/regulator/transfers'), view('transfers'))
    expect(res.headers.get('content-type')).toMatch(/^text\/csv/)
    expect(res.headers.get('content-disposition')).toMatch(/filename="regulator-transfers-/)
    const [head, ...rows] = await lines(res)
    expect(head).toBe('slice_state,count,observed_at')
    expect(rows.map((r) => r.split(',')[0])).toEqual([...SLICE_STATE])
    expect(rows.find((r) => r.startsWith('refused,'))!.split(',')[1]).toBe('0')
    expect(rows.find((r) => r.startsWith('settled,'))!.split(',')[1]).toBe('4')
  })

  it('neutralises a formula in a participant name', async () => {
    const [, row] = await lines(await regulator.GET(new Request('https://x/api/regulator/participants'), view('participants')))
    expect(row).toContain(`"'=HYPERLINK(""x"")"`)
  })
})

describe('GET /[locale]/admin/audit/export', () => {
  const get = (q: string) => audit.GET(new Request(`https://x/en/admin/audit/export${q}`))

  it('answers 401 signed out and 403 refused before any chain is read', async () => {
    state.session = null
    expect((await get('')).status).toBe(401)
    state.session = OPS
    state.refused = true
    expect((await get('')).status).toBe(403)
    expect(state.reads).toEqual([])
  })

  it('refuses an unknown or repeated view loudly', async () => {
    state.session = OPS
    expect((await get('?view=everything')).status).toBe(400)
    expect((await get('?view=chains&view=barrier')).status).toBe(400)
  })

  it('writes Chains with the stored nightly verdict — not_checked where there is none — and a zero as 0', async () => {
    state.session = OPS
    const [head, platform, northwind] = await lines(await get(''))
    expect(head).toBe('chain_key,tenant_name,events,last_event_at,last_hash,verdict,verified_at,observed_at')
    expect(platform.split(',').slice(0, 6)).toEqual(['a', '', '3', '2026-09-26T08:00:00.000Z', 'abc', 'verified'])
    expect(northwind.split(',').slice(0, 6)).toEqual(['b', 'Northwind Systems Inc', '0', '', 'def', 'not_checked'])
  })

  it('writes an empty view as its header alone', async () => {
    state.session = OPS
    expect(await lines(await get('?view=barrier'))).toEqual(['event_id,at,action,tenant_name,actor_user_id,resource,observed_at'])
  })
})

describe('csvOf', () => {
  it('ends every line with CRLF and quotes what a spreadsheet would split', () => {
    expect(csvOf(['a', 'b'], [['x,y', null]])).toBe('a,b\r\n"x,y",\r\n')
  })
})
