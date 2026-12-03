/* Settings › People, rendered (W4-L2, 26 Sep 2026; w4-settings-front.md §4.4, §3.2; answer 5).

   The section rendered to static markup with its reads stubbed, as the seat that reads it:
     1. a TEAM OWNER reads "Selling and buying" as names, [Change] into the authority sheet, the
        members table whose rows open the member sheet, and colleagues' addresses;
     2. a seat that does not manage members (an engineer) reads names only: no row is a link, no
        [Invite someone], no [Change], and no address is read at all (`emails: 'own'`);
     3. a ONE-PERSON company reads one sentence and [Invite someone] — no table and no role word;
     4. the section column never draws a filled button, and a personal account has no section;
     5. the view is the account's EXPERIENCE (Round 3 · Stage 3, `peopleViewOf`): Just me the
        invitation, Team and Departments the members; a Team's owner reads [Departments], an engineer
        does not; in Departments the table gains a Department column — each person's department or
        "No department" — grouped by department name with "No department" last.
   The table and the sheets are stubbed: the table's own rendering is tests/unit/components/app/
   data-table.test.ts's, and each sheet opens only from `?sheet=` (not asked here). */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

const s = vi.hoisted(() => ({ emails: [] as string[], invitationsRead: 0, departmentsRead: 0 }))

const t = (ns: string) =>
  Object.assign((key: string, v?: Record<string, unknown>) => `${ns}.${key}${v ? `(${Object.values(v).join('|')})` : ''}`, { raw: (key: string) => `${ns}.${key}`, has: () => true })

vi.mock('next-intl/server', () => ({ getTranslations: async (o: { namespace?: string } | string) => t(typeof o === 'string' ? o : (o.namespace ?? '')) }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  redirect: () => {},
}))
vi.mock('@/lib/queries/auth/tenant', () => ({
  seatsOf: async (_org: string, who: { emails: string }) => {
    s.emails.push(who.emails)
    return [
      { userId: 'u-dana', name: 'Dana Whitfield', email: who.emails === 'all' ? 'dana@northwind.example' : null, role: 'owner', status: 'active', joinedAt: '2025-08-10T00:00:00Z', grants: [] },
      { userId: 'u-helen', name: 'Helen Vasquez', email: who.emails === 'all' ? 'helen@northwind.example' : null, role: 'signing_officer', status: 'active', joinedAt: '2025-08-10T00:00:00Z', grants: [] },
      { userId: 'u-omar', name: 'Omar Haddad', email: null, role: 'engineer', status: 'suspended', joinedAt: '2025-08-10T00:00:00Z', grants: [] },
    ]
  },
  pendingInvitations: async () => {
    s.invitationsRead++
    return [{ id: 'inv-1', email: 'sam.lee@northwind.example', role: 'viewer', expiresAt: '2026-10-02T00:00:00Z' }]
  },
}))
vi.mock('@/lib/queries/settings/people', () => ({
  departmentsOf: async () => {
    s.departmentsRead++
    return [
      { id: 'd-tic', name: 'Ticaret', createdAt: '2026-10-01T00:00:00Z', members: 1 },
      { id: 'd-ure', name: 'Üretim', createdAt: '2026-10-01T00:00:00Z', members: 1 },
    ]
  },
  memberDepartmentsOf: async () => new Map([['u-omar', 'd-ure'], ['u-helen', 'd-tic']]),
}))
vi.mock('@/app/[locale]/(customer)/settings/_sheets/departments', () => ({
  DepartmentsSheet: () => null,
  mayHaveDepartments: (p: { audience: { experience?: string } }) => p.audience.experience === 'team' || p.audience.experience === 'departments',
}))
vi.mock('@/app/[locale]/(customer)/settings/_sheets/department', () => ({ DepartmentSheet: () => null }))
vi.mock('@/lib/queries/auth/authority', () => ({ authorityHoldersOf: async () => ({ sign: [{ userId: 'u-helen', name: 'Helen Vasquez' }], buy: [] }) }))
vi.mock('@/lib/queries/auth/buyer-confirmation', () => ({ buyerConfirmationSetting: async () => null }))
vi.mock('@/components/auth/buyer-confirmation-setting', () => ({ BuyerConfirmationSetting: () => null }))
vi.mock('@/components/auth/authority-toggle', () => ({ AuthorityControl: () => h('div', { 'data-authority-control': '' }), AuthorityScope: ({ children }: { children?: ReactNode }) => children }))
vi.mock('@/components/settings/members-table', () => ({
  SettingsTable: ({ rows, columns }: { rows: { key: string; href?: string; cells: Record<string, ReactNode> }[]; columns: { id: string }[] }) =>
    h(
      'div',
      { 'data-table': '', 'data-columns': columns.map((c) => c.id).join(',') },
      rows.map((r) => h('div', { key: r.key, 'data-row': r.key, 'data-href': r.href ?? '' }, r.cells.person, r.cells.role, r.cells.department ? h('span', { 'data-dept-cell': '' }, r.cells.department) : null)),
    ),
}))
vi.mock('@/app/[locale]/(customer)/settings/_sheets/invite', () => ({ InviteSheet: () => null }))
vi.mock('@/app/[locale]/(customer)/settings/_sheets/roles', () => ({ RolesSheet: () => null }))
vi.mock('@/app/[locale]/(customer)/settings/_sheets/member', () => ({ MemberSheet: () => null }))
vi.mock('@/app/[locale]/(customer)/settings/_sheets/authority', () => ({ AuthoritySheet: () => null, soloGrantLabels: async () => ({}) }))

