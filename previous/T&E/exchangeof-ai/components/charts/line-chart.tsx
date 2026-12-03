/* <LineChart> — a line (or lines) with an optional band, on a time or ordinal x. Server
   component; no animation. Colours by token; amber ONLY for a series the caller marks
   `signal` (transacted, ADR-07).

   Props
     series   { name, points: {x, y|null}[], tone?, dashed? }[]
     band     { lo, hi } optional envelope
     xLabel   (x: number) => string   — the caller formats (e.g. dateOnly(fromDayIndex(x)))
     yLabel   (y: number) => string   — the caller formats with fmt-v0 num()/money()
     height   the chart's height in real pixels (the plot is this less the tick row)
     width    kept for callers; the marks are drawn in a fixed geometry space now
     title    the accessible name; hoverLabel names the crosshair layer (omit it for none)

   DRAWN IN REAL PIXELS (Wave 1 quiet pass, 24 Sep 2026; AM-W1-2). The marks are SVG in a
   fixed geometry space stretched to the box (`preserveAspectRatio="none"`, strokes
   `non-scaling-stroke`, so a line is 1.5 px at every width); every word is HTML at 12 px
   (components/charts/axis.tsx). There is no marker on every point any more — one 4 px dot on
   each series' last observation, and the crosshair for the rest. The data is also a visually
   hidden table, so a reader who cannot see the plot still reads every value.

   IT EARNS ITS PLACE OR IT IS NOT DRAWN (lib/ui/observations.ts). Fewer than six distinct x
   with an observed y, or observed values that never vary, and this returns null; the caller
   drops the titled region round it. `dashed` (1 px dash 4 3 at the series' width) marks a
   reference series — a target, a "needed by" line — instead of a red line (X4: red never
   marks a reference; captions never name a colour). */
import { enoughObservations, varies } from '@/lib/ui/observations'
import { ChartRoot, ChartTable, niceScale, pickEven, PLOT_W, XTicks, YTicks } from './axis'
import { Crosshair, type Readout } from './crosshair'
import { bandPath, linePath, scaleLinear, type Point } from './paths'

const TONE: Record<string, string> = {
  accent: 'var(--primary)',
  signal: 'var(--signal)',
  mut: 'var(--muted-foreground)',
  ok: 'var(--foreground)',
  critical: 'var(--destructive)',
}

export type Series = { name: string; points: (Point | { x: number; y: null })[]; tone?: keyof typeof TONE; dashed?: boolean }

export function LineChart({
  series,
  band,
  xLabel,
  yLabel,
  height = 220,
  title,
  hoverLabel,
}: {
  series: Series[]
  band?: { lo: Point[]; hi: Point[] }
  xLabel: (x: number) => string
  yLabel: (y: number) => string
  /** Unused since the marks moved to a fixed geometry space; kept so no caller changes. */
  width?: number
  height?: number
  title: string
  /** The accessible name of the hover layer. Omit it and the chart stays purely static. */
  hoverLabel?: string
}) {
  const observed = series.flatMap((s) => s.points.filter((p): p is Point => p.y !== null))
  const observedX = [...new Set(observed.map((p) => p.x))].sort((a, b) => a - b)
  if (!enoughObservations(observedX.length) || !varies(observed.map((p) => p.y))) return null

  const plotH = Math.max(96, height - 28)
  const xs = series.flatMap((s) => s.points.map((p) => p.x)).concat(band ? band.lo.concat(band.hi).map((p) => p.x) : [])
  const ys = observed.map((p) => p.y).concat(band ? band.lo.concat(band.hi).map((p) => p.y) : [])
  const xd: [number, number] = [Math.min(...xs), Math.max(...xs)]
  const { domain: yd, ticks: yt } = niceScale([Math.min(0, ...ys), Math.max(...ys)], 5)
  const x = scaleLinear(xd, [0, PLOT_W])
  const y = scaleLinear(yd, [plotH, 0])
  const span = xd[1] - xd[0] || 1

  const readouts: Readout[] = hoverLabel
    ? observedX.map((xv) => ({
        px: x(xv),
        label: xLabel(xv),
        // Every observation at this x — a series may hold two on one day (/index/reference).
        values: series.flatMap((sr) =>
          sr.points.filter((q): q is Point => q.x === xv && q.y !== null).map((pt) => ({ name: sr.name, value: yLabel(pt.y), tone: TONE[sr.tone ?? 'accent']!, dashed: sr.dashed })),
        ),
      }))
    : []

  const allX = [...new Set(series.flatMap((s) => s.points.map((p) => p.x)))].sort((a, b) => a - b)

  return (
    <ChartRoot kind="line">
      <div className="grid grid-cols-[auto_minmax(0,1fr)]" style={{ gridTemplateRows: `${plotH}px auto` }}>
        <YTicks labels={yt.map(yLabel)} />
        <div className="relative">
          <svg viewBox={`0 0 ${PLOT_W} ${plotH}`} preserveAspectRatio="none" role="img" aria-label={title} className="absolute inset-0 block size-full overflow-visible">
            {yt.map((t, i) => (
              <line key={`g${i}`} x1={0} x2={PLOT_W} y1={y(t)} y2={y(t)} stroke="var(--border)" vectorEffect="non-scaling-stroke" />
            ))}
            {band && <path d={bandPath(band.lo, band.hi, x, y)} fill="var(--muted-foreground)" fillOpacity={0.12} stroke="none" />}
            {series.map((s, si) => (
              <path
                key={`s${si}`}
                d={linePath(s.points, x, y)}
                fill="none"
                stroke={TONE[s.tone ?? 'accent']}
                strokeWidth={1.5}
                strokeDasharray={s.dashed ? '4 3' : undefined}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {yd[0] < 0 && yd[1] > 0 ? <line x1={0} x2={PLOT_W} y1={y(0)} y2={y(0)} stroke="var(--muted-foreground)" vectorEffect="non-scaling-stroke" /> : null}
          </svg>
          {/* The last observation of each series, in pixels (an SVG circle would be stretched
              into an ellipse by `preserveAspectRatio="none"`). Keyed by position: two series
              may share a name (tests/unit/components/charts/line-chart-keys.test.ts). */}
          {series.map((s, si) => {
            const last = [...s.points].reverse().find((p): p is Point => p.y !== null)
            if (!last) return null
            return (
              <span
                key={`m${si}`}
                aria-hidden
                data-last-point
                className="pointer-events-none absolute size-1 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{ left: `${(x(last.x) / PLOT_W) * 100}%`, top: `${(y(last.y) / plotH) * 100}%`, backgroundColor: TONE[s.tone ?? 'accent'] }}
              />
            )
          })}
          {hoverLabel ? <Crosshair width={PLOT_W} height={plotH} pad={{ l: 0, r: 0, t: 0, b: 0 }} readouts={readouts} label={hoverLabel} /> : null}
        </div>
        <div />
        <XTicks ticks={pickEven(observedX, 5).map((v) => ({ at: (v - xd[0]) / span, label: xLabel(v) }))} />
      </div>
      <ChartTable
        caption={title}
        columns={series.map((s) => s.name)}
        rows={allX.map((xv) => ({
          head: xLabel(xv),
          cells: series.map((s) => {
            const ys = s.points.filter((q): q is Point => q.x === xv && q.y !== null).map((q) => yLabel(q.y))
            return ys.length ? ys.join(' · ') : null
          }),
        }))}
      />
    </ChartRoot>
  )
}
