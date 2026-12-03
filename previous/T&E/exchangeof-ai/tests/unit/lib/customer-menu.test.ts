/* lib/nav/customer.ts — the one customer menu (W2 F2; BUILD-SPEC §3.2 and §3.10 W2-L2).

   The role table is the plan's (§3.2), at most five places each; every entry opens for the seat
   (it is in an area the role may enter); every landing is an entry of the role's menu; the
   lighting and the back link follow the table; and no staff, index, provider or regulator role
   is a customer role. Pure: no database, no translation.

   Round 3 Stage 2 (9 Oct 2026; plan Parts 1 and 2): Prices joins after Market for every role and
   every experience; Reports leaves the menu (Spend's header opens it, `reachesReports`) and lights
   Spend; the menu is cut per experience (`customerMenuOf`) — Personal and Just me have no
   Commitments entry. The whole role × experience table is written out below. */
import { describe, expect, it } from 'vitest'

import { landingForRole } from '@/lib/auth/landing'
import { ALL_ROLES, CUSTOMER_ROLES, type CustomerRole } from '@/lib/auth/roles'
import {
  CUSTOMER_MENU,
  CUSTOMER_MENU_BY_ROLE,
  MENU_BY_EXPERIENCE,
  MENU_KEYS,
  customerBack,
  customerMenuOf,
  isCustomerRole,
  menuKeyOf,
  parentOf,
  reachesReports,
  type MenuKey,
} from '@/lib/nav/customer'
import { areasFor } from '@/lib/queries/auth/shell'
import { areaOf, pathOf, routes, withQuery } from '@/lib/routes'
import { EXPERIENCES, type Experience } from '@/lib/ui/audience'

/** A team's menu per role (plan §3.2; Round 3: + Prices, − Reports). */
const PLAN: Record<CustomerRole, readonly MenuKey[]> = {
  owner: ['home', 'commitments', 'market', 'prices', 'spend'],
  admin: ['home', 'commitments', 'prices', 'spend'],
  finops: ['home', 'commitments', 'prices', 'spend'],
  finance: ['home', 'commitments', 'prices', 'spend'],
  engineer: ['home', 'commitments', 'prices', 'spend'],
  viewer: ['home', 'commitments', 'prices', 'spend'],
  signing_officer: ['home', 'commitments', 'market', 'prices', 'spend'],
  buyer_officer: ['home', 'market', 'prices'],
  // Round 3 · Stage 3: sells and buys — every place the seller and the buyer have.
  trader: ['home', 'commitments', 'market', 'prices', 'spend'],
}

/** Personal and Just me: the same seats, no Commitments entry (plan Part 2). */
const ONE_PERSON: Record<CustomerRole, readonly MenuKey[]> = {
  owner: ['home', 'market', 'prices', 'spend'],
  admin: ['home', 'prices', 'spend'],
  finops: ['home', 'prices', 'spend'],
  finance: ['home', 'prices', 'spend'],
  engineer: ['home', 'prices', 'spend'],
  viewer: ['home', 'prices', 'spend'],
  signing_officer: ['home', 'market', 'prices', 'spend'],
  buyer_officer: ['home', 'market', 'prices'],
  trader: ['home', 'market', 'prices', 'spend'],
}

const TABLE: Record<Experience, Record<CustomerRole, readonly MenuKey[]>> = { personal: ONE_PERSON, solo: ONE_PERSON, team: PLAN, departments: PLAN }

