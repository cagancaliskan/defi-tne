/* <PriceLine> — the Simple chart's picture, drawn on the server (charts spec §3.2.2).

   ONE RENDER, REAL PIXELS. The marks are SVG in a fixed 1000 × 1000 space stretched to the plot
   box (`preserveAspectRatio="none"`, `vector-effect: non-scaling-stroke`, so a line is 2px at every
   width), and every word is HTML at 12px — the house chart rule since the Wave 1 quiet pass
   (components/charts/axis.tsx, AM-W1-2). So one render serves 1440 and 390 alike: the box is
   220px tall on a phone and 260px from md up, the price labels keep 12px, and a phone keeps the
   top and bottom price labels (never a move without its scale) and three date ticks.

     x          calendar time across the range's window (paths.ts `dayIndex`)
     y          the values' own span, padded 8% (paths.ts `domainOf`) — never forced to zero
     index      a 2px `var(--signal)` line — amber means transacted (rule 7)
     assessment a 2px `var(--muted-foreground)` line, dashed 4 3 — the dash is the second cue
     band       the p10–p90 envelope, `var(--muted)` at 60%, no edge (Index page only)
     spans      a suspension or de-listing: a `var(--muted)` fill with its word, under the line
     a method   change: its sentence under the axis, at the break — never a full-height line
     grid       `var(--border)`, horizontal only, on the price labels
     marks      a ring on the latest day; a dot on each day when there are 31 or fewer, and on a
                day that is a segment by itself (marks.tsx)

   The SVG is `role="img"` named by the model's summary; the words are `aria-hidden` (the table in
   the fold is the data). `overlay` is the slot the scrub island fills. */
import type { ReactNode } from 'react'
import { Stamp } from '@/components/figure/stamp'
import { XTicks } from '../axis'
import { Mark } from './marks'
import { GEO, type SimpleModel } from './model'
import { Phrase } from './phrase'
import type { SimpleWords } from './words'

const TEXT = 'text-caption text-muted-foreground tabular-nums'

export function PriceLine({ m, words, overlay }: { m: SimpleModel; words: Pick<SimpleWords, 'suspended' | 'delisted' | 'methodChanged'>; overlay?: ReactNode }) {
  return (
    <div data-price-line className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 pt-2">
      <div data-plot className="relative h-[220px] md:h-[260px]">
        {/* Spans first: HTML under the SVG, so the line is drawn over the tint. */}
        {m.spans.map((s, i) => (
          <div key={`s${i}`} data-chart-span={s.kind} className="absolute inset-y-0 bg-muted" style={{ left: `${s.from * 100}%`, width: `${Math.max(0, s.to - s.from) * 100}%` }}>
            <span className={`absolute top-1 whitespace-nowrap ${TEXT} ${s.from < 0.5 ? 'left-1' : 'right-1'}`}>
              <Phrase template={s.kind === 'suspended' ? words.suspended : words.delisted} nodes={{ date: <Stamp iso={s.date} mode="dateOnly" /> }} />
            </span>
          </div>
        ))}
        <svg viewBox={`0 0 ${GEO} ${GEO}`} preserveAspectRatio="none" role="img" aria-label={m.title} className="absolute inset-0 block size-full overflow-visible">
          {m.y.ticks.map((t, i) => (
            <line key={`g${i}`} x1={0} x2={GEO} y1={t.at * GEO} y2={t.at * GEO} stroke="var(--border)" vectorEffect="non-scaling-stroke" />
          ))}
          {m.band.map((d, i) => (
            <path key={`b${i}`} data-band-path d={d} fill="var(--muted)" fillOpacity={0.6} stroke="none" />
          ))}
          {m.lines.map((l, i) => (
            <path
              key={`l${i}`}
              data-kind={l.kind}
              d={l.d}
              fill="none"
              stroke={l.kind === 'index' ? 'var(--signal)' : 'var(--muted-foreground)'}
              strokeWidth={2}
              strokeDasharray={l.kind === 'assessment' ? '4 3' : undefined}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {m.markers.map((k, i) => (k.last ? <Mark key={`m${i}`} x={k.x} y={k.y} kind={k.kind} ring data-last-point /> : <Mark key={`m${i}`} x={k.x} y={k.y} kind={k.kind} />))}
        {overlay}
      </div>

      {/* The price labels, right of the plot, each centred on its grid line. The invisible copies
          size the column; the visible ones are placed. A phone keeps the top and the bottom. */}
      <div aria-hidden data-chart-ticks="y" className={`relative text-right ${TEXT}`}>
        {m.y.ticks.map((t, i) => (
          <span key={`w${i}`} className="invisible block h-0 overflow-hidden whitespace-nowrap">
            {t.label}
          </span>
        ))}
        {m.y.ticks.map((t, i) => (
          <span key={`y${i}`} className={`absolute right-0 -translate-y-1/2 whitespace-nowrap ${t.edge ? '' : 'max-md:hidden'}`} style={{ top: `${t.at * 100}%` }}>
            {t.label}
          </span>
        ))}
      </div>

      <div className="min-w-0">
        <XTicks ticks={m.x.wide} className="max-md:hidden" />
        <XTicks ticks={m.x.phone} className="md:hidden" />
        {m.breaks.map((b, i) => (
          <div key={`k${i}`} data-chart-break className="relative mt-1 h-4">
            <span className={`absolute top-0 whitespace-nowrap ${TEXT}`} style={{ left: `${b.at * 100}%`, transform: `translateX(-${b.at * 100}%)` }}>
              <Phrase template={words.methodChanged} nodes={{ date: <Stamp iso={b.t} mode="dateOnly" /> }} />
            </span>
          </div>
        ))}
      </div>
      <div />
    </div>
  )
}
