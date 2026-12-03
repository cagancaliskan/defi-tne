/* ONE LUCIDE ICON PER RAIL ITEM (founder decision, 19 Sep 2026, B7).

   The icon is resolved from the route, here, rather than added to `lib/nav/*.ts` — eight
   area packages own those files (docs/ownership.json) and an icon is presentation, not
   registry. Resolution is longest-prefix, so `/register/commitments/new` inherits the
   commitments icon without an entry of its own, and an unmapped route falls back to a
   neutral dot rather than to nothing: a rail where some items have icons and some do not is
   worse than one where none does.

   Two lookups since M2 (22 Sep 2026): a Market view or sheet (`/market?view=money`) is matched
   first, by its canonical href, because its path alone is the workspace's; everything else
   is the prefix walk over the href's PATH — the query and the fragment never pick an icon.

   Nothing here is a string a person reads, so nothing here goes to messages/**. */
import {
  Activity,
  Archive,
  ArrowLeftRight,
  Banknote,
  Boxes,
  Building2,
  ChartNoAxesColumn,
  CircleDot,
  ClipboardList,
  FileText,
  Gavel,
  Handshake,
  Home,
  Inbox,
  Landmark,
  LayoutGrid,
  LineChart,
  ListTodo,
  ScrollText,
  Settings,
  Signature,
  SlidersHorizontal,
  Store,
  Tags,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react'
import type { ReactElement } from 'react'

import { pathOf, routes, withQuery } from '@/lib/routes'
import { TABS } from '@/lib/nav/tabs'

/* An ELEMENT per route, not a component type. Looking a component up and rendering it —
   `const Icon = navIcon(href); return <Icon />` — is "Cannot create components during
   render" to the React Compiler, and it is right: a component identity resolved per render
   resets the subtree's state. These are created once, at module load. */
type Icon = ReactElement

/** The directory a route sits in: `/market/documents/:id` → `/market/documents`. For the
 *  two M1 homes that have no static route of their own, so every path still comes from
 *  lib/routes.ts (rule 11) rather than being retyped here. */
const dirOf = (path: string) => path.slice(0, path.lastIndexOf('/'))

/* Longest prefix wins, so the order of this table does not matter and a deeper route never
   has to be listed twice. Area roots are here too: the rail also carries the area list.

   An OBJECT and not an array of pairs: JSX inside an array literal is `react/jsx-key`, and
   a key on a value that is never mapped over would be noise standing in for a rule. */
const BY_PREFIX: Record<string, Icon> = {
  [routes.home]: <Home />,

  // The customer menu's Home and Spend (W2 F2): the menu entry, not the page's old name.
  [routes.register.root]: <Home />,
  [routes.register.commitments]: <ClipboardList />,
  /* W3 (B1-R, 26 Sep 2026; w3-register.md §3.4): the eight register pages Wave 3 retired went
     with their keys; what they held lives on Commitments, Spend and Reports. Sources and the
     audit trail are Settings sections (W4). */
  [routes.register.spend]: <Wallet />,
  [routes.register.reports]: <FileText />,

  [routes.market.root]: <Store />,
  /* Prices (Round 3 · Stage 2, 9 Oct 2026): the customer menu's list of published series; a
     series page (`/series/:id`) inherits it by the prefix walk. The same glyph as the Index's
     Series list — the same thing in another area. */
  [routes.prices]: <LineChart />,
  /* M4 (23 Sep 2026): the seven market pages the workspace absorbed are deleted with their
     keys, so their rows went too — each one's icon lives on in BY_TAB below, on the tab that
     absorbed it. W4 (B1-R) moved the payment method and the NDA into Settings. */
  /* M1 (22 Sep 2026): the wizard and the document record moved here and keep the icons
     they inherited at /market/listings/new and /signatures/:id. */
  [dirOf(routes.market.transferNew)]: <Tags />,
  [dirOf(routes.market.document(':id'))]: <Signature />,

  /* THE STAFF RAILS (Wave 5, W5-L1; Wave 6, W6-R, 26 Sep 2026; BUILD-SPEC-W3-7 V9,
     w5-staff-lists.md §3.1, w6-staff-merges.md §4). One distinct icon per entry, and none repeats
     inside one area's rail — the rails are three to six entries, so an icon tells one entry from
     its neighbours instead of repeating one glyph down the rail. An area's root is its one list
     (Today, To do, Health, Requests), so the root carries the list's icon; a sheet or a series
     page inherits its entry's by the prefix walk. The same word gets the same icon across areas
     ("Rules" is SlidersHorizontal in Admin and the Index; "Organisations" and "Providers" are
     both a company, Building2, in different areas). tests/unit/components/staff/staff-menu.test.ts
     holds the rule per area. */
  [routes.desk.root]: <ListTodo />,
  [routes.desk.transfers]: <ArrowLeftRight />,
  [routes.desk.deals]: <Handshake />,
  [routes.desk.providers]: <Building2 />,
  [routes.desk.rates]: <Tags />,
  [routes.desk.reports]: <FileText />,

  [routes.compliance.root]: <ListTodo />,
  [routes.compliance.members]: <Users />,
  [routes.compliance.records]: <Archive />,

  [routes.admin.root]: <Activity />,
  [routes.admin.orgs]: <Building2 />,
  [routes.admin.rules]: <SlidersHorizontal />,
  [routes.admin.audit]: <ScrollText />,
  [routes.admin.tools]: <Wrench />,

  [routes.index.root]: <ListTodo />,
  [routes.index.seriesList]: <LineChart />,
  [routes.index.inputs]: <Inbox />,
  [routes.index.rules]: <SlidersHorizontal />,
  [routes.index.governance]: <Landmark />,

  [routes.provider.root]: <Inbox />,
  [routes.provider.briefing]: <FileText />,
  [routes.provider.record]: <ClipboardList />,

  [routes.regulator]: <Gavel />,

  [routes.settings.root]: <Settings />,
  [routes.method]: <ScrollText />,
  [routes.dev.components]: <LayoutGrid />,
  [routes.dev.reference]: <LayoutGrid />,
}

/* THE MARKET'S VIEWS AND SHEETS (M2, 22 Sep 2026; re-keyed at the W2 closing gate, 25 Sep 2026).
   The palette's Market entries are one page — `/market` — told apart only by `?view=` or
   `?sheet=`, so a walk over path prefixes gives them all the Market icon. They are keyed here by
   their CANONICAL href, the one `routes.market.view` builds and
   lib/nav/market.ts registers, so a renamed builder moves the key with it. The tab builder these
   were keyed on (`routes.market.tab`) was a Wave 2 shim and is deleted. */
const BY_TAB: Record<string, Icon> = {
  [routes.market.view('history')]: <Boxes />,
  [routes.market.view('money')]: <Banknote />,
  [withQuery(routes.market.root, { sheet: 'activity' })]: <Activity />,
  /* W3 (B1-R): the Register's palette states — the accounting checks, Spend's price view and
     its spending rules — keep the icons of the pages they absorbed (lease, price, attribution). */
  [routes.register.accounting()]: <Landmark />,
  [routes.register.spendView('price')]: <Tags />,
  [routes.register.spendRules()]: <ChartNoAxesColumn />,
}

/** The canonical tab href an href stands for, or null. MarketFrame appends the selected
 *  instrument to the rail's tab hrefs (`/market?tab=money&i=azure_ptu`), so the exact href
 *  is not always the canonical one: the tab is read from the query and the canonical href
 *  rebuilt from it — through the same builder the key was built with. Only a strip TABS
 *  registers on this path counts, and only a value it lists. */
function canonicalTabHref(href: string): string | null {
  const path = pathOf(href)
  const at = href.indexOf('?')
  if (at === -1) return null
  const hashAt = href.indexOf('#', at)
  const query = new URLSearchParams(href.slice(at + 1, hashAt === -1 ? undefined : hashAt))
  for (const strip of Object.values(TABS)) {
    if (strip.path !== path) continue
    const value = query.get(strip.param)
    if (value !== null && strip.values.includes(value)) return withQuery(path, { [strip.param]: value })
  }
  return null
}

export function navIcon(href: string): Icon {
  const tab = canonicalTabHref(href) ?? href
  const byTab = BY_TAB[tab]
  if (byTab) return byTab

  // The prefix walk reads the PATH: a query or a fragment is state on a page, not a page.
  const path = pathOf(href)
  let best: Icon = <CircleDot />
  let bestLen = -1
  for (const [prefix, icon] of Object.entries(BY_PREFIX)) {
    if ((path === prefix || path.startsWith(`${prefix}/`)) && prefix.length > bestLen) {
      best = icon
      bestLen = prefix.length
    }
  }
  return best
}

/** The rail icon. `size-4` is shadcn's own sidebar size; nothing here overrides it. */
export function NavIcon({ href }: { href: string }) {
  return navIcon(href)
}
