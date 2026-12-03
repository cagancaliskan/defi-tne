/* Which way a delta points — at the precision it is PRINTED at (22 Sep 2026, ADR-0008).

   A direction is the sign of the movement and nothing else: never sentiment, never a state.
   And it is the sign of the number the reader SEES, not of the number in memory. A quarter
   that moved by −$0.40 prints as "$0" at the tile's 0 decimals; an arrow pointing down beside
   a zero is the page contradicting itself. So this rounds exactly the way fmt-v0's `num()`
   rounds — `toDecimalPlaces(decimals)` under domain/decimal's process-wide ROUND_HALF_EVEN,
   same Decimal, same validation of `decimals` — and only then takes the sign. A value that
   rounds to zero is `neutral`, exactly as `num()` prints it without a sign.

   Callers pass the same `decimals` they hand to `num()`/`money()` for that figure, and put
   `DIRECTION_ATTR[direction]` on the element as `data-direction` (components/app/stat-tile.tsx),
   which is what the e2e direction gate reads. */
import { Decimal } from '@/domain/decimal'

export type Direction = 'increase' | 'decrease' | 'neutral'

/** The `data-direction` value for each direction: the vocabulary the rendered page speaks. */
export const DIRECTION_ATTR = { increase: 'up', decrease: 'down', neutral: 'flat' } as const

export type DirectionAttr = (typeof DIRECTION_ATTR)[Direction]

export function directionOf(diff: Decimal, decimals: number): Direction {
  // Same guard as fmt-v0 num(): precision is the column's, and it is a whole number of places.
  if (!Number.isInteger(decimals) || decimals < 0) throw new RangeError(`fmt/direction: decimals must be a non-negative integer, got ${decimals}`)
  if (!Decimal.isDecimal(diff) || !diff.isFinite()) throw new TypeError(`fmt/direction: not a finite Decimal: ${String(diff)}`)
  const r = diff.toDecimalPlaces(decimals)
  if (r.isZero()) return 'neutral'
  return r.isPositive() ? 'increase' : 'decrease'
}
