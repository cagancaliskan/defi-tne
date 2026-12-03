/* <ChartLink> — the ONE mode link (charts spec §3.2, C9, C15).

   In Simple it reads "Technical chart →" at the chart Panel's top right (the page puts it in the
   Panel's actions); in Technical the workspace draws its own "Simple chart" link in its header row
   (components/charts/technical/header-row.tsx) with the same attribute. It is a LINK, not a toggle:
   it works with no JavaScript, it carries the whole view in the URL (so the range, interval,
   indicators and compared series survive the switch), and a middle click opens the other mode.

   `data-chart-mode-link` is what <ChartModeMemory> listens for: a click on this link — and only a
   click — remembers the mode on the device. Landing on a shared `?chart=technical` URL changes
   nobody's default. <InlineLink> marks it by weight and an arrow, never a line. */
import { InlineLink } from '@/components/app/inline-link'
import { seriesChartHref } from '@/lib/charts/url'
import type { ChartMode, ChartView } from '@/lib/charts/types'

export function ChartLink({ to, hrefBase, view, label }: { to: ChartMode; hrefBase: string; view: ChartView; label: string }) {
  return (
    <InlineLink href={seriesChartHref(hrefBase, { ...view, chart: to })} data-chart-mode-link={to} className="text-footnote">
      {label}
    </InlineLink>
  )
}
