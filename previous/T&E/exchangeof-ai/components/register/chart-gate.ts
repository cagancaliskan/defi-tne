/* Will this chart draw? — asked by the Register's pages BEFORE they open a titled region round
   a chart (Wave 1 quiet pass, 24 Sep 2026; BUILD-SPEC §2.2 item 9, AM-W1-2).

   Every house chart returns null below six observations, or when its values never vary
   (lib/ui/observations.ts). That is the safety net; it leaves the heading, the legend and the
   panel round it standing over nothing. So the call site asks the same question first and
   drops the whole region. Each function below is the chart's OWN gate, counted in the chart's
   own unit, so the page and the chart can never disagree:
     · <LineChart>   — distinct x with an observed y in any series, and the observed y vary;
     · <StackedBars> — `chartable` over the row totals.
   The band and timeline gates went with /register/price and /register/timeline (B1-R). Pure. */
import { chartable, enoughObservations, varies } from '@/lib/ui/observations'

type Point = { x: number; y: number | null }

export function lineDrawable(series: readonly { points: readonly Point[] }[]): boolean {
  const observed = series.flatMap((s) => s.points.filter((p): p is { x: number; y: number } => p.y !== null))
  return enoughObservations(new Set(observed.map((p) => p.x)).size) && varies(observed.map((p) => p.y))
}

export function barsDrawable(rows: readonly { values: readonly number[] }[]): boolean {
  return chartable(rows.map((r) => r.values.reduce((a, b) => a + b, 0)))
}
