/* Builds the <Shell> props for a page: areas, sidebar groups, ⌘K entries and the shell
   strings, all resolved through next-intl on the server.

   Usage in a page:  const shell = await shellData(locale, routes.register.root)
   Signed in:        const shell = await authedShellData(session, locale, current)

   Three things this file used to get wrong, and they were the product's three worst
   navigation defects:

     1. `NavItem.permissions` WAS NEVER READ. lib/nav/types.ts declares it — "Shown only
        when the session holds this permission (any of)" — and eleven nav items populate it.
        The filter here was `!i.devOnly || !isProd` and nothing else. So an `owner` seat,
        which cannot create a listing (only `signing_officer` holds `listing.create`), was
        offered "New listing" in its own sidebar and refused on arrival.
     2. THE ⌘K PALETTE LISTED THE WHOLE PRODUCT. It was built from `NAV.flatMap` over all
        eight areas and `authedShellData` rebuilt `areas` without touching `palette`, so a
        customer's command palette offered every desk, compliance, admin, index and
        regulator route — around a hundred destinations, nearly all of which refuse.
     3. AN UNKNOWN AREA MEANT AN EMPTY RAIL. `areaOf()` matches only the eight area roots,
        so /settings/*, /onboarding/* and /method resolved to `null`, `NAV.find` missed, and
        `nav` fell to `[]` — silently. Two frames discovered the hole and patched it by
        lying about `current`; three did not, and rendered 232px of blank panel with no area
        tab lit. PARENT_AREA fixes it once, here, for all of them.

   `access` is how a session reaches this file without it having to know about sessions:
   `authedShellData` (lib/queries/auth/shell.ts) resolves the seat and passes the two
   predicates. Without it — the signed-out and dev surfaces — nothing is filtered.

   ONE CUSTOMER MENU (W2 F2, 24 Sep 2026; BUILD-SPEC §3.2). A customer seat's rail is no longer
   an area's: it is one un-headed group from lib/nav/customer.ts — Home · Commitments · Market ·
   Spend · Reports, filtered by role — on every page it opens, settings, onboarding and the
   method page included. No area switcher (a customer is never shown the word "Register"), no
   breadcrumb; a detail page gets `back`, the menu entry it belongs to (`customerBack`). Staff,
   index, provider and regulator seats keep their area rails and switcher, and gain `back` to
   the rail parent (`parentOf`). The Market's resizable-panels switch left the account menu with
   the layout cookie's plumbing (W2 F2; `lib/layout-pref.ts` was deleted at the closing gate).

   PER EXPERIENCE (Round 3 Stage 2, 9 Oct 2026). The menu is Home · Commitments · Market · Prices
   · Spend, and a customer seat's is cut by its experience too (lib/ui/audience.ts `experienceOf`;
   `customerMenuOf`): Personal and Just me have no Commitments entry. `authedShellData` passes the
   experience in `access`, and `ShellData.experience` carries it to the UI. Reports left the menu.

   AN ENTRY MAY WAIT FOR A FACT (Round 4 · Part 2, debt #67). `NavItem.visibleIf` names a predicate
   (lib/nav/predicates.ts) — today only the provider's Briefing, drawn once its curve clears the
   anonymity rule. The predicates the seat's areas name are read ONCE per request, for this request's
   own session, before the rail and the palette are built, and `visible` below applies them to both,
   as it applies `permissions`: one rule, so ⌘K never offers what the rail hides. A predicate that
   cannot be read is false (logged); with no `access` (signed out, the dev surfaces) nothing is read
   and nothing filtered. */
import { getTranslations } from 'next-intl/server'
import { cookies } from 'next/headers'
import { INSTRUMENT_KIND } from '@/domain/enums'
import type { Locale } from '@/i18n/routing'
import { NAV } from '@/lib/nav'
import { CUSTOMER_MENU, customerBack, customerMenuOf, isCustomerRole, menuKeyOf, parentOf } from '@/lib/nav/customer'
import { entryOf } from '@/lib/nav/entry'
import { navPredicatesForRequest, predicatesNamed, shownBy } from '@/lib/nav/predicates'
import type { NavPredicate } from '@/lib/nav/types'
import { ruleAdmits } from '@/lib/auth/page-read'
import { TABS } from '@/lib/nav/tabs'
import type { Permission, Role } from '@/lib/auth/roles'
import { AREAS, areaOf, pathOf, routes, withQuery, type AreaKey } from '@/lib/routes'
import { readTheme, type ThemeChoice } from '@/lib/theme'
import { isHardened, isStaging } from '@/lib/env/app-env'
import type { Experience } from '@/lib/ui/audience'
import type { PaletteItem } from './command-palette'
import type { OrgOption } from './org-switcher'
import type { ShellArea, ShellFooter, ShellLabels, ShellNavGroup } from './shell'
import type { ShortcutsLabels } from './shortcuts'

