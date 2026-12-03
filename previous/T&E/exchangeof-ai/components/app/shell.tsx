/* <Shell> — the application chrome, REBUILT ON SHADCN'S SIDEBAR (founder decision,
   19 Sep 2026, ADR-0006).

   What it was: a hand-rolled 48px header carrying the wordmark, an area tab strip, the
   organisation, ⌘K and the account menu, over a hand-rolled 232px `<aside>` with an accent
   left-rail on the current item, plus <MobileNav>, a drawer written from scratch because
   the rail was `hidden md:flex` with nothing behind it.

   What it is: `components/ui/sidebar.tsx`, stock, laid out the way
   `efferd/efferd-dashboard-2` lays it out — which is the look the founder chose, so the
   structure is copied from `efferd-dashboard-2-utils/app-shell.tsx` rather than
   approximated: a `SidebarProvider` carrying `--app-wrapper-max-width: 80rem`, a
   `collapsible="icon"` sidebar, a sticky 56px header over a `SidebarInset` (the header sat
   inside it until Round 4; it is beside it now, so <main> holds the page and nothing else),
   and a content well at `p-4 md:p-6` centred on that max width.

   The founder's B7, item by item:
     · collapsible to icons — `collapsible="icon"`, and the trigger is in the header
     · a lucide icon per item — components/app/nav-icon.tsx, resolved from the route
     · org switcher at the top — `SidebarHeader`
     · user at the bottom — `SidebarFooter`, holding <AccountMenu> (identity, settings,
       language, theme, sign out) and the impersonation verbs
     · top bar is back link + bell + search ONLY (W2 F2 replaced the breadcrumb and moved the
       theme into the account menu)
     · component gallery out of the rail — it is dev-only and now lives in ⌘K alone
       (components/app/shell-data.ts)

   THE AREA SWITCHER MOVED INTO THE RAIL. The top bar cannot hold it any more, and eight
   area tabs across a bar was never the thing the founder pointed at. Since Wave 5 (W5-L1,
   26 Sep 2026; w5-staff-lists.md §3.1) it is <AreaSelect> (components/staff/area-select.tsx):
   one 32 px control at the top of the rail, directly under the organisation name, naming the
   area you are in and listing the others — no longer a headed group at the foot of the rail.
   It is rendered only when the seat may enter more than one area — most seats may not, and a
   switcher with one destination is furniture.

   <MobileNav> is deleted: `Sidebar` renders itself as a `Sheet` below 768px, which is the
   same drawer, tested by its author, and one fewer component of ours to keep honest.

   ONE CUSTOMER MENU, NO BREADCRUMB (W2 F2, 24 Sep 2026; BUILD-SPEC §3.2, R25; AM-W2-1).
   A customer's rail is one un-headed menu (lib/nav/customer.ts, at most five places, named
   landmark `common.shell.menu`) with no area block under it, and the same menu is the phone's
   bottom bar. The breadcrumb is gone for everyone; a detail page carries a ghost "← Parent"
   link instead, named by the parent's own label. The header's right side is the bell (the
   `aside`) and Search — the theme lives in the account menu for a signed-in person. A signed-out
   page has no rail, no Search and no theme toggle: a wordmark on the left, and "Sign in" (ghost)
   plus "Request access" (the page's one filled button) on the right; it follows the system
   theme.

   THE STRANGER'S FOOTER (go-live phase 1, lane A, 18 Oct 2026; work/prod/PLAN.md item D). A signed-out reader of
   /method, the legal pages and /series/[id] meets the app Shell, which had no footer: no way to the legal texts,
   Contact or the other language once the page was read. With nobody signed in (`user` null) and the footer's words
   given (shell-data.ts `footer`, null for every session), the Shell draws <SiteFooter> — the landing's own,
   label for label: the legal line, then Sign in, Price index, Method, Contact, the four legal texts, English ·
   Türkçe — at the foot of the column, AFTER <main> and outside it, as components/landing/landing-frame.tsx does: a
   `contentinfo` landmark, never content inside the page's well. A signed-in page renders exactly the markup it did.

   Server component. The interactive parts — the provider, the trigger, ⌘K, the account
   menu — are the client islands they already were. No number is rendered here and no
   colour literal: every surface is a shadcn theme variable. */
