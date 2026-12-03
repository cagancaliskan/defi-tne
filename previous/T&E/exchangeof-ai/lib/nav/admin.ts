/* The Admin area's sidebar registry. Assembled into lib/nav/index.ts by
   scripts/gen-barrels.ts (`pnpm gen-barrels`). Message keys resolve under `admin.nav.*`.

   FIVE PAGES, NO HEADINGS (Wave 6, W6-R, 26 Sep 2026; w6-staff-merges.md §4). Health — the
   landing, what is broken, with Job runs as its second state — then Organisations (and People,
   search-first), Rules (instrument rules, features, who can do what), Audit, and Test tools,
   which is dev-only: the clock and the mocked services answer 404 in production (A6 §0.3 item 2),
   so the rail drops the entry there. Each item's `permissions` are its page's read rule
   (lib/auth/page-read.ts), which tests/perimeter/staff-reach.test.ts (T2) holds equal. */
import { routes } from '@/lib/routes'
import type { NavArea } from './types'

const admin: NavArea = {
  key: 'admin',
  labelKey: 'nav.areas.admin',
  root: routes.admin.root,
  groups: [
    {
      items: [
        { labelKey: 'admin.nav.health', href: routes.admin.root, permissions: ['admin.audit.read'] },
        { labelKey: 'admin.nav.orgs', href: routes.admin.orgs, permissions: ['admin.orgs', 'admin.users'] },
        { labelKey: 'admin.nav.rules', href: routes.admin.rules, permissions: ['admin.instruments', 'admin.flags', 'admin.audit.read'] },
        { labelKey: 'admin.nav.audit', href: routes.admin.audit, permissions: ['admin.audit.read'] },
        { labelKey: 'admin.nav.tools', href: routes.admin.tools, permissions: ['admin.clock', 'admin.mocks'], devOnly: true },
      ],
    },
  ],
}

export default admin