/* Route prefixes that are real pages but not areas of their own, mapped to the area whose
   sidebar they belong under. Without this the rail is empty and no tab is lit, which is
   the shell silently saying "you are nowhere".

   · /settings   — an organisation's own record; it reads as part of the Register, whose
                   registry (lib/nav/register.ts) carries its six sections in ⌘K.

   `/signatures` left this table at M4 (23 Sep 2026), and `/onboarding` at B1-R (W4): each old
   path answers 308 before a page or a rail is drawn. */
const PARENT_AREA: readonly (readonly [string, AreaKey])[] = [
  [routes.settings.root, 'register'],
]

/** The area whose sidebar a path renders, which is broader than the area it belongs to. */
export function navAreaOf(pathname: string): AreaKey | null {
  const own = areaOf(pathname)
  if (own) return own
  // `areaOf` strips the query itself; this fallback must too, or `/settings?section=members`
  // would lose the Register rail that `/settings` has.
  const path = pathOf(pathname)
  for (const [prefix, area] of PARENT_AREA) {
    if (path === prefix || path.startsWith(`${prefix}/`)) return area
  }
  return null
}

/** What a session is allowed to see. Resolved by `authedShellData`, absent when signed out. */
export type ShellAccess = {
  /** The areas this seat may enter (`AREAS_BY_ROLE`). */
  areas: ReadonlySet<AreaKey>
  /** True when the seat holds the verb (`PERMS`). */
  can: (p: Permission) => boolean
  /** The seat's role (W2 F2): a customer role that may enter an area draws the customer menu. */
  role?: Role | null
  /** The account's experience (Round 3 Stage 2): cuts a customer seat's menu. Absent: a team's. */
  experience?: Experience | null
}

export type ShellData = {
  locale: Locale
  theme: ThemeChoice
  areas: ShellArea[]
  nav: ShellNavGroup[]
  /** A customer seat (W2 F2): its rail is the one menu and its bottom bar that menu. */
  customer: boolean
  /** A customer seat's experience — personal · solo · team · departments (lib/ui/audience.ts
   *  `experienceOf`); null for every other seat and for a stranger. */
  experience: Experience | null
  /** The header's back link on a detail page: the menu entry (customer) or the rail parent
   *  (staff) it belongs to, labelled with that place's own name. Null on a menu root or a rail
   *  item, and for a stranger. */
  back: { href: string; label: string } | null
  org: { name: string } | null
  /** Every organisation this person is a member of; fewer than two renders a readout. */
  orgs: OrgOption[]
  activeOrgId: string | null
  /** `roleLine` is what the account menu prints under the name: the role's word for a team, "Personal
   *  account" for a personal account, nothing for a one-person company (DECISIONS-SPEC D12). */
  user: { name: string; role: string; roleLine?: string | null } | null
  /** The impersonated person's name, when this session is an impersonation. */
  impersonating: string | null
  palette: PaletteItem[]
  labels: ShellLabels
  /** Whether the rail renders expanded. Read from the stock sidebar's own cookie. */
  sidebarOpen: boolean
  /** The `common.shortcuts` block for the keyboard sheet <Shell> mounts once; null while the
   *  messages do not carry it yet (the sheet is then simply not mounted). */
  shortcuts: ShortcutsLabels | null
  /** The header's tier chip ("Staging"), drawn on the staging deployment only; null everywhere else. */
  tier: string | null
  /** The site footer a STRANGER's shell draws under the page (go-live phase 1, lane A, 18 Oct 2026): the page it is
   *  on and the footer's words. Built here for every shell; `authedShellData` sets it to null for a session, and
   *  <Shell> draws it only when nobody is signed in — so a signed-in page is the markup it was. */
  footer: ShellFooter | null
}

