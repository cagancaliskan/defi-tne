/* realise() — 05 §3 rule (2): "realised_stranded is computed at expiry by the same
   model_version that produced the baseline, from the same code path, with the actuals
   substituted for the forecast." The modelled cumulative path is replaced by the summed
   ACTUAL daily series over the same commitment, and stranding is re-derived by the same
   max(0, remaining − consumed) rule strand-v0 uses internally — the same code path,
   literally: `Decimal.max(ZERO, remaining.minus(consumed))` appears in strand-v0.ts too. */
import { Decimal, ZERO } from '@/domain/decimal'
import { sum } from './stats'
import { STRAND_MODEL_VERSION } from './types'

export interface RealiseInput {
  remaining: Decimal
  /** The model_version that produced the baseline this realisation is graded against. */
  modelVersion: string
}

export interface RealiseResult {
  realisedStranded: Decimal
  totalConsumed: Decimal
  modelVersion: string
}

export function realise(commitment: RealiseInput, actualsDaily: readonly Decimal[], modelVersion: string): RealiseResult {
  if (modelVersion !== commitment.modelVersion) {
    throw new Error(
      `realise: model_version mismatch — baseline was produced by ${commitment.modelVersion}, asked to realise with ${modelVersion} (05 §3 rule 2 requires the same model_version)`,
    )
  }
  if (modelVersion !== STRAND_MODEL_VERSION) {
    throw new Error(`realise: unsupported model_version ${modelVersion}; only ${STRAND_MODEL_VERSION} exists`)
  }
  const totalConsumed = sum(actualsDaily)
  const realisedStranded = Decimal.max(ZERO, commitment.remaining.minus(totalConsumed))
  return { realisedStranded, totalConsumed, modelVersion }
}
