/* One trigger function per alert type, exactly as 05 §2.8's table. Each returns a
   candidate (or an array of candidates, for the two milestone-bucket types) when its
   condition currently holds, with no knowledge of cooldown, dedupe or suppression — that
   is `evaluate()`'s job (./evaluate). Every threshold not stated verbatim by 05 §2.8 is
   marked `[EST]` in its own comment. */
import { dec, Decimal, ZERO } from '@/domain/decimal'
import { diffCalendarDays } from '@/domain/clock'
import {
  AZURE_EXCHANGE_POLICY_CLIFF,
  type AlertCandidate,
  type CommitmentSnapshot,
  type PriceChangeEvent,
  type ProviderAccountSnapshot,
  type SubstitutionSignalInput,
} from './types'

const MIN_STRAND_DOLLAR = dec('10000') // 05 §2.8: max($10k, 5% of amount)
const STRAND_OPENED_THRESHOLD = dec('0.50')
const STRAND_CRITICAL_THRESHOLD = dec('0.80')
const STRAND_CRITICAL_DAYS = 90
const LOCK_IMMINENT_DAYS = 14
const EXPIRY_MILESTONES = [90, 60, 30, 14, 7] as const
const CLIFF_MILESTONES = [90, 30, 7] as const
const RUN_RATE_SIGMA_MULTIPLE = dec('3')
const PRICE_CHANGE_SHARE_THRESHOLD = dec('0.05') // 05 §2.8: ≥5% of trailing-30d spend
const PRICE_CHANGE_MOVE_THRESHOLD = dec('0.05') // 05 §2.8: changes by ≥5%
const INGEST_STALE_SHARE_THRESHOLD = dec('0.05') // 05 §2.8: >5% of spend
const INGEST_STALE_HOURS = 48
const SUBSTITUTION_DELTA_THRESHOLD = dec('0.03') // 05 §2.8: drifts one-sided by >3% over 7 days

function gte(a: Decimal, b: Decimal): boolean {
  return a.gte(b)
}

/** `p_strand` crosses 0.50 — `previousPStrand` below (or absent) and current at/above. */
function crossesUp(previous: Decimal | null, current: Decimal, threshold: Decimal): boolean {
  if (previous === null) return gte(current, threshold)
  return previous.lt(threshold) && gte(current, threshold)
}

/** `strand_risk_opened`: `p_strand` crosses 0.50 AND `expected_stranded ≥ max($10k, 5% of amount)`. */
export function strandRiskOpened(c: CommitmentSnapshot, bucket: string): AlertCandidate | null {
  if (c.pStrand === null || c.expectedStrandedUsd === null) return null
  if (!crossesUp(c.previousPStrand, c.pStrand, STRAND_OPENED_THRESHOLD)) return null
  const floor = Decimal.max(MIN_STRAND_DOLLAR, dec(c.amountUsd).mul('0.05'))
  if (!gte(c.expectedStrandedUsd, floor)) return null
  return {
    commitmentId: c.commitmentId,
    alertType: 'strand_risk_opened',
    bucket,
    channels: ['email', 'in_app', 'slack'],
    ccRoles: [],
    priority: 'normal',
    detail: { pStrand: c.pStrand.toString(), expectedStrandedUsd: c.expectedStrandedUsd.toString(), floorUsd: floor.toString() },
  }
}

/** `strand_risk_critical`: `p_strand > 0.80` AND `days_to_expiry ≤ 90`. CC finance role. */
export function strandRiskCritical(c: CommitmentSnapshot, bucket: string): AlertCandidate | null {
  if (c.pStrand === null || c.daysToExpiry === null) return null
  if (!c.pStrand.gt(STRAND_CRITICAL_THRESHOLD)) return null
  if (c.daysToExpiry > STRAND_CRITICAL_DAYS) return null
  return {
    commitmentId: c.commitmentId,
    alertType: 'strand_risk_critical',
    bucket,
    channels: ['email', 'slack'],
    ccRoles: ['finance'],
    priority: 'normal',
    detail: { pStrand: c.pStrand.toString(), daysToExpiry: c.daysToExpiry },
  }
}

/** `strand_lock_imminent`: `lock_date ≤ today + 14`. Highest priority; fires once (the
 *  caller's `bucket` for this type is a fixed constant, never a rolling period — see
 *  ./dedupe `bucketFor`), then the ongoing state surfaces through `digest()` instead. */
