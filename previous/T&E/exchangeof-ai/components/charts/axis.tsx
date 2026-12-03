/* The chart TEXT layer, in HTML (Wave 1 quiet pass, 24 Sep 2026; DESIGN-DIRECTION AM-W1-2 and
   X4 "Simple").

   Every house chart used to print its words inside the SVG, in a `viewBox` about 640 units
   wide that the page stretched to ~1,100 px: 10.5-unit text drew at ~18 px, row labels were
   clipped on nine pages, and a 12-unit tick would have drawn at ~21 px. Text in an SVG scales
   with the picture; text in HTML is the size it says. So the marks stay SVG — drawn in a
   fixed geometry space with `preserveAspectRatio="none"` and `vector-effect:
   non-scaling-stroke`, so a line is 1.5 px at any width — and every word is HTML at 12 px
   sans, muted, formatted by the caller's lib/fmt labeller (TradingView's own default size,
   lightweight-charts `LayoutOptions.fontSize = 12`).

   The rules this file keeps:
     · at most five x ticks, and they are DROPPED rather than overlapped — the tick row is a
       container, and below 28rem only the ends and the middle stay, below 20rem only the ends
       (so it is the plot's width that decides, not the window's);
     · three to five y ticks on a "nice" 1-2-5 domain, so the first and last tick sit exactly
       on the plot's edges and a flex column can place every label without measuring;
     · the labeller is only ever called on a value the caller gave (a data x, a nice tick);
     · every text container is `tabular-nums` — digits align, and the e2e bare-digit sweep
       reads a tabular face as data (e2e/fixtures/figures.ts);
     · the words are `aria-hidden`: the chart's accessible name is its title, and its data is
       the visually hidden table (<ChartTable>), not a scatter of tick strings.
   Hand-written on purpose, recorded in DESIGN-DIRECTION §7 ("the Simple chart text layer"). */
import type { ReactNode } from 'react'

/** The geometry space every chart draws its marks in. Its width is arbitrary — the SVG is
 *  stretched to the box with `preserveAspectRatio="none"` — so it is one constant. */
export const PLOT_W = 1000

/** A 1-2-5 step "nice" scale: the domain widened to whole steps, and its ticks from edge to
 *  edge, at most `max` of them. A flat or empty domain becomes one step around its value. */
export function niceScale([lo, hi]: [number, number], max = 5): { domain: [number, number]; ticks: number[] } {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { domain: [0, 1], ticks: [0, 1] }
  if (hi < lo) [lo, hi] = [hi, lo]
  if (hi === lo) {
    const pad = Math.abs(hi) > 0 ? Math.abs(hi) : 1
    lo = Math.min(0, lo - pad)
    hi = hi + (hi === 0 ? pad : 0)
    if (hi === lo) hi = lo + 1
  }
  const span = hi - lo
  const mag = Math.pow(10, Math.floor(Math.log10(span / Math.max(1, max - 1))))
  const steps = [1, 2, 5, 10, 20, 50, 100].map((k) => k * mag)
  for (const step of steps) {
    const start = Math.floor(lo / step + 1e-9) * step
    const end = Math.ceil(hi / step - 1e-9) * step
    const n = Math.round((end - start) / step) + 1
    if (n <= max) {
      const ticks: number[] = []
      for (let i = 0; i < n; i++) ticks.push(Number((start + i * step).toPrecision(12))) // lint-fmt-allow: tick arithmetic on axis units, not money
      return { domain: [ticks[0]!, ticks[ticks.length - 1]!], ticks }
    }
  }
  return { domain: [lo, hi], ticks: [lo, hi] }
}

/** At most `max` of `values` (already sorted, distinct), evenly by position, always the first
 *  and the last. The labeller is only ever called on a value that is in the data. */
export function pickEven<T>(values: readonly T[], max = 5): T[] {
  if (values.length <= max) return [...values]
  const out: T[] = []
  for (let i = 0; i < max; i++) out.push(values[Math.round((i * (values.length - 1)) / (max - 1))]!)
  return out
}

const TEXT = 'text-caption text-muted-foreground tabular-nums'

/** Which x ticks a narrow row keeps: the first and the last always; the middle one (of an odd
 *  count) from a 20rem row up; the rest from 28rem up. The row is its OWN container, so it is
 *  the plot's width that decides — a band chart's plot beside a column of names is narrower
 *  than the chart. Dropped, never overlapped. */
function thinning(i: number, n: number): string {
  if (i === 0 || i === n - 1) return ''
  if (n % 2 === 1 && i === (n - 1) / 2) return 'hidden @xs:block'
  return 'hidden @md:block'
}

/** The x tick row under a plot. `at` is 0–1 across the plot. A label is shifted left by `at`
 *  of its own width — flush left at the start, centred in the middle, flush right at the end —
 *  so no label ever hangs past the plot's edges (a page never scrolls sideways). A caller that
 *  passes `className` brings its own thinning rule (the bar chart's every-other label). */
export function XTicks({ ticks, className = '' }: { ticks: { at: number; label: string }[]; className?: string }) {
  return (
    <div aria-hidden data-chart-ticks="x" className={`@container relative mt-1.5 h-4 ${TEXT} ${className}`}>
      {ticks.map((t, i) => {
        const at = Math.min(1, Math.max(0, t.at))
        const thin = className ? '' : thinning(i, ticks.length)
        return (
          <span key={i} className={`absolute top-0 whitespace-nowrap ${thin}`} style={{ left: `${at * 100}%`, transform: `translateX(-${at * 100}%)` }}>
            {t.label}
          </span>
        )
      })}
    </div>
  )
}

/** The y tick column beside a plot: labels top (max) to bottom (min), spread by flex so each
 *  sits on its grid line — the ticks come from `niceScale`, so they are evenly spaced and the
 *  outer two are the plot's edges. `-my-2` centres the outer labels on those edges. */
export function YTicks({ labels }: { labels: string[] }) {
  return (
    <div aria-hidden data-chart-ticks="y" className={`-my-2 flex flex-col justify-between self-stretch pr-2 text-right whitespace-nowrap ${TEXT}`}>
      {[...labels].reverse().map((l, i) => (
        <span key={i}>{l}</span>
      ))}
    </div>
  )
}

/** The data behind a chart, as a visually hidden table (X4 "Access"): what a screen reader
 *  reads instead of the marks. Rows are the x values the caller formatted; cells are the
 *  caller's formatted values, or an em dash.
 *
 *  The WRAPPER is visually hidden, not the table: a <table> sizes itself to its content, so
 *  `sr-only` on the table itself kept a 1px box in name only, and a wide table pushed the page
 *  sideways at 390 px. A div honours the 1px box and clips what is inside it. */
export function ChartTable({ caption, columns, rows }: { caption: string; columns: string[]; rows: { head: string; cells: (string | null)[] }[] }) {
  return (
    <div className="sr-only">
      <table className="tabular-nums">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <td />
            {columns.map((c, i) => (
              <th key={i} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <th scope="row">{r.head}</th>
              {r.cells.map((c, j) => (
                <td key={j}>{c ?? '—'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** The root every chart shares: a container-query host, marked for tests. `pt-2` holds the
 *  top y label, which is centred on the plot's top edge. */
export function ChartRoot({ kind, children, className = '' }: { kind: string; children: ReactNode; className?: string }) {
  return (
    <div data-chart={kind} className={`@container pt-2 ${className}`}>
      {children}
    </div>
  )
}