/* The cookie `components/ui/sidebar.tsx:27` (`SIDEBAR_COOKIE_NAME`) writes on every toggle,
   ⌘B included. Spelled out rather than imported: the constant is not exported, the file is
   `'use client'`, and rule 16 forbids editing it to export one. */
const SIDEBAR_COOKIE = 'sidebar_state'

export async function shellData(locale: Locale, current: string, access?: ShellAccess): Promise<ShellData> {
  const t = await getTranslations()
  const jar = await cookies()
  const themeCookie = jar.get('te-theme')?.value
  const theme = readTheme(themeCookie)
  /* RAIL COLLAPSE PERSISTS (22 Sep 2026, plan v4.1 §1.3). The stock provider has always
     WRITTEN this cookie and nothing here ever READ it back, so `SidebarProvider` started
     every render at its default `true` — and <Shell> is rendered per page, not by a layout
     (app/[locale]/loading.tsx:16), so the provider remounts on every navigation. A reader
     who collapsed the rail got it back open on the next page and on every reload, since
     `useState(defaultOpen)` never looks at the cookie either. Reading it here and passing
     `defaultOpen` (a stock prop, components/app/shell.tsx) renders, on the server, the
     state the reader left.

     Only the literal 'false' collapses. Absent, empty or anything else is open — the stock
     default, so a stranger and a mangled cookie get the rail they always got. */
  const sidebarOpen = jar.get(SIDEBAR_COOKIE)?.value !== 'false'
  const area = navAreaOf(current)
  /* THE TIER, NOT `NODE_ENV` (lib/env/app-env.ts; Round 4 · Part 3, ADR-0017 §3 decision 1). `next start` REQUIRES
     NODE_ENV=production to serve a build, so every e2e run is a NODE_ENV=production process that is NOT a production
     environment — reading NODE_ENV here once hid every `devOnly` rail item in the entire journey suite. A dev-only
     item is hidden in both hardened tiers, staging included. app-env.ts has no imports, so this module (run on every
     request) still pulls in nothing heavy. */
  const isProd = isHardened()
  /* THE STAGING CHIP: a grey word in the header on the staging deployment only, so nobody mistakes the rehearsal
     venue for the live one. Never in dev (the developer knows) and never in production (it is the real thing). */
  const tier = isStaging() ? t('common.shell.tierStaging') : null

  const permittedAreas = AREAS.filter((a) => !access || access.areas.has(a.key as AreaKey))
  /* The facts this seat's entries wait for (debt #67), read once: only the predicates an entry of
     an area the seat may enter names, so a seat with no such entry reads nothing. */
  const holding: ReadonlySet<NavPredicate> | null = access
    ? await navPredicatesForRequest(predicatesNamed(NAV.filter((n) => access.areas.has(n.key))), access.role ?? null)
    : null

  /* One predicate, applied to the sidebar AND the palette, so the two cannot disagree about
     what this seat may reach. A nav item with no `permissions` is open to anyone who may
     enter the area; an item that names them is shown only when the seat holds one; an item
     that waits for a fact (`visibleIf`) is shown only when the fact holds. */
  const visible = (i: { devOnly?: boolean; permissions?: readonly Permission[]; visibleIf?: NavPredicate }) => {
    if (i.devOnly && isProd) return false
    if (!shownBy(i, holding)) return false
    if (!i.permissions?.length) return true
    return access ? i.permissions.some((p) => access.can(p)) : true
  }

  const areas: ShellArea[] = permittedAreas.map((a) => ({ key: a.key, label: t(`nav.areas.${a.key}`), href: access ? entryOf(a.key as AreaKey, access.can) : a.root, current: a.key === area }))

  /* THE RAIL IS THIS AREA'S PAGES, SO IT IS DRAWN ONLY WHERE THE SEAT MAY ENTER (21 Sep 2026).

     `permittedAreas` three lines up already filters the area SWITCHER by what the seat may
     enter; the rail below it did not, and was built from the area of the URL alone. A
     refusal renders INSIDE the shell of the route that was refused (`inShell`,
     components/auth/customer-gate.tsx), so the two together produced this: a `finance` seat
     — whose only area is Register — opening /signatures got the "Area refused" page with
     eleven MARKET destinations listed beside it, every one of which refuses the same seat,
     and no switcher, because a seat with one area is not offered one. Every door in the
     room was locked and none of them said so. A provider seat at /onboarding/kyb got the
     six Register items the same way, and "Home" led to a second refusal.

     A rail that offers nothing openable is worse than no rail: it reads as the product
     breaking rather than as a boundary. `!access` still means everything — that is the
     signed-out and dev-surface case, which has no seat to filter by. */
  const mayEnter = !access || access.areas.has(area as AreaKey)
  /* A CUSTOMER SEAT (W2 F2): a customer role that may enter at least one area. A held or
     misfit seat enters none and gets no menu — every page would refuse it. */
  const role = access?.role ?? null
  const customerRole = isCustomerRole(role) && access && access.areas.size > 0 ? role : null
  const experience: Experience | null = customerRole ? (access?.experience ?? 'team') : null
  const menu = customerRole ? customerMenuOf(customerRole, experience ?? 'team') : []
  const lit = menuKeyOf(current)
  const registered = mayEnter && !customerRole ? NAV.find((n) => n.key === area) : undefined
  const nav: ShellNavGroup[] = customerRole
    ? [{ items: menu.map((k) => ({ label: t(CUSTOMER_MENU[k].labelKey), href: CUSTOMER_MENU[k].href, current: lit === k })) }]
    : registered
    ? registered.groups
        .map((g) => ({
          // An un-headed group (lib/nav/types.ts `labelKey?`) carries no label at all.
          label: g.labelKey ? t(g.labelKey) : undefined,
          // `paletteOnly` is off the RAIL and still in ⌘K (ui-rules §4; lib/nav/types.ts).
          items: g.items.filter((i) => visible(i) && !i.paletteOnly).map((i) => ({ label: itemLabel(t, i, access?.can), href: i.href, current: i.href === current })),
        }))
        // A group whose every item this seat may not use is a heading over nothing.
        .filter((g) => g.items.length > 0)
    : []
  /* THE COMPONENT GALLERY IS OUT OF THE RAIL (founder decision, 19 Sep 2026, B7;
     docs/ui-rules.md §4 "Component gallery is not in production navigation").

     It used to push a whole DEV group onto every rail in development, which is a group
     heading and an item on 131 screens to reach two dev-only pages. Both are still there,
     still dev-only, and reachable by ⌘K and by link — the same treatment `paletteOnly`
     gives the fourteen register routes the six-item cap displaced. */

  const permittedKeys = new Set(permittedAreas.map((a) => a.key as string))
  const pages = t('common.shell.commandPages')
  /* A CUSTOMER'S PALETTE (W2 F2): the menu first, then the method page, then every register and
     market page this seat may open (paletteOnly included) — all under "Pages", because a
     customer is never shown an area's name. The front door (`/`) is not a customer's page:
     `/` sends a signed-in customer to their landing. */
  const areaPages = NAV.filter((n) => permittedKeys.has(n.key)).flatMap((n) =>
    n.groups.flatMap((g) => g.items.filter(visible).map((i) => ({ label: itemLabel(t, i, access?.can), href: i.href, group: customerRole ? pages : t(n.labelKey) }))),
  )
  const palette: PaletteItem[] = [
    ...(customerRole
      ? nav.flatMap((g) => g.items.map((i) => ({ label: i.label, href: i.href, group: pages })))
      : [{ label: t('nav.items.home'), href: routes.home, group: pages }]),
    { label: t('nav.items.method'), href: routes.method, group: pages },
    ...(customerRole ? [] : areas.map((a) => ({ label: a.label, href: a.href, group: pages }))),
    ...areaPages,
    ...tabItems(t, permittedKeys, customerRole ? pages : null, access?.can),
    ...instrumentItems(t, permittedKeys),
    ...(isProd
      ? []
      : [
          { label: t('nav.items.devComponents'), href: routes.dev.components, group: t('nav.groups.dev') },
          { label: t('nav.items.devReference'), href: routes.dev.reference, group: t('nav.groups.dev') },
        ]),
  ].filter((item, at, all) => all.findIndex((o) => o.href === item.href) === at)

  /* THE BACK LINK (R25; AM-W2-1). A customer detail page goes back to its menu entry; a staff
     one to its rail parent, named by that rail item's own label (the area's name at its root),
     never "Back". */
  let back: ShellData['back'] = null
  if (customerRole) {
    const k = customerBack(customerRole, current, experience ?? 'team')
    back = k ? { href: CUSTOMER_MENU[k].href, label: t(CUSTOMER_MENU[k].labelKey) } : null
  } else if (access && registered) {
    const rail = nav.flatMap((g) => g.items)
    const entry = areas.find((a) => a.key === area)
    const parent = entry ? parentOf(current, rail, entry.href) : null
    if (parent && entry) back = { href: parent, label: rail.find((i) => i.href === parent)?.label ?? entry.label }
  }

  const labels: ShellLabels = {
    skipToContent: t('common.shell.skipToContent'),
    areaSwitcher: t('common.shell.areaSwitcher'),
    // Carries `{page}`; `.raw` because the shell fills it with the parent's name.
    backTo: t.raw('common.shell.backTo') as string,
    bottomBar: t('common.shell.bottomBar'),
    menu: t('common.shell.menu'),
    orgSwitcher: t('common.shell.orgSwitcher'),
    noOrg: t('common.shell.noOrg'),
    localeToggle: t('common.shell.localeToggle'),
    theme: t('common.shell.theme'),
    themeLight: t('common.shell.themeLight'),
    themeDark: t('common.shell.themeDark'),
    themeSystem: t('common.shell.themeSystem'),
    commandPalette: t('common.shell.commandPalette'),
    commandPlaceholder: t('common.shell.commandPlaceholder'),
    commandEmpty: t('common.shell.commandEmpty'),
    signedInAs: t('common.shell.signedInAs'),
    settings: t('common.shell.settings'),
    // SEC-036: every seat reaches its own password and two-step sign-in from the account menu.
    security: t('common.shell.security'),
    // The signed-out header's two doors (AM-W2-1).
    signIn: t('nav.items.login'),
    requestAccess: t('nav.items.requestAccess'),
    // A personal account is named as one (D12); ⌘K's "Price charts" group and its rows (A-CA3).
    personalAccount: t('common.shell.personalAccount'),
    commandCharts: t('common.shell.commandCharts'),
    // Carries `{series}`; `.raw` because lib/queries/auth/shell.ts fills it per series.
    chartItem: t.raw('charts.link.paletteItem') as string,
    account: t('common.shell.account'),
    display: t('common.shell.display'),
    signOut: t('common.shell.signOut'),
    stopImpersonating: t('common.shell.stopImpersonating'),
    // `.raw` because the message carries a {name} the CLIENT substitutes (<SessionActions>);
    // calling t() without values makes next-intl throw FORMATTING_ERROR on every page.
    impersonating: t.raw('common.shell.impersonating') as string,
    /* The role as a word in the account menu (Wave 1): read-only use of admin.json's short
       role names (`admin.roleName.*`, owned by the admin area). `t.has` first, so a merge that
       has not carried them yet shows the code rather than logging a missing message. */
    stopFailed: t('common.shell.stopFailed'),
    details: t('common.details'),
    roleNames: t.has('admin.roleName') ? (t.raw('admin.roleName') as Record<string, string>) : undefined,
  }

  /* `t.has` first: the block arrives with the M2 messages merge, and until it does a raw read
     of a missing key would log a formatting error on every page. */
  const shortcuts = t.has('common.shortcuts') ? (t.raw('common.shortcuts') as ShortcutsLabels) : null

  return {
    locale,
    theme,
    // A customer is never shown an area switcher (W2 F2).
    areas: customerRole ? [] : areas,
    nav,
    customer: customerRole !== null,
    experience,
    back,
    org: null,
    orgs: [],
    activeOrgId: null,
    user: null,
    impersonating: null,
    palette,
    labels,
    sidebarOpen,
    shortcuts,
    tier,
    /* The landing's footer, word for word (components/landing/landing-frame.tsx): the legal line, Sign in and Price
       index first, then Method, Contact, the four legal texts and the two languages — on /method, the legal pages,
       /series/[id] and every other page a stranger meets inside the shell. */
    footer: {
      here: current,
      legalLine: t('auth.shared.legalLine'),
      methodLabel: t('auth.shared.footerMethod'),
      contactLabel: t('auth.shared.footerContact'),
      signInLabel: t('nav.items.login'),
      pricesLabel: t('landing.header.nav.prices'),
    },
  }
}

