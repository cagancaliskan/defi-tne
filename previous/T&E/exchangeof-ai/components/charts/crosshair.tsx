'use client'
/* <Crosshair> — the layer that turns a picture into an instrument.

   Every chart in the product was a static SVG: no hover, no crosshair, no readout, no
   markers. A finance reader's first instinct on a price chart is to point at it, and
   nothing happened. A chart you cannot interrogate is a picture.

   The architecture matters more than the effect. Every string this renders is FORMATTED ON
   THE SERVER by fmt-v0 and arrives as a prop — this component does no arithmetic and no
   formatting, so the number contract (CLAUDE.md rule 1) holds on a surface that is, for the
   first time, client-side. It draws a rule and moves a chip; that is all it is allowed to do.

   Motion is hover and focus only: the chip appears under the pointer and on keyboard focus,
   and there is no transition on its position because a lagging crosshair reads as broken.

   KEYED BY IDENTITY, NEVER BY NAME (Wave 0 residual, verdict-1 #9; X1 did the same in
   line-chart.tsx). The readout lines, their markers and the legend entries were keyed by the
   series NAME, and two series may share one — two statuses that translate alike, two
   providers' lines both called "Prints" — which is React's duplicate-key warning, the dev
   overlay's "1 Issue". Each entry may carry the caller's own stable `id`; without one its
   position is its identity, because a list here is drawn in the caller's order and never
   reordered. tests/unit/components/charts/crosshair-keys.test.ts holds it.

   A SERIES' KEY IS A DOT, NEVER A LINE (Wave 0 round 3, verdict2-1 #11). The readout and the
   legend drew each series' colour as a 2px-high stroke — a line as a marker, which the
   founder banned "in any place of design" (24 Sep 2026, CLAUDE.md rule 6). Both draw
   `<SeriesDot>` now: the same round swatch `<IdentityMark>` draws for a provider
   (components/app/identity.tsx), in the series' own tone, and nothing else carries colour.

   REAL PIXELS (Wave 1 quiet pass, 24 Sep 2026; AM-W1-2). The layer fills the plot box it is
   dropped into (`preserveAspectRatio="none"`, the rule a non-scaling 1 px stroke), and the
   readout and the legend are 12 px Geist Sans — the chart text floor — not 11 px mono. The
   readout is a floating surface, so it takes the popover's own surface and shadow. */
import { useState } from 'react'

/** A line in the readout or an entry in the legend: the series' own identity when the caller
 *  has one, else its position in the list. The two prefixes never collide. Not exported: a
 *  server component importing a plain function from a 'use client' module gets a client
 *  reference it cannot call. */
const entryKey = (entry: { id?: string }, at: number): string => (entry.id !== undefined ? `id:${entry.id}` : `at:${at}`)

/** One series' colour key: a dot, the size of a provider's identity mark. Decorative — the
 *  series' name is printed beside it.
 *
 *  A DASHED SERIES IS A HOLLOW DOT (Wave 1 closing gate). A reference line — "Needed by then",
 *  "Required run rate" — is drawn dashed in the same neutral as the projection beside it
 *  (DESIGN-DIRECTION §2.7 rule 3), so two filled grey dots named two different lines. The key
 *  stays a dot, never a stroke (no line as a marker): an SVG ring, a mark like the chart's own,
 *  not a CSS border on a box. */
function SeriesDot({ tone, dashed }: { tone: string; dashed?: boolean }) {
  if (dashed) {
    return (
      <svg aria-hidden data-series-dot data-dashed viewBox="0 0 8 8" className="inline-block size-2 shrink-0 self-center">
        <circle cx="4" cy="4" r="3.25" fill="none" stroke={tone} strokeWidth="1.5" />
      </svg>
    )
  }
  return <span aria-hidden data-series-dot className="inline-block size-2 shrink-0 self-center rounded-full" style={{ backgroundColor: tone }} />
}

