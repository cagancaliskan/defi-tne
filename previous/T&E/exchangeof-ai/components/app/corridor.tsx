/* <Corridor> — the signed number line: floor, ceiling, the fee band between them, and the
   GAP when the corridor is empty (ceiling below floor). Never a "recommended" tick: the
   desk shows both sides the corridor and nothing else (20 §5; ADR-18). Negatives are
   U+2212. Pure SVG, server.

   Props
     floor, ceiling   decimal strings (signed)
     feeLow, feeHigh  decimal strings — the fee band inside the corridor (optional)
     unit, decimals   fmt-v0 column spec (e.g. '$/PTU-mo', 2)
     usdRef           { floor, ceiling } decimal strings shown beside a TRY corridor
     status           'open' | 'empty'
     labels           { floor, ceiling, fee, empty, settlement, usdRef }

   IN REAL PIXELS (Wave 1 quiet pass, 24 Sep 2026; AM-W1-2). The line is SVG stretched to the
   box with non-scaling strokes; its two words — floor and ceiling — are HTML at 12 px, in
   sentence case, over their marks. The tick numbers under the line are gone: the four values
   are the list below it, each a <Rate>. They are LEVELS, so none carries a "+" (Wave 1 closing
   gate; DESIGN-DIRECTION §6): a negative still prints its U+2212.

   UNBOXED (Round 4 · Part 1, lane Y): the `.pnl` box it sat in is retired (§1.3) — the line and
   its four facts sit on the page's x like every other record, and the facts take the footnote
   role for label and value. */
import { Rate } from '@/components/figure/rate'
import { Money } from '@/components/figure/money'
import { PLOT_W } from '@/components/charts/axis'
import { scaleLinear } from '@/components/charts/paths'
import { withUnit, type Unit } from '@/lib/fmt/fmt-v0'
import { Decimal } from '@/domain/decimal'

export function Corridor({
  floor,
  ceiling,
  feeLow,
  feeHigh,
  unit,
  decimals,
  usdRef,
  status,
  labels,
}: {
  floor: string
  ceiling: string
  feeLow?: string
  feeHigh?: string
  unit: Unit
  decimals: number
  usdRef?: { floor: string; ceiling: string }
  status: 'open' | 'empty'
  labels: { floor: string; ceiling: string; fee: string; empty: string; settlement: string; usdRef: string }
  /** Unused since the marks moved to a fixed geometry space; kept so no caller changes. */
  width?: number
}) {
  const f = new Decimal(floor)
  const c = new Decimal(ceiling)
  const lo = Decimal.min(f, c, feeLow ?? f, 0).toNumber() // lint-fmt-allow: SVG scale domain, not a displayed figure
  const hi = Decimal.max(f, c, feeHigh ?? c, 0).toNumber() // lint-fmt-allow: SVG scale domain, not a displayed figure
  const span = hi - lo || 1
  const x = scaleLinear([lo - span * 0.08, hi + span * 0.08], [0, PLOT_W])
  const fx = x(f.toNumber()) // lint-fmt-allow: SVG coordinate
  const cx = x(c.toNumber()) // lint-fmt-allow: SVG coordinate
  const pct = (v: number) => (v / PLOT_W) * 100
  /* Two words over the line and nothing else (AM-W1-2: the corridor shows its floor and its
     ceiling; the numbers are in the list under it). Each is shifted by its own position, so a
     label at either end never hangs past the edge. */
  const caption = (v: number, text: string) => (
    <span className="absolute top-0 whitespace-nowrap" style={{ left: `${pct(v)}%`, transform: `translateX(-${pct(v)}%)` }}>
      {text}
    </span>
  )

  return (
    <div>
      <div aria-hidden className="relative h-4 text-caption text-muted-foreground">
        {caption(fx, labels.floor)}
        {caption(cx, labels.ceiling)}
      </div>
      {/* The picture keeps its role and its name on the <svg> (e2e reads `svg[role="img"]`). */}
      <svg
        role="img"
        aria-label={`${labels.floor} ${withUnit(floor, unit, decimals, false)} · ${labels.ceiling} ${withUnit(ceiling, unit, decimals, false)}`}
        viewBox={`0 0 ${PLOT_W} 24`}
        preserveAspectRatio="none"
        className="mt-1 block h-6 w-full overflow-visible"
      >
        <line x1={0} x2={PLOT_W} y1={12} y2={12} stroke="var(--border)" vectorEffect="non-scaling-stroke" />
        {status === 'open' ? (
          <>
            <line x1={fx} x2={cx} y1={12} y2={12} stroke="var(--primary)" strokeWidth={8} vectorEffect="non-scaling-stroke" />
            {feeLow && feeHigh && <line x1={x(new Decimal(feeLow).toNumber())} x2={x(new Decimal(feeHigh).toNumber())} y1={12} y2={12} stroke="var(--muted-foreground)" strokeWidth={4} vectorEffect="non-scaling-stroke" />}
          </>
        ) : (
          <line x1={Math.min(fx, cx)} x2={Math.max(fx, cx)} y1={12} y2={12} stroke="var(--destructive)" strokeWidth={2} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        )}
        <line x1={fx} x2={fx} y1={0} y2={20} stroke="var(--primary)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        <line x1={cx} x2={cx} y1={0} y2={20} stroke="var(--primary)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
      <dl className="m-0 mt-3 grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-4">
        <div>
          <dt className="text-footnote text-muted-foreground">{labels.floor}</dt>
          <dd className="m-0 text-footnote">
            <Rate v={floor} unit={unit} decimals={decimals} />
            {usdRef && <span className="ml-2 text-muted-foreground"><Money v={usdRef.floor} currency="USD" decimals={decimals} /></span>}
          </dd>
        </div>
        <div>
          <dt className="text-footnote text-muted-foreground">{labels.ceiling}</dt>
          <dd className="m-0 text-footnote">
            <Rate v={ceiling} unit={unit} decimals={decimals} />
            {usdRef && <span className="ml-2 text-muted-foreground"><Money v={usdRef.ceiling} currency="USD" decimals={decimals} /></span>}
          </dd>
        </div>
        {feeLow && feeHigh && (
          <div>
            <dt className="text-footnote text-muted-foreground">{labels.fee}</dt>
            <dd className="m-0 text-footnote">
              <Rate v={feeLow} unit={unit} decimals={decimals} /> – <Rate v={feeHigh} unit={unit} decimals={decimals} />
            </dd>
          </div>
        )}
        <div>
          <dt className="text-footnote text-muted-foreground">{labels.settlement}</dt>
          <dd className="m-0 text-footnote">
            {/* An ISO currency code is its own word (rule 10), in the page's type. */}
            {unit.startsWith('TRY') ? 'TRY' : 'USD'}
            {status === 'empty' && <span className="ml-2 text-destructive">{labels.empty}</span>}
          </dd>
        </div>
      </dl>
    </div>
  )
}
