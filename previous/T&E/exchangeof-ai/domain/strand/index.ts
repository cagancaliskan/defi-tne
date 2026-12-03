/* domain/strand — strand-v0 (16 §6.2; 05 §2.5; docs/design/panel/integrity.md §3.4).
   Barrel export; every consumer imports from '@/domain/strand'. */
export { calendarDateMath, type DateMath } from './date-math'
export { normalCdfBelow } from './normal'
export { realise, type RealiseInput, type RealiseResult } from './realise'
export { applyRollover, type RolloverOutcome } from './rollover'
export { exhaustionDateP50, strandLockDate } from './lock-date'
export { DEFAULT_STRAND_PARAMS, Z90, centralPath, strandV0 } from './strand-v0'
export {
  STRAND_MODEL_VERSION,
  isStrandRefusal,
  type ForecastQuality,
  type IsoDate,
  type RolloverTreatment,
  type StepChange,
  type StrandOutcome,
  type StrandParams,
  type StrandRefusal,
  type StrandResult,
} from './types'
export { WEAKNESSES, type Weakness } from './weaknesses'