import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'

import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { fill } from '@/components/figure/labels'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar'
import { AreaSelect } from '@/components/staff/area-select'
import { routes } from '@/lib/routes'
import { cn } from '@/lib/utils'
import type { ThemeChoice } from '@/lib/theme'
import { AccountMenu } from './account-menu'
import { BottomBar } from './bottom-bar'
import { CommandPalette, type PaletteItem } from './command-palette'
import { NavBrand, NavGroup } from './nav-group'
import { OrgSwitcher, type OrgOption } from './org-switcher'
import { ImpersonationNotice } from './session-actions'
import { Shortcuts, type ShortcutsLabels } from './shortcuts'
import { SiteFooter } from './site-footer'

export type ShellArea = { key: string; label: string; href: string; current: boolean }
/** `label` is absent for an un-headed registry group (lib/nav/types.ts `labelKey?`). */
export type ShellNavGroup = { label?: string; items: { label: string; href: string; current: boolean }[] }
export type ShellWidth = 'measure' | 'wide' | 'full'
export type ShellLabels = {
  skipToContent: string
  areaSwitcher: string
  /** The back link's accessible name, "Back to {page}" (`common.shell.backTo`). */
  backTo: string
  /** The mobile bottom bar's landmark name (components/app/bottom-bar.tsx). */
  bottomBar: string
  /** The customer menu's landmark name (`common.shell.menu`). */
  menu: string
  orgSwitcher: string
  noOrg: string
  localeToggle: string
  theme: string
  themeLight: string
  themeDark: string
  themeSystem: string
  commandPalette: string
  commandPlaceholder: string
  commandEmpty: string
  signedInAs: string
  settings: string
  /** Account › Security, for every seat (SEC-036). */
  security: string
  /** The signed-out header's two doors (AM-W2-1). */
  signIn: string
  requestAccess: string
  /** "Personal account" — the role line and the organisation name of a personal account (D12). */
  personalAccount: string
  /** ⌘K's "Price charts" group, and its row template carrying `{series}` (A-CA3). */
  commandCharts: string
  chartItem: string
  /** The account menu's name, and the name it takes when nobody is signed in. */
  account: string
  display: string
  signOut: string
  stopImpersonating: string
  /** Carries a `{name}` placeholder. */
  impersonating: string
  /** Said when Stop impersonating did not stop (`common.shell.stopFailed`). */
  stopFailed: string
  /** The name of a fold that holds a code (`common.details`). */
  details: string
  /** A role's short name by its code (`admin.roleName.*`), so the account menu shows
   *  "Signing officer", not `signing_officer` (Wave 1). An unknown code shows as itself. */
  roleNames?: Record<string, string>
}

/** A stranger's site footer: the page it is on (internal path, so the other language opens the same page) and the
 *  footer's words — the landing's labels (components/landing/landing-frame.tsx). */
export type ShellFooter = {
  here: string
  legalLine: string
  methodLabel: string
  contactLabel: string
  signInLabel: string
  pricesLabel: string
}

/* The content well. `measure` is efferd's own `--app-wrapper-max-width` (80rem); `wide`
   widens it for a board that would otherwise be cramped, `full` removes the ceiling. The
   padding is efferd's `p-4 md:p-6` in every case, so a page does not change gutter when it
   changes width. */
const MEASURE: Record<ShellWidth, string> = {
  measure: 'max-w-(--app-wrapper-max-width)',
  wide: 'max-w-[110rem]',
  full: 'max-w-none',
}

/* WHERE THE BOTTOM BAR IS DRAWN (W2 F2; plan §3.2, ui-rules §4; D1, Round 4, 11 Oct 2026).
   Below 768px a CUSTOMER'S menu is the bottom bar — at most five places, the same five the
   rail holds — but ONLY on a page one of those places owns: the bar is drawn when one of its
   entries is lit. Settings, the account pages, onboarding and a page outside this seat's menu
   (a buyer on a commitment) light none, so they draw no bar, and the sticky header's back link
   is the way back — the iOS detail screen. That keeps the bar's own rule whole: when it is
   drawn it has ≤ 5 entries and exactly one is current, never a bar with nothing lit. A page
   with neither (no bar, no back link) is "a dead end" to the measure (e2e/fixtures/measure.ts).
   Staff, index, provider and regulator rails keep the Sidebar's Sheet alone: they are 6–15
   items, and a bar of slivers helps no one. */
