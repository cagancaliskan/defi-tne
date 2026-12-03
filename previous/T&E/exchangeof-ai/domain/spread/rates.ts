/* 16 §6.3 outputs (1)–(4): realisedCommittedRate, sameMixListBenchmark,
   cheapestEquivalentGrade, obligedUnitsRemaining. */
import { Decimal, ZERO } from '@/domain/decimal'
import type { ListPricePoint, UsageAgg } from './types'

const MILLION = new Decimal(1_000_000)

/** 16 §6.3 (1): "Σ cost_usd where rate_basis='committed' ÷ (Σ dtok_consumed ÷ 1e6)" over
 *  whatever window `lines` already represents (v0: the caller pre-filters to trailing 90
 *  days). $/M dTok. A fact, not a forecast. Zero committed volume returns 0 rather than
 *  dividing by zero. */
export function realisedCommittedRate(lines: readonly UsageAgg[]): Decimal {
  const committed = lines.filter((l) => l.rateBasis === 'committed')
  const cost = committed.reduce((a, l) => a.plus(l.costUsd), ZERO)
  const dtokM = committed.reduce((a, l) => a.plus(l.dtokConsumed), ZERO).dividedBy(MILLION)
  if (dtokM.lessThanOrEqualTo(ZERO)) return ZERO
  return cost.dividedBy(dtokM)
}

/** 16 §6.3 (2): replay the identical committed usage mix against today's published list
 *  price for the same (grade, region). Volume-weighted average $/M dTok — "is the discount
 *  you negotiated still a discount?" Usage lines with no matching list point are excluded
 *  from both the numerator and the denominator (not silently priced at zero). */
export function sameMixListBenchmark(lines: readonly UsageAgg[], listPoints: readonly ListPricePoint[]): Decimal {
  const committed = lines.filter((l) => l.rateBasis === 'committed')
  let weightedCost = ZERO
  let dtokM = ZERO
  for (const line of committed) {
    const match = listPoints.find((p) => p.grade === line.grade && p.region === line.region)
    if (!match) continue
    const m = line.dtokConsumed.dividedBy(MILLION)
    weightedCost = weightedCost.plus(match.ratePerMillionDtok.times(m))
    dtokM = dtokM.plus(m)
  }
  if (dtokM.lessThanOrEqualTo(ZERO)) return ZERO
  return weightedCost.dividedBy(dtokM)
}

/** 16 §6.3 (3): "the minimum $/M dTok at the same grade across all providers, at list,
 *  today" — could this capability be bought cheaper elsewhere right now? `null` when no
 *  list point exists at that grade. */
export function cheapestEquivalentGrade(
  grade: string,
  listPoints: readonly ListPricePoint[],
): { rate: Decimal; provider: string } | null {
  const candidates = listPoints.filter((p) => p.grade === grade)
  if (candidates.length === 0) return null
  let best = candidates[0]
  for (const c of candidates) {
    if (c.ratePerMillionDtok.lessThan(best.ratePerMillionDtok)) best = c
  }
  return { rate: best.ratePerMillionDtok, provider: best.provider }
}

/** 16 §6.3 (4): "remaining_commitment_usd ÷ realised_committed_rate — the dTok you will
 *  pay for whether or not you draw them." Returned as a raw dTok count (the `× 1e6` undoes
 *  the rate's own "per million" denominator), matching `UsageAgg.dtokConsumed`'s unit
 *  convention rather than leaving the caller to remember the rate is per-million. Zero or
 *  unknown committed rate returns 0 rather than dividing by zero. */
export function obligedUnitsRemaining(remainingUsd: Decimal, committedRate: Decimal): Decimal {
  if (committedRate.lessThanOrEqualTo(ZERO)) return ZERO
  return remainingUsd.dividedBy(committedRate).times(MILLION)
}
