/* strand_lock_date and exhaustion_date_p50 (16 §6.2): "the number that sells the product,
   because it converts an abstraction into a deadline."

   strand_lock_date is a binary search over calendar dates for the first `d` where a
   forecast re-evaluated FROM `d` (remaining reduced by the central path already consumed
   between today and `d`, horizon reduced to `endsOn − d`) yields `p_strand > 0.95`. The
   corpus's own pseudocode calls this "binary search... twenty closed-form evaluations",
   which only terminates correctly if p_strand(d) is non-decreasing in d; that monotonicity
   assumption is inherited here rather than re-derived (see the report's corpus-silence
   note — the corpus does not spell out the sub-horizon re-evaluation, only that it exists
   and is a binary search).

   exhaustion_date_p50 is the first `d` where the central (p50) path alone reaches
   `remaining`, else null. */
import { Decimal, ZERO } from '@/domain/decimal'
import type { DateMath } from './date-math'
import { DEFAULT_STRAND_PARAMS, centralPath, strandV0 } from './strand-v0'
import type { IsoDate, StepChange, StrandParams } from './types'

const MIN_HISTORY_DAYS = 28
const LOCK_THRESHOLD = 0.95

function pStrandAtOffset(
  daily: readonly Decimal[],
  remaining: Decimal,
  k: number,
  totalHorizon: number,
  steps: readonly StepChange[],
  p: StrandParams,
): number {
  const cumK = centralPath(daily, k, steps, p)
  const remainingAtK = Decimal.max(ZERO, remaining.minus(cumK))
  const subHorizon = totalHorizon - k
  if (subHorizon <= 0) return remainingAtK.greaterThan(ZERO) ? 1 : 0
  const shiftedSteps = steps
    .filter((s) => s.fromDayOffset > k)
    .map((s) => ({ ...s, fromDayOffset: s.fromDayOffset - k }))
  const sub = strandV0(daily, remainingAtK, subHorizon, shiftedSteps, p)
  return 'pStrand' in sub ? sub.pStrand : 0
}

/** Binary search over `[0, totalHorizon]` for the smallest day offset `k` where
 *  `p_strand(k) > 0.95`, returned as a calendar date; `null` if the commitment refuses
 *  (< 28 days of history), `endsOn` is not after `today`, or the threshold is never
 *  crossed even at expiry. */
export function strandLockDate(
  daily: readonly Decimal[],
  remaining: Decimal,
  endsOn: IsoDate,
  today: IsoDate,
  dateMath: DateMath,
  steps: readonly StepChange[] = [],
  p: StrandParams = DEFAULT_STRAND_PARAMS,
): IsoDate | null {
  if (daily.length < MIN_HISTORY_DAYS) return null
  const totalHorizon = dateMath.diffDays(today, endsOn)
  if (totalHorizon <= 0) return null

  if (pStrandAtOffset(daily, remaining, totalHorizon, totalHorizon, steps, p) <= LOCK_THRESHOLD) return null

  let lo = 0
  let hi = totalHorizon
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (pStrandAtOffset(daily, remaining, mid, totalHorizon, steps, p) > LOCK_THRESHOLD) hi = mid
    else lo = mid + 1
  }
  return dateMath.addDays(today, lo)
}

/** First calendar date at which the central (p50) path alone reaches `remaining`, else
 *  `null` within `maxHorizonDays` (default 10 years — long enough that "never" and "too
 *  far to matter" are the same answer for every UI purpose). */
export function exhaustionDateP50(
  daily: readonly Decimal[],
  remaining: Decimal,
  today: IsoDate,
  dateMath: DateMath,
  steps: readonly StepChange[] = [],
  p: StrandParams = DEFAULT_STRAND_PARAMS,
  maxHorizonDays = 3650,
): IsoDate | null {
  if (daily.length < MIN_HISTORY_DAYS) return null
  if (centralPath(daily, maxHorizonDays, steps, p).lessThan(remaining)) return null

  let lo = 0
  let hi = maxHorizonDays
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (centralPath(daily, mid, steps, p).greaterThanOrEqualTo(remaining)) hi = mid
    else lo = mid + 1
  }
  return dateMath.addDays(today, lo)
}
