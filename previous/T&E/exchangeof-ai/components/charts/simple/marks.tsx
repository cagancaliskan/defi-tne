/* The Simple chart's point marks and legend swatches (charts spec §3.2.2, §3.2.4, §5.2).

   A mark is a small SVG of its own, positioned in HTML over the plot: the plot's SVG is stretched
   to its box (`preserveAspectRatio="none"`), so a circle drawn inside it would be an ellipse at
   every width but one. Each mark is round at every width, and never a CSS border on a box — a
   ring is a stroked circle, a mark like the chart's own line (components/charts/crosshair.tsx
   <SeriesDot>; tests/perimeter/no-coloured-edges.test.ts reads a stroked circle as a mark).

     index day        filled amber dot      (amber = transacted, rule 7)
     assessment day   hollow muted ring     (the hollow is the second cue beside the dash)
     the resting day  a larger ring in its kind's ink, filled with the page ground

   A legend key is the same dot or ring — never a line (the founder, 24 Sep 2026). Pure, no hooks. */
import type { PointKind } from '@/lib/charts/shape'

export const INK: Record<PointKind, string> = { index: 'var(--signal)', assessment: 'var(--muted-foreground)' }

function Circle({ kind, ring }: { kind: PointKind; ring: boolean }) {
  if (ring) return <circle cx="6" cy="6" r="4.25" fill="var(--background)" stroke={INK[kind]} strokeWidth="2" />
  return kind === 'index' ? <circle cx="6" cy="6" r="3.5" fill={INK[kind]} /> : <circle cx="6" cy="6" r="3" fill="var(--background)" stroke={INK[kind]} strokeWidth="1.5" />
}

/** A mark at a 0–1 position over the plot box. */
export function Mark({ x, y, kind, ring = false, ...data }: { x: number; y: number; kind: PointKind; ring?: boolean } & { [attr: `data-${string}`]: string | boolean | undefined }) {
  const size = ring ? 12 : 9
  return (
    <svg
      aria-hidden
      viewBox="0 0 12 12"
      width={size}
      height={size}
      data-mark={kind}
      {...data}
      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 overflow-visible"
      style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
    >
      <Circle kind={kind} ring={ring} />
    </svg>
  )
}

/** A legend key: the kind's own mark, inline. Decorative — the word beside it names the kind. */
export function Swatch({ kind }: { kind: PointKind }) {
  return (
    <svg aria-hidden viewBox="0 0 12 12" width={10} height={10} data-swatch={kind} className="inline-block shrink-0 self-center">
      <Circle kind={kind} ring={false} />
    </svg>
  )
}
