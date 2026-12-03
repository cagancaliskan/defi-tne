/* `evaluate()` — the single entry point domain/alerts brief names: takes a snapshot, a
   clock and alert history, returns every NEW `AlertDecision` (deduped against `history`
   and against itself within this one call, cooldown/bucket-aware, suppression-flagged).
   No I/O: writing the returned decisions to `alert`/`alert_delivery` and appending
   `audit_event(action IN ('alert.fire','alert.suppress'))` is lib/jobs' `alerts` job. */
import { dayPeriodBucket, dedupeKey, hourPeriodBucket, ONCE_BUCKET } from './dedupe'
import {
  commitmentExpiring,
  commitmentExpiringCliff,
  ingestStale,
  priceChangeDetected,
  runRateBreak,
  strandLockImminent,
  strandRiskCritical,
  strandRiskOpened,
  substitutionSignal,
} from './triggers'
import type { AlertCandidate, AlertClock, AlertDecision, AlertHistory, TenantSnapshot } from './types'

const DOLLAR_ALERT_TYPES = new Set(['strand_risk_opened', 'strand_risk_critical'])

export function evaluate(snapshot: TenantSnapshot, clock: AlertClock, history: AlertHistory): AlertDecision[] {
  const today = clock.today()
  const now = clock.iso()

  const alreadyFired = new Set(history.firedAlerts.map((f) => dedupeKey(f.tenantId, f.commitmentId, f.alertType, f.bucket)))
  const commitmentById = new Map(snapshot.commitments.map((c) => [c.commitmentId, c]))
  const decisions: AlertDecision[] = []

  const emit = (candidate: AlertCandidate): void => {
    const key = dedupeKey(snapshot.tenantId, candidate.commitmentId, candidate.alertType, candidate.bucket)
    if (alreadyFired.has(key)) return
    alreadyFired.add(key) // a second candidate in this same call with the same key is also a duplicate

    const openDeal = candidate.commitmentId !== null && snapshot.openDealCommitmentIds.has(candidate.commitmentId)
    const forecastLow =
      DOLLAR_ALERT_TYPES.has(candidate.alertType) &&
      candidate.commitmentId !== null &&
      commitmentById.get(candidate.commitmentId)?.forecastQuality === 'low'

    decisions.push({
      tenantId: snapshot.tenantId,
      commitmentId: candidate.commitmentId,
      alertType: candidate.alertType,
      bucket: candidate.bucket,
      dedupeKey: key,
      channels: candidate.channels,
      ccRoles: candidate.ccRoles,
      priority: candidate.priority,
      detail: candidate.detail,
      firedAt: now,
      suppressed: openDeal ? { reason: 'open_deal' } : forecastLow ? { reason: 'forecast_quality_low' } : null,
    })
  }

  for (const c of snapshot.commitments) {
    const opened = strandRiskOpened(c, dayPeriodBucket(today, 14))
    if (opened) emit(opened)

    const critical = strandRiskCritical(c, dayPeriodBucket(today, 7))
    if (critical) emit(critical)

    const lock = strandLockImminent(c, today, ONCE_BUCKET)
    if (lock) emit(lock)

    for (const candidate of commitmentExpiring(c)) emit(candidate)
    for (const candidate of commitmentExpiringCliff(c, today)) emit(candidate)

    const rr = runRateBreak(c, dayPeriodBucket(today, 3))
    if (rr) emit(rr)
  }

  for (const event of snapshot.priceChangeEvents) {
    const candidate = priceChangeDetected(event)
    if (candidate) emit(candidate)
  }

  for (const account of snapshot.providerAccounts) {
    const candidate = ingestStale(account, hourPeriodBucket(now, 24))
    if (candidate) emit(candidate)
  }

  for (const signal of snapshot.substitutionSignals) {
    const candidate = substitutionSignal(signal, dayPeriodBucket(today, 7))
    if (candidate) emit(candidate)
  }

  return decisions
}
