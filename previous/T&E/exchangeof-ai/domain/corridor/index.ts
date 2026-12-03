/* corridor-v0.1 — 20 §5 exact (`docs/design/panel/integrity.md` §3.7; plan ADR-18: no
   waiver override on an empty corridor).

   Every slice has a ceiling and a floor computable before any print exists. The buyer
   will not pay more, all-in, than it would pay the provider at list for equivalent units;
   the seller will not accept less, net of T&E's fee, than its best alternative. Prices
   are SIGNED throughout: where `committed > list` (the onerous case) the ceiling goes
   negative and the seller pays the buyer to assume the obligation (20 §5 "the sign") —
   a venue that admits only positive prices cannot clear that inventory.

   `committed` is the committed RATE per unit everywhere in this module (matching
   `listing.committed_rate` in the schema), never a total dollar value. */
import { Decimal, ZERO, dec, type DecimalLike } from '@/domain/decimal'
import type { CorridorStatus, EconomicStructure } from '@/domain/enums'

export interface CorridorInput {
  structure: EconomicStructure
  listRate: DecimalLike
  /** The committed RATE per unit. */
  committed: DecimalLike
  /** IAS 37.68 "least net cost of exiting" (take-or-pay only). `null` means the exit
   *  cost is not yet known: the floor falls back to `committed − useValue` alone
   *  (unbounded on the exit-cost side) rather than assuming an infinite exit cost, and
   *  `exitCostUnknown` is flagged on the result so the caller can hold for review. */
  exitCost: DecimalLike | null
  /** For stranded units use_value = 0 (20 §5). Ignored when `structure = 'prepaid'`. */
  useValue: DecimalLike
  sellerFeeRate: DecimalLike
  buyerFeeRate: DecimalLike
  /** The first-three launch waiver (20 §6). Zeroes the seller fee only — it never
   *  overrides an empty corridor (ADR-18; 20 §14.6 stays open for the founder). */
  waiver: boolean
}

export interface CorridorResult {
  /** `list − provider_billing − buyer_fee`. */
  ceiling: Decimal
  /** `seller_fee + best_alternative`. */
  floor: Decimal
  status: CorridorStatus
  /** `floor − ceiling`, populated only when `status = 'empty'`. */
  gap: Decimal | null
  sellerFeePerUnit: Decimal
  buyerFeePerUnit: Decimal
  bestAlternative: Decimal
  /** `exitCost` was `null` — the floor used `committed − useValue` unbounded. */
  exitCostUnknown: boolean
}

export function corridor(i: CorridorInput): CorridorResult {
  const listRate = dec(i.listRate)
  const committed = dec(i.committed)
  const useValue = dec(i.useValue)
  const sellerFeeRate = dec(i.sellerFeeRate)
  const buyerFeeRate = dec(i.buyerFeeRate)

  // provider_billing_to_buyer: 0 prepaid, committed take-or-pay (matches the GENERATED
  // column in `listing`).
  const providerBilling = i.structure === 'prepaid' ? ZERO : committed
  const buyerFeePerUnit = buyerFeeRate.times(committed)
  const ceiling = listRate.minus(providerBilling).minus(buyerFeePerUnit)

  const sellerFeePerUnit = i.waiver ? ZERO : sellerFeeRate.times(committed)

  let bestAlternative: Decimal
  let exitCostUnknown = false
  if (i.structure === 'prepaid') {
    // The alternative is forfeiture, which costs nothing further.
    bestAlternative = ZERO
  } else {
    const remaining = committed.minus(useValue)
    if (i.exitCost === null) {
      exitCostUnknown = true
      bestAlternative = remaining.negated()
    } else {
      bestAlternative = Decimal.min(remaining, dec(i.exitCost)).negated()
    }
  }

  const floor = sellerFeePerUnit.plus(bestAlternative)
  const empty = floor.gt(ceiling)

  return {
    ceiling,
    floor,
    status: empty ? 'empty' : 'open',
    gap: empty ? floor.minus(ceiling) : null,
    sellerFeePerUnit,
    buyerFeePerUnit,
    bestAlternative,
    exitCostUnknown,
  }
}

/** Effective all-in $/unit to the buyer: transfer price + provider billing + buyer fee
 *  (20 §5 "Display" — the number the buyer compares to list and the number the index
 *  needs). */
export function effectiveAllIn(transfer: DecimalLike, providerBilling: DecimalLike, buyerFee: DecimalLike): Decimal {
  return dec(transfer).plus(providerBilling).plus(buyerFee)
}

/** Net recovery to the seller: transfer price − seller fee (negative when the seller
 *  pays) — the number the seller compares to zero (20 §5 "Display"). */
export function netRecovery(transfer: DecimalLike, sellerFee: DecimalLike): Decimal {
  return dec(transfer).minus(sellerFee)
}

/** critic.md A7: `use_value = min(committed, p50 consumption × committed_rate)` from the
 *  latest `stranding_forecast`. `committed` is the committed rate (as everywhere else in
 *  this module); `p50ConsumptionOverTerm` is the p50-forecast consumption expressed as a
 *  fraction of committed capacity over the remaining term (0–1+, uncapped on input —
 *  the `min` below is what bounds the result at the full committed rate). Overridable by
 *  the desk with a note (critic §7) — that override is a caller concern, not this fn's. */
export function useValueFromForecast(p50ConsumptionOverTerm: DecimalLike, committed: DecimalLike): Decimal {
  const rate = dec(committed)
  return Decimal.min(rate, dec(p50ConsumptionOverTerm).times(rate))
}
