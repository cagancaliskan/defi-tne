/* Shapes for domain/alerts (05 §2.8 "Alerting and reporting"; integrity.md §3.12;
   Invariant 21). Pure data — nothing here reaches a database or an adapter; P1/lib/jobs
   assembles a `TenantSnapshot` from `mv_stranding`/`mv_committed_position`/etc. and calls
   `evaluate()`. */
import type { Decimal, DecimalLike } from '@/domain/decimal'
import type { AlertChannel, AlertType, ForecastQuality } from '@/domain/enums'
import type { IsoDate, IsoZ } from '@/domain/clock'

/** Duck-typed against `lib/clock.ts`'s `Clock` (P0) — domain/alerts takes only the two
 *  read methods it needs and does not import the app-layer file, keeping this package's
 *  only dependency direction into domain/enums, domain/decimal and its own domain/clock. */
export interface AlertClock {
  iso(): IsoZ
  today(): IsoDate
}

/** 05 §2.1: the Azure reservation-exchange policy cliff is a fixed date, not a per-tenant
 *  one — "Starting February 1, 2027, reservations … become non-exchangeable except for
 *  one final exchange." Every `commitment_expiring` cliff bucket is computed against this
 *  constant, independent of the commitment's own `ends_on` (integrity.md §5#7). */
export const AZURE_EXCHANGE_POLICY_CLIFF: IsoDate = '2027-02-01'

export interface CommitmentSnapshot {
  commitmentId: string
  /** Total committed amount — the 5%-of-amount leg of `strand_risk_opened`. */
  amountUsd: DecimalLike
  /** strand-v0 `p_strand`, current evaluation. */
  pStrand: Decimal | null
  /** strand-v0 `p_strand` at the PREVIOUS evaluation — needed to detect a "crossing" of
   *  0.50 rather than merely being at or above it (05 §2.8: "crosses 0.50"). `null` when
   *  this is the commitment's first evaluation; a first observation at or above 0.50 is
   *  treated as a crossing (there is no earlier "below" to compare against). */
  previousPStrand: Decimal | null
  expectedStrandedUsd: Decimal | null
  /** Calendar days from `today` to the commitment's own `ends_on`. */
  daysToExpiry: number | null
  endsOn: IsoDate | null
  /** strand-v0 `strandLockDate`, if the search converged. */
  lockDate: IsoDate | null
  forecastQuality: ForecastQuality
  /** Azure-PTU-style exchange right still open (`exchange_policy_cliff` applies). */
  exchangeable: boolean
  finalExchangeUsed: boolean
  runRateUsd7d: Decimal | null
  forecastBandLowUsd: Decimal | null
  forecastBandHighUsd: Decimal | null
  /** σ of the forecast band — the `>3σ` leg of `run_rate_break`. */
  forecastSigmaUsd: Decimal | null
}

export interface ProviderAccountSnapshot {
  providerAccountId: string
  /** Share of the tenant's total spend this account contributes — the `>5%` leg of
   *  `ingest_stale`. */
  shareOfSpendPct: Decimal
  hoursSinceLastSuccessfulRun: number
}

export interface SubstitutionSignalInput {
  model: string
  provider: string
  /** One-sided drift over 7 days; `null` when there is no baseline yet. */
  tokenizerDeltaPct: Decimal | null
  servedProviderDiverges: boolean
}

export interface PriceChangeEvent {
  priceEventId: string
  commitmentId: string | null
  shareOfTrailing30dSpendPct: Decimal
  /** Signed — the price move itself, e.g. `0.50` for +50%. */
  changePct: Decimal
  blastRadiusUsdPerMonth: Decimal
  observedAt: IsoZ
}

export interface TopMoverBand {
  spendUsd: Decimal
  bandLowUsd: Decimal
  bandHighUsd: Decimal
}

export interface TenantSnapshot {
  tenantId: string
  /** `stage ∉ {realised, closed_lost}` — 05 §2.8 "Alert hygiene": commitment alerts are
   *  suppressed "while an open Layer 1 engagement exists on that commitment". */
  openDealCommitmentIds: ReadonlySet<string>
  commitments: readonly CommitmentSnapshot[]
  providerAccounts: readonly ProviderAccountSnapshot[]
  substitutionSignals: readonly SubstitutionSignalInput[]
  priceChangeEvents: readonly PriceChangeEvent[]

  // ── weekly digest content (05 §2.8 "Weekly digest"), tenant-level aggregates ──
  committedTotalUsd: Decimal
  expiryWallCount90d: number
  weekSpend: TopMoverBand | null
  blendedRateUsdPerMDtok: Decimal | null
  blendedRateWowDeltaPct: Decimal | null
  panelDecile: number | null
  cacheHitRatePct: Decimal | null
  reasoningRatioPct: Decimal | null
  largestCacheMover: string | null
  ingestCompletenessPct: Decimal | null
  /** "one concrete recommended action" — the digest's own eighth content block. Left to
   *  the caller (report/digest job) to compute from the snapshot; `digest()` falls back
   *  to a neutral line when absent so the field is never empty. */
  recommendedAction: string | null
}

export interface AlertHistoryEntry {
  tenantId: string
  commitmentId: string | null
  alertType: AlertType
  bucket: string
  firedAt: IsoZ
}

export interface AlertHistory {
  firedAlerts: readonly AlertHistoryEntry[]
}

export interface Suppressed {
  reason: 'open_deal' | 'forecast_quality_low'
}

export interface AlertDecision {
  tenantId: string
  commitmentId: string | null
  alertType: AlertType
  bucket: string
  dedupeKey: string
  channels: readonly AlertChannel[]
  ccRoles: readonly string[]
  priority: 'normal' | 'highest'
  detail: Readonly<Record<string, unknown>>
  firedAt: IsoZ
  /** Non-null when 05 §2.8's alert hygiene rule suppresses delivery — the decision is
   *  still returned (so a caller can `audit.append(action:'alert.suppress')`) but must
   *  not be sent on `channels`. */
  suppressed: Suppressed | null
}

/** What a trigger function returns before dedupe/cooldown/suppression are applied. */
export interface AlertCandidate {
  commitmentId: string | null
  alertType: AlertType
  bucket: string
  channels: readonly AlertChannel[]
  ccRoles: readonly string[]
  priority: 'normal' | 'highest'
  detail: Readonly<Record<string, unknown>>
}

export interface WeeklyDigestBody {
  tenantId: string
  /** `nextMondayEight` from the instant `digest()` was called. */
  scheduledFor: IsoZ
  committedTotalUsd: Decimal
  expiryWallCount90d: number
  weekSpend: TopMoverBand | null
  topCommitmentsByExpectedStranded: readonly { commitmentId: string; expectedStrandedUsd: Decimal; lockDate: IsoDate | null }[]
  blendedRateUsdPerMDtok: Decimal | null
  blendedRateWowDeltaPct: Decimal | null
  panelDecile: number | null
  cacheHitRatePct: Decimal | null
  reasoningRatioPct: Decimal | null
  largestCacheMover: string | null
  ingestCompletenessPct: Decimal | null
  recommendedAction: string
}
