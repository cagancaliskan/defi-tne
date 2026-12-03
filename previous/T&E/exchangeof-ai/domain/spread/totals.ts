/* spreadTotals — 05 §2.6 outputs: "Spread per unit, and spread in currency across the
   remaining term, with a p10/p50/p90 band inherited from the forward curve's own
   uncertainty — never a point estimate." Spread = committed − market (positive = the
   committed rate sits above market). A LOWER market rate widens the spread, so the
   market's p90 (high) maps to the spread's p10 (low) and the market's p10 (low) maps to
   the spread's p90 (high) — the band is inherited, not independently modelled. */
import type { Decimal } from '@/domain/decimal'

export interface SpreadTotalsInput {
  committedRate: Decimal
  marketRateP10: Decimal
  marketRateP50: Decimal
  marketRateP90: Decimal
  /** Millions of dTok obliged regardless of use (`obligedUnitsRemaining() / 1e6`). */
  obligedUnitsRemainingM: Decimal
}

export interface SpreadTotals {
  spreadPerUnitP10: Decimal
  spreadPerUnitP50: Decimal
  spreadPerUnitP90: Decimal
  spreadTotalP10: Decimal
  spreadTotalP50: Decimal
  spreadTotalP90: Decimal
}

export function spreadTotals(i: SpreadTotalsInput): SpreadTotals {
  const perUnitP50 = i.committedRate.minus(i.marketRateP50)
  const perUnitP10 = i.committedRate.minus(i.marketRateP90)
  const perUnitP90 = i.committedRate.minus(i.marketRateP10)
  return {
    spreadPerUnitP10: perUnitP10,
    spreadPerUnitP50: perUnitP50,
    spreadPerUnitP90: perUnitP90,
    spreadTotalP10: perUnitP10.times(i.obligedUnitsRemainingM),
    spreadTotalP50: perUnitP50.times(i.obligedUnitsRemainingM),
    spreadTotalP90: perUnitP90.times(i.obligedUnitsRemainingM),
  }
}
