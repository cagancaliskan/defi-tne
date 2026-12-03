/* The chart-type glyphs lucide has no match for (spec §3.3.12): 16 px inline SVGs in
   `currentColor` only, stroked like lucide (2 px, round joins), so they sit beside lucide's own
   icons without a second visual language. Decorative: every use has a word or an accessible name
   beside it. The drawing rail adds trend line, extended line, parallel channel and the two
   Fibonacci tools (C-M2). */
import type { SVGProps } from 'react'

const base: SVGProps<SVGSVGElement> = {
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
}

/** Step line: a value stands until the next publication. */
export function StepLineIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M3 3v18h18" />
      <path d="M7 15h4v-5h4v-3h4" />
    </svg>
  )
}

/** Line with markers: a disc on each published day. */
export function MarkersLineIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M3 3v18h18" />
      <path d="m7 15 4-5 4 3 4-6" />
      <circle cx="7" cy="15" r="1.2" fill="currentColor" />
      <circle cx="11" cy="10" r="1.2" fill="currentColor" />
      <circle cx="15" cy="13" r="1.2" fill="currentColor" />
      <circle cx="19" cy="7" r="1.2" fill="currentColor" />
    </svg>
  )
}

/** Range area: a band between highs and lows with the line of closes through it. */
export function RangeAreaIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M3 3v18h18" />
      <path d="M7 10l4-3 4 2 4-4v7l-4 3-4-2-4 3z" fill="currentColor" fillOpacity={0.2} strokeWidth={1} />
      <path d="m7 13 4-3 4 2 4-3" />
    </svg>
  )
}

/** Trend line: a segment between two published days, its ends marked. */
export function TrendLineIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="m5 19 14-14" />
      <circle cx="5" cy="19" r="2" />
      <circle cx="19" cy="5" r="2" />
    </svg>
  )
}

/** Extended line: a line through two points, drawn edge to edge. */
export function ExtendedLineIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="m2 22 20-20" />
      <circle cx="8" cy="16" r="2" />
      <circle cx="16" cy="8" r="2" />
    </svg>
  )
}

/** Parallel channel: two parallel lines. */
export function ChannelIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="m3 15 12-12" />
      <path d="m9 21 12-12" />
    </svg>
  )
}

/** Fibonacci retracement: stacked levels between two points. */
export function FibIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M3 4h18" />
      <path d="M3 9h18" />
      <path d="M3 13h18" />
      <path d="M3 20h18" />
      <path d="m5 20 14-16" strokeDasharray="2 3" />
    </svg>
  )
}

/** Fibonacci extension: levels projected past a third point. */
export function FibExtIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="m3 20 5-8 4 4" strokeDasharray="2 3" />
      <path d="M12 4h9" />
      <path d="M12 9h9" />
      <path d="M12 16h9" />
    </svg>
  )
}
