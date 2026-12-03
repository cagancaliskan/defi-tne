/* A total that follows a units field (DESIGN-DIRECTION AM-W2-12; W2-L5).

   The Buy sheet's last line reads "Total for {units} {unit}" and it must move with the Units
   field, so the product is taken in the browser, for DISPLAY — and the server takes the same
   product with the same function (lib/queries/market/buy.ts `buyTotal`), so the number next to
   Buy is the number the sheet showed at load for the same units (buy.test.ts pins it). The
   transfer sheet's server total stays authoritative once the transfer exists.

   Pure, isomorphic (Decimal only, rule 3): no rounding here — precision is the rendering
   column's (<Money decimals>), the way lib/queries/market-buyer/browse.ts leaves its per-unit
   figures unrounded. */
import { Decimal, dec } from '@/domain/decimal'

/** A units field's value as the door accepts it (lib/actions/transfers/doors.ts UNITS_DECIMAL). */
const UNITS = /^\d{1,14}(\.\d{1,6})?$/
/** What `BuyerBidLiftInput.maxTotal` accepts: a signed decimal with at most ten places. */
const MAX_TOTAL = /^-?\d{1,20}(\.\d{1,10})?$/

/** `units × perUnit`, exact, or null while the field does not hold a units value above zero. */
export function totalFor(units: string, perUnit: string): string | null {
  const u = units.trim()
  if (!UNITS.test(u) || dec(u).isZero()) return null
  return dec(u).times(perUnit).toString()
}

/** The most the buyer agrees to pay for the ask it was shown (SEC-026): `units × ask`, rounded
 *  UP to ten places so rounding can never refuse the price shown. Null when the field holds no
 *  units value, or when the product cannot be written the way the door reads it — the lift then
 *  posts no `maxTotal` and is still bound by `expectedAsk`. */
export function maxTotalFor(units: string, ask: string): string | null {
  const u = units.trim()
  if (!UNITS.test(u) || dec(u).isZero()) return null
  const t = dec(u).times(ask).toDecimalPlaces(10, Decimal.ROUND_UP).toString()
  return MAX_TOTAL.test(t) ? t : null
}
