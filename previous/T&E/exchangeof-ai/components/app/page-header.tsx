/* <PageHeader> — the band at the top of every page.

   Eleven files hand-rolled this: three different vertical alignments (`items-end` in
   register/frame.tsx, `items-start` in desk-frame.tsx and market-frame.tsx, a bare `mb-5`
   in index-frame.tsx), so the h1 baseline MOVED when you changed area. One component now,
   used by all seven area frames plus auth, onboarding and settings.

   THE BREADCRUMB IS THE TOP BAR'S (founder B7, 19 Sep 2026: "Top bar is breadcrumb +
   search + theme toggle only"). <Shell> draws it, from the `current` flags it already has,
   so it cannot disagree with what is lit in the rail. The `crumbs` prop this band used to
   take — accepted and deliberately not rendered since B7, because two breadcrumbs on one
   page is worse than none — is deleted with its `Crumb` type and every caller (M4, 23 Sep
   2026; debt #22, #35). A record's way back is the shell's breadcrumb and the rail.

   The band closes with a rule. That rule is what separates the page's identity from its
   content — without it a title is just the first paragraph, which is precisely how an
   unstyled document reads. */
import type { ReactNode } from 'react'
import { Link } from '@/i18n/navigation'

export function PageHeader({
  title,
  lede,
  /** Primary actions, right-aligned against the title. */
  actions,
  /** A tab strip rendered below the rule — settings, a record's sub-views. */
  tabs,
  /** A stamp, a state chip, a count: one line of standing context under the title. */
  meta,
  /** `mb-3` under the rule instead of `mb-6` — for a workspace that must fit the fold. */
  compact = false,
  /** Below `md` the page's one action docks above the bottom bar, full width and 44px tall
   *  (W2, BUILD-SPEC §3.3; DESIGN-DIRECTION T0 "Mobile"). The page pads its foot to match
   *  (`DOCK_PAD`), so the docked button never covers the last row. */
  dock = false,
}: {
  title: ReactNode
  lede?: ReactNode
  actions?: ReactNode
  tabs?: ReactNode
  meta?: ReactNode
  compact?: boolean
  dock?: boolean
}) {
  /* `compact` (22 Sep 2026, plan v4.1 §1.1): the market workspace's fold budget at 1440×810
     is counted in pixels, and the 12px between `mb-6` and `mb-3` is part of what puts the
     blotter tabs above it. Every other page keeps the full margin. */
  return (
    <header data-page-header className={`${compact ? 'mb-3' : 'mb-6'} border-b`}>
      <div className={`flex flex-wrap items-start justify-between gap-x-6 gap-y-3 ${compact ? 'pb-3' : 'pb-4'}`}>
        {/* Compact at ≥ md: the title and the lede share one baseline, the lede on one line —
            a two-line lede cost the workspace 44px of its 753 (22 Sep, first browser pass). */}
        <div className={compact ? 'min-w-0 md:flex md:items-baseline md:gap-4' : 'min-w-0'}>
          <h1 className={compact ? 'shrink-0' : undefined}>{title}</h1>
          {/* `data-page-lede` (Wave 1 quiet pass, 24 Sep 2026): a page has no intro, except the
              allowlist tests/perimeter/quiet-pass.test.ts keeps (`/`, `/method`, `/series`, or
              one instruction of fifteen words at most). The marker is how the sweep finds one. */}
          {lede ? <p data-page-lede className={compact ? 'mt-1 mb-0 min-w-0 text-muted-foreground md:mt-0 md:truncate' : 'mt-2 mb-0 text-muted-foreground'}>{lede}</p> : null}
          {meta ? <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">{meta}</div> : null}
        </div>
        {/* Marked so e2e/journeys/viewport.spec.ts can assert the founder's fold rule
            (ui-rules.md §2, 21 Sep 2026): the action a page exists to offer may not begin
            below the first screen. A marker is cheaper and more honest than teaching the
            spec to recognise a button by its classes.
            `max-w-full` (Round 4 · Wave 2 fix E2, 11 Oct 2026): a `shrink-0` flex item is as wide
            as its children on ONE line, so its own `flex-wrap` never fired — the Spend header (two
            view tabs, Group by, Rules, Reports) stood 62–206 px past a 390 phone. Capped at the
            row's width, the box wraps its children inside itself; nothing changes where they fit. */}
        {actions ? (
          <div
            data-page-actions
            data-docked={dock ? '' : undefined}
            className={dock ? `flex max-w-full shrink-0 flex-wrap items-center gap-2 ${DOCK}` : 'flex max-w-full shrink-0 flex-wrap items-center gap-2'}
          >
            {actions}
          </div>
        ) : null}
      </div>

      {tabs ? <div className="pb-2">{tabs}</div> : null}
    </header>
  )
}

/* THE DOCK (W2). Fixed above the customer bottom bar with half a rem between them; the children
   stretch to the width and take the 44px thumb height. At md and up nothing here applies and the
   actions sit against the title as on every page.

   THE BAR'S HEIGHT IS THE SHELL'S TO SAY (Round 4 · D1, 11 Oct 2026). The bottom bar is drawn
   only on a page one of the seat's menu entries owns; elsewhere there is no bar, and a dock
   that still sat 3.5rem up floated over nothing. <Shell> sets `--bottom-bar-h` on its column
   (3.5rem with the bar, 0px without); the dock reads it, and falls back to 3.5rem outside a
   shell that sets it. */
const DOCK = 'max-md:fixed max-md:inset-x-4 max-md:z-30 max-md:bottom-[calc(var(--bottom-bar-h,3.5rem)+env(safe-area-inset-bottom)+0.5rem)] max-md:[&>*]:h-11 max-md:[&>*]:w-full'

/** The foot padding a page with a docked action takes below `md`: the button's 44px and the gap. */
export const DOCK_PAD = 'max-md:pb-16'

/* The tab strip. The current tab is the location fill (`bg-accent-ui`: light grey under the
   page's ink since Round 4 · D2 — where you are, never a chosen value); never an underline (founder, 24 Sep 2026: "You are banned to
   use them in any place of design from now on"). `aria-current="page"` says it without
   colour, and every tab is `font-medium`, so nothing shifts sideways when the tab changes.

   `-m-1 p-1` on the nav (24 Sep 2026): `overflow-x-auto` makes the nav a scrollport on both
   axes, and a scrollport clips what is drawn outside it — the house focus outline sits 4px
   outside a tab (2px offset + 2px width), so it was cut top, bottom and on the first tab's
   left. The 4px of padding holds the outline inside the scrollport; the 4px of negative
   margin gives it back, so the strip takes the same room and every tab sits where it did.
   The overflow stays for a label too wide to wrap. */
/* `scroll` (22 Sep 2026, plan v4.1 §0.2 fact 8) is passed to every tab's Link. Next 16
   scrolls the document to top on a search-param navigation whose segment top is
   off-screen; a `?tab=` switch inside a workspace must leave the reader where they are, so
   those callers pass `scroll={false}`. Omitted, Link's own default applies — unchanged.

   `data-page-tabs` (W7-L1, 26 Sep 2026; w7-hold-line.md §4 "Tabs", §13.2) is the measure's
   marker: e2e/fixtures/measure.ts counts tab levels and looks for a digit in a tab through it.
   An attribute with no paint — nothing on screen changes. */
export function PageTabs({ items, label, scroll }: { items: { label: string; href: string; current: boolean }[]; label: string; scroll?: boolean }) {
  return (
    <nav aria-label={label} data-page-tabs className="-m-1 flex flex-wrap items-center gap-1 overflow-x-auto p-1">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          scroll={scroll}
          aria-current={i.current ? 'page' : undefined}
          className={`plain inline-flex h-8 items-center rounded-md px-3 text-body font-medium whitespace-nowrap transition-colors ${
            i.current ? 'bg-accent-ui text-accent-ui-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  )
}
