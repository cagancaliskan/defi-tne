/* applyRollover (05 §2.5 step 4): "For rollover = 'rollover', stranded is zero by
   definition and we report deferred value instead; for 'unknown', run both and report the
   forfeit case as the headline with the rollover case as the optimistic bound — and flag
   that the ambiguity itself is the finding." */
import { ZERO } from '@/domain/decimal'
import type { Decimal } from '@/domain/decimal'
import type { RolloverTreatment, StrandOutcome, StrandResult } from './types'

export interface RolloverOutcome {
  headline: StrandOutcome
  deferredValue?: Decimal
  optimisticBound?: StrandOutcome
  ambiguityFlag: boolean
}

function zeroStranded(r: StrandResult): StrandResult {
  return { ...r, expectedStranded: ZERO, strandedP10: ZERO, strandedP90: ZERO, pStrand: 0 }
}

export function applyRollover(result: StrandOutcome, rollover: RolloverTreatment): RolloverOutcome {
  if (result.quality === 'insufficient_history') {
    // No dollar-shaped headline exists yet to zero out or defer.
    return { headline: result, ambiguityFlag: false }
  }

  switch (rollover) {
    case 'forfeit':
      return { headline: result, ambiguityFlag: false }

    case 'rollover': {
      const deferredValue = result.expectedStranded
      return { headline: zeroStranded(result), deferredValue, ambiguityFlag: false }
    }

    case 'unknown':
    case 'partial_rollover': {
      // 05 §2.5 defines only 'rollover' and 'unknown'; ROLLOVER_TREATMENT also carries
      // 'partial_rollover' (domain/enums.ts) with no corpus formula and no fraction
      // argument on this pure function to compute a third scenario from — treated the
      // same as the ambiguous branch until a fraction-bearing input exists (see the
      // report's corpus-silence note).
      const optimisticBound = zeroStranded(result)
      return { headline: result, optimisticBound, deferredValue: result.expectedStranded, ambiguityFlag: true }
    }

    default: {
      const exhaustive: never = rollover
      throw new Error(`applyRollover: unhandled rollover treatment ${String(exhaustive)}`)
    }
  }
}
