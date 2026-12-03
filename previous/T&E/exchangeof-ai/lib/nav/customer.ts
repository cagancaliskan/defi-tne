/* ONE CUSTOMER MENU (W2 F2, 24 Sep 2026; BUILD-SPEC §3.2, plan §3.2).

   A customer seat used to meet two areas — Register and Market — each with its own rail, an
   area switcher between them, and a breadcrumb over both. The founder's plan collapses that
   into ONE menu of at most five places, filtered by role:

     Home · Commitments · Market · Prices · Spend

   No headings, no area switcher, no Register/Market split, no breadcrumb. A page that left
   the menu stays reachable by Search (⌘K), by links and by Home rows. A detail page gets a
   header back link to its menu entry (`customerBack`); a staff detail page to its rail parent
   (`parentOf`).

   Pure data and pure functions: no session, no database, no translation. The shell
   (components/app/shell-data.ts) resolves the labels; the landing (lib/auth/landing.ts) reads
   `CUSTOMER_MENU.spend.href` for the seats that land on Spend.

   NOT A NAV AREA. scripts/gen-barrels.ts leaves this file out of the NAV barrel, as it does
   lib/nav/tabs.ts and lib/nav/entry.ts: it has no default export and must never become an
   entry in NAV. tests/unit/lib/customer-menu.test.ts holds the table to the plan.

   ROUND 3 STAGE 2 (9 Oct 2026; plan Part 1 and Part 2). Two changes to the five places:
     · PRICES joins after Market (`routes.prices`, the list of published series): the price
       charts were unreachable by clicking. Every role and every experience has it — the page
       itself explains a refusal in one sentence (lib/charts/entitlement.ts). `/series/:id`
       lights it, and a chart page goes back to it.
     · REPORTS LEAVES THE MENU for everyone. The page stays (`/register/reports`), lights Spend,
       and is reached from a "Reports" button in Spend's header (`reachesReports`).
   And the menu is drawn per EXPERIENCE (lib/ui/audience.ts `experienceOf`): Personal and Just
   me read Home · Market · Prices · Spend — their commitments are Home rows, so they have no
   Commitments entry; Team and Departments read all five. The role still filters within that
   (`customerMenuOf`). */
import { CUSTOMER_ROLES, type CustomerRole, type Role } from '@/lib/auth/roles'
import { pathOf, routes } from '@/lib/routes'
import type { Experience } from '@/lib/ui/audience'

export type MenuKey = 'home' | 'commitments' | 'market' | 'prices' | 'spend'

/** The order the menu reads in, whatever a role's list says. */
export const MENU_KEYS: readonly MenuKey[] = ['home', 'commitments', 'market', 'prices', 'spend']

export type MenuEntry = {
  labelKey: `nav.customer.${MenuKey}`
  href: string
  /** Paths that light this entry exactly (and only exactly). */
  exact?: readonly string[]
  /** Path prefixes this entry owns: the path itself and everything under it. */
  under: readonly string[]
}

/* W3 and W4 (B1-R, 26 Sep 2026; w3-register.md §3.4, w4-settings-front.md §7.1). Spend is its
   own page, and what the retired price and attribution pages held are its view and its rules
   sheet (`?view=price`, `?sheet=rules`) — states of /register/spend, so its one prefix lights
   them. The weekly summaries are a sheet of Reports, and Reports — out of the menu since Round 3
   — is a page Spend's header opens, so Spend owns its prefix too. Home lights exactly itself: the
   alerts page is retired into Home rows, and the sources pages into Settings › Connections, which
   no entry owns. Prices owns `/series` and every chart under it. */
export const CUSTOMER_MENU: Record<MenuKey, MenuEntry> = {
  home: { labelKey: 'nav.customer.home', href: routes.register.root, exact: [routes.register.root], under: [] },
  commitments: { labelKey: 'nav.customer.commitments', href: routes.register.commitments, under: [routes.register.commitments] },
  market: { labelKey: 'nav.customer.market', href: routes.market.root, under: [routes.market.root] },
  prices: { labelKey: 'nav.customer.prices', href: routes.prices, under: [routes.prices] },
  spend: { labelKey: 'nav.customer.spend', href: routes.register.spend, under: [routes.register.spend, routes.register.reports] },
}

/** What each customer seat's menu holds on a team (plan §3.2; Round 3: + Prices, − Reports).
 *  Admin and finops leave Market out — their URL access to it is unchanged (R24); a buyer's
 *  world is Home, the Market and Prices. This is the widest a role's menu gets: an experience
 *  only takes entries away (`customerMenuOf`). */
