/* basisMix and dollarHeadlineSuppressed (16 §6.3; 05 §2.6). */
import { Decimal, ONE, ZERO } from '@/domain/decimal'
import { REFERENCE_BASIS } from '@/domain/enums'
import type { BasisMix, MarketReference } from './types'

const SUPPRESSION_THRESHOLD = new Decimal('0.80')

/** Weighted share of each `ReferenceBasis` among `refs`. Unweighted references default to
 *  weight 1. Empty input returns every basis at 0 (nothing to suppress or un-suppress). */
export function basisMix(refs: readonly MarketReference[]): BasisMix {
  const mix = Object.fromEntries(REFERENCE_BASIS.map((b) => [b, ZERO])) as BasisMix
  if (refs.length === 0) return mix
  const totalWeight = refs.reduce((a, r) => a.plus(r.weight ?? ONE), ZERO)
  if (totalWeight.lessThanOrEqualTo(ZERO)) return mix
  for (const r of refs) {
    mix[r.basis] = mix[r.basis].plus((r.weight ?? ONE).dividedBy(totalWeight))
  }
  return mix
}

/** 05 §2.6 / 16 §6.3: the dollar headline is suppressed while `posted_rate + modelled`
 *  strictly exceeds 80% of the basis mix ("basis honesty" ship gate, 05 §2.6). At exactly
 *  0.80 or below, the number is shown. */
export function dollarHeadlineSuppressed(mix: BasisMix): boolean {
  const share = mix.posted_rate.plus(mix.modelled)
  return share.greaterThan(SUPPRESSION_THRESHOLD)
}
