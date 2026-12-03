/* The one Decimal. Every module that touches money or a rate imports `Decimal` from HERE,
   never from 'decimal.js' directly, so the precision and rounding settings below are the
   only ones that exist in the process.

   precision 40 comfortably exceeds numeric(20,6) money and numeric(20,10) rates plus the
   intermediate products of a spread calculation. ROUND_HALF_EVEN (banker's rounding) is
   what an auditor expects on a ledger; it is also what Postgres NUMERIC does NOT do by
   default (it rounds half away from zero), so every rounding to a stored column happens
   in TypeScript before the value reaches the driver. See docs/adr/0003-panel-decisions.md
   and ADR-05/06.

   Money is a Decimal or a decimal STRING. It is never a JavaScript number: a float cannot
   represent 0.1, and a price table built on floats eventually shows $0.30000000000000004. */
import Decimal from 'decimal.js'

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN })

export { Decimal }

/** Anything fmt-v0 and the domain accept as a number: a Decimal or its string form. */
export type DecimalLike = Decimal | string

/** Build a Decimal from a Decimal, a decimal string, or an integer count. Throws on NaN. */
export function dec(v: DecimalLike | number): Decimal {
  const d = new Decimal(v)
  if (d.isNaN()) throw new TypeError(`domain/decimal: not a number: ${JSON.stringify(v)}`)
  return d
}

export const ZERO = new Decimal(0)
export const ONE = new Decimal(1)
