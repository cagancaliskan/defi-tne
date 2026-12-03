/* The Simple chart's ranges (charts spec §3.2.6): 3M · 1Y · All, bottom left under the plot at
   every width. Each is only drawn when it holds six published days (`availableRanges`); a range
   the URL carries that is not one of the three (a shared Technical link's `6m`) is honoured and
   shows its own chip, so the reader always sees what is on screen.

   They are LINKS (a range must survive a reload, a bookmark and a middle click), the house
   <ChipLink> at 36px with 8px between — WCAG 2.2 2.5.8 asks 24 — `scroll={false}` so the page does
   not jump, the current one a solid fill with `aria-current` (never a line under it), and a
   <LinkPending> inside each so a click is seen to be heard. Every other parameter of the view is
   kept in the href: what survives a mode switch lives in the URL. */
import { LinkPending } from '@/components/app/link-pending'
import { ChipLink } from '@/components/app/toolbar'
import { seriesChartHref } from '@/lib/charts/url'
import type { ChartView, Range } from '@/lib/charts/types'

export function RangeLinks({ chips, hrefBase, view, label }: { chips: { range: Range; current: boolean; word: string }[]; hrefBase: string; view: ChartView; label: string }) {
  return (
    <nav aria-label={label} data-chart-ranges>
      <ul className="m-0 flex flex-wrap items-center gap-2 p-0">
        {chips.map((c) => (
          <li key={c.range} className="list-none">
            <ChipLink href={seriesChartHref(hrefBase, { ...view, range: c.range })} current={c.current} scroll={false}>
              {c.word}
              <LinkPending />
            </ChipLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
