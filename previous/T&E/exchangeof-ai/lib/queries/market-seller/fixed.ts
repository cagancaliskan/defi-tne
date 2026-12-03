/* A Decimal as a fixed-point STRING at a column's scale — for a bind parameter, a jsonb
   document or a refusal's detail, never for a human (that is fmt-v0's job).

   Why not `Decimal#toFixed`: `lint:fmt` bans the `.toFixed(` token everywhere outside
   `lib/fmt/` because on a JavaScript number it is float rounding. On a Decimal it would be
   correct, but a text gate cannot tell the two apart, and one allowed spelling is how the
   float version gets back in. So the rounding is `toDecimalPlaces` under the process-wide
   ROUND_HALF_EVEN (domain/decimal.ts), and the string is produced by a Decimal clone that
   never switches to exponent notation, padded to the scale.

   `fixed('1.5', 6)` → `'1.500000'` · `fixed('-0.00000000123', 10)` → `'-0.0000000012'`. */
import { Decimal, dec, type DecimalLike } from '@/domain/decimal'

const Plain = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN, toExpNeg: -9e15, toExpPos: 9e15 })

export function fixed(v: DecimalLike, scale: number): string {
  const rounded = dec(v).toDecimalPlaces(scale, Decimal.ROUND_HALF_EVEN)
  const plain = new Plain(rounded.toString()).toString()
  if (scale === 0) return plain
  const negative = plain.startsWith('-')
  const body = negative ? plain.slice(1) : plain
  const [int, frac = ''] = body.split('.')
  const out = `${int}.${frac.padEnd(scale, '0')}`
  // A value that rounds to zero is written without a sign.
  return negative && !rounded.isZero() ? `-${out}` : out
}

/** Money columns: numeric(20,6). */
export const fixedMoney = (v: DecimalLike): string => fixed(v, 6)
/** Rate columns: numeric(20,10). */
export const fixedRate = (v: DecimalLike): string => fixed(v, 10)
