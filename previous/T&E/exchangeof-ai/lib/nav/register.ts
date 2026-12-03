/* The Register area's page registry (plan page map, row Register; product.md §1.3).
   Assembled into lib/nav/index.ts by scripts/gen-barrels.ts. Message keys resolve under
   `register.nav.*`.

   NO LONGER A CUSTOMER'S RAIL (W2 F2, 24 Sep 2026). A customer seat's rail is the one menu in
   lib/nav/customer.ts — Home · Commitments · Market · Spend · Reports — on every page. This
   registry still decides what a customer's ⌘K offers (every item below, `paletteOnly`
   included, under "Pages"), which pages an area opens at (lib/nav/entry.ts), and the icons.

   Settings is not Register: it is reached from the account menu
   (components/app/account-menu.tsx), and ⌘K reaches its six sections through the rows below. */
import { routes } from '@/lib/routes'
import { FIRST_SECTION, SECTION_READ, SETTINGS_SECTIONS } from '@/lib/settings/sections'
import type { NavArea } from './types'

/* W3 AND W4 (B1-R, 26 Sep 2026; w3-register.md §3.4, w4-settings-front.md §7.1). Four places —
   Home, Commitments, Spend, Reports — and what ⌘K still offers that the menu does not:

     · the accounting checks, a view of Commitments, for the seats that review or export them;
     · the spending rules, a sheet of Spend;
     · Settings and its sections, each for the seats that read it (`SECTION_READ`), in the order
       the Settings page lists them. The first is named "Settings" and opens /settings, never
       "Company": a personal account reads "Your details" there, and a personal account never reads
       "company" (ui-rules §4 vocabulary). People is dropped for a personal account by the shell.

   The pages Wave 3 retired (the risk, prices, timeline, alerts, position, consumption, lease and
   attribution pages) and the settings, onboarding, sources and audit pages Wave 4 retired are
   gone from here with their keys; each old path answers 308 (lib/routes.ts `RETIRED`). "Price
   paid vs list" is Spend's second view (`TABS.spend`). */
const register: NavArea = {
  key: 'register',
  labelKey: 'nav.areas.register',
  root: routes.register.root,
  groups: [
    {
      labelKey: 'nav.groups.register',
      items: [
        { labelKey: 'register.nav.home', href: routes.register.root },
        { labelKey: 'register.nav.commitments', href: routes.register.commitments },
        { labelKey: 'register.nav.spend', href: routes.register.spend },
        { labelKey: 'register.nav.reports', href: routes.register.reports },

        // Off the menu, still in ⌘K.
        { labelKey: 'register.nav.accounting', href: routes.register.accounting(), paletteOnly: true, permissions: ['register.lease.review', 'register.export'] },
        { labelKey: 'register.nav.spendRules', href: routes.register.spendRules(), paletteOnly: true },
        ...SETTINGS_SECTIONS.map((s) =>
          s === FIRST_SECTION
            ? { labelKey: 'settings.nav.title', href: routes.settings.root, paletteOnly: true, permissions: SECTION_READ[s] }
            : { labelKey: `settings.sections.${s}`, href: routes.settings.section(s), paletteOnly: true, permissions: SECTION_READ[s] },
        ),
      ],
    },
  ],
}

export default register
