/* <MarketLayout> — the Market's page, by seat (W2, BUILD-SPEC §3.3 "Layout").

   Two named regions and, between them, at most one line:

     ┌ capacity (a seat that buys) — the picker, one sentence, the Offers or the Ask button ┐
     ├──────────────────────────────── a 1px hairline ─────────────────────────────────────┤
     │ one line: who can act, or why a personal account cannot yet (no box around it)       │
     └ mine — "Your transfers", its view strip and its rows ─────────────────────────────────┘

   ≥ md the document does not scroll (Shell `fit`): `mine` takes what is left
   (`md:flex-1 md:min-h-0`) and its list scrolls inside; `capacity` keeps its own height, and
   when it holds the Offers table it takes 200px up to 42% of the well and the table scrolls
   inside its own card. Below md the regions stack and the document scrolls — nothing is
   hidden, nothing moves sideways.

   Flat, on the page (DESIGN-DIRECTION §2.6): no `--surface-plane` tray, no panel around a
   region, no box around a lone sentence; a region is separated by white space and one neutral
   hairline, never a coloured edge. Hand-written: no layout on 21st.dev keeps named regions that
   fit the viewport (searched 25 Sep 2026 — scroll areas, split panes, parallax grids; none has
   regions sized by their content with an inner scroll), and the page needs nothing but flexbox.

   `data-workspace`, `data-seat` and `data-template="table"` are what the viewport and a11y
   journeys and the Stop 1 sweep read. Server component. */
import type { ReactNode } from 'react'

export function MarketLayout({
  seat,
  capacity,
  capacityLabel,
  offers = false,
  line,
  mine,
  mineLabel,
}: {
  /** `buyer` · `seller` · `both` · `reader` — what the page was drawn for. */
  seat: string
  /** The capacity region's content (a seat that buys), or nothing. */
  capacity?: ReactNode
  capacityLabel?: string
  /** The capacity region holds the Offers table. */
  offers?: boolean
  /** One line above "Your transfers": who acts, or the personal-account sentence. */
  line?: ReactNode
  mine: ReactNode
  mineLabel: string
}) {
  return (
    <div data-workspace="" data-seat={seat} data-template="table" className="flex flex-col gap-6 md:min-h-0 md:flex-1">
      {capacity ? (
        <section
          data-workspace-region="capacity"
          aria-label={capacityLabel}
          className={`flex shrink-0 flex-col gap-3 border-b pb-6 ${offers ? 'md:max-h-[42%] md:min-h-[200px]' : ''}`.trim()}
        >
          {capacity}
        </section>
      ) : null}
      {line ? <div className="shrink-0">{line}</div> : null}
      <section data-workspace-region="mine" aria-label={mineLabel} className="flex flex-col md:min-h-0 md:flex-1">
        {mine}
      </section>
    </div>
  )
}
