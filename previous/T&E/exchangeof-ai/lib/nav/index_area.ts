/* The Index area's sidebar registry. Assembled into lib/nav/index.ts by
   scripts/gen-barrels.ts. Message keys resolve under `index.nav.*`. Only benchmark_admin
   seats see the area (lib/queries/auth/shell.ts AREAS_BY_ROLE); the regulator's read-only
   seat reaches the pages through its own landing.

   FIVE ENTRIES, NO HEADINGS (Wave 6, W6-R, 26 Sep 2026; w6-staff-merges.md §4): Today, Series,
   Inputs (Transfers in · Reference set), Rules (the method, proposals, earlier versions and the
   publication API) and Governance (oversight, entity record, contributors, conflicts and
   barrier, licences, cessation). A series is a page under Series ("← Series"); nothing is
   `paletteOnly`. Every index page opens for `index.read` (lib/auth/page-read.ts), which every
   index seat holds, so an item without `permissions` is offered to the whole area and opens for
   it. */
import { routes } from '@/lib/routes'
import type { NavArea } from './types'

const index_area: NavArea = {
  key: 'index',
  labelKey: 'nav.areas.index',
  root: routes.index.root,
  groups: [
    {
      items: [
        { labelKey: 'index.nav.today', href: routes.index.root },
        { labelKey: 'index.nav.series', href: routes.index.seriesList },
        { labelKey: 'index.nav.inputs', href: routes.index.inputs },
        { labelKey: 'index.nav.rules', href: routes.index.rules },
        { labelKey: 'index.nav.governance', href: routes.index.governance },
      ],
    },
  ],
}

export default index_area
