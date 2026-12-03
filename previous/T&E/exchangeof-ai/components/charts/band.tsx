/* <Band> — a horizontal band chart (the stranding band, a corridor): a low/high pair per row
   on a shared axis. Server component.

   DRAWN IN REAL PIXELS (Wave 1 quiet pass, 24 Sep 2026; AM-W1-2). Row names are HTML in their
   own grid column (at most 12rem), and they WRAP — a long commitment name used to run off the
   left of the picture, clipped on nine pages. Each row's bar is a one-row SVG stretched to the
   plot column, so a bar sits on its own row whatever the name's height; the tick lines are one
   SVG behind all the rows; the tick words are HTML at 12 px (components/charts/axis.tsx).

   The name column is at most 12rem, and at most 40% of the chart on a phone.

   Below six rows, or when every row's low/high pair is the same, it draws nothing
   (lib/ui/observations.ts) and the caller drops the region. */
import { enoughObservations, varies } from '@/lib/ui/observations'
import { ChartRoot, ChartTable, niceScale, PLOT_W, XTicks } from './axis'
import { scaleLinear } from './paths'

export function Band({
  rows,
  label,
  rowHeight = 24,
  title,
}: {
  rows: { name: string; lo: number; hi: number; tone?: 'accent' | 'signal' | 'mut' }[]
  label: (v: number) => string
  /** Unused since the marks moved to a fixed geometry space; kept so no caller changes. */
  width?: number
  /** The least height of a row, in pixels; a row whose name wraps grows. */
  rowHeight?: number
  title: string
}) {
  if (!enoughObservations(rows.length) || !varies(rows.map((r) => `${r.lo}:${r.hi}`))) return null

  const { domain, ticks } = niceScale([Math.min(0, ...rows.map((r) => r.lo)), Math.max(0, ...rows.map((r) => r.hi))], 5)
  const x = scaleLinear(domain, [0, PLOT_W])
  const tone = (t?: string) => (t === 'signal' ? 'var(--signal)' : t === 'mut' ? 'var(--muted-foreground)' : 'var(--primary)')

  return (
    <ChartRoot kind="band">
      <div className="grid grid-cols-[fit-content(min(12rem,40%))_minmax(0,1fr)] gap-x-3" role="img" aria-label={title}>
        {/* The grid lines, behind every row. */}
        <div aria-hidden className="relative" style={{ gridColumn: 2, gridRow: `1 / span ${rows.length}` }}>
          <svg viewBox={`0 0 ${PLOT_W} 100`} preserveAspectRatio="none" className="absolute inset-0 block size-full overflow-visible">
            {ticks.map((t, i) => (
              <line key={`g${i}`} x1={x(t)} x2={x(t)} y1={0} y2={100} stroke={t === 0 ? 'var(--muted-foreground)' : 'var(--border)'} vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
        </div>
        {rows.map((r, i) => {
          const from = x(Math.min(r.lo, r.hi))
          const to = x(Math.max(r.lo, r.hi))
          return [
            <div key={`n${i}`} aria-hidden className="py-1 text-caption text-foreground [overflow-wrap:anywhere]" style={{ gridColumn: 1, gridRow: i + 1, minHeight: rowHeight }}>
              {r.name}
            </div>,
            <div key={`b${i}`} aria-hidden className="relative" style={{ gridColumn: 2, gridRow: i + 1, minHeight: rowHeight }}>
              <svg viewBox={`0 0 ${PLOT_W} 1`} preserveAspectRatio="none" className="absolute inset-x-0 top-1/2 block h-1.5 w-full -translate-y-1/2">
                <rect x={from} y={0} width={Math.max(4, to - from)} height={1} fill={tone(r.tone)} />
              </svg>
            </div>,
          ]
        })}
        <div style={{ gridColumn: 1, gridRow: rows.length + 1 }} />
        <div style={{ gridColumn: 2, gridRow: rows.length + 1 }}>
          <XTicks ticks={ticks.map((t) => ({ at: (x(t) - x(domain[0])) / PLOT_W, label: label(t) }))} />
        </div>
      </div>
      <ChartTable caption={title} columns={[title]} rows={rows.map((r) => ({ head: r.name, cells: [`${label(r.lo)} – ${label(r.hi)}`] }))} />
    </ChartRoot>
  )
}
