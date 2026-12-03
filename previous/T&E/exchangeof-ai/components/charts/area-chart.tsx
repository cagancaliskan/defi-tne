/* <AreaChart> — one series over labelled buckets (the reconciliation breaks, days to consent,
   sanctions hits). Server component.

   THE HOUSE LINE NOW, NOT RECHARTS (Wave 1 quiet pass, 24 Sep 2026; DESIGN-DIRECTION AM-W1-2
   and X4). This was shadcn's chart over recharts, drawn to look like reaviz/area-chart-1: a
   gradient under the line, axis text inside the SVG. Both are gone. Gradient area fills are on
   the never list (§6), SVG text scaled with the page, and a single series carries no hue (X4:
   "a single-series chart is neutral"). It is <LineChart> with one series in the foreground ink
   — the same real-pixel marks, the same 12 px HTML ticks, the same crosshair readout and the
   same visually hidden table — so the API is unchanged and no caller moved.

   Every string is still formatted by fmt-v0 before anything draws it: the ticks and the
   readout through `show()`, never `toLocaleString`. Below six points, or six equal values, it
   draws nothing (lib/ui/observations.ts) and the caller drops the region. */
import { money, num, type Unit } from '@/lib/fmt/fmt-v0'
import { LineChart } from './line-chart'

export type AreaPoint = { label: string; value: number }

/** One formatted string for a value, in the column's unit. Never `toLocaleString`. */
function show(value: number, unit: Unit): string {
  return unit === 'USD' || unit === 'TRY' ? money(String(value), unit, 0) : num(String(value), 0)
}

export function AreaChart({
  series,
  label,
  title,
  unit = 'USD',
  height = 200,
}: {
  series: AreaPoint[]
  /** The series name, translated. Shown in the readout. */
  label: string
  /** The chart's accessible name. */
  title: string
  unit?: Unit
  height?: number
}) {
  return (
    <LineChart
      title={title}
      hoverLabel={title}
      height={height}
      series={[{ name: label, tone: 'ok', points: series.map((p, i) => ({ x: i, y: p.value })) }]}
      xLabel={(x) => series[Math.round(x)]?.label ?? ''}
      yLabel={(y) => show(y, unit)}
    />
  )
}
