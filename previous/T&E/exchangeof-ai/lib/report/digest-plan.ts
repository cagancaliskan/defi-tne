/* The digest job's pure half (lib/jobs/digest.ts does the I/O): the Monday 08:00
   tenant-local slot, the time-zone fallback and the stored body's shape (05 §2.8). */
import { addCalendarDays, epochMsOfIsoZ, isoZOfEpochMs, MS_PER_DAY, nextMondayEight, tenantLocal, type Timezone } from '@/domain/clock'

export const DIGEST_SCHEMA = 'weekly-digest-v1'
export const DIGEST_ROLES = ['owner', 'admin', 'finops', 'finance'] as const
const SUPPORTED_TZ: readonly Timezone[] = ['Europe/Istanbul', 'UTC', 'America/New_York', 'Europe/London', 'Europe/Berlin', 'Europe/Amsterdam']

export function timezoneOf(stored: string | null): { tz: Timezone; fallback: boolean } {
  return stored && (SUPPORTED_TZ as readonly string[]).includes(stored) ? { tz: stored as Timezone, fallback: false } : { tz: 'UTC', fallback: stored !== 'UTC' }
}

/** Pure: the most recent Monday 08:00 tenant-local at or before `nowIso`, and the week it
 *  closes (Monday..Sunday, local dates). */
export function lastDigestSlot(tz: Timezone, nowIso: string): { scheduledFor: string; weekStart: string; weekEnd: string } {
  const scheduledFor = nextMondayEight(tz, isoZOfEpochMs(epochMsOfIsoZ(nowIso) - 7 * MS_PER_DAY + 1))
  const sendDate = tenantLocal(scheduledFor, tz).localDate
  return { scheduledFor, weekStart: addCalendarDays(sendDate, -7), weekEnd: addCalendarDays(sendDate, -1) }
}

export type RecommendedAction = { code: 'lock_imminent' | 'review_stranding' | 'fix_ingest' | 'none'; subject: string | null }

export type DigestBody = {
  schema: typeof DIGEST_SCHEMA
  observedAt: string
  weekStart: string
  weekEnd: string
  tz: string
  tzFallback: boolean
  committedTotalUsd: string
  expiryWallCount90d: number
  weekSpend: { spendUsd: string; bandLowUsd: string; bandHighUsd: string } | null
  topCommitments: { commitmentId: string; label: string; expectedStrandedUsd: string; lockDate: string | null }[]
  blendedRateUsdPerMDtok: string | null
  blendedRateWowDeltaPct: string | null
  panelDecile: number | null
  cacheHitRatePct: string | null
  reasoningRatioPct: string | null
  largestCacheMover: string | null
  ingestCompletenessPct: string | null
  recommendedAction: RecommendedAction
}

