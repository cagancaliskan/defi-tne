/* <CorridorPreview> — the corridor as 20 §5 requires it to be shown: in the settlement
   currency with the USD reference beside a TRY figure (20 §7), the ceiling and the floor
   with the fee inside the floor, the effective all-in price to the buyer and the net
   recovery to the seller at both ends, and the reference basis WITH its date — a `derived`
   basis says the corridor widens ("never a blended number without its mix"). Never a
   recommended tick (ADR-18; 20 §4 Mode 1 discipline).

   <CorridorEmpty> — the REF for an empty corridor: `floor − ceiling` per unit and the three
   things that could move it (a launch waiver, a buyer with a higher list-rate equivalent,
   a lower exit cost negotiated with the provider). No override button exists (ADR-18).

   Server components. Every number is a <Figure> (sourceKind `derived`, accent — a corridor
   is not a transaction, ADR-07).

   Wave C: the six label-over-<Figure> pairs were six copies of the grey-label string the
   design system replaced with <StatTile>; they are a <StatStrip> now, and the reference
   basis got the header bar that makes it a named module rather than a box.

   THE QUIET PASS (Wave 1, 24 Sep 2026). The tiles are fact rows (<KeyValueList>): nine boxes
   of one number each were a wall. How the range was built — the basis, its date, the fee
   schedule's code and provenance tag, the FX date, the source — is one closed fold, because
   it is the answer to a question a reader asks second; the two caveats that change how the
   range READS (a derived reference, an unrecorded exit cost) stay outside it. USD/TRY is plain
   text. The empty corridor's three figures are fact rows under the refusal sentence, and the
   gap's label is ink, not red: red belongs to the refusal above it. Wave 2 folds the preview
   into Sell screen 1. */
import { Corridor } from '@/components/app/corridor'
import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { Refusal } from '@/components/app/refusal'
import { Figure } from '@/components/figure/figure'
import type { FigureLabels } from '@/components/figure/labels'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { dec } from '@/domain/decimal'
import { corridorFor, corridorMovers, type CorridorBasis } from '@/lib/actions/market-seller/rules'
import { marketRefusalRule } from '@/lib/actions/market-seller/refusals'
import { obs, priceDecimals, priceUnit } from '@/lib/queries/market-seller/observations'
import { fixed } from '@/lib/queries/market-seller/fixed'

export type CorridorLabels = {
  corridor: { floor: string; ceiling: string; fee: string; empty: string; settlement: string; usdRef: string }
  ceiling: string
  floor: string
  sellerFee: string
  buyerFee: string
  providerBilling: string
  netAtCeiling: string
  netAtFloor: string
  allInAtCeiling: string
  allInAtFloor: string
  listRate: string
  perUnit: string
  basisTitle: string
  /** The fold's summary for the basis ("How this was calculated"); `basisTitle` when absent. */
  basisFold?: string
  basisKind: string
  basisRate: string
  basisDate: string
  basisSource: string
  derivedWidens: string
  fx: string
  exitCostUnknown: string
  useValue: string
  feeSchedule: string
  emptyMessage: string
  gap: string
  moversTitle: string
  moverWaiver: string
  moverWaiverOpens: string
  moverWaiverStillEmpty: string
  moverList: string
  moverExit: string
  moverExitNotApplicable: string
  refusal: { label: string; rule: string; audited: string }
}

function usdRefOf(v: string, currency: string, basis: CorridorBasis): string | undefined {
  if (currency !== 'TRY' || !basis.fx) return undefined
  return fixed(dec(v).div(dec(basis.fx.rate)), 6)
}

