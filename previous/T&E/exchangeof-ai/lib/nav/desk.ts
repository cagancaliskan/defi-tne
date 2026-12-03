/* The Desk area's sidebar registry. Assembled into lib/nav/index.ts by
   scripts/gen-barrels.ts (`pnpm gen-barrels`) — this file is never imported directly by a
   page. Message keys resolve under `desk.nav.*`.

   EVERY ITEM CARRIES ITS PAGE'S READ RULE (25 Sep 2026, founder answer 5; ADR-0012 staff
   least privilege). Inside the desk area a page opens only for the seats holding one of its
   verbs (lib/auth/page-read.ts `PAGE_READ`), and an item's `permissions` are exactly that
   rule's `anyOf`, so the rail and ⌘K offer a seat the pages it opens and nothing else. The two
   lists are held equal by tests/perimeter/staff-reach.test.ts (T2); change one, change the
   other.

   SIX PAGES, SIX ENTRIES, NO HEADINGS (Wave 6, W6-R, 26 Sep 2026; w6-staff-merges.md §4). Today,
   Transfers, Deals, Providers, Rates, Reports — and nothing `paletteOnly`: every page the desk
   had is a view or a sheet of one of these, reached from its strip and from ⌘K's view rows
   (lib/nav/tabs.ts). What each other seat sees follows from the rules: compliance Transfers and
   Providers, the officers Reports, platform operations Reports. An entry that opens on the only
   view a seat may read is named by that view (BUILD-SPEC-W3-7 V36, components/app/shell-data.ts):
   an officer reads "Weekly review", platform operations "Customer registers", compliance "People
   who can consent". Instrument rules left the desk for Admin › Rules. */
import type { Permission } from '@/lib/auth/roles'
import { routes } from '@/lib/routes'
import type { NavArea } from './types'

/** Deals and Rates, and Today: the desk's own. */
const DESK: readonly Permission[] = ['desk.read']

const desk: NavArea = {
  key: 'desk',
  labelKey: 'nav.areas.desk',
  root: routes.desk.root,
  groups: [
    {
      items: [
        { labelKey: 'desk.nav.today', href: routes.desk.root, permissions: DESK },
        { labelKey: 'desk.nav.transfers', href: routes.desk.transfers, permissions: ['desk.read', 'desk.pipeline.read', 'desk.transfer.read'] },
        { labelKey: 'desk.nav.deals', href: routes.desk.deals, permissions: DESK },
        { labelKey: 'desk.nav.providers', href: routes.desk.providers, permissions: ['desk.read', 'desk.authority.confirm'] },
        { labelKey: 'desk.nav.rates', href: routes.desk.rates, permissions: DESK },
        { labelKey: 'desk.nav.reports', href: routes.desk.reports, permissions: ['desk.read', 'desk.sheet.read', 'desk.reconciliation.read', 'desk.ops.read'] },
      ],
    },
  ],
}

export default desk