export type Readout = {
  /** The x pixel in the SVG's own coordinate space. */
  px: number
  /** The x axis value, already formatted (a date, a bucket). */
  label: string
  /** One line per series, already formatted. `tone` is a token var. `id` is the series' own
   *  stable identity, when the caller has one; the name is a label and may repeat. */
  values: { id?: string; name: string; value: string; tone: string; dashed?: boolean }[]
}

export function Crosshair({
  width,
  height,
  pad,
  readouts,
  label,
}: {
  width: number
  height: number
  pad: { l: number; r: number; t: number; b: number }
  readouts: Readout[]
  /** The accessible name of the interaction layer. */
  label: string
}) {
  const [i, setI] = useState<number | null>(null)
  if (!readouts.length) return null

  const nearest = (clientX: number, el: SVGSVGElement) => {
    const box = el.getBoundingClientRect()
    if (!box.width) return
    const px = ((clientX - box.left) / box.width) * width
    let best = 0
    for (let k = 1; k < readouts.length; k++) {
      if (Math.abs(readouts[k].px - px) < Math.abs(readouts[best].px - px)) best = k
    }
    setI(best)
  }

  const r = i === null ? null : readouts[i]
  // Flip the chip to the left of the rule once the rule passes the midpoint, so it never
  // runs off the plot.
  const flip = r ? r.px > (pad.l + (width - pad.r)) / 2 : false

  return (
    <>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height="100%"
        preserveAspectRatio="none"
        aria-label={label}
        tabIndex={0}
        role="group"
        className="absolute inset-0 block size-full cursor-crosshair"
        onPointerMove={(e) => nearest(e.clientX, e.currentTarget)}
        onPointerLeave={() => setI(null)}
        onFocus={() => setI(Math.max(0, readouts.length - 1))}
        onBlur={() => setI(null)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
          e.preventDefault()
          setI((p) => {
            const at = p ?? readouts.length - 1
            return Math.min(readouts.length - 1, Math.max(0, at + (e.key === 'ArrowRight' ? 1 : -1)))
          })
        }}
      >
        {r && (
          <>
            <line x1={r.px} x2={r.px} y1={pad.t} y2={height - pad.b} stroke="var(--muted-foreground)" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
            {r.values.map((v, at) => (
              <circle key={entryKey(v, at)} cx={r.px} cy={pad.t} r={0} fill={v.tone} />
            ))}
          </>
        )}
      </svg>

      {r && (
        <div
          role="status"
          className="pointer-events-none absolute top-1 z-10 max-w-[18rem] rounded-md border border-border bg-popover px-2 py-1.5 text-caption text-popover-foreground shadow-md"
          style={{ left: flip ? undefined : `${(r.px / width) * 100}%`, right: flip ? `${100 - (r.px / width) * 100}%` : undefined, marginLeft: flip ? undefined : 8, marginRight: flip ? 8 : undefined }}
        >
          <div className="text-muted-foreground">{r.label}</div>
          {r.values.map((v, at) => (
            <div key={entryKey(v, at)} className="mt-0.5 flex items-baseline gap-2 whitespace-nowrap">
              <SeriesDot tone={v.tone} dashed={v.dashed} />
              <span className="text-muted-foreground">{v.name}</span>
              <span className="ml-auto tabular-nums text-foreground">{v.value}</span>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

/* <ChartLegend> — stacked-bars.tsx has defined a five-series palette since P0 and no page
   has ever drawn a key for it, so a stacked chart was a set of unnamed colours. */
export function ChartLegend({ items }: { items: { id?: string; name: string; tone: string; dashed?: boolean }[] }) {
  return (
    <ul className="m-0 flex flex-wrap items-center gap-x-4 gap-y-1 p-0 text-caption text-muted-foreground">
      {items.map((it, at) => (
        <li key={entryKey(it, at)} className="flex list-none items-center gap-1.5">
          <SeriesDot tone={it.tone} dashed={it.dashed} />
          {it.name}
        </li>
      ))}
    </ul>
  )
}