export function strandLockImminent(c: CommitmentSnapshot, today: string, bucket: string): AlertCandidate | null {
  if (c.lockDate === null) return null
  const daysToLock = diffCalendarDays(today, c.lockDate)
  if (daysToLock > LOCK_IMMINENT_DAYS) return null
  return {
    commitmentId: c.commitmentId,
    alertType: 'strand_lock_imminent',
    bucket,
    channels: ['email', 'in_app'],
    ccRoles: [],
    priority: 'highest',
    detail: { lockDate: c.lockDate, daysToLock },
  }
}

/** `commitment_expiring`: one candidate per milestone (`T-90` … `T-7`) whose threshold
 *  `daysToExpiry` has reached or passed. Each milestone bucket is permanent — the caller
 *  fires it once (Invariant 21's `UNIQUE (tenant, commitment, alert_type, bucket)`
 *  naturally deduplicates it forever after), so returning every currently-qualifying
 *  milestone here and letting the dedupe gate filter already-fired ones reproduces "per
 *  milestone" cooldown without extra state in this pure function. */
export function commitmentExpiring(c: CommitmentSnapshot): AlertCandidate[] {
  if (c.daysToExpiry === null) return []
  const out: AlertCandidate[] = []
  for (const milestone of EXPIRY_MILESTONES) {
    if (c.daysToExpiry <= milestone) {
      out.push({
        commitmentId: c.commitmentId,
        alertType: 'commitment_expiring',
        bucket: `T-${milestone}`,
        channels: ['email'],
        ccRoles: [],
        priority: 'normal',
        detail: { milestone, daysToExpiry: c.daysToExpiry, endsOn: c.endsOn },
      })
    }
  }
  return out
}

/** The Azure policy-cliff variant of `commitment_expiring` (integrity.md §5#7):
 *  `cliff-90/30/7`, computed from the FIXED `2027-02-01` policy date, independent of the
 *  commitment's own `ends_on` — fires even for a commitment whose own expiry is years
 *  away, because the exchange RIGHT dies on the policy date regardless. */
export function commitmentExpiringCliff(
  c: Pick<CommitmentSnapshot, 'commitmentId' | 'exchangeable' | 'finalExchangeUsed'>,
  today: string,
): AlertCandidate[] {
  if (!c.exchangeable || c.finalExchangeUsed) return []
  const daysToCliff = diffCalendarDays(today, AZURE_EXCHANGE_POLICY_CLIFF)
  const out: AlertCandidate[] = []
  for (const milestone of CLIFF_MILESTONES) {
    if (daysToCliff <= milestone) {
      out.push({
        commitmentId: c.commitmentId,
        alertType: 'commitment_expiring',
        bucket: `cliff-${milestone}`,
        channels: ['email'],
        ccRoles: [],
        priority: 'normal',
        detail: { milestone: `cliff-${milestone}`, daysToCliff, policyDate: AZURE_EXCHANGE_POLICY_CLIFF },
      })
    }
  }
  return out
}

/** `run_rate_break`: the 7-day run rate deviates from the forecast band by `>3σ` in
 *  either direction — distance from the NEAREST band edge, not from a midpoint. */
export function runRateBreak(c: CommitmentSnapshot, bucket: string): AlertCandidate | null {
  if (c.runRateUsd7d === null || c.forecastBandLowUsd === null || c.forecastBandHighUsd === null || c.forecastSigmaUsd === null) {
    return null
  }
  if (c.forecastSigmaUsd.lte(ZERO)) return null
  const threshold = c.forecastSigmaUsd.mul(RUN_RATE_SIGMA_MULTIPLE)
  const belowBy = c.forecastBandLowUsd.minus(c.runRateUsd7d)
  const aboveBy = c.runRateUsd7d.minus(c.forecastBandHighUsd)
  const direction = belowBy.gt(threshold) ? 'below' : aboveBy.gt(threshold) ? 'above' : null
  if (direction === null) return null
  return {
    commitmentId: c.commitmentId,
    alertType: 'run_rate_break',
    bucket,
    channels: ['in_app', 'slack'],
    ccRoles: [],
    priority: 'normal',
    detail: {
      direction,
      runRateUsd7d: c.runRateUsd7d.toString(),
      bandLowUsd: c.forecastBandLowUsd.toString(),
      bandHighUsd: c.forecastBandHighUsd.toString(),
      sigmaUsd: c.forecastSigmaUsd.toString(),
    },
  }
}

