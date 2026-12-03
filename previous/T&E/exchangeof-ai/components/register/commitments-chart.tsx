'use client'
/* <CommitmentsChart> — "Ending in the next twelve months" on Commitments (W3-L1, 26 Sep 2026;
   w3-register.md §4.1; DESIGN-DIRECTION X4 "Simple"; CHARTS-SPEC rule 8: Commitments is one of the
   four places a chart is drawn).

   The house <StackedBars> (W1-fixed: SVG marks in a geometry space, every word HTML at 12 px, the
   series' data in a visually hidden table) — twelve monthly bars from this month, each the US-dollar
   reference of what ends in it: Used so far at the bottom in the page's ink, Not used yet above it
   in muted grey. Colour never carries the meaning alone: the readout names both.

   NO LEGEND. One 13 px readout line ABOVE the plot names the month under the pointer — "Oct 2026 ·
   Ends $220,000 · Used so far $96,000 · Not used yet $124,000" — and rests on the first month with
   anything ending. Every string in it arrives FORMATTED BY THE SERVER through fmt-v0 (the Crosshair
   contract, components/charts/crosshair.tsx): this island does no money arithmetic and formats only
   the y ticks StackedBars asks for, through the same fmt-v0 `money`.

   A SLIDER, NOT A GROUP (the Simple chart's scrub, components/charts/simple/scrub.tsx): the stepping
   element is `role="slider"` with `aria-valuetext` set to the readout, laid OVER the chart so the
   chart's hidden data table stays readable (a slider's children are presentational).
     ← → (and ↓ ↑)   one month          Home / End   the first / the last month
     Esc, or leaving the resting month
   A pointer move changes what is DRAWN — the readout and a 1 px hairline on the month — and never
   `aria-valuenow`, so a screen reader is not flooded by a mouse crossing the plot. The hairline is an
   SVG mark, not a thin box (tests/perimeter/no-underlines.test.ts R3). No timer, no storage, no
   motion.

   21st.dev (26 Sep 2026, "bar chart hover readout month value keyboard slider crosshair"): #30919
   Hover Trace Bar Chart (a spring-animated reference line over Recharts), #30648 (Motion, grows the
   hovered bar), #30820 (Recharts legend and tooltip — the legend this readout replaces) and #30538
   Balance Chart (arrow-key scrub, an area chart; pattern only). None installed: each brings a second
   chart engine, motion or a tooltip-as-legend onto a page whose chart is the house StackedBars
   (A3 §6.4). */
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

import { StackedBars } from '@/components/charts/stacked-bars'
import { dec } from '@/domain/decimal'
import { money } from '@/lib/fmt/fmt-v0'

export type EndingBar = {
  /** "Oct 2026" — the tick and the hidden table's row head. */
  label: string
  /** The whole readout line for this month, formatted on the server. */
  readout: string
  /** Geometry only (the bar's height), never printed: US-dollar reference, used and not yet used. */
  used: number
  rest: number
}

type Geo = { left: number; top: number; width: number; height: number }

export function CommitmentsChart({
  title,
  bars,
  resting,
  basis,
  seriesNames,
}: {
  /** The region's h2 and the chart's accessible name. */
  title: string
  bars: EndingBar[]
  /** The month the readout rests on: the first with anything ending. */
  resting: number
  /** "In US-dollar reference." */
  basis: string
  /** [Used so far, Not used yet] — the hidden table's column heads and the bars' <title>s. */
  seriesNames: [string, string]
}) {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const last = Math.max(0, bars.length - 1)
  const rest = Math.min(Math.max(0, resting), last)
  const [value, setValue] = useState(rest)
  const [hover, setHover] = useState<number | null>(null)
  const [geo, setGeo] = useState<Geo | null>(null)
  const [focused, setFocused] = useState(false)
  const shown = hover ?? value

  /** The plot's box inside the chart's own box — the one SVG StackedBars draws. */
  const measure = (): Geo | null => {
    const host = box.current
    const plot = host?.querySelector<SVGSVGElement>('svg[role="img"]')
    if (!host || !plot) return null
    const h = host.getBoundingClientRect()
    const p = plot.getBoundingClientRect()
    return { left: p.left - h.left, top: p.top - h.top, width: p.width, height: p.height }
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = measure()
    if (!g || g.width <= 0 || bars.length === 0) return
    const x = e.clientX - (box.current?.getBoundingClientRect().left ?? 0) - g.left
    const i = Math.floor((x / g.width) * bars.length)
    setGeo(g)
    setHover(i < 0 || i > last ? null : i)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const next =
      e.key === 'ArrowRight' || e.key === 'ArrowUp'
        ? Math.min(value + 1, last)
        : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
          ? Math.max(value - 1, 0)
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? last
              : e.key === 'Escape'
                ? rest
                : null
    if (next === null) return
    e.preventDefault()
    setGeo(measure())
    setHover(null)
    setValue(next)
  }

  const current = bars[shown] ?? bars[rest]
  const active = geo !== null && (hover !== null || focused)
  const at = geo && bars.length > 0 ? geo.left + ((shown + 0.5) / bars.length) * geo.width : 0

  return (
    <section aria-labelledby={`${id}-title`} data-commitments-chart="" className="mb-4">
      {/* The title, and on its line the one caveat every bar shares: the basis the amounts are
          summed in (12 px muted). Said once, beside what it qualifies, not as a line under the plot.
          The basis and the readout are the chart's own words, not page prose: <div>s inside the
          chart's section, not <p>s (Round 4 · P11 — the prose budget counts paragraphs). */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id={`${id}-title`} className="m-0">
          {title}
        </h2>
        <div className="m-0 text-caption text-muted-foreground" data-chart-basis="">
          {basis}
        </div>
      </div>
      {/* The readout: foreground, 13 px, tabular — the words a legend would have held. */}
      <div className="mt-1 mb-0 text-footnote tabular-nums" data-chart-readout="">
        {current?.readout}
      </div>
      <div ref={box} className="relative">
        <StackedBars
          rows={bars.map((b, x) => ({ x, values: [b.used, b.rest] }))}
          seriesNames={seriesNames}
          xLabel={(x) => bars[Math.round(x)]?.label ?? ''}
          yLabel={(y) => money(dec(y), 'USD', 0)}
          title={title}
          height={188}
        />
        {active ? (
          <svg aria-hidden className="pointer-events-none absolute" style={{ left: geo.left, top: geo.top, width: geo.width, height: geo.height }} viewBox={`0 0 ${geo.width} ${geo.height}`}>
            <line x1={at - geo.left} x2={at - geo.left} y1={0} y2={geo.height} stroke="var(--foreground)" strokeOpacity={0.4} vectorEffect="non-scaling-stroke" />
          </svg>
        ) : null}
        <div
          role="slider"
          tabIndex={0}
          aria-label={title}
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={value}
          aria-valuetext={bars[value]?.readout ?? ''}
          aria-orientation="horizontal"
          data-chart-scrub=""
          className="absolute inset-0 touch-pan-y rounded-md"
          onPointerMove={onPointerMove}
          onPointerLeave={() => setHover(null)}
          onKeyDown={onKeyDown}
          onFocus={() => {
            setFocused(true)
            setGeo(measure())
          }}
          onBlur={() => {
            setFocused(false)
            setValue(rest)
          }}
        />
      </div>
    </section>
  )
}
