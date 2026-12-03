/* <StackedBars> — stacked bars (the expiry wall, the consumption mix). Server component.
   Props: rows { x, values[] } with `seriesNames` per series; labels by fmt-v0.

   DRAWN IN REAL PIXELS (Wave 1 quiet pass, 24 Sep 2026; AM-W1-2). The bars are SVG in a fixed
   geometry space stretched to the box; the words are HTML at 12 px (components/charts/axis.tsx)
   — a y column on a nice scale, and one label per bar, or at most five spread evenly when
   there are more than eight bars. Below six rows, or when every row totals the same, it draws
   nothing (lib/ui/observations.ts) and the caller drops the region.

   `fit` fills the host's height as well as its width (a workspace region): the plot row takes
   what is left after the tick row. Default false draws a plot of `height` less the tick row. */
import { chartable } from '@/lib/ui/observations'
import { ChartRoot, ChartTable, niceScale, pickEven, PLOT_W, XTicks, YTicks } from './axis'
import { scaleLinear, stackedBars } from './paths'

/* The y-axis gutter is no longer measured (`axisInset` is gone): the ticks are HTML in their
   own grid column, which sizes itself to the widest label, so a seven-figure tick can never
   lose its currency sign off the left edge again (founder B8, 19 Sep 2026). */

/* Series inks by position — FIVE DISTINCT ones (debt-register #28, Round 4 · Part 2). The first
   is the page's own ink and the second its quiet ink, as before (a two-stack chart is
   unchanged); the next three are the stock theme's own greys, picked so no two of the five are
   the same token and no neighbour is close to its neighbour in either theme (light: .205 .556
   .371 .87 .439; dark: .922 .708 .371 .87 .439). A stack still reads by its legend
   (ChartLegend) and its <title>s, never by a hue (ADR-0008, X4); `--destructive` and
   `--up`/`--down` are state inks and stay out of it. `--foreground` is not here: in the light
   theme it is the same ink as `--primary` to the eye. */
export const STACK_INKS = ['var(--primary)', 'var(--muted-foreground)', 'var(--chart-4)', 'var(--chart-1)', 'var(--chart-3)'] as const
const TONE = STACK_INKS

export function StackedBars({
  rows,
  seriesNames,
  xLabel,
  yLabel,
  height = 220,
  title,
  fit = false,
}: {
  rows: { x: number; values: number[] }[]
  seriesNames: string[]
  xLabel: (x: number) => string
  yLabel: (y: number) => string
  /** Unused since the marks moved to a fixed geometry space; kept so no caller changes. */
  width?: number
  height?: number
  title: string
  fit?: boolean
}) {
  const totals = rows.map((r) => r.values.reduce((a, b) => a + b, 0))
  if (!chartable(totals)) return null

  const plotH = Math.max(96, height - 28)
  const bars = stackedBars(rows)
  const xs = rows.map((r) => r.x)
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs) + 1
  const { domain: yd, ticks } = niceScale([0, Math.max(0, ...totals)], 5)
  const x = scaleLinear([x0, x1], [0, PLOT_W])
  const y = scaleLinear(yd, [plotH, 0])
  const slot = x(x0 + 1) - x(x0)
  const bw = Math.max(1, slot * 0.7)
  const sorted = [...rows].sort((a, b) => a.x - b.x)
  const labelled = sorted.length <= 8 ? sorted : pickEven(sorted, 5)

  return (
    <ChartRoot kind="bars" className={fit ? 'flex h-full flex-col' : ''}>
      <div className={`grid grid-cols-[auto_minmax(0,1fr)] ${fit ? 'min-h-0 flex-1' : ''}`} style={{ gridTemplateRows: fit ? 'minmax(0,1fr) auto' : `${plotH}px auto` }}>
        <YTicks labels={ticks.map(yLabel)} />
        <div className="relative">
          <svg viewBox={`0 0 ${PLOT_W} ${plotH}`} preserveAspectRatio="none" role="img" aria-label={title} className="absolute inset-0 block size-full overflow-visible">
            {ticks.map((t, i) => (
              <line key={`g${i}`} x1={0} x2={PLOT_W} y1={y(t)} y2={y(t)} stroke="var(--border)" vectorEffect="non-scaling-stroke" />
            ))}
            {bars.map((b, i) => (
              <rect key={i} x={x(b.x) + (slot - bw) / 2} y={y(b.y1)} width={bw} height={Math.max(0, y(b.y0) - y(b.y1))} fill={TONE[b.series % TONE.length]}>
                <title>{seriesNames[b.series]}</title>
              </rect>
            ))}
          </svg>
        </div>
        <div />
        <XTicks
          ticks={labelled.map((r) => ({ at: (x(r.x) + slot / 2) / PLOT_W, label: xLabel(r.x) }))}
          className={labelled.length > 5 ? '[&>span:nth-child(even)]:hidden @md:[&>span:nth-child(even)]:block' : undefined}
        />
      </div>
      <ChartTable caption={title} columns={seriesNames} rows={sorted.map((r) => ({ head: xLabel(r.x), cells: seriesNames.map((_, i) => (r.values[i] === undefined ? null : yLabel(r.values[i]!))) }))} />
    </ChartRoot>
  )
}
