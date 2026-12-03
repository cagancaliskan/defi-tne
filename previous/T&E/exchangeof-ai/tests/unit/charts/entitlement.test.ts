/* Charts spec §2.4, widened by the founder's answer 1 (25 Sep 2026; decisions/charts-audience.md
   §3) — who may see which series. Every row of the truth table (a verified customer sees the
   chart; te_staff, providers, a held seat and an impersonation do not — C10), and the
   catalogue's promise that the table can only ever hand out an audience it lists. Then
   `viewerFrom` over every session shape, `accessLine` (the one sentence a refused reader sees,
   and its link only for a reader who can act) and `chartLinkable`.

   No database: the session module, the licence read and the connection are replaced. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { AppSession } from '@/lib/auth/session'
import { SERIES_IDS, type SeriesId } from '@/lib/charts/types'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => { throw new Error('tests/unit/charts: no database in this suite') },
  authSql: () => { throw new Error('tests/unit/charts: no database in this suite') },
  migratorSql: () => { throw new Error('tests/unit/charts: no database in this suite') },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class NotSignedIn extends Error {},
  NotPermitted: class NotPermitted extends Error {},
  getSession: async () => null,
  // lib/auth/session.ts `activeTenant`, verbatim in shape.
  activeTenant: (s: AppSession) =>
    s.organizationId && s.orgType && s.role
      ? { tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId, grants: s.grants, accountKind: s.accountKind, activeMembers: s.activeMembers }
      : null,
}))
const licence = { calls: [] as string[], held: new Set<string>() }
vi.mock('@/lib/queries/index/public', () => ({
  hasHistoryLicence: async (tenantId: string) => {
    licence.calls.push(tenantId)
    return licence.held.has(tenantId)
  },
}))

const { accessLine, audienceFor, chartLinkable, viewerFrom, viewerOf, isRefused } = await import('@/lib/charts/entitlement')
type Viewer = import('@/lib/charts/entitlement').Viewer
const { SERIES } = await import('@/lib/charts/catalogue')
const { mayEnterArea } = await import('@/lib/auth/access')
const { routes } = await import('@/lib/routes')
const { settingsHref } = await import('@/lib/settings/sections')

const CTX = { tenantId: 't', orgType: 'customer', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, role: 'owner', kybTier: 'T2', userId: 'u' } as const
const tenant = (o: Partial<Extract<Viewer, { kind: 'tenant' }>>): Viewer => ({
  kind: 'tenant', tenantId: 't', userId: 'u', orgType: 'customer', orgName: 'Northwind Systems Inc', verified: true, historyLicence: false, marketSeat: true, canVerify: true, ctx: CTX, ...o,
})

const V = {
  public: { kind: 'public' },
  heldTwoStep: { kind: 'held', userId: 'u', hold: 'mfa_enrolment', verified: true },
  heldTwoStepBelowT1: { kind: 'held', userId: 'u', hold: 'mfa_enrolment', verified: false },
  heldProhibition: { kind: 'held', userId: 'u', hold: 'trading_prohibition', verified: false },
  acting: { kind: 'acting', userId: 'ops-admin-1' },
  provider: tenant({ orgType: 'provider', orgName: 'Azure', verified: false, marketSeat: false, canVerify: false }),
  providerLicensed: tenant({ orgType: 'provider', orgName: 'Azure', verified: false, historyLicence: true, marketSeat: false, canVerify: false }),
  customerBelowT1: tenant({ verified: false }),
  customerBelowT1Licensed: tenant({ verified: false, historyLicence: true }),
  customerBelowT1LicensedNoSeat: tenant({ verified: false, historyLicence: true, marketSeat: false }),
  customer: tenant({}),
  customerNoSeat: tenant({ marketSeat: false, canVerify: false }),
  customerLicensed: tenant({ orgName: 'Lakeshore Analytics Ltd', historyLicence: true }),
  staff: { kind: 'staff', userId: 'u' },
  index: { kind: 'index', userId: 'u', role: 'index_admin' },
  regulator: { kind: 'regulator', userId: 'u', role: 'reader' },
} satisfies Record<string, Viewer>

const answer = (v: Viewer, id: SeriesId) => {
  const e = audienceFor(v, id)
  return isRefused(e) ? `refused:${e.refused}` : e
}

const row = (fixing: string, activity: string, list: string, staff = 'refused:barrier') =>
  ({ 'index.fixing': fixing, 'index.point.staff': staff, 'index.sample.staff': staff, 'market.activity.count': activity, 'ref.list_rate': list }) satisfies Record<SeriesId, string>

describe('audienceFor — the truth table, row by row (decisions/charts-audience.md §3)', () => {
  const OUT = row('refused:customers_only', 'refused:area', 'refused:area')
  const TABLE: [keyof typeof V, Record<SeriesId, string>][] = [
    ['public', OUT],
    ['heldTwoStep', row('refused:two_step_required', 'refused:area', 'refused:area')],
    ['heldTwoStepBelowT1', OUT],
    ['heldProhibition', OUT],
    ['acting', row('refused:acting', 'refused:area', 'refused:area')],
    // Q3: a provider is not a customer; a licence still gives it the chart, never the market's panes.
    ['provider', OUT],
    ['providerLicensed', row('licensee', 'refused:area', 'refused:area')],
    ['customerBelowT1', row('refused:verification_required', 'refused:area', 'refused:area')],
    ['customerBelowT1Licensed', row('licensee', 'market', 'tenant')],
    ['customerBelowT1LicensedNoSeat', row('licensee', 'refused:area', 'tenant')],
    // Founder answer 1: every verified customer, any seat, no licence needed.
    ['customer', row('customer', 'market', 'tenant')],
    ['customerNoSeat', row('customer', 'refused:area', 'tenant')],
    ['customerLicensed', row('licensee', 'market', 'tenant')],
    // C10, answer 5: desk, compliance and ops staff get no history — exactly as /history refuses them.
    ['staff', OUT],
    ['index', row('index', 'refused:barrier', 'refused:barrier', 'index')],
    ['regulator', row('regulator', 'refused:area', 'refused:area', 'regulator')],
  ]
  for (const [viewer, expected] of TABLE) {
    it(`${viewer}`, () => {
      expect(Object.fromEntries(SERIES_IDS.map((id) => [id, answer(V[viewer], id)]))).toEqual(expected)
    })
  }

  it('covers every fixture', () => {
    expect(TABLE.map(([v]) => v).sort()).toEqual(Object.keys(V).sort())
  })

  it('the staff row, a held seat and an impersonation are refused every index series (C10)', () => {
    for (const v of [V.staff, V.acting, V.heldTwoStep, V.heldProhibition]) {
      for (const id of ['index.fixing', 'index.point.staff', 'index.sample.staff'] as const) expect(isRefused(audienceFor(v, id))).toBe(true)
    }
  })

  it('no chart is refused for want of a licence any more', () => {
    for (const v of Object.values(V)) for (const id of SERIES_IDS) expect(answer(v, id)).not.toBe('refused:licence_required')
  })

  it('hands out only an audience the catalogue lists for that series', () => {
    expect(SERIES['index.fixing'].audiences).toEqual(['licensee', 'customer', 'index', 'regulator'])
    for (const v of Object.values(V)) {
      for (const id of SERIES_IDS) {
        const e = audienceFor(v, id)
        if (!isRefused(e)) expect(SERIES[id].audiences).toContain(e)
      }
    }
  })

  it('every audience the catalogue lists is reachable by some viewer (the table is not narrower than the promise)', () => {
    for (const id of SERIES_IDS) {
      const reached = new Set(Object.values(V).map((v) => audienceFor(v, id)).filter((e) => !isRefused(e)))
      expect([...reached].sort()).toEqual([...SERIES[id].audiences].sort())
    }
  })
})

describe('chartLinkable — a link to a price chart is drawn for a tenant seat that sees one', () => {
  it('a verified customer (any seat) and a licensee; nobody else', () => {
    const linkable = Object.entries(V).filter(([, v]) => chartLinkable(v)).map(([k]) => k).sort()
    expect(linkable).toEqual(['customer', 'customerBelowT1Licensed', 'customerBelowT1LicensedNoSeat', 'customerLicensed', 'customerNoSeat', 'providerLicensed'].sort())
  })
})

describe('accessLine — one sentence for a refused reader, a link only for one who can act', () => {
  it('customers_only: the sentence, no link', () => {
    for (const v of [V.public, V.staff, V.provider, V.heldProhibition]) expect(accessLine('customers_only', v)).toEqual({ key: 'access.customersOnly', link: null })
  })

  it('verification_required: the link to the verify sheet only for a seat that may finish verification', () => {
    expect(accessLine('verification_required', V.customerBelowT1)).toEqual({ key: 'access.verify', link: { key: 'access.verifyLink', href: settingsHref('company', { sheet: 'verify' }) } })
    expect(accessLine('verification_required', tenant({ verified: false, canVerify: false }))).toEqual({ key: 'access.verify', link: null })
  })

  it('two_step_required: the person’s own account security page, always', () => {
    expect(accessLine('two_step_required', V.heldTwoStep)).toEqual({ key: 'access.twoStep', link: { key: 'access.twoStepLink', href: routes.account.security } })
  })

  it('acting: the sentence, no link', () => {
    expect(accessLine('acting', V.acting)).toEqual({ key: 'access.acting', link: null })
  })

  it('not_found, barrier and area say nothing', () => {
    for (const r of ['not_found', 'barrier', 'area'] as const) expect(accessLine(r, V.public)).toBeNull()
  })

  it('every refusal the table hands a viewer for the price chart has its sentence', () => {
    for (const v of Object.values(V)) {
      const e = audienceFor(v, 'index.fixing')
      if (isRefused(e)) expect(accessLine(e.refused, v), JSON.stringify(v)).not.toBeNull()
    }
  })
})

function session(o: Partial<AppSession>): AppSession {
  return {
    sessionId: 's', userId: 'user-1', name: 'n', email: 'e@example.com', status: 'active', locale: 'en',
    organizationId: 'org-1', organizationName: 'Northwind Systems Inc', role: 'owner', orgType: 'customer', kybTier: 'T2',
    grants: [] as const, accountKind: 'company' as const, activeMembers: 2, memberships: [], impersonatedBy: null, ip: null, ...o,
  }
}

describe('viewerFrom — the session, as the charts see it (fourteen shapes)', () => {
  const fixing = (s: AppSession | null, licensed = false) => answer(viewerFrom(s, licensed), 'index.fixing')

  it('no session, a waitlisted person with no seat, a suspended person and a misfit seat are the public reader', () => {
    expect(viewerFrom(null, false)).toEqual({ kind: 'public' })
    expect(viewerFrom(session({ organizationId: null, role: null, orgType: null, status: 'waitlisted' }), false)).toEqual({ kind: 'public' })
    expect(viewerFrom(session({ status: 'suspended' }), true)).toEqual({ kind: 'public' })
    // 0100: an index role in a customer organisation holds nothing — least of all the index's history.
    expect(viewerFrom(session({ role: 'index_admin' as AppSession['role'], orgType: 'customer' }), false)).toEqual({ kind: 'public' })
  })

  it('a held session is held; a verified customer held for two-step is told how to get the chart', () => {
    expect(viewerFrom(session({ hold: 'mfa_enrolment' }), true)).toEqual({ kind: 'held', userId: 'user-1', hold: 'mfa_enrolment', verified: true })
    expect(fixing(session({ hold: 'mfa_enrolment' }))).toBe('refused:two_step_required')
    expect(viewerFrom(session({ hold: 'trading_prohibition', orgType: 'benchmark_admin', role: 'index_admin' }), false)).toEqual({ kind: 'held', userId: 'user-1', hold: 'trading_prohibition', verified: false })
    expect(fixing(session({ hold: 'trading_prohibition', orgType: 'benchmark_admin', role: 'index_admin' }))).toBe('refused:customers_only')
  })

  it('an impersonated seat is acting, even when the organisation holds a licence and is held (C10)', () => {
    // ops_admin in Lakeshore's seat: the licence is Lakeshore's, the eyes are te_staff's.
    const v = viewerFrom(session({ impersonatedBy: 'ops-admin-1', organizationName: 'Lakeshore Analytics Ltd' }), true)
    expect(v).toEqual({ kind: 'acting', userId: 'ops-admin-1' })
    for (const id of SERIES_IDS) expect(isRefused(audienceFor(v, id)), id).toBe(true)
    expect(viewerFrom(session({ impersonatedBy: 'ops-admin-1', hold: 'mfa_enrolment' }), false)).toEqual({ kind: 'acting', userId: 'ops-admin-1' })
  })

  it('a customer at T0 must verify; at T1 and T3 it sees the chart; at T0 with a licence it is a licensee', () => {
    expect(fixing(session({ kybTier: 'T0' }))).toBe('refused:verification_required')
    expect(fixing(session({ kybTier: 'T1' }))).toBe('customer')
    expect(fixing(session({ kybTier: 'T3' }))).toBe('customer')
    expect(fixing(session({ kybTier: 'T0' }), true)).toBe('licensee')
  })

  it('a customer seat is a tenant, with its verification, licence, market seat, verify verb and own tenant session', () => {
    const s = session({})
    const v = viewerFrom(s, false)
    expect(v).toMatchObject({ kind: 'tenant', tenantId: 'org-1', userId: 'user-1', orgType: 'customer', orgName: 'Northwind Systems Inc', verified: true, historyLicence: false, marketSeat: mayEnterArea(s, 'market'), canVerify: true })
    expect(v.kind === 'tenant' && v.ctx).toMatchObject({ tenantId: 'org-1', userId: 'user-1', dbRole: 'app_tenant' })
    // A viewer seat reads the chart and may not finish the organisation's verification.
    expect(viewerFrom(session({ role: 'viewer' as AppSession['role'] }), false)).toMatchObject({ kind: 'tenant', verified: true, canVerify: false })
  })

  it('a provider is a tenant that is never a verified customer: refused without a licence, a licensee with one', () => {
    const provider = session({ orgType: 'provider', role: 'account_owner', kybTier: 'T0' })
    expect(viewerFrom(provider, false)).toMatchObject({ kind: 'tenant', orgType: 'provider', verified: false, marketSeat: false })
    expect(fixing(provider)).toBe('refused:customers_only')
    expect(fixing(provider, true)).toBe('licensee')
  })

  it('te_staff seats are staff, benchmark seats index, the regulator the regulator', () => {
    expect(viewerFrom(session({ orgType: 'te_staff', role: 'desk' }), false)).toEqual({ kind: 'staff', userId: 'user-1' })
    expect(viewerFrom(session({ orgType: 'te_staff', role: 'compliance' }), true)).toEqual({ kind: 'staff', userId: 'user-1' })
    expect(fixing(session({ orgType: 'te_staff', role: 'desk' }))).toBe('refused:customers_only')
    expect(viewerFrom(session({ orgType: 'benchmark_admin', role: 'index_admin' }), false)).toEqual({ kind: 'index', userId: 'user-1', role: 'index_admin' })
    expect(viewerFrom(session({ orgType: 'regulator_readonly', role: 'reader' }), false)).toEqual({ kind: 'regulator', userId: 'user-1', role: 'reader' })
  })
})

describe('viewerOf — one licence read, and only for a seat that can use a licence', () => {
  beforeEach(() => {
    licence.calls = []
    licence.held = new Set(['org-1'])
  })

  it('reads the organisation’s licence for a tenant seat', async () => {
    expect(await viewerOf(session({}))).toMatchObject({ kind: 'tenant', historyLicence: true })
    expect(licence.calls).toEqual(['org-1'])
    expect(await viewerOf(session({ organizationId: 'org-2' }))).toMatchObject({ kind: 'tenant', historyLicence: false })
  })

  it('never asks for staff, index, regulator, a held session, an impersonation or no session', async () => {
    await viewerOf(null)
    await viewerOf(session({ orgType: 'te_staff', role: 'desk' }))
    await viewerOf(session({ orgType: 'benchmark_admin', role: 'index_admin' }))
    await viewerOf(session({ orgType: 'regulator_readonly', role: 'reader' }))
    await viewerOf(session({ hold: 'mfa_enrolment' }))
    await viewerOf(session({ impersonatedBy: 'ops-admin-1' }))
    await viewerOf(session({ status: 'suspended' }))
    expect(licence.calls).toEqual([])
  })
})
