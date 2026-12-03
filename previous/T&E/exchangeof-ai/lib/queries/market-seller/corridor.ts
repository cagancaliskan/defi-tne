/* THE CORRIDOR'S INPUTS, READ ONCE FOR TWO READERS (W2 R19; BUILD-SPEC §3.4 screen 2).

   `corridorFactsOf` assembles what 20 §5 computes the corridor from — the list-rate reference
   with its date and basis, the fee schedule for the listing's price mode, the USD/TRY rate when
   a conversion is needed, the exit cost per unit and the use value from the latest forecast —
   all in the listing's settlement currency. Two callers, one body, so they cannot disagree:

     · Sell screen 2 PREVIEWS the corridor and the fee at render (the corridor line, "You
       receive about"). Nothing is written on a GET: this module only reads.
     · `checkPriceAction`'s corridor and screen sub-steps (lib/actions/market-seller/wizard.ts)
       compute from the same facts, and the PLATFORM writes the result (0023).

   Moved here from wizard.ts, unchanged: a `"use server"` file may export only actions, and a
   page must not import an action module to preview a number.

   THE SCREEN'S COMPARATOR, ONE BUILDER (SECURITY-R2 SEC2-037). `screenComparatorOf` is what the
   wizard's price screen and the ask update both screen against, so a price reads the same band
   at intake, on a new ask and at the match (which re-reads the stored basis,
   lib/actions/transfers/core/screen.ts): the latest unflagged index point, converted into the
   listing's settlement currency with a dated USD/TRY row, else the list-rate equivalent from
   the corridor basis. The ask update used the index point only when its currency already was
   the settlement currency — never, since series are USD — so a TRY posted offer was re-screened
   on another comparator than its intake. The conversion reads its own FX row when the corridor
   basis carries none (a TRY book whose list rate and commitment are both TRY).

   Every read runs in the caller's transaction (the seller's own session, RLS). */
import { useValueFromForecast as forecastUseValue } from '@/domain/corridor'
import { dec, type Decimal } from '@/domain/decimal'
import type { EconomicStructure, InstrumentKind, PriceMode } from '@/domain/enums'
import { comparatorFor } from '@/domain/index'
import type { ScreenComparator } from '@/domain/screen'
import type { CorridorBasis, CorridorFacts } from '@/lib/actions/market-seller/rules'
import { fixed } from './fixed'
import type { CommitmentRow } from './listings'
import {
  feeRatesFor,
  latestForecast,
  latestUnflaggedPoint,
  listRateFor,
  usdTryRate,
  type FxRow,
  type InstrumentRuleRow,
  type SeriesPointRow,
} from './reference'
import type { Tx } from './sql'

/** What of a listing the corridor reads — a `ListingDetail` satisfies it. */
export type CorridorListing = {
  settlementCurrency: string
  instrument: InstrumentKind
  priceMode: PriceMode
  committedRate: string
  committedRateCurrency: string
  economicStructure: EconomicStructure
}

/** Convert a per-unit value into the settlement currency. Null when a conversion is needed
 *  and no rate exists — the caller refuses rather than guessing. */
export function toSettlement(v: string, from: string, to: string, fx: FxRow | null): Decimal | null {
  if (from === to) return dec(v)
  if (!fx) return null
  if (from === 'USD' && to === 'TRY') return dec(v).times(dec(fx.rate))
  if (from === 'TRY' && to === 'USD') return dec(v).div(dec(fx.rate))
  return null
}