const BOTTOM_BAR_MAX = 5

/* A WORKSPACE OWNS THE SCREEN (22 Sep 2026, plan v4.1 §1.1; M2 addendum B). `fit` is for a
   page whose regions each scroll inside themselves — the market workspace — where the
   DOCUMENT must never scroll at ≥ md. Below md nothing changes: the document scrolls, the
   `pb-16` for the bottom bar stays, and the one visible region flows.

   THE HEIGHT IS THE COLUMN'S, AND THE WELL TAKES WHAT IS LEFT (23 Sep 2026, debt #38; the
   column since Round 4, 11 Oct 2026, when the chrome left <main>). With `fit`, the shell's
   column (`data-shell-column`) is given `md:h-dvh` and split three ways: the sticky header
   (`shrink-0`), the impersonation strip when there is one (`shrink-0`), and <SidebarInset> —
   already a flex column, given `md:min-h-0` through its own `className` (components/ui/sidebar.tsx
   is not edited, rule 16) — which gets exactly the rest. Inside it this well (`flex-1` +
   `min-h-0`) takes all of <main>, and its children are a column that takes what is left
   again, so a region's `h-full` resolves against a real height instead of growing the page.

   What it replaced: the well declared its own height, `calc(100dvh - 57px)` — the viewport
   minus the header — and needed `flex-none` to make that stick, because in a column of
   indefinite height `flex-1`'s 0% basis falls back to the content (measured 1043px against
   the 753 it declared, 22 Sep). That arithmetic knew about the header and nothing else, so
   the strip, which sits between the two, pushed every impersonated /market down by its own
   height and the document scrolled. A fixed strip height in the calc would not do: the
   sentence wraps, to two lines at 768–1000px with the rail open. A definite column makes
   the 0% basis real, and the split holds whatever the strip measures.

   `fit` defaults to false, and false renders exactly the markup every other page rendered
   before it existed. */
const FIT_WELL = 'md:min-h-0 md:overflow-hidden'