type Translate = Awaited<ReturnType<typeof getTranslations>>

/* AN ENTRY IS NAMED BY THE ONE VIEW ITS SEAT READS (BUILD-SPEC-W3-7 V36; W6-R, 26 Sep 2026).

   A merged staff page is several views (lib/nav/tabs.ts), each with its own read rule
   (`QUERY_READ`, lib/auth/page-read.ts), and a seat that may read only one of them meets no strip
   on the page — just that view, with its name as the h1 (the W6 pages' `firstReadable`). The
   menu word must be the same word ("name = place", W7; founder, 25 Sep: pages are named by what
   they are for the reader), so the entry takes the view's label: an officer's Desk entry reads
   "Weekly review", not "Reports"; platform operations' reads "Customer registers", and its
   Compliance entry "Halts". A seat that reads two views or more gets the entry's own word. With
   no seat (`can` absent: signed out, the dev surfaces) nothing is narrowed. Asked through
   `ruleAdmits` with the whole href, as the palette's view rows are, so the two cannot disagree. */
function itemLabel(t: Translate, item: { labelKey: string; href: string }, can?: (p: Permission) => boolean): string {
  if (!can) return t(item.labelKey)
  const path = pathOf(item.href)
  const strip = Object.values(TABS).find((spec) => spec.path === path && spec.param === 'view' && item.href === path)
  if (!strip) return t(item.labelKey)
  const readable = strip.values.filter((value) => ruleAdmits(withQuery(path, { view: value }), can))
  return readable.length === 1 ? t(strip.labelKey(readable[0]!)) : t(item.labelKey)
}

