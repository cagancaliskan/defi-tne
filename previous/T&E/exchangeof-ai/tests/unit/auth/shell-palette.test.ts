/* ⌘K for a personal account and a one-person company (lib/queries/auth/shell.ts; W4 A4 hand-off
   H-9, B1-S N-6).

   Settings › People replaces the roles matrix. A personal account has no people to list, so ⌘K
   drops that section for it; a one-person company keeps it (its one line, and Invite); a team
   keeps everything. The old roles matrix went with its route key and the palette clause that
   named it (W5-S). */
import { describe, expect, it, vi } from 'vitest'

import { routes } from '@/lib/routes'

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('no database')
  },
  authSql: () => {
    throw new Error('no database')
  },
  migratorSql: () => {
    throw new Error('no database')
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
}))

const PEOPLE = routes.settings.section('people')
const PALETTE = [
  { label: 'Home', href: routes.register.root, group: 'Pages' },
  { label: 'People', href: PEOPLE, group: 'Pages' },
  { label: 'Company', href: routes.settings.section('company'), group: 'Pages' },
]
/* ⌘K "Price charts" (A-CA3, J18; Round 3 · Stage 2, 9 Oct 2026). The group's rows are
   lib/queries/charts/palette.ts's (its own tests pin `chartLinkable`); what is pinned here is the
   shell's gate in front of it: a customer seat, not held, not impersonated, asks for the rows; any
   other session never reads them. `charts` is empty by default so the People rows above compare
   to PALETTE exactly. */
const h = vi.hoisted(() => ({ charts: [] as { code: string; name: string }[], calls: 0 }))
vi.mock('@/lib/queries/charts/palette', () => ({
  chartPaletteItems: async (_session: unknown, labels: { group: string; item: (series: string) => string }) => {
    h.calls += 1
    return h.charts.map((c) => ({ label: labels.item(c.name), href: `/series/${c.code}`, group: labels.group, hint: c.code }))
  },
}))
const LABELS = { personalAccount: 'Personal account', commandCharts: 'Price charts', chartItem: 'Price chart · {series}', roleNames: {} }
vi.mock('@/components/app/shell-data', () => ({ shellData: async () => ({ areas: [], nav: [], palette: PALETTE, labels: LABELS }) }))

const { authedShellData } = await import('@/lib/queries/auth/shell')

function session(accountKind: 'company' | 'personal', activeMembers: number) {
  return {
    sessionId: 's', userId: 'u', name: 'Ruth Adeyemi', email: 'e@example.com', status: 'active' as const, locale: 'en' as const,
    organizationId: 'o', organizationName: 'Lakeshore', role: 'owner' as const, orgType: 'customer' as const, kybTier: 'T2' as const,
    grants: [] as const, accountKind, activeMembers, memberships: [], impersonatedBy: null, ip: null,
  }
}

const hrefs = async (s: ReturnType<typeof session>) => (await authedShellData(s as never, 'en', routes.register.root)).palette.map((i) => i.href)

describe('⌘K and Settings › People', () => {
  it('a personal account: no People', async () => {
    const got = await hrefs(session('personal', 1))
    expect(got).not.toContain(PEOPLE)
    expect(got).toContain(routes.settings.section('company'))
  })

  it('a one-person company keeps People (its one line, and Invite)', async () => {
    const got = await hrefs(session('company', 1))
    expect(got).toContain(PEOPLE)
    expect(got).toEqual(PALETTE.map((i) => i.href))
  })

  /* W5-S (the B1-R hand-off): the roles matrix has no page, no key and no palette clause. Its old
     path answers 308 to People's roles sheet (lib/routes.ts RETIRED). */
  it('no route key names the retired roles page any more', () => {
    expect(JSON.stringify(routes.settings)).not.toContain('/settings/roles')
  })

  it('a team keeps every row', async () => {
    expect(await hrefs(session('company', 3))).toEqual(PALETTE.map((i) => i.href))
  })
})

describe('⌘K "Price charts" — present for a verified seat, absent when held or impersonated', () => {
  const SERIES = { code: 'TE.openai_gc.us-east.D2.6-12', name: 'OpenAI GC · us-east' }
  const charts = async (s: Record<string, unknown>) => (await authedShellData(s as never, 'en', routes.prices)).palette.filter((i) => i.group === 'Price charts')

  it('a verified owner gets one row per published series, opening its series page', async () => {
    h.charts = [SERIES]
    h.calls = 0
    const got = await charts(session('company', 3))
    expect(got).toEqual([{ label: 'Price chart · OpenAI GC · us-east', href: routes.series(SERIES.code), group: 'Price charts', hint: SERIES.code }])
    expect(h.calls).toBe(1)
  })

  it('a held session (two-step enrolment) gets no group, and the rows are never read', async () => {
    h.charts = [SERIES]
    h.calls = 0
    expect(await charts({ ...session('company', 3), hold: 'mfa_enrolment' })).toEqual([])
    expect(h.calls).toBe(0)
  })

  it('an impersonation gets no group, and the rows are never read', async () => {
    h.charts = [SERIES]
    h.calls = 0
    expect(await charts({ ...session('company', 3), impersonatedBy: 'ops-admin' })).toEqual([])
    expect(h.calls).toBe(0)
  })

  it('Prices is a route of its own, and every row of the group opens a page under it', () => {
    expect(routes.prices).toBe('/series')
    expect(routes.series(SERIES.code).startsWith(`${routes.prices}/`)).toBe(true)
  })
})
