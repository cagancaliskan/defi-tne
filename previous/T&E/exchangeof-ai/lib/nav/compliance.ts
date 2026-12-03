/* The Compliance area's sidebar registry. Assembled into lib/nav/index.ts by
   scripts/gen-barrels.ts (`pnpm gen-barrels`) — this file is never imported directly by a
   page. Message keys resolve under `compliance.nav.*`.

   EACH ITEM IS OFFERED TO THE SEATS ITS PAGE OPENS FOR (25 Sep 2026, founder answer 5;
   ADR-0012). An item's `permissions` are its page's read rule (`PAGE_READ`,
   lib/auth/page-read.ts), any of. tests/perimeter/staff-reach.test.ts (T2) holds each item equal
   to its page, so the rail never offers a page that refuses.

   THREE PAGES, NO HEADINGS (Wave 6, W6-R, 26 Sep 2026; w6-staff-merges.md §4). To do is every
   open item, each opened as a sheet over `/compliance` (the officers see its counts); Members is
   one organisation's file; Records is the examiner's history, every zero kept — Screening,
   Decisions, Penalties and appeals, Halts, Limits, Rule changes. The fourteen queue and record
   pages answer 308 into these three. A seat that reads only Records › Halts (platform operations,
   the officers) reads the entry as "Halts" (BUILD-SPEC-W3-7 V36, components/app/shell-data.ts). */
import { routes } from '@/lib/routes'
import type { NavArea } from './types'

const compliance: NavArea = {
  key: 'compliance',
  labelKey: 'nav.areas.compliance',
  root: routes.compliance.root,
  groups: [
    {
      items: [
        { labelKey: 'compliance.nav.todo', href: routes.compliance.root, permissions: ['compliance.case.read', 'compliance.overview.read'] },
        { labelKey: 'compliance.nav.members', href: routes.compliance.members, permissions: ['compliance.case.read'] },
        { labelKey: 'compliance.nav.records', href: routes.compliance.records, permissions: ['compliance.case.read', 'compliance.halts.read'] },
      ],
    },
  ],
}

export default compliance