describe('the role table', () => {
  it('equals the plan (§3.2), at most five entries each, in menu order', () => {
    expect(CUSTOMER_MENU_BY_ROLE).toEqual(PLAN)
    for (const role of CUSTOMER_ROLES) {
      const keys = CUSTOMER_MENU_BY_ROLE[role]
      expect(keys.length, role).toBeLessThanOrEqual(5)
      expect([...keys], role).toEqual(MENU_KEYS.filter((k) => keys.includes(k)))
    }
  })

  it('the menu reads Home · Commitments · Market · Prices · Spend; Reports is no entry', () => {
    expect(MENU_KEYS).toEqual(['home', 'commitments', 'market', 'prices', 'spend'])
    expect(Object.keys(CUSTOMER_MENU)).not.toContain('reports')
    expect(CUSTOMER_MENU.prices).toMatchObject({ labelKey: 'nav.customer.prices', href: routes.prices })
  })

  it('every entry opens in an area the role may enter — Prices is the public price list', () => {
    for (const role of CUSTOMER_ROLES) {
      for (const k of CUSTOMER_MENU_BY_ROLE[role]) {
        const area = areaOf(CUSTOMER_MENU[k].href)
        if (k === 'prices') {
          // Not an area: /series opens for anyone and explains a refusal in one sentence.
          expect(area, `${role} ${k}`).toBeNull()
          continue
        }
        expect(area, `${role} ${k}`).not.toBeNull()
        expect(areasFor(role), `${role} ${k}`).toContain(area)
      }
    }
  })

  it('every role and every experience has Prices', () => {
    for (const e of EXPERIENCES) for (const role of CUSTOMER_ROLES) expect(customerMenuOf(role, e), `${e} ${role}`).toContain('prices')
  })

  it('every customer landing is an entry of the role’s own menu, in every experience', () => {
    for (const role of CUSTOMER_ROLES) {
      const landing = landingForRole(role)
      for (const e of EXPERIENCES) {
        const entries = customerMenuOf(role, e).map((k) => CUSTOMER_MENU[k].href)
        expect(entries, `${e} ${role}`).toContain(landing)
      }
    }
    expect(landingForRole('engineer')).toBe(routes.register.spend)
    expect(landingForRole('viewer')).toBe(routes.register.spend)
    expect(landingForRole('buyer_officer')).toBe(routes.register.root)
    expect(landingForRole('trader')).toBe(routes.register.root)
  })

  it('no staff, index, provider or regulator role is a customer role', () => {
    for (const role of ALL_ROLES) expect(isCustomerRole(role), role).toBe((CUSTOMER_ROLES as readonly string[]).includes(role))
    expect(isCustomerRole(null)).toBe(false)
    for (const role of ['desk', 'compliance', 'ops_admin', 'index_admin', 'account_owner', 'reader'] as const) expect(isCustomerRole(role)).toBe(false)
  })
})

describe('the menu per experience (plan Part 2)', () => {
  it('Personal and Just me: Home · Market · Prices · Spend; Team and Departments: all five', () => {
    expect(MENU_BY_EXPERIENCE).toEqual({
      personal: ['home', 'market', 'prices', 'spend'],
      solo: ['home', 'market', 'prices', 'spend'],
      team: ['home', 'commitments', 'market', 'prices', 'spend'],
      departments: ['home', 'commitments', 'market', 'prices', 'spend'],
    })
  })

  it('the whole role × experience table, at most five, in menu order', () => {
    for (const e of EXPERIENCES) {
      for (const role of CUSTOMER_ROLES) {
        const keys = customerMenuOf(role, e)
        expect(keys, `${e} ${role}`).toEqual(TABLE[e][role])
        expect(keys.length, `${e} ${role}`).toBeLessThanOrEqual(5)
        expect([...keys], `${e} ${role}`).toEqual(MENU_KEYS.filter((k) => keys.includes(k)))
      }
    }
  })

  it('no experience is given: a team’s', () => {
    for (const role of CUSTOMER_ROLES) expect(customerMenuOf(role)).toEqual(PLAN[role])
  })
})

describe('reachesReports — who Spend’s header offers Reports to', () => {
  it('the seats whose menu carried Reports before it left', () => {
    const offered = CUSTOMER_ROLES.filter((r) => reachesReports(r))
    expect(offered).toEqual(['owner', 'admin', 'finops', 'finance', 'signing_officer', 'trader'])
    expect(reachesReports(null)).toBe(false)
    expect(reachesReports('desk')).toBe(false)
  })
})