/* ⌘K REACHES EVERY TAB (22 Sep 2026, plan v4.1 §1.2 item 1, §1.3). A page that absorbed its
   siblings as tabs names them in lib/nav/tabs.ts; each value is one palette row, labelled
   with the tab's own name and grouped under the area it belongs to, offered only to a seat
   that may enter that area. Rows whose href a rail item already carries are dropped by the
   caller's de-duplication — one address, one row.

   A VIEW IS OFFERED ONLY TO A SEAT IT ADMITS (W6-C0, 26 Sep 2026; w6-staff-merges.md §7.3). The
   staff pages' views carry their own read rules (`QUERY_READ`, lib/auth/page-read.ts), and a seat
   that may enter the desk may still not open its Reports or one of their views — so each row asks
   `ruleAdmits` with its whole href, the page rule and the view's, as the rail asks its items. With
   no seat (`can` absent: signed out, the dev surfaces) nothing is filtered, as before. */
function tabItems(t: Translate, permitted: ReadonlySet<string>, customerGroup: string | null, can?: (p: Permission) => boolean): PaletteItem[] {
  return Object.values(TABS).flatMap((spec) => {
    const area = areaOf(spec.path)
    if (!area || !permitted.has(area)) return []
    // A customer's rows sit under "Pages": the area's name is never shown to a customer.
    const group = customerGroup ?? t(`nav.areas.${area}`)
    return spec.values
      .map((value) => ({ label: t(spec.labelKey(value)), href: withQuery(spec.path, { [spec.param]: value }), group }))
      .filter((item) => !can || ruleAdmits(item.href, can))
  })
}

/* ⌘K OPENS AN INSTRUMENT (plan v4.1 §1.3 "⌘K", step M2a). One static row per instrument
   for a seat that may enter the market: the gloss as the label, the code as the hint (it is
   what a trader types), and the workspace on that instrument as the target. Static — the
   closed enum, no database read — so a rule the board does not offer today still opens the
   workspace, which falls back to its own default instrument rather than failing. */
function instrumentItems(t: Translate, permitted: ReadonlySet<string>): PaletteItem[] {
  if (!permitted.has('market')) return []
  const group = t('market-common.workspace.instruments')
  return INSTRUMENT_KIND.map((i) => ({ label: t(`market-common.instrument.${i}`), href: withQuery(routes.market.root, { i }), group, hint: i }))
}
