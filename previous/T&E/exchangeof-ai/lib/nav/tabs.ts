/* THE TAB STRIPS, AS DATA (22 Sep 2026, plan §1.2 item 1). A page that absorbed its siblings
   as tabs — Risk holding stranding · timeline · alerts, Prices holding effective ·
   consumption — names them here once, and three readers take them from here instead of
   each keeping a list:

     · the page itself, which validates `?tab=` / `?section=` against `values` and falls back
       to `default` (an unknown value is the default, never a 404 and never an empty body);
     · components/app/shell-data.ts, which puts every tab in the ⌘K palette;
     · e2e/routes.ts, which sweeps one variant per value, so a tab exists in the smoke sweep
       the moment it exists here.

   IMPORTS: lib/routes.ts, lib/queries/market/workspace-types.ts and lib/settings/sections.ts,
   and nothing else — the first two import nothing at runtime (workspace-types' one import is
   `import type`, erased), and sections.ts imports only lib/auth/roles.ts and lib/routes.ts,
   both pure (B1-C0, 26 Sep 2026). e2e/
   routes.ts loads this file outside Next — under Playwright and tsx — and so must never
   reach next-intl, React or the database (the reason e2e/routes.ts:9-11 reads AREAS_BY_ROLE
   from source instead of importing it). The two are imported by RELATIVE path, the way
   e2e/routes.ts imports this file, so the load never depends on the `@/` alias being
   resolved by whichever runner is loading it. That is also why a tab carries its message
   KEY (`labelKey`) and not a translated label.

   This is not a nav area: scripts/gen-barrels.ts must leave it out of the NAV barrel.

   Empty at step 0. Each area's phase fills its own rows with its pages; W6-C0 added the staff
   pages' views. */
import { routes } from '../routes'
import { MARKET_VIEWS, type MarketView } from '../queries/market/workspace-types'
import { SETTINGS_SECTIONS } from '../settings/sections'

export type TabSpec = {
  /** The internal (locale-less) page path from lib/routes.ts that owns the strip. */
  path: string
  /** The query parameter the strip writes: `tab` on area pages, `section` on /settings,
   *  `view` on the Market's "Your transfers" (W2). */
  param: 'tab' | 'section' | 'view'
  /** The value the page renders with the parameter absent or unknown. Also in `values`. */
  default: string
  /** Every value, in display order. */
  values: readonly string[]
  /** The messages key of one value's label. */
  labelKey: (value: string) => string
}

/* THE MARKET'S "YOUR TRANSFERS" (W2-L3, 25 Sep 2026; BUILD-SPEC §3.3). The four tabs of the
   old blotter — Transfers · Requests · Documents · Money — became three views of one list:
   Open · History · Money, on `?view=` (Open is the default and is written as no view at all).
   Requests are rows of Open and History; every signed text is Settings › Agreements (B1-R
   retired the Market's documents sheet). The labels are the strip's own words,
   `market-common.views.*`. */
const MARKET_VIEW_LABEL: Record<MarketView, string> = {
  open: 'market-common.views.open',
  history: 'market-common.views.history',
  money: 'market-common.views.money',
}

/** One staff page's view strip: `?view=`, the first value the default (W6-C0). */
function staffViews(path: string, values: readonly string[], labelKey: (value: string) => string): TabSpec {
  return { path, param: 'view', default: values[0], values, labelKey }
}

/** Keyed by a stable name for the strip (`register.risk`, `settings`), not by path. */
export const TABS: Record<string, TabSpec> = {
  market: {
    path: routes.market.root,
    param: 'view',
    default: 'open',
    values: MARKET_VIEWS,
    labelKey: (value) => MARKET_VIEW_LABEL[value as MarketView] ?? MARKET_VIEW_LABEL.open,
  },
  /* SPEND (W3, B1-C0 26 Sep 2026; w3-register.md §3.3): one table, and the price paid against
     list as its second view, on `?view=` (Spend is the default and is written as no view at
     all). The page reads the values from here; W3-L4 fills it. */
  spend: {
    path: routes.register.spend,
    param: 'view',
    default: 'spend',
    values: ['spend', 'price'],
    labelKey: (value) => (value === 'price' ? 'register.spend.views.price' : 'register.spend.views.spend'),
  },
  /* SETTINGS (W4, B1-C0; w4-settings-front.md §2.3): the six sections of the one Settings page,
     on `?section=`. Each section has its own read rule (lib/settings/sections.ts), which
     e2e/routes.ts applies to its variants. Not a register path, so the palette leaves it out
     (shell-data's `areaOf` is null for /settings); the page's own section list is the way in. */
  settings: {
    path: routes.settings.root,
    param: 'section',
    default: 'company',
    values: SETTINGS_SECTIONS,
    labelKey: (value) => `settings.sections.${value}`,
  },
  /* THE STAFF VIEWS (W6-C0, 26 Sep 2026; w6-staff-merges.md §7.3). Every merged staff page's views,
     on `?view=`; the first value is the default and is written as no view at all. A view carries
     its own read rule (`QUERY_READ`, lib/auth/page-read.ts): a page opened with no view renders the
     first one the seat may read (`firstReadable`), the palette offers only the views that admit
     the seat, and e2e/routes.ts sweeps each view for its own seats and refuses the rest. C0 lands
     the rows with the page stubs; the W6 lanes render the strip from them. */
  'desk.transfers': staffViews(routes.desk.transfers, ['open', 'ended'], (v) => `desk.transfers.views.${v}`),
  // Round 3 · Stage 6 (lane B): Enquiries — the /contact messages (core.lead), last.
  'desk.deals': staffViews(routes.desk.deals, ['deals', 'sellers', 'buyers', 'enquiries'], (v) => `desk.deals.views.${v}`),
  'desk.providers': staffViews(routes.desk.providers, ['providers', 'people'], (v) => `desk.providers.views.${v}`),
  'desk.rates': staffViews(routes.desk.rates, ['list', 'models', 'fx'], (v) => `desk.rates.views.${v}`),
  'desk.reports': staffViews(routes.desk.reports, ['weekly', 'reconciliation', 'renewals', 'registers'], (v) => `desk.reports.views.${v}`),
  'compliance.records': staffViews(
    routes.compliance.records,
    ['screening', 'decisions', 'penalties', 'halts', 'limits', 'rules'],
    (v) => `compliance.records.views.${v}`,
  ),
  // Health's second state (A6 §6.10): `needs` is the W5 list, written as no view.
  'admin.health': staffViews(routes.admin.root, ['needs', 'jobs'], (v) => (v === 'jobs' ? 'admin.health.jobs.title' : 'admin.health.title')),
  'admin.orgs': staffViews(routes.admin.orgs, ['orgs', 'people'], (v) => `admin.orgs.views.${v}`),
  'admin.rules': staffViews(routes.admin.rules, ['instruments', 'features', 'roles'], (v) => `admin.rules.views.${v}`),
  'admin.audit': staffViews(routes.admin.audit, ['chains', 'barrier', 'acting'], (v) => `admin.audit.views.${v}`),
  'index.inputs': staffViews(routes.index.inputs, ['intake', 'reference'], (v) => `index.inputs.views.${v}`),
  regulator: staffViews(routes.regulator, ['activity', 'transfers', 'participants', 'index', 'halts'], (v) => `admin.regulator.views.${v}`),
}