describe('menuKeyOf — what a page lights', () => {
  const cases: [string, MenuKey | null][] = [
    [routes.register.root, 'home'],
    [routes.register.commitments, 'commitments'],
    [routes.register.commitment('x'), 'commitments'],
    [routes.register.accounting(), 'commitments'],
    [routes.register.commitmentTerm('x', 'committed_rate'), 'commitments'],
    [withQuery(routes.market.root, { view: 'money', i: 'openai_gc' }), 'market'],
    [routes.market.transferNew, 'market'],
    // Reports left the menu (Round 3): Spend's header opens it, so Spend lights it.
    [routes.register.weeklySummary('2026-08-31'), 'spend'],
    [routes.register.reports, 'spend'],
    // Prices: the list and every chart under it — never the index admin's series pages.
    [routes.prices, 'prices'],
    [routes.series('x'), 'prices'],
    [routes.series('TE.openai_gc.us-east.D2.6-12'), 'prices'],
    [routes.index.series('x'), null],
    [routes.register.spend, 'spend'],
    [routes.register.spendView('price'), 'spend'],
    [routes.register.spendRules(), 'spend'],
    // W3/W4 (B1-R): Settings — sources, the audit trail, onboarding — is lit by no entry.
    [routes.settings.root, null],
    [routes.settings.section('connections'), null],
    [routes.method, null],
  ]
  it.each(cases)('%s → %s', (href, key) => {
    expect(menuKeyOf(href)).toBe(key)
  })

  it('never reads the query', () => {
    expect(menuKeyOf(`${routes.register.root}?c=${routes.market.root}`)).toBe('home')
  })
})

describe('customerBack — where a detail page goes back to', () => {
  it('is null on a menu root', () => {
    for (const k of MENU_KEYS) expect(customerBack('owner', CUSTOMER_MENU[k].href), k).toBeNull()
    expect(customerBack('owner', withQuery(routes.market.root, { sheet: 'transfer', id: 's' }))).toBeNull()
  })

  it('is the owning entry when the role has it, else Home', () => {
    expect(customerBack('owner', routes.register.commitment('x'))).toBe('commitments')
    expect(customerBack('buyer_officer', routes.register.commitment('x'))).toBe('home')
    expect(customerBack('engineer', routes.register.commitmentEdit('x'))).toBe('commitments')
    expect(customerBack('admin', routes.market.transferNew)).toBe('home')
    expect(customerBack('owner', routes.market.transferNew)).toBe('market')
    expect(customerBack('owner', routes.settings.section('people'))).toBe('home')
    // A sheet of a menu root is that root: no back link.
    expect(customerBack('engineer', routes.register.spendRules())).toBeNull()
  })

  it('Reports goes back to Spend, whose header opens it; a chart to Prices', () => {
    expect(customerBack('finance', routes.register.reports)).toBe('spend')
    expect(customerBack('finance', routes.register.weeklySummary('2026-08-31'))).toBe('spend')
    expect(customerBack('buyer_officer', routes.register.reports)).toBe('home')
    for (const role of CUSTOMER_ROLES) {
      expect(customerBack(role, routes.prices), role).toBeNull()
      for (const e of EXPERIENCES) expect(customerBack(role, routes.series('x'), e), `${e} ${role}`).toBe('prices')
    }
  })

  it('per experience: a root the seat’s menu does not carry goes back Home', () => {
    expect(customerBack('owner', routes.register.commitments, 'personal')).toBe('home')
    expect(customerBack('owner', routes.register.commitment('x'), 'solo')).toBe('home')
    expect(customerBack('owner', routes.register.commitment('x'), 'departments')).toBe('commitments')
    expect(customerBack('owner', routes.market.root, 'personal')).toBeNull()
    expect(customerBack('admin', routes.market.root)).toBe('home')
  })
})

describe('parentOf — a staff detail page’s rail parent', () => {
  const rail = [{ href: routes.desk.root }, { href: routes.desk.deals }, { href: routes.desk.transfers }]
  it('the longest rail prefix, else the area root, never the page itself', () => {
    expect(parentOf(`${routes.desk.deals}/x`, rail, routes.desk.root)).toBe(routes.desk.deals)
    expect(parentOf('/desk/elsewhere/x', rail, routes.desk.root)).toBe(routes.desk.root)
    expect(parentOf(routes.desk.root, rail, routes.desk.root)).toBeNull()
    expect(parentOf(routes.desk.deals, rail, routes.desk.root)).toBeNull()
  })

  it('reads paths, not queries', () => {
    expect(pathOf(`${routes.desk.deals}?x=1`)).toBe(routes.desk.deals)
    expect(parentOf(`${routes.desk.deals}?x=1`, rail, routes.desk.root)).toBeNull()
  })
})
