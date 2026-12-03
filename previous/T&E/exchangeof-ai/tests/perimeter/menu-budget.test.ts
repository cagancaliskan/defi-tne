/* THE MENU BUDGET (Wave 7, W7-L1, 26 Sep 2026; w7-hold-line.md §6.2 and §8, plan §3.1–3.2,
   BUILD-SPEC-W3-7 §4.4 rule 5).

   The plan took the menus from 66 entries under 17 headings to 32 entries and none. This holds it,
   from the registries themselves (the DOM half — the rail really draws them, the bottom bar, no
   breadcrumb, the lit entry equals the h1 — is e2e/journeys/budgets.spec.ts):

     1. CUSTOMER: every role's menu (lib/nav/customer.ts) has at most five entries.
     2. STAFF: for each staff, index, provider and regulator role and each area it enters, the DRAWN
        rail — the area's items minus `paletteOnly` and `devOnly` (production), filtered as
        components/app/shell-data.ts filters them (any-of `permissions`) — has at most six entries.
     3. NO HEADINGS on a drawn area's groups.
     4. DISTINCT ENTRIES PER AREA: desk ≤ 6, compliance ≤ 3, admin ≤ 4 (production), index ≤ 5,
        provider ≤ 3, regulator 0 (plan §4.6: the page has no menu). `register` and `market` draw no
        rail for anyone: every role that enters them is a customer, and draws the one menu.
     5. TOTAL: 5 customer + the drawn staff entries + 6 Settings sections ≤ 32.
     6. PINNED: the bottom bar is drawn only for a menu of at most five (`BOTTOM_BAR_MAX = 5`).
     7. NEGATIVE CONTROL: a synthetic seven-item area with a heading fails rules 2 and 3.

   MENU_DEBT names what the tree draws above the plan and who owns the fix. It can only shrink: a
   row whose area now meets its budget fails until it is deleted. */
import { describe, expect, it } from 'vitest'

import { AREAS_BY_ROLE } from '@/lib/auth/areas'
import { ALL_ROLES, hasPermission, orgTypeOfRole, type Role } from '@/lib/auth/roles'
import { NAV } from '@/lib/nav'
import { CUSTOMER_MENU_BY_ROLE, isCustomerRole, MENU_KEYS } from '@/lib/nav/customer'
import type { NavArea, NavItem } from '@/lib/nav/types'
import type { AreaKey } from '@/lib/routes'
import { SETTINGS_SECTIONS } from '@/lib/settings/sections'
import { read } from '../helpers/perimeter'

/** Plan §3.1: 5 customer + 6 settings + desk 6 + compliance 3 + admin 4 + index 5 + provider 3. */
const TOTAL_CEILING = 32
const RAIL_MAX = 6
const CUSTOMER_MAX = 5

/** Rule 4, the plan's menus after (§3.1, §3.2), per area. */
export const AREA_MAX: Readonly<Partial<Record<AreaKey, number>>> = { desk: 6, compliance: 3, admin: 4, index: 5, provider: 3, regulator: 0 }

/** What the tree draws above the plan, each with its owner and debt row. Only shrinks. Empty since
 *  Round 4 · Part 1 (11 Oct 2026): the regulator's one item ("Overview") is `paletteOnly`, so the
 *  reader's page draws no menu (plan §4.6; debt #72). The machinery stays for the next row. */
const MENU_DEBT: readonly { area: AreaKey; drawn: number; why: string }[] = []

const STAFF_ROLES = ALL_ROLES.filter((r) => orgTypeOfRole(r) !== 'customer')

/** The rail an area draws for a role in production (shell-data.ts: `visible` and not `paletteOnly`). */
export function drawn(area: NavArea, role: Role): NavItem[] {
  return area.groups
    .flatMap((g) => g.items)
    .filter((i) => !i.paletteOnly && !i.devOnly && (!i.permissions?.length || i.permissions.some((p) => hasPermission(role, p))))
}

/** Rules 2 and 3 for one role and one area, as sentences. */
export function railFindings(area: NavArea, role: Role): string[] {
  const out: string[] = []
  const items = drawn(area, role)
  if (items.length > RAIL_MAX) out.push(`${role} ${area.key}: ${items.length} entries > ${RAIL_MAX}`)
  if (items.length > 0 && area.groups.some((g) => g.labelKey !== undefined && g.items.some((i) => items.includes(i)))) out.push(`${role} ${area.key}: a heading`)
  return out
}

/** The distinct entries an area draws for any role that enters it (rule 4). */
function distinctEntries(area: NavArea): string[] {
  const roles = ALL_ROLES.filter((r) => AREAS_BY_ROLE[r].includes(area.key) && !isCustomerRole(r))
  return [...new Set(roles.flatMap((r) => drawn(area, r).map((i) => i.href)))]
}

