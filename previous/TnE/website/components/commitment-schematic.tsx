/* THE SHAPE OF A COMMITMENT.

   §03's facts 02 and 03 describe a picture and then decline to draw it: reserved capacity
   bills whether it is called or not, and where a reservation column exists unused hours get
   a line item of their own — but Provisioned Throughput has none, so the called hours and
   the idle hours arrive in the export as one number. That is three sentences about a shape.

   Drawn, it takes one glance: a term you bought, a term you actually used, and an invoice
   that cannot tell you which is which. The gap between the second bar and the third IS the
   product. Nothing else on this site says it as fast.

   IT CARRIES NO MEASUREMENT AND SAYS SO. The called/idle pattern is illustrative — it is a
   diagram of a structure, the way a circuit diagram is, not a reading off an instrument.
   CLAUDE.md rule 2 forbids inventing a figure; a schematic with no axis, no scale and no
   numeral invents nothing, and the caption states plainly which of the two this is. If a
   reader could mistake it for data, it would have to go.

   GEOMETRY IN ATTRIBUTES, LABELS IN HTML. Two constraints meet here. §12's strict style-src
   blocks inline style attributes outright — the build fails on any `style=` — so the widths
   have to be SVG geometry rather than CSS percentages. And text inside a viewBox scales with
   it, which at 320px would render the labels at around four pixels; so every word is real
   HTML beside the bar, at a real font size, selectable and translatable. */

/* Fractions of the term where capacity is actually called. Bursty, because that is how
   training and batch inference actually land — and because a smooth 50% would look like an
   average, which would be a claim. */
const CALLED: [number, number][] = [
  [0.0, 0.11],
  [0.16, 0.27],
  [0.33, 0.38],
  [0.46, 0.6],
  [0.66, 0.71],
  [0.8, 0.86],
]

const W = 1000
const H = 40
const x = (f: number) => f * W

function Bar({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className="cs-row">
      <div className="cs-k">{label}</div>
      <svg
        className="cs-bar"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="presentation"
        focusable="false"
      >
        {children}
      </svg>
    </div>
  )
}

export function CommitmentSchematic() {
  return (
    <figure className="cs" role="group" aria-labelledby="cs-desc">
      <Bar label="What you bought">
        <rect className="cs-bought" x="0" y="1" width={W} height={H - 2} />
        {/* Periods within the term. Hairlines, non-scaling, so the block reads as divisible
            time rather than as a solid object. */}
        {Array.from({ length: 11 }, (_, i) => (
          <line
            key={i}
            className="cs-tick"
            x1={x((i + 1) / 12)}
            x2={x((i + 1) / 12)}
            y1="1"
            y2={H - 1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </Bar>

      <Bar label="What you called">
        <rect className="cs-idle" x="0" y="1" width={W} height={H - 2} />
        {CALLED.map(([a, b]) => (
          <rect key={a} className="cs-called" x={x(a)} y="1" width={x(b) - x(a)} height={H - 2} />
        ))}
      </Bar>

      <Bar label="What the invoice shows">
        <rect className="cs-invoice" x="0" y="1" width={W} height={H - 2} />
      </Bar>

      <p className="cs-punch" id="cs-desc">
        One line item, for the whole term, at the rate you agreed. The hours you called and
        the hours you did not arrive as the same number — so the second bar is the one nobody
        can produce, and it is the bar a board asks about.
      </p>

      <figcaption className="cs-cap">
        {/* The disclosure that makes this legitimate on a site whose thesis is provenance.
            An undated, unsourced diagram that LOOKED like data would be the exact failure
            this whole build exists to avoid. */}
        Schematic — a diagram of a structure, not a reading. It carries no scale, no dates and
        no observed quantity. The measured version of the middle bar is the thing we are
        building. <a href="/method#measured">what would make it a measurement&nbsp;↗</a>
      </figcaption>
    </figure>
  )
}