export const CUSTOMER_MENU_BY_ROLE: Record<CustomerRole, readonly MenuKey[]> = {
  owner: ['home', 'commitments', 'market', 'prices', 'spend'],
  admin: ['home', 'commitments', 'prices', 'spend'],
  finops: ['home', 'commitments', 'prices', 'spend'],
  finance: ['home', 'commitments', 'prices', 'spend'],
  engineer: ['home', 'commitments', 'prices', 'spend'],
  viewer: ['home', 'commitments', 'prices', 'spend'],
  signing_officer: ['home', 'commitments', 'market', 'prices', 'spend'],
  buyer_officer: ['home', 'market', 'prices'],
  // Round 3 · Stage 3: sells and buys — the seller's places, the buyer's included.
  trader: ['home', 'commitments', 'market', 'prices', 'spend'],
}

/** The places each experience has at all (plan Part 2, "What each experience shows"). Personal
 *  and Just me keep their commitments as Home rows, so they have no Commitments entry. */
export const MENU_BY_EXPERIENCE: Record<Experience, readonly MenuKey[]> = {
  personal: ['home', 'market', 'prices', 'spend'],
  solo: ['home', 'market', 'prices', 'spend'],
  team: ['home', 'commitments', 'market', 'prices', 'spend'],
  departments: ['home', 'commitments', 'market', 'prices', 'spend'],
}

/** A seat's menu: the role's entries the experience has, in menu order. Without an experience
 *  (a caller that has none to give) a team's. */
export function customerMenuOf(role: CustomerRole, experience: Experience = 'team'): readonly MenuKey[] {
  const has = MENU_BY_EXPERIENCE[experience]
  return CUSTOMER_MENU_BY_ROLE[role].filter((k) => has.includes(k))
}

/** The seats Spend's header offers "Reports" to — the ones whose menu carried Reports before it
 *  left the menu (Round 3 Stage 2). The page itself still opens for every register seat. */
const REPORTS_ROLES: ReadonlySet<CustomerRole> = new Set(['owner', 'admin', 'finops', 'finance', 'signing_officer', 'trader'])

export function reachesReports(role: Role | null): boolean {
  return isCustomerRole(role) && REPORTS_ROLES.has(role)
}

export function isCustomerRole(r: Role | null): r is CustomerRole {
  return r !== null && (CUSTOMER_ROLES as readonly string[]).includes(r)
}

const within = (p: string, x: string) => p === x || p.startsWith(`${x}/`)

/** The menu entry a page lights: an `exact` path wins, else the longest `under` prefix. The
 *  query never counts (`/market?view=money` is the Market). Null for a page no entry owns —
 *  settings and the method page — so nothing is lit there. */
export function menuKeyOf(href: string): MenuKey | null {
  const p = pathOf(href)
  for (const k of MENU_KEYS) if (CUSTOMER_MENU[k].exact?.includes(p)) return k
  let best: { key: MenuKey; length: number } | null = null
  for (const k of MENU_KEYS) {
    for (const x of CUSTOMER_MENU[k].under) {
      if (within(p, x) && (!best || x.length > best.length)) best = { key: k, length: x.length }
    }
  }
  return best?.key ?? null
}

/** Where a customer detail page's back link goes: null on a root of this seat's menu (the page
 *  IS the place); else the entry that owns the page, when it is in this seat's menu; else Home —
 *  a buyer on a commitment page, or a personal account on its commitments list, has no
 *  Commitments entry to go back to. Reports goes back to Spend, whose header opens it. */
export function customerBack(role: CustomerRole, href: string, experience: Experience = 'team'): MenuKey | null {
  const p = pathOf(href)
  const menu = customerMenuOf(role, experience)
  if (menu.some((k) => pathOf(CUSTOMER_MENU[k].href) === p)) return null
  const k = menuKeyOf(href)
  return k !== null && menu.includes(k) ? k : 'home'
}

/** A staff detail page's parent: the longest rail href that is a proper prefix of the page,
 *  else the area root. Null on the root itself or on a rail item (nothing to go back to). */
export function parentOf(href: string, rail: readonly { href: string }[], root: string): string | null {
  const p = pathOf(href)
  if (p === pathOf(root)) return null
  if (rail.some((r) => r.href === href || pathOf(r.href) === p)) return null
  let best: string | null = null
  for (const r of rail) {
    const x = pathOf(r.href)
    if (x !== p && p.startsWith(`${x}/`) && (best === null || x.length > pathOf(best).length)) best = r.href
  }
  return best ?? root
}