const debtOf = (area: AreaKey) => MENU_DEBT.find((d) => d.area === area)

describe('the menu budget (plan §3.1: 32 entries, no headings)', () => {
  it('customer: every role has at most five entries', () => {
    for (const [role, keys] of Object.entries(CUSTOMER_MENU_BY_ROLE)) expect(keys.length, role).toBeLessThanOrEqual(CUSTOMER_MAX)
  })

  it.each(STAFF_ROLES)('%s: every rail it draws has at most six entries and no heading', (role) => {
    const out: string[] = []
    for (const key of AREAS_BY_ROLE[role]) {
      const area = NAV.find((n) => n.key === key)
      if (area) out.push(...railFindings(area, role))
    }
    expect(out).toEqual([])
  })

  it('register and market draw no rail: every role that enters them is a customer', () => {
    for (const r of ALL_ROLES) {
      if (AREAS_BY_ROLE[r].some((a) => a === 'register' || a === 'market')) expect(isCustomerRole(r), r).toBe(true)
    }
  })

  it('distinct entries per area: desk 6, compliance 3, admin 4, index 5, provider 3, regulator 0 (debt named)', () => {
    const over: string[] = []
    for (const [key, max] of Object.entries(AREA_MAX) as [AreaKey, number][]) {
      const area = NAV.find((n) => n.key === key)
      expect(area, key).toBeDefined()
      const n = distinctEntries(area!).length
      const debt = debtOf(key)
      if (n > (debt ? debt.drawn : max)) over.push(`${key}: ${n} > ${debt ? debt.drawn : max}`)
    }
    expect(over).toEqual([])
  })

  it('the regulator has no menu and no debt row (#72): its one item is palette-only, so the rail draws nothing and ⌘K and the area entry still find the page', () => {
    expect(MENU_DEBT).toEqual([])
    const area = NAV.find((n) => n.key === 'regulator')!
    const items = area.groups.flatMap((g) => g.items)
    expect(items).toHaveLength(1)
    expect(items[0]!.paletteOnly).toBe(true)
    for (const r of STAFF_ROLES) expect(drawn(area, r), r).toEqual([])
  })

  it('MENU_DEBT only shrinks: each row is still drawn exactly as recorded, and says why', () => {
    for (const d of MENU_DEBT) {
      const area = NAV.find((n) => n.key === d.area)!
      const n = distinctEntries(area).length
      expect(n, `${d.area} now draws ${n}: lower or delete its MENU_DEBT row`).toBe(d.drawn)
      expect(d.drawn, `${d.area}: a debt row above the plan`).toBeGreaterThan(AREA_MAX[d.area] ?? 0)
      expect(d.why.length).toBeGreaterThan(0)
    }
  })

  it('the whole app: 5 customer + staff entries + 6 Settings sections ≤ 32 (debt aside)', () => {
    const customer = new Set(Object.values(CUSTOMER_MENU_BY_ROLE).flat()).size
    expect(customer).toBe(MENU_KEYS.length)
    let staff = 0
    for (const key of Object.keys(AREA_MAX) as AreaKey[]) {
      const n = distinctEntries(NAV.find((a) => a.key === key)!).length
      staff += debtOf(key) ? Math.min(n, AREA_MAX[key] ?? 0) : n
    }
    expect(SETTINGS_SECTIONS.length).toBe(6)
    expect(customer + staff + SETTINGS_SECTIONS.length).toBeLessThanOrEqual(TOTAL_CEILING)
  })

  it('the bottom bar is drawn only for a menu of at most five (components/app/shell.tsx)', () => {
    expect(read('components/app/shell.tsx')).toMatch(/^const BOTTOM_BAR_MAX = 5$/m)
  })

  it('the checks bite (negative control): seven items under a heading fail both rules', () => {
    const items: NavItem[] = Array.from({ length: 7 }, (_, i) => ({ labelKey: `x.${i}`, href: `/desk/x${i}` }))
    const synthetic: NavArea = { key: 'desk', labelKey: 'nav.areas.desk', root: '/desk', groups: [{ labelKey: 'x.heading', items }] }
    const out = railFindings(synthetic, 'desk')
    expect(out.some((s) => s.includes('entries'))).toBe(true)
    expect(out.some((s) => s.includes('heading'))).toBe(true)
    const hidden: NavArea = { ...synthetic, groups: [{ items: items.map((i) => ({ ...i, paletteOnly: true })) }] }
    expect(railFindings(hidden, 'desk'), 'palette-only items are not drawn').toEqual([])
  })
})