const { PeopleSection } = await import('@/app/[locale]/(customer)/settings/_sections/people')

const PERMS = await import('@/lib/auth/roles').then((m) => m.PERMS)
type Role = keyof typeof PERMS
const holds = (r: Role) => (p: string) => (PERMS[r] as readonly string[]).includes(p)

type Exp = 'personal' | 'solo' | 'team' | 'departments'
function props(role: Role, over: { activeMembers?: number; personal?: boolean; experience?: Exp } = {}) {
  const experience: Exp = over.experience ?? (over.personal ? 'personal' : over.activeMembers === 1 ? 'solo' : 'team')
  return {
    locale: 'en' as const,
    session: { userId: 'u-dana', organizationName: 'Northwind Systems Inc', impersonatedBy: null, role } as never,
    tenant: { tenantId: 'org-1', orgType: 'customer', role, kybTier: 'T2', userId: 'u-dana', grants: [], accountKind: over.personal ? 'personal' : 'company', activeMembers: over.activeMembers ?? 5 } as never,
    can: holds(role),
    audience: { personal: over.personal ?? false, textsPending: false, experience },
    query: {},
  }
}

async function render(p: ReturnType<typeof props>): Promise<string> {
  const el = await PeopleSection(p as never)
  return el ? renderToStaticMarkup(el as never) : ''
}

describe('Settings › People', () => {
  it('a team owner: names, Change, member rows that open their sheet, and addresses', async () => {
    s.emails.length = 0
    const html = await render(props('owner'))
    expect(html).toContain('settings.people.signsFor(Northwind Systems Inc)')
    expect(html).toContain('Helen Vasquez')
    expect(html).toContain('settings.people.nobody')
    expect(html).toContain('href="/settings?section=people&amp;sheet=authority"')
    expect(html).toContain('data-href="/settings?section=people&amp;sheet=member&amp;id=u-helen"')
    expect(html).toContain('data-href="/settings?section=people&amp;sheet=member&amp;id=inv-1"')
    expect(html).toContain('helen@northwind.example')
    expect(html).toContain('href="/settings?section=people&amp;sheet=invite"')
    expect(s.emails).toEqual(['all'])
    // An exception is a chip; "Active" never is.
    expect(html).toContain('admin.users.statusShort.suspended')
    expect(html).not.toContain('admin.users.statusShort.active')
  })

  it('an engineer: names only — no row is a link, no invite, no change, no address read', async () => {
    s.emails.length = 0
    const before = s.invitationsRead
    const html = await render(props('engineer'))
    expect(html).not.toContain('data-row-link')
    expect(html).not.toMatch(/data-href="\/settings/)
    expect(html).not.toContain('sheet=invite')
    expect(html).not.toContain('sheet=authority')
    expect(html).not.toContain('@northwind.example')
    expect(s.emails).toEqual(['own'])
    expect(s.invitationsRead).toBe(before)
  })

  it('a one-person company: one sentence and Invite, no table and no role word', async () => {
    const html = await render(props('owner', { activeMembers: 1 }))
    expect(html).toContain('data-members-solo')
    expect(html).not.toContain('data-table')
    expect(html).not.toContain('admin.roleName')
    expect(html).toContain('sheet=invite')
  })

  it('no filled button in the section column, and no section for a personal account', async () => {
    const html = await render(props('owner'))
    expect(html).not.toMatch(/data-slot="button" data-variant="default"/)
    expect(await render(props('owner', { personal: true }))).toBe('')
  })
})

describe('Settings › People, per experience (Round 3 · Stage 3)', () => {
  it('the view is the experience: Just me invites, a Team lists its members', async () => {
    const solo = await render(props('owner', { activeMembers: 3, experience: 'solo' }))
    expect(solo).toContain('data-members-solo')
    const team = await render(props('owner', { activeMembers: 1, experience: 'team' }))
    expect(team).toContain('data-table')
  })

  it("a Team's owner reads [Departments]; an engineer does not; Just me has none", async () => {
    expect(await render(props('owner'))).toContain('href="/settings?section=people&amp;sheet=departments"')
    expect(await render(props('engineer'))).not.toContain('sheet=departments')
    expect(await render(props('owner', { activeMembers: 1 }))).not.toContain('sheet=departments')
  })

  it('a Team has no Department column and reads no department', async () => {
    const before = s.departmentsRead
    const html = await render(props('owner'))
    expect(html).toContain('data-columns="person,role,joined"')
    expect(s.departmentsRead).toBe(before)
  })

  it('Departments: the column, each person in theirs or "No department", grouped by name with none last', async () => {
    const html = await render(props('owner', { experience: 'departments' }))
    expect(html).toContain('data-columns="person,role,department,joined"')
    expect(html).toContain('Ticaret')
    expect(html).toContain('Üretim')
    expect(html).toContain('settings.people.noDepartment')
    // Helen (Ticaret) before Omar (Üretim) before Dana (none) and the invitation (none).
    const order = [...html.matchAll(/data-row="([^"]+)"/g)].map((x) => x[1])
    expect(order).toEqual(['u-helen', 'u-omar', 'u-dana', 'inv-1'])
  })
})