/** `price_change_detected`: a price point covering `≥5%` of trailing-30d spend changes
 *  by `≥5%`. Per-event — `bucket` is the event's own id, so every distinct event fires
 *  (there is no cooldown to apply against a bucket that is unique by construction). */
export function priceChangeDetected(e: PriceChangeEvent): AlertCandidate | null {
  if (!gte(e.shareOfTrailing30dSpendPct, PRICE_CHANGE_SHARE_THRESHOLD)) return null
  if (!gte(e.changePct.abs(), PRICE_CHANGE_MOVE_THRESHOLD)) return null
  return {
    commitmentId: e.commitmentId,
    alertType: 'price_change_detected',
    bucket: e.priceEventId,
    channels: ['email'],
    ccRoles: [],
    priority: 'normal',
    detail: {
      shareOfTrailing30dSpendPct: e.shareOfTrailing30dSpendPct.toString(),
      changePct: e.changePct.toString(),
      blastRadiusUsdPerMonth: e.blastRadiusUsdPerMonth.toString(),
    },
  }
}

/** `ingest_stale`: a `provider_account` contributing `>5%` of spend has had no successful
 *  run in 48h. `bucket` is a 24h period index (`./dedupe`) so a still-stale account can
 *  re-fire once per day, per the 24h cooldown. */
export function ingestStale(a: ProviderAccountSnapshot, bucket: string): AlertCandidate | null {
  if (!a.shareOfSpendPct.gt(INGEST_STALE_SHARE_THRESHOLD)) return null
  if (a.hoursSinceLastSuccessfulRun < INGEST_STALE_HOURS) return null
  return {
    commitmentId: null,
    alertType: 'ingest_stale',
    bucket,
    channels: ['internal_page', 'in_app'],
    ccRoles: [],
    priority: 'normal',
    detail: {
      providerAccountId: a.providerAccountId,
      shareOfSpendPct: a.shareOfSpendPct.toString(),
      hoursSinceLastSuccessfulRun: a.hoursSinceLastSuccessfulRun,
    },
  }
}

/** `substitution_signal`: `tokenizer_delta_pct` drifts one-sided by `>3%` over 7 days, OR
 *  `served_provider` diverges from what the model slug implies. Flagged to the CTO
 *  persona (05 §2.8's `in-app, flagged to CTO persona`). */
export function substitutionSignal(s: SubstitutionSignalInput, bucket: string): AlertCandidate | null {
  const driftFires = s.tokenizerDeltaPct !== null && s.tokenizerDeltaPct.abs().gt(SUBSTITUTION_DELTA_THRESHOLD)
  if (!driftFires && !s.servedProviderDiverges) return null
  return {
    commitmentId: null,
    alertType: 'substitution_signal',
    bucket,
    channels: ['in_app'],
    ccRoles: [],
    priority: 'normal',
    detail: {
      model: s.model,
      provider: s.provider,
      tokenizerDeltaPct: s.tokenizerDeltaPct?.toString() ?? null,
      servedProviderDiverges: s.servedProviderDiverges,
      flaggedPersona: 'cto',
    },
  }
}

/** Re-exported for tests that want to assert against the exact boundary values without
 *  re-typing the corpus thresholds. */
export const THRESHOLDS = {
  minStrandDollar: MIN_STRAND_DOLLAR,
  strandOpened: STRAND_OPENED_THRESHOLD,
  strandCritical: STRAND_CRITICAL_THRESHOLD,
  strandCriticalDays: STRAND_CRITICAL_DAYS,
  lockImminentDays: LOCK_IMMINENT_DAYS,
  expiryMilestones: EXPIRY_MILESTONES,
  cliffMilestones: CLIFF_MILESTONES,
  runRateSigmaMultiple: RUN_RATE_SIGMA_MULTIPLE,
  priceChangeShare: PRICE_CHANGE_SHARE_THRESHOLD,
  priceChangeMove: PRICE_CHANGE_MOVE_THRESHOLD,
  ingestStaleShare: INGEST_STALE_SHARE_THRESHOLD,
  ingestStaleHours: INGEST_STALE_HOURS,
  substitutionDelta: SUBSTITUTION_DELTA_THRESHOLD,
} as const
