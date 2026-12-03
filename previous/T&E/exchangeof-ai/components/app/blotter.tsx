/* <Blotter> — "Your transfers": where this organisation's own business stands (plan v4.1 §1.1
   "Blotter"; W2, BUILD-SPEC §3.3).

     Your transfers  [Open ▾]                                                           ⋯
     the view's rows — ten a page, the rows scroll inside at ≥ md

   A visible h2, then the view CHOICE at every width, then the `more` slot — the "⋯" menu with
   the exports, every signed document and, for a seat that sells, "Capacities you follow"
   (components/app/more-menu.tsx).

   ROUND 4 · D7 (11 Oct 2026; founder plan approval): the three views (Open · History · Money)
   were a strip of three links — three controls above the rows on a page whose budget is six
   (e2e/budgets.ts P17). They are ONE <ViewSelect> now (components/app/view-select.tsx, the
   register's "Group by" composition): its value is the view's href, choosing navigates
   (`?view=`, `scroll: false`), the trigger names the current view, `tabsLabel` its question. No
   count anywhere in an option: "a zero count is not drawn", and a count was the strip's noise.
   The wrapper keeps `data-blotter-tabs`, which the journeys and viewport markers read.

   Flat (DESIGN-DIRECTION §2.6): no card around the region, no tray, no band. `data-blotter` and
   `data-blotter-tabs` are what the journeys read. Server component; the select is the client
   island. */
import type { ReactNode } from 'react'

import { ViewSelect } from './view-select'

export type BlotterTab = { label: string; href: string; current: boolean }

export function Blotter({
  heading,
  tabs,
  tabsLabel,
  more,
  children,
}: {
  /** The region's h2 — "Your transfers". */
  heading: string
  /** The views, in display order; hrefs carry the rest of the page's state. Exactly one is
   *  `current` (the first when none is). */
  tabs: BlotterTab[]
  /** The view choice's accessible name. */
  tabsLabel: string
  /** The "⋯" menu, at the right of the heading row. */
  more?: ReactNode
  children: ReactNode
}) {
  const current = tabs.find((t) => t.current) ?? tabs[0]
  return (
    <div data-blotter="" className="flex flex-col gap-3 md:min-h-0 md:flex-1">
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="m-0 text-callout font-medium">{heading}</h2>
        {current ? (
          <div data-blotter-tabs="" className="min-w-0">
            <ViewSelect options={tabs.map((t) => ({ value: t.href, label: t.label }))} value={current.href} label={tabsLabel} name="blotter" />
          </div>
        ) : null}
        {more ? <div className="ml-auto flex shrink-0 items-center">{more}</div> : null}
      </div>
      <div data-blotter-body="" className="flex flex-col md:min-h-0 md:flex-1">
        {children}
      </div>
    </div>
  )
}
