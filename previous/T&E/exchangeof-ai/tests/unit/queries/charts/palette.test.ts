/* ⌘K "Price charts" (DECISIONS-SPEC D1, J18, A-CA3; W2-L2) — lib/queries/charts/palette.ts.

   Entries only for a seat a chart link may be drawn for (`chartLinkable`: a verified customer or
   a licensee), one per published series, each to `/series/<code>` under the one "Price charts"
   group — and nothing for a stranger, a customer below T1, a provider without a licence, staff,
   a held seat or an impersonation. A failed read costs the palette its group, never the shell.

   No database: the licence read and the series list are replaced. */
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/unit/queries/charts: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/unit/queries/charts: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/unit/queries/charts: no database in this suite')
  },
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
  activeTenant: () => null,
}))
const published = vi.hoisted(() => ({ fail: false }))
vi.mock('@/lib/queries/index/public', () => ({
  hasHistoryLicence: async () => false,
  publishedSeries: async () => {
    if (published.fail) throw new Error('unreadable')
    return [
      { code: 'AZ-PTU-EU', displayName: 'Azure PTU · West Europe' },
      { code: 'OAI-GC', displayName: 'OpenAI credits' },
    ]
  },
}))

const { chartPaletteItems, chartPaletteRows } = await import('@/lib/queries/charts/palette')
type Viewer = import('@/lib/charts/entitlement').Viewer

const CTX = { tenantId: 't', orgType: 'customer', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, role: 'engineer', kybTier: 'T1', userId: 'u' } as const
const tenant = (o: Partial<Extract<Viewer, { kind: 'tenant' }>>): Viewer => ({
  kind: 'tenant', tenantId: 't', userId: 'u', orgType: 'customer', orgName: 'Northwind', verified: true, historyLicence: false, marketSeat: false, canVerify: false, ctx: CTX, ...o,
})
const SERIES = [
  { code: 'AZ-PTU-EU', displayName: 'Azure PTU · West Europe' },
  { code: 'OAI-GC', displayName: 'OpenAI credits' },
]
const LABELS = { group: 'Price charts', item: (s: string) => `Price chart · ${s}` }

describe('chartPaletteRows — one row per published series, for a seat that may open a chart', () => {
  it('a verified customer (any seat: here an engineer with no market seat) gets every series', () => {
    expect(chartPaletteRows(tenant({}), SERIES, LABELS)).toEqual([
      { label: 'Price chart · Azure PTU · West Europe', href: '/series/AZ-PTU-EU', group: 'Price charts', hint: 'AZ-PTU-EU' },
      { label: 'Price chart · OpenAI credits', href: '/series/OAI-GC', group: 'Price charts', hint: 'OAI-GC' },
    ])
  })

  it('a licensee below T1 gets them too', () => {
    expect(chartPaletteRows(tenant({ verified: false, historyLicence: true }), SERIES, LABELS)).toHaveLength(2)
  })

  const refused: [string, Viewer][] = [
    ['a stranger', { kind: 'public' }],
    ['a customer below T1 without a licence', tenant({ verified: false })],
    ['a provider without a licence', tenant({ orgType: 'provider', verified: false })],
    ['staff', { kind: 'staff', userId: 'u' }],
    ['a held seat', { kind: 'held', userId: 'u', hold: 'mfa_enrolment', verified: true }],
    ['an impersonation', { kind: 'acting', userId: 'ops' }],
    ['the index', { kind: 'index', userId: 'u', role: 'index_admin' }],
  ]
  it.each(refused)('%s gets none', (_who, v) => {
    expect(chartPaletteRows(v, SERIES, LABELS)).toEqual([])
  })
})

describe('chartPaletteItems — the read around it', () => {
  it('nobody signed in: nothing, and the series list is not needed', async () => {
    expect(await chartPaletteItems(null, LABELS)).toEqual([])
  })

  it('a failed read costs the palette its group, never the shell', async () => {
    published.fail = true
    await expect(chartPaletteItems(null, LABELS)).resolves.toEqual([])
    published.fail = false
  })
})