/** The corridor inputs for a listing from the reference tables, or `reference_missing`. */
export async function corridorFactsOf(
  tx: Tx,
  l: CorridorListing,
  c: CommitmentRow,
  rule: InstrumentRuleRow,
): Promise<{ facts: CorridorFacts; basis: CorridorBasis } | { refusal: 'reference_missing' }> {
  const S = l.settlementCurrency
  const list = await listRateFor(tx, l.instrument, rule.region)
  const fees = await feeRatesFor(tx, l.priceMode, rule.buyerGuarantee)
  if (!list || !fees) return { refusal: 'reference_missing' }
  const needsFx = list.currency !== S || l.committedRateCurrency !== S || (c.terminationFeeCurrency !== null && c.terminationFeeCurrency !== S)
  const fx = needsFx ? await usdTryRate(tx) : null

  const listS = toSettlement(list.rate, list.currency, S, fx)
  const committedS = toSettlement(l.committedRate, l.committedRateCurrency, S, fx)
  if (!listS || !committedS) return { refusal: 'reference_missing' }

  // exit cost per unit = termination fee ÷ units under the commitment
  //                    = termination fee × committed rate ÷ commitment amount
  let exitS: Decimal | null = null
  if (c.terminationFee !== null && c.terminationFeeCurrency !== null && dec(c.amount).isPositive()) {
    const feeInCommitmentCcy = toSettlement(c.terminationFee, c.terminationFeeCurrency, c.currency, fx)
    if (feeInCommitmentCcy) {
      const perUnit = feeInCommitmentCcy.times(dec(l.committedRate)).div(dec(c.amount))
      exitS = toSettlement(perUnit.toString(), l.committedRateCurrency, S, fx)
    }
  }

  // critic §7 A7: use_value = min(committed, p50 consumption × committed rate), from the
  // latest forecast; with no forecast the slice is treated as stranded (use_value = 0, 20 §5).
  const forecast = await latestForecast(tx, c.id)
  let useValue = dec('0')
  if (forecast?.strandedP50 && dec(c.amount).isPositive()) {
    const stranded = dec(forecast.strandedP50)
    const consumedShare = dec('1').minus(stranded.div(dec(c.amount)))
    useValue = forecastUseValue(consumedShare.isNegative() ? '0' : consumedShare, committedS)
  }

  const facts: CorridorFacts = {
    structure: l.economicStructure,
    listRate: fixed(listS, 10),
    committedRate: fixed(committedS, 10),
    exitCostPerUnit: l.economicStructure === 'take_or_pay' && exitS ? fixed(exitS, 10) : null,
    useValuePerUnit: fixed(useValue, 10),
    fees: { sellerRate: fees.sellerRate, buyerRate: fees.buyerRate },
  }
  const basis: CorridorBasis = {
    kind: 'list_rate_equivalent',
    instrument_list_rate_id: list.id,
    rate_basis: list.rateBasis,
    list_rate: list.rate,
    list_rate_currency: list.currency,
    observed_at: list.observedAt,
    source: list.sourceUri,
    derived: list.rateBasis === 'derived' || list.currency !== S,
    fx: fx ? { id: fx.id, rate: fx.rate, rate_date: fx.rateDate } : null,
    forecast_as_of: forecast?.asOf ?? null,
    facts,
    fee_schedule_code: fees.code,
    fee_provenance: fees.provenanceTag,
  }
  return { facts, basis }
}

/* ── the screen's comparator (ADR-02; SEC2-037) ────────────────────────────────────────── */

/** What a price is screened against, and what the stored basis records about it. */
export type ScreenComparatorPick = {
  comparator: ScreenComparator
  /** The index series the comparator came from; null on the list-rate equivalent. */
  seriesCode: string | null
  /** `listing.screen_comparator_ref` (a uuid column): the list-rate row; null on the index. */
  comparatorRef: string | null
  /** The dated USD/TRY row that converted the index point; null when none was needed. */
  fxRateId: string | null
}

/** ADR-02: the unflagged index level once one is published for the listing's series, put into
 *  the settlement currency; the list-rate equivalent from the corridor basis until then, or when
 *  no rate can convert the point. Pure over its inputs — `screenComparatorOf` reads them. */
export function pickScreenComparator(i: {
  instrument: InstrumentKind
  region: string
  dataClass: string
  settlementCurrency: string
  basis: CorridorBasis
  point: SeriesPointRow | null
  fx: FxRow | null
}): ScreenComparatorPick {
  const S = i.settlementCurrency.trim()
  const pointS = i.point ? toSettlement(i.point.value, i.point.currency.trim(), S, i.fx) : null
  const c = comparatorFor(
    i.point?.code ?? `TE.${i.instrument}.${i.region}.${i.dataClass}`,
    i.point && pointS ? { value: pointS, observedAt: i.point.publishedAt } : null,
    { value: dec(i.basis.facts.listRate), ref: i.basis.instrument_list_rate_id, observedAt: i.basis.observed_at },
  )
  const index = c.kind === 'index'
  return {
    comparator: { ...c, derived: !index && i.basis.derived },
    seriesCode: index ? (i.point?.code ?? null) : null,
    comparatorRef: index ? null : i.basis.instrument_list_rate_id,
    fxRateId: index && i.point && i.point.currency.trim() !== S ? (i.fx?.id ?? null) : null,
  }
}

/** The comparator for a listing's price screen, read in the caller's transaction. The FX row is
 *  the corridor basis's when it carries one, else today's USD/TRY row when the point needs it. */
export async function screenComparatorOf(
  tx: Tx,
  l: { instrument: InstrumentKind; settlementCurrency: string },
  rule: { region: string; dataClass: string },
  basis: CorridorBasis,
): Promise<ScreenComparatorPick> {
  const point = await latestUnflaggedPoint(tx, l.instrument, rule.region, rule.dataClass)
  const fromBasis: FxRow | null = basis.fx ? { id: basis.fx.id, rate: basis.fx.rate, rateDate: basis.fx.rate_date, source: '' } : null
  const fx = fromBasis ?? (point && point.currency.trim() !== l.settlementCurrency.trim() ? await usdTryRate(tx) : null)
  return pickScreenComparator({ instrument: l.instrument, region: rule.region, dataClass: rule.dataClass, settlementCurrency: l.settlementCurrency, basis, point, fx })
}
