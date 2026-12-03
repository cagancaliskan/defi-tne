/* Small Decimal-native array statistics, local to strand-v0 so this package has no
   dependency on a sibling's domain/fmt or domain/dtok. `tail`/`head` mirror pandas'
   `.tail(n)`/`.head(n)` semantics on a shorter-than-n array (return what exists). */
import { Decimal, ZERO } from '@/domain/decimal'

export function tail(arr: readonly Decimal[], n: number): Decimal[] {
  return arr.slice(Math.max(0, arr.length - n))
}

export function head(arr: readonly Decimal[], n: number): Decimal[] {
  return arr.slice(0, n)
}

export function sum(arr: readonly Decimal[]): Decimal {
  return arr.reduce((a, b) => a.plus(b), ZERO)
}

export function mean(arr: readonly Decimal[]): Decimal {
  if (arr.length === 0) return ZERO
  return sum(arr).dividedBy(arr.length)
}

/** Sample standard deviation, ddof=1 (16 §6.2: `daily.tail(56).std(ddof=1)`). Fewer than
 *  two points have no measurable spread. */
export function sampleStd(arr: readonly Decimal[]): Decimal {
  if (arr.length < 2) return ZERO
  const m = mean(arr)
  const ss = arr.reduce((a, x) => a.plus(x.minus(m).pow(2)), ZERO)
  return ss.dividedBy(arr.length - 1).sqrt()
}
