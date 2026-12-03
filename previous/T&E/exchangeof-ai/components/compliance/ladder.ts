/* The 2·1 ladder sequence (08 §3.4): warning → suspended → delisted, one step at a time.
   Pure — no database, no session — so `lib/actions/compliance/ladder.ts` (the write path)
   and the page (the read path, computing "what's the next step for this member?") share
   one definition rather than two that can drift, and so it is testable without a database
   the way `domain/lifecycle`'s matrices are. */
import type { SanctionStep } from '@/domain/enums'

export const LADDER_ORDER = ['warning', 'suspended', 'delisted'] as const
export type LadderStep = (typeof LADDER_ORDER)[number]

export function isLadderStep(s: string | null): s is LadderStep {
  return s !== null && (LADDER_ORDER as readonly string[]).includes(s)
}

/** -1 for "not on the ladder" (no step, or one of the 2·2 hooks outside this subset). */
export function ladderIndexOf(step: string | null): number {
  return isLadderStep(step) ? LADDER_ORDER.indexOf(step) : -1
}

/** The one legal next step from `current` — `warning` when off the ladder. */
export function nextLadderStep(current: string | null): LadderStep {
  const idx = ladderIndexOf(current)
  return LADDER_ORDER[Math.min(idx + 1, LADDER_ORDER.length - 1)]
}

/** True only for the single forward, one-step move. `to` may be any `SanctionStep`
 *  (the 2·2 hooks are accepted values on the enum) but only a 2·1 step ever passes. */
export function isForwardLadderStep(current: string | null, to: SanctionStep | string): boolean {
  if (!isLadderStep(to)) return false
  return LADDER_ORDER.indexOf(to) === ladderIndexOf(current) + 1
}
