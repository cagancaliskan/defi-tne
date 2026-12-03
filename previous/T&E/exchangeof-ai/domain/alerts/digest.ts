/* `digest()` — 05 §2.8's weekly digest, "Monday 08:00 tenant-local": committed total and
   90-day expiry wall · this week's spend vs forecast band · top 3 commitments by
   `expected_stranded` with `strand_lock_date` · blended $/M dTok with WoW delta and
   panel-decile position · cache efficiency and reasoning ratio with the largest mover ·
   ingest health line with completeness % · one concrete recommended action — eight
   content blocks (the corpus sentence names seven clauses; "committed total" and "90-day
   expiry wall" are two separate figures joined by "and", giving the brief's "eight PRD
   contents" once split — see this package's report). */
import { nextMondayEight } from '@/domain/clock'
import type { IsoZ, Timezone } from '@/domain/clock'
import type { AlertClock, TenantSnapshot, WeeklyDigestBody } from './types'

const DEFAULT_RECOMMENDED_ACTION = 'No commitment crossed a threshold this week — no action required.'

export function digest(snapshot: TenantSnapshot, clock: AlertClock, tz: Timezone = 'Europe/Istanbul'): WeeklyDigestBody {
  const scheduledFor: IsoZ = nextMondayEight(tz, clock.iso())

  const topCommitmentsByExpectedStranded = snapshot.commitments
    .filter((c): c is typeof c & { expectedStrandedUsd: NonNullable<typeof c.expectedStrandedUsd> } => c.expectedStrandedUsd !== null)
    .slice()
    .sort((a, b) => b.expectedStrandedUsd.cmp(a.expectedStrandedUsd))
    .slice(0, 3)
    .map((c) => ({ commitmentId: c.commitmentId, expectedStrandedUsd: c.expectedStrandedUsd, lockDate: c.lockDate }))

  return {
    tenantId: snapshot.tenantId,
    scheduledFor,
    committedTotalUsd: snapshot.committedTotalUsd,
    expiryWallCount90d: snapshot.expiryWallCount90d,
    weekSpend: snapshot.weekSpend,
    topCommitmentsByExpectedStranded,
    blendedRateUsdPerMDtok: snapshot.blendedRateUsdPerMDtok,
    blendedRateWowDeltaPct: snapshot.blendedRateWowDeltaPct,
    panelDecile: snapshot.panelDecile,
    cacheHitRatePct: snapshot.cacheHitRatePct,
    reasoningRatioPct: snapshot.reasoningRatioPct,
    largestCacheMover: snapshot.largestCacheMover,
    ingestCompletenessPct: snapshot.ingestCompletenessPct,
    recommendedAction: snapshot.recommendedAction ?? DEFAULT_RECOMMENDED_ACTION,
  }
}
