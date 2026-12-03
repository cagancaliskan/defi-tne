/* blastRadius — 16 §6.3 (5): "Any price_point with a future effective_from covering ≥5%
   of trailing-30-day spend, applied to the customer's own mix. Split by committed vs
   on-demand share, because whether a list move touches you at all depends on
   overage_rate_basis — a contract term from the YAML, not from an API. This is the number
   that most often surprises a CTO." */
import { Decimal, ZERO } from '@/domain/decimal'
import type { ListPricePoint, UsageAgg } from './types'

const MILLION = new Decimal(1_000_000)
const COVERAGE_THRESHOLD = new Decimal('0.05')

export interface BlastRadiusResult {
  monthlyDeltaUsd: Decimal
  committedShare: Decimal
  onDemandShare: Decimal
}

/** `overageBasis`: the Order Form term saying whether overage on a committed line draws
 *  the committed rate (a future list move never touches it) or the list/on-demand rate (it
 *  does). On-demand lines always feel a list move regardless of this term. */
export function blastRadius(
  lines30d: readonly UsageAgg[],
  futurePoints: readonly ListPricePoint[],
  overageBasis: 'committed_rate' | 'list_rate',
): BlastRadiusResult {
  const totalSpend = lines30d.reduce((a, l) => a.plus(l.costUsd), ZERO)
  if (totalSpend.lessThanOrEqualTo(ZERO)) return { monthlyDeltaUsd: ZERO, committedShare: ZERO, onDemandShare: ZERO }

  let deltaUsd = ZERO
  let committedSpend = ZERO
  let onDemandSpend = ZERO

  for (const point of futurePoints) {
    const covering = lines30d.filter((l) => l.grade === point.grade && l.region === point.region)
    const covered = covering.reduce((a, l) => a.plus(l.costUsd), ZERO)
    if (covered.dividedBy(totalSpend).lessThan(COVERAGE_THRESHOLD)) continue

    for (const line of covering) {
      const isCommitted = line.rateBasis === 'committed'
      if (isCommitted) committedSpend = committedSpend.plus(line.costUsd)
      else onDemandSpend = onDemandSpend.plus(line.costUsd)

      if (!isCommitted || overageBasis === 'list_rate') {
        const dtokM = line.dtokConsumed.dividedBy(MILLION)
        deltaUsd = deltaUsd.plus(point.ratePerMillionDtok.times(dtokM).minus(line.costUsd))
      }
    }
  }

  return {
    monthlyDeltaUsd: deltaUsd,
    committedShare: committedSpend.dividedBy(totalSpend),
    onDemandShare: onDemandSpend.dividedBy(totalSpend),
  }
}
