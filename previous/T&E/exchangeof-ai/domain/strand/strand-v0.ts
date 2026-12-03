/* strand-v0: a closed-form normal approximation to cumulative consumption (16 §6.2;
   05 §2.5; docs/design/panel/integrity.md §3.4). No simulation, no seed, deterministic by
   construction — same input bytes in, same output bytes out.

   L = 5.0 is a HAND-SET CONSTANT standing in for the block bootstrap's autocorrelation
   structure (weakness 2, see weaknesses.ts). Z90 is the standard normal 90th-percentile
   z-score, printed exactly as the corpus gives it. */
import { Decimal, dec, ZERO } from '@/domain/decimal'
import { normalCdfBelow } from './normal'
import { head, mean, sampleStd, tail } from './stats'
import { STRAND_MODEL_VERSION } from './types'
import type { StepChange, StrandOutcome, StrandParams, StrandRefusal, StrandResult } from './types'

const MIN_HISTORY_DAYS = 28
const MEDIUM_QUALITY_DAYS = 90
const G28_MIN = new Decimal('0.5')
const G28_MAX = new Decimal('2.0')

/** Z90 = Φ⁻¹(0.90), the standard normal 90th-percentile z-score, to the precision the
 *  corpus prints it (16 §6.2, integrity.md §3.4). */
export const Z90 = new Decimal('1.2815515681605769')

const EPSILON = new Decimal('1e-9')

export const DEFAULT_STRAND_PARAMS: StrandParams = { L: dec(5) }

/** g28: ratio of the most recent 28-day mean to the PRIOR 28-day mean within the trailing
 *  56 days, clamped to [0.5, 2.0] — "a launch spike is not a trend" (16 §6.2). On a series
 *  shorter than 56 days, `tail(56)` is simply the whole series (pandas semantics), so the
 *  "prior" window can overlap the "recent" one; that is the corpus's own behaviour, not a
 *  gap introduced here. */
function g28Of(daily: readonly Decimal[]): Decimal {
  const recent28 = mean(tail(daily, 28))
  const prior28 = mean(head(tail(daily, 56), 28))
  const ratio = recent28.dividedBy(Decimal.max(prior28, EPSILON))
  return Decimal.max(G28_MIN, Decimal.min(G28_MAX, ratio))
}

/** The trend-adjusted central (p50) cumulative-consumption path over `horizonDays`, day 0
 *  being the first day of the window being evaluated. `steps` apply deterministically and
 *  multiplicatively from their `fromDayOffset` (16 §6.2 weakness 5). Exported so
 *  `strandLockDate` / `exhaustionDateP50` can re-evaluate a sub-horizon without
 *  duplicating the trend math — reusing this function, not a re-derivation of it, is what
 *  keeps "same model_version, same code path" true end to end (05 §3 rule 2). */
export function centralPath(
  daily: readonly Decimal[],
  horizonDays: number,
  steps: readonly StepChange[] = [],
  p: StrandParams = DEFAULT_STRAND_PARAMS,
): Decimal {
  void p // L does not enter the central path, only the dispersion (sd below)
  if (horizonDays <= 0) return ZERO
  const mu = mean(tail(daily, 28))
  const gd = g28Of(daily).pow(dec(1).dividedBy(28))
  let cum = ZERO
  for (let t = 0; t < horizonDays; t++) {
    let dayRate = mu.times(gd.pow(t))
    for (const sc of steps) {
      if (t >= sc.fromDayOffset) dayRate = dayRate.times(sc.factor)
    }
    cum = cum.plus(dayRate)
  }
  return cum
}

export function strandV0(
  daily: readonly Decimal[],
  remaining: Decimal,
  horizonDays: number,
  steps: readonly StepChange[] = [],
  p: StrandParams = DEFAULT_STRAND_PARAMS,
): StrandOutcome {
  if (daily.length < MIN_HISTORY_DAYS) {
    const observedRunRate = mean(daily)
    const requiredRunRate = horizonDays > 0 ? remaining.dividedBy(horizonDays) : remaining
    const refusal: StrandRefusal = { quality: 'insufficient_history', observedRunRate, requiredRunRate }
    return refusal
  }

  const mu = mean(tail(daily, 28))
  const sigma = sampleStd(tail(daily, 56))
  const L = p.L
  const cum = centralPath(daily, horizonDays, steps, p)
  const sd = sigma.times(dec(horizonDays).times(L).sqrt())

  const p10 = cum.minus(Z90.times(sd))
  const p90 = cum.plus(Z90.times(sd))

  const expectedStranded = Decimal.max(ZERO, remaining.minus(cum))
  const strandedP10 = Decimal.max(ZERO, remaining.minus(p90))
  const strandedP90 = Decimal.max(ZERO, remaining.minus(p10))
  const pStrand = normalCdfBelow(remaining.toNumber(), cum.toNumber(), sd.toNumber())

  const result: StrandResult = {
    quality: daily.length >= MEDIUM_QUALITY_DAYS ? 'medium' : 'low',
    modelVersion: STRAND_MODEL_VERSION,
    L,
    cum,
    sd,
    expectedStranded,
    strandedP10,
    strandedP90,
    pStrand,
    requiredRunRate: horizonDays > 0 ? remaining.dividedBy(horizonDays) : remaining,
    observedRunRate: mu,
  }
  return result
}
