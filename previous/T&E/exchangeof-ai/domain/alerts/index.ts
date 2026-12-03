/* domain/alerts — 05 §2.8, integrity.md §3.12, Invariant 21. Pure, no I/O. */
export * from './types'
export { ALERT_COOLDOWN, dayPeriodBucket, dedupeKey, hourPeriodBucket, ONCE_BUCKET } from './dedupe'
export {
  commitmentExpiring,
  commitmentExpiringCliff,
  ingestStale,
  priceChangeDetected,
  runRateBreak,
  strandLockImminent,
  strandRiskCritical,
  strandRiskOpened,
  substitutionSignal,
  THRESHOLDS,
} from './triggers'
export { evaluate } from './evaluate'
export { digest } from './digest'

export const VERSION = 'alerts-v0'
