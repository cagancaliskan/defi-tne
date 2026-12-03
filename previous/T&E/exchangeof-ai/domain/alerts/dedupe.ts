/* Dedupe key, cooldown table, and the bucket helpers that turn "cooldown of N" into a
   concrete `bucket` string (Invariant 21: `UNIQUE (tenant_id, coalesce(commitment_id),
   alert_type, bucket)`; 05 §2.8 "Alert hygiene").

   The five milestone/per-event alert types (`strand_lock_imminent`, `commitment_expiring`
   incl. its cliff buckets, `price_change_detected`) encode their own permanent bucket
   inside their trigger function (./triggers) — a milestone or an event id never repeats,
   so there is nothing to compute here for them. The four LEVEL alerts
   (`strand_risk_opened`, `strand_risk_critical`, `run_rate_break`, `substitution_signal`)
   and `ingest_stale` need a bucket that changes once the cooldown window elapses, so a
   still-true condition can legitimately re-fire — that rolling bucket is what this file
   computes: a period index derived from the clock, so re-evaluating INSIDE the same
   period always recomputes the identical bucket (and therefore the identical dedupeKey,
   caught by "already fired" before any duplicate is returned), while evaluating again
   AFTER the cooldown elapses computes a new one. */
import { epochDayOf, epochMsOfIsoZ, MS_PER_HOUR } from '@/domain/clock'
import type { AlertType } from '@/domain/enums'
import type { IsoDate, IsoZ } from '@/domain/clock'

/** 05 §2.8's cooldown column, as data. `'once'`/`'per_milestone'`/`'per_event'` types
 *  compute their own bucket in ./triggers and never consult this table. */
export const ALERT_COOLDOWN: Record<AlertType, { days: number } | { hours: number } | 'once' | 'per_milestone' | 'per_event'> = {
  strand_risk_opened: { days: 14 },
  strand_risk_critical: { days: 7 },
  strand_lock_imminent: 'once',
  commitment_expiring: 'per_milestone',
  run_rate_break: { days: 3 },
  price_change_detected: 'per_event',
  ingest_stale: { hours: 24 },
  substitution_signal: { days: 7 },
}

export function dedupeKey(tenantId: string, commitmentId: string | null, alertType: AlertType, bucket: string): string {
  return `${tenantId}::${commitmentId ?? ''}::${alertType}::${bucket}`
}

/** A calendar-day period index at `days`-day resolution — the bucket for the three
 *  day-cooldown alert types. */
export function dayPeriodBucket(today: IsoDate, days: number): string {
  return `p${Math.floor(epochDayOf(today) / days)}`
}

/** An hour period index at `hours`-hour resolution — `ingest_stale`'s 24h bucket. */
export function hourPeriodBucket(at: IsoZ, hours: number): string {
  return `h${Math.floor(epochMsOfIsoZ(at) / (hours * MS_PER_HOUR))}`
}

/** The fixed, never-changing bucket for a `'once'`-cooldown type. */
export const ONCE_BUCKET = 'once'
