/* Types for strand-v0 (16 §6.2; 05 §2.5). Pure TS; Decimal for every money-shaped
   quantity, plain JS numbers only for probabilities and search indices (never money). */
import type { Decimal } from '@/domain/decimal'
import type { ForecastQuality, RolloverTreatment } from '@/domain/enums'

export type { ForecastQuality, RolloverTreatment }

/** `YYYY-MM-DD`. A local alias so this module has no dependency on adapters/types. */
export type IsoDate = string

export const STRAND_MODEL_VERSION = 'strand-v0.1' as const

/** A known, announced move applied deterministically from a given day offset onward
 *  (16 §6.2 weakness 5 — the manual `step_changes` input entered at intake, e.g.
 *  "+40% from 2026-10-01"). `fromDayOffset` is the day index (0 = the first day of the
 *  horizon being evaluated) at which the multiplier starts applying; multiple steps
 *  compose multiplicatively on a given day. */
export interface StepChange {
  fromDayOffset: number
  factor: Decimal
  label?: string
}

/** `p` in the brief's signature: the one hand-set constant (weakness 2). */
export interface StrandParams {
  L: Decimal
}

export interface StrandRefusal {
  quality: 'insufficient_history'
  observedRunRate: Decimal
  requiredRunRate: Decimal
}

export interface StrandResult {
  quality: Extract<ForecastQuality, 'medium' | 'low'>
  modelVersion: typeof STRAND_MODEL_VERSION
  /** The constant actually used, printed in the result (16 §6.2: "`L` printed"). */
  L: Decimal
  /** Trend-adjusted central (p50) cumulative-consumption path over the horizon, $. */
  cum: Decimal
  /** Standard deviation of cumulative consumption over the horizon, $. */
  sd: Decimal
  expectedStranded: Decimal
  strandedP10: Decimal
  strandedP90: Decimal
  /** P(cumulative consumption < remaining) — probability of some stranding. */
  pStrand: number
  requiredRunRate: Decimal
  observedRunRate: Decimal
}

export type StrandOutcome = StrandResult | StrandRefusal

export function isStrandRefusal(r: StrandOutcome): r is StrandRefusal {
  return r.quality === 'insufficient_history'
}