export function Shell({
  locale,
  theme,
  areas,
  nav,
  customer = false,
  back = null,
  org,
  orgs = [],
  activeOrgId = null,
  user,
  impersonating = null,
  palette,
  labels,
  sidebarOpen = true,
  width = 'measure',
  fit = false,
  shortcuts = null,
  tier = null,
  footer = null,
  aside,
  userActions,
  children,
}: {
  locale: Locale
  theme: ThemeChoice
  areas: ShellArea[]
  nav: ShellNavGroup[]
  /** A customer seat: the rail is the one menu, and below md so is the bottom bar. */
  customer?: boolean
  /** The detail page's back link (shell-data.ts `back`). */
  back?: { href: string; label: string } | null
  org: { name: string } | null
  /** Every organisation this person is a member of. Fewer than two renders a readout. */
  orgs?: OrgOption[]
  activeOrgId?: string | null
  user: { name: string; role: string; roleLine?: string | null } | null
  /** The impersonated person's name when this session is an impersonation (ADR-09). */
  impersonating?: string | null
  palette: PaletteItem[]
  labels: ShellLabels
  /** The rail's expanded state from the stock `sidebar_state` cookie (shell-data.ts). */
  sidebarOpen?: boolean
  width?: ShellWidth
  /** The page fills the viewport at ≥ md and scrolls inside its own regions (see FIT_WELL). */
  fit?: boolean
  /** The `common.shortcuts` block (shell-data.ts), or null until the messages carry it. */
  shortcuts?: ShortcutsLabels | null
  /** The tier chip ("Staging"; shell-data.ts `tier`): the staging deployment only, null everywhere else. */
  tier?: string | null
  /** The site footer's words (shell-data.ts `footer`): drawn only when nobody is signed in. */
  footer?: ShellFooter | null
  /** Header slot for a genuinely page-specific control. */
  aside?: ReactNode
  /** Sidebar slot at the foot of the rail, under the account menu. */
  userActions?: ReactNode
  children: ReactNode
}) {
  const hasRail = nav.length > 0 || areas.length > 1 || !!user
  const railItems = nav.flatMap((g) => g.items)
  // D1: a customer menu of 1–5 places, on a page one of them owns (see BOTTOM_BAR_MAX).
  const bottomBar = customer && railItems.length > 0 && railItems.length <= BOTTOM_BAR_MAX && railItems.some((i) => i.current)
  /* `g t` goes to this area's list (Wave 5, A5 W5-15): the entry of the area the page is in, as
     the seat's own switcher resolves it (`entryOf`) — Today, To do, Health, Requests, or an
     officer's Weekly review. Staff, index, provider and regulator seats only; a customer has one
     menu and no area. */
  const listHref = user && !customer ? (areas.find((a) => a.current)?.href ?? null) : null

  return (
    /* `defaultOpen` is the stock provider's own prop, fed from the cookie the provider
       itself writes (shell-data.ts `sidebarOpen`), so a collapsed rail stays collapsed
       across pages and reloads. components/ui/sidebar.tsx is not edited (rule 16). */
    <SidebarProvider defaultOpen={sidebarOpen} className="[--app-wrapper-max-width:80rem]">
      <a
        href="#main"
        className="plain visually-hidden focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-background focus:px-3 focus:py-2"
      >
        {labels.skipToContent}
      </a>

      {/* No rail for a stranger: the landing, /method, /series/[id] and the report have no
          nav groups, no second area and no session, and chrome that holds nothing is not
          chrome. */}
      {hasRail ? (
        <Sidebar collapsible="icon" variant="sidebar" data-shell-chrome>
          <SidebarHeader className="h-14 justify-center border-b px-2">
            {user ? (
              <OrgSwitcher
                orgs={orgs}
                activeId={activeOrgId}
                name={org?.name ?? null}
                labels={{ switcher: labels.orgSwitcher, none: labels.noOrg }}
              />
            ) : (
              <NavBrand>
                <span className="truncate font-medium">Exchange of AI</span>
              </NavBrand>
            )}
          </SidebarHeader>

          <SidebarContent>
            {/* The area switch, when there is a choice to make (staff; never a customer). A
                NAMED LANDMARK: the switch is the <nav> called "Area" (22 Sep 2026). */}
            {!customer && areas.length > 1 ? <AreaSelect areas={areas} label={labels.areaSwitcher} /> : null}

            {/* This area's pages. One group needs no heading — it is the whole rail, and a
                heading over the whole rail names nothing (docs/ui-rules.md §4). */}
            {/* Keyed on the label when there is one, else on the group's own hrefs — an
                un-headed group has no label, and two of them would share `undefined`. */}
            {customer ? (
              /* THE CUSTOMER MENU (W2 F2): one named landmark, no heading, no area block. */
              <nav aria-label={labels.menu}>
                {nav.map((g) => (
                  <NavGroup key={g.items.map((i) => i.href).join(' ')} items={g.items} showLabel={false} />
                ))}
              </nav>
            ) : (
              nav.map((g) => (
                <NavGroup key={g.label ?? g.items.map((i) => i.href).join(' ')} label={g.label} items={g.items} showLabel={nav.length > 1} />
              ))
            )}
          </SidebarContent>

          <SidebarFooter className="gap-0 border-t p-2">
            <AccountMenu
              locale={locale}
              theme={theme}
              user={user}
              impersonating={impersonating}
              labels={{
                account: labels.account,
                display: labels.display,
                signedInAs: labels.signedInAs,
                settings: labels.settings,
                security: labels.security,
                localeToggle: labels.localeToggle,
                theme: labels.theme,
                themeLight: labels.themeLight,
                themeDark: labels.themeDark,
                themeSystem: labels.themeSystem,
                signOut: labels.signOut,
                stopImpersonating: labels.stopImpersonating,
                impersonating: labels.impersonating,
                stopFailed: labels.stopFailed,
                details: labels.details,
                roleNames: labels.roleNames,
              }}
            />
            {userActions}
          </SidebarFooter>
        </Sidebar>
      ) : null}

      {/* THE COLUMN: THE CHROME, THEN <main> (Round 4 · Part 1, 11 Oct 2026). The sticky header
          and the impersonation strip used to sit INSIDE `SidebarInset`, which renders the page's
          one `<main>` — so every signed-in page carried the sidebar toggle, the back link, the
          bell and Search inside its main landmark. A reader jumping to "main" landed on chrome,
          and the budget measure (e2e/fixtures/measure.ts, scoped to <main>) counted controls on
          every page that were not the page's: thirty rows failed on it. Now one column holds,
          in order, the header (a top-level banner), the strip (its own named region) and <main>.

          `--bottom-bar-h` is set on the column, so a docked action inside the page (PageHeader's
          DOCK) clears the bar where it is drawn and sits on the safe-area edge where it is not
          (D1): 3.5rem with a bar, 0 without. A portalled sheet is outside the column and reads
          the variable's own fallback.

          With `fit` the COLUMN takes `md:h-dvh` and is split three ways: the header and the strip
          (`shrink-0`), and <main> (`flex-1` + `md:min-h-0`), whose well takes what is left again
          (FIT_WELL). */}
      <div
        data-shell-column
        className={cn('flex min-w-0 flex-1 flex-col', fit && 'md:h-dvh', bottomBar ? '[--bottom-bar-h:3.5rem]' : '[--bottom-bar-h:0px]')}
      >
        <header
          data-shell-chrome
          className="sticky top-0 z-50 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background px-4 md:px-6"
        >
          {/* OPAQUE (DESIGN-DIRECTION §2.6, 24 Sep 2026): `bg-background` and its neutral
              hairline, never translucent and never blurred — a frosted sticky header is the
              glass the never list bans, and content scrolling under it read as a smear. */}
          <div className="flex min-w-0 items-center gap-3">
            {hasRail ? (
              <>
                <SidebarTrigger />
                <Separator className="mr-2 h-4 data-[orientation=vertical]:self-center" orientation="vertical" />
              </>
            ) : null}
            {/* THE BACK LINK (R25), not a breadcrumb: one step up, named by where it goes — the
                menu entry for a customer, the rail parent for staff. Ghost, so the page's one
                filled button stays the page's. */}
            {back ? (
              <Button asChild variant="ghost" size="sm" className="min-w-0">
                <Link href={back.href} aria-label={fill(labels.backTo, { page: back.label })} data-shell-back>
                  <ArrowLeft aria-hidden />
                  <span className="truncate">{back.label}</span>
                </Link>
              </Button>
            ) : null}
            {/* THE STAGING CHIP (Round 4 · Part 3, ADR-0017 §3 decision 1): the stock secondary Badge — a grey fill, no
                edge — on the staging deployment only, so the rehearsal venue never passes for the live one. Signed-in
                pages only (go-live phase 1, work/prod/PLAN.md: the public site runs in the staging tier, and a stranger
                reading /method or a legal text sees nothing of it). */}
            {tier && user ? (
              <Badge variant="secondary" data-tier-chip>
                {tier}
              </Badge>
            ) : null}
            {/* A stranger's header (AM-W2-1): the wordmark, 15/600, home. */}
            {!user && !hasRail ? (
              <Link href={routes.home} className="plain truncate text-callout font-semibold text-foreground" data-wordmark>
                Exchange of AI
              </Link>
            ) : null}
          </div>

          {user ? (
            <div className="flex shrink-0 items-center gap-2">
              {aside}
              <CommandPalette
                items={palette}
                labels={{ trigger: labels.commandPalette, placeholder: labels.commandPlaceholder, empty: labels.commandEmpty }}
              />
            </div>
          ) : (
            /* Signed out: the two doors, and nothing else — no Search, no theme toggle. "Request
               access" is the page's one filled button (DESIGN-DIRECTION §1 principle 1). */
            <div className="flex shrink-0 items-center gap-2" data-signed-out-doors>
              {aside}
              <Button asChild variant="ghost">
                <Link href={routes.auth.login}>{labels.signIn}</Link>
              </Button>
              <Button asChild>
                <Link href={routes.auth.signup}>{labels.requestAccess}</Link>
              </Button>
            </div>
          )}
        </header>

        {/* Everything done under an impersonation is audited as the impersonated person, so
            the person acting has to see it without opening anything — and to leave without
            opening anything: the strip carries "Stop impersonating" itself. From md up it is
            sticky under the header, so it stays in view however far a page scrolls; below md
            it wraps in the flow (components/app/session-actions.tsx says why). Outside <main>
            now, it is a named region of its own (`role="region"`), so no content sits outside
            a landmark. */}
        {impersonating ? (
          <ImpersonationNotice
            locale={locale === 'tr' ? 'tr' : 'en'}
            sentence={labels.impersonating}
            name={impersonating}
            stopLabel={labels.stopImpersonating}
            failedLabel={labels.stopFailed}
            detailsLabel={labels.details}
          />
        ) : null}

        {/* ONE <main>, AND IT IS THIS ONE. `SidebarInset` renders a `<main>` of its own
            (components/ui/sidebar.tsx), so wrapping the content in a second one gave every
            page two main landmarks — an axe `landmark-no-duplicate-main` failure, and a
            `page.locator('main')` that matched two elements and failed strict mode in
            e2e/journeys/a11y.spec.ts. The skip link's target moves here with it.

            `min-w-0` IS WHY NO PAGE SCROLLS SIDEWAYS (founder, 20 Sep 2026: a reader cannot
            guess that anything is off the right edge, so nothing may be). `SidebarInset`
            renders a flex item, and a flex item's default `min-width: auto` means it will
            not shrink below its CONTENT's minimum. So one wide table — /register/sources was
            1146px of columns inside a 1184px well — pushed `<main>` to 1196px and the whole
            document scrolled 12px sideways, on every page with a wide table, in both themes.
            Twelve pixels is the worst possible amount: too small to look deliberate, big
            enough to hide the right-hand column.

            With `min-w-0` the well shrinks to the space it has, and the overflow lands where
            it belongs — inside `DataTable`'s own `overflow-auto` region, which is bordered,
            focusable and named, so a reader can SEE that it scrolls. The class goes here,
            on our wrapper, and not in components/ui/sidebar.tsx, which rule 16 forbids
            editing. */}
        <SidebarInset id="main" className={fit ? 'min-w-0 md:min-h-0' : 'min-w-0'}>
          {/* `pb-16` below 768px only when the bar is drawn: it is fixed, ~50px tall, and
              would otherwise sit over the page's last line — often the action the page exists
              to offer (ui-rules §2, the fold). From `md` up the bar is hidden and the gutter
              is efferd's `p-6` again. A fitted well keeps its 16 px top and bottom (the Market's
              vertical fold is counted in them) and takes the same 24 px sides as every other
              page from `md` up, so its left edge is the header's (Round 4 polish §1.7). */}
          {fit ? (
            <div className={`mx-auto flex w-full flex-1 flex-col p-4 md:px-6 ${bottomBar ? 'pb-16 md:pb-4' : ''} ${MEASURE[width]} ${FIT_WELL}`}>
              <div className="flex flex-col md:min-h-0 md:flex-1">{children}</div>
            </div>
          ) : (
            <div className={`mx-auto flex w-full flex-1 flex-col p-4 md:p-6 ${bottomBar ? 'pb-16 md:pb-6' : ''} ${MEASURE[width]}`}>{children}</div>
          )}
        </SidebarInset>

        {/* THE STRANGER'S FOOTER: after <main>, in the column, never inside the well — a `contentinfo` of its own.
            Only with nobody signed in; a session's shell gets `footer: null` and this draws nothing. */}
        {!user && footer ? (
          <SiteFooter
            locale={locale}
            here={footer.here}
            legalLine={footer.legalLine}
            methodLabel={footer.methodLabel}
            contactLabel={footer.contactLabel}
            signInLabel={footer.signInLabel}
            pricesLabel={footer.pricesLabel}
          />
        ) : null}
      </div>

      {bottomBar ? <BottomBar label={labels.bottomBar} items={railItems} /> : null}
      {/* The document keys (`?`, Esc — plan §1.3 "Keyboard"), mounted once per page here
          because every page renders exactly one Shell. It draws nothing until `?` opens its
          sheet. Absent until the messages carry `common.shortcuts`. */}
      {shortcuts ? <Shortcuts labels={shortcuts} listHref={listHref} /> : null}
    </SidebarProvider>
  )
}