export function CorridorPreview({
  methodHref,
  basis,
  settlementCurrency,
  unit,
  computedAt,
  labels,
  figureLabels,
  where,
}: {
  /** Locale-prefixed `/method`; <Figure> requires it so no page can fall back to English. */
  methodHref: string
  basis: CorridorBasis
  settlementCurrency: 'USD' | 'TRY'
  unit: string
  computedAt: string
  labels: CorridorLabels
  figureLabels?: Partial<FigureLabels>
  where: string
}) {
  const r = corridorFor(basis.facts)
  const pu = priceUnit(unit, settlementCurrency)
  const d = priceDecimals(unit)
  const fig = (v: string, method: `#${string}` = '#corridor') =>
    obs(v, { unit: pu, decimals: d, observedAt: computedAt, sourceKind: 'derived', method, usdRef: usdRefOf(v, settlementCurrency, basis), methodologyVersion: 'spread-v0.1' })
  const perUnit = pu.includes('/') ? '' : ` · ${labels.perUnit} ${unit}`
  const rows: [string, string, `#${string}`?][] = [
    [labels.ceiling, fixed(r.ceiling, 10)],
    [labels.floor, fixed(r.floor, 10)],
    [labels.sellerFee, fixed(r.sellerFeePerUnit, 10), '#fees'],
    [labels.buyerFee, fixed(r.buyerFeePerUnit, 10), '#fees'],
    [labels.providerBilling, fixed(r.providerBillingPerUnit, 10)],
    [labels.netAtCeiling, fixed(r.netRecoveryAtCeiling, 10)],
    [labels.netAtFloor, fixed(r.netRecoveryAtFloor, 10)],
    [labels.allInAtCeiling, fixed(r.allInAtCeiling, 10)],
    [labels.allInAtFloor, fixed(r.allInAtFloor, 10)],
  ]

  return (
    <div data-testid="corridor-preview" data-status={r.status}>
      <Corridor
        floor={fixed(r.floor, 10)}
        ceiling={fixed(r.ceiling, 10)}
        feeLow={r.status === 'open' ? fixed(r.bestAlternative, 10) : undefined}
        feeHigh={r.status === 'open' ? fixed(r.floor, 10) : undefined}
        unit={pu}
        decimals={d}
        status={r.status}
        usdRef={settlementCurrency === 'TRY' && basis.fx ? { floor: usdRefOf(fixed(r.floor, 10), 'TRY', basis) ?? '0', ceiling: usdRefOf(fixed(r.ceiling, 10), 'TRY', basis) ?? '0' } : undefined}
        labels={labels.corridor}
      />
      <KeyValueList
        className="mt-5"
        items={rows.map(([label, v, method]) => ({
          label: (
            <>
              {label}
              {perUnit}
            </>
          ),
          value: <Figure o={fig(v, method)} where={`${where}:${label}`} labels={figureLabels} methodHref={methodHref} />,
        }))}
      />
      {basis.derived ? <p className="mb-0 mt-3 text-caption text-muted-foreground">{labels.derivedWidens}</p> : null}
      {basis.facts.structure === 'take_or_pay' && basis.facts.exitCostPerUnit === null ? <p className="mb-0 mt-1 text-caption text-muted-foreground">{labels.exitCostUnknown}</p> : null}
      <div className="mt-4" data-testid="reference-basis">
        <Fold name="corridor-basis" summary={labels.basisFold ?? labels.basisTitle}>
          <KeyValueList
            bordered={false}
            items={[
              { label: labels.basisKind, value: <StateChip code={basis.kind} gloss={basis.rate_basis} /> },
              {
                label: labels.listRate,
                value: (
                  <Figure
                    o={obs(basis.list_rate, { unit: priceUnit(unit, basis.list_rate_currency), decimals: d, observedAt: basis.observed_at, sourceKind: 'posted', method: '#corridor' })}
                    where={`${where}:list`}
                    labels={figureLabels}
                    methodHref={methodHref}
                  />
                ),
              },
              { label: labels.basisDate, value: <Stamp iso={basis.observed_at} /> },
              {
                label: labels.feeSchedule,
                value: (
                  <>
                    <code>{basis.fee_schedule_code}</code> · <code>{basis.fee_provenance}</code>
                  </>
                ),
              },
              ...(basis.fx
                ? [
                    {
                      label: labels.fx,
                      value: (
                        <>
                          USD/TRY <Stamp iso={basis.fx.rate_date} mode="dateOnly" />
                        </>
                      ),
                    },
                  ]
                : []),
              { label: labels.basisSource, value: <span className="break-words text-caption text-muted-foreground">{basis.source}</span> },
            ]}
          />
        </Fold>
      </div>
    </div>
  )
}

export function CorridorEmpty({
  methodHref,
  basis,
  settlementCurrency,
  unit,
  computedAt,
  auditId,
  labels,
  figureLabels,
  where,
}: {
  /** Locale-prefixed `/method`; <Figure> requires it so no page can fall back to English. */
  methodHref: string
  basis: CorridorBasis
  settlementCurrency: 'USD' | 'TRY'
  unit: string
  computedAt: string
  auditId?: string
  labels: CorridorLabels
  figureLabels?: Partial<FigureLabels>
  where: string
}) {
  const r = corridorFor(basis.facts)
  const m = corridorMovers(basis.facts, r)
  const pu = priceUnit(unit, settlementCurrency)
  const d = priceDecimals(unit)
  const fig = (v: string) => obs(v, { unit: pu, decimals: d, observedAt: computedAt, sourceKind: 'derived', method: '#corridor', usdRef: usdRefOf(v, settlementCurrency, basis) })
  return (
    <div data-testid="corridor-empty">
      <Refusal code="corridor_empty" rule={marketRefusalRule('corridor_empty')} message={labels.emptyMessage} auditId={auditId} labels={labels.refusal} />
      <KeyValueList
        className="mt-4"
        items={[
          { label: labels.gap, value: <Figure o={fig(fixed(m.gap, 10))} where={`${where}:gap`} labels={figureLabels} methodHref={methodHref} /> },
          { label: labels.ceiling, value: <Figure o={fig(fixed(r.ceiling, 10))} where={`${where}:ceiling`} labels={figureLabels} methodHref={methodHref} /> },
          { label: labels.floor, value: <Figure o={fig(fixed(r.floor, 10))} where={`${where}:floor`} labels={figureLabels} methodHref={methodHref} /> },
        ]}
      />
      <section className="mt-5" data-testid="corridor-movers">
        <div className="mb-3 border-b border-border pb-1.5">
          <h3>{labels.moversTitle}</h3>
        </div>
        <ol className="m-0 grid gap-3 pl-5 md:grid-cols-3">
          <li>
            <p className="m-0 mb-1 text-footnote">
              {labels.moverWaiver} {m.waiverOpens ? labels.moverWaiverOpens : labels.moverWaiverStillEmpty}
            </p>
            <Figure o={fig(fixed(m.floorWithWaiver, 10))} where={`${where}:waiver`} labels={figureLabels} methodHref={methodHref} />
          </li>
          <li>
            <p className="m-0 mb-1 text-footnote">{labels.moverList}</p>
            <Figure o={fig(fixed(m.listRateNeeded, 10))} where={`${where}:list-needed`} labels={figureLabels} methodHref={methodHref} />
          </li>
          <li>
            <p className="m-0 mb-1 text-footnote">{m.exitCostNeeded ? labels.moverExit : labels.moverExitNotApplicable}</p>
            {m.exitCostNeeded ? <Figure o={fig(fixed(m.exitCostNeeded, 10))} where={`${where}:exit-needed`} labels={figureLabels} methodHref={methodHref} /> : null}
          </li>
        </ol>
      </section>
    </div>
  )
}
