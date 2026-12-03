/* Pure mirrors of the DB-side transition guards (integrity.md §1.12, "Guard contents").
   The DB trigger runs the real thing against live rows because the data lives there;
   these are the same predicates run in TypeScript over a plain context object, so the
   action layer and the UI can preflight a transition (and so this package can test the
   guard logic without a database). Each guard returns one `GuardResult` per named
   condition; a transition is allowed only when every result in the array passed. */
import type { Decimal } from '@/domain/decimal'
import type { KybTier } from '@/domain/enums'
import type { BuyerConfirmationState } from './buyer-confirmation'
import { type IsoDate, type IsoZ, diffDays } from './time'
import { REJECTED_REASON_CODES, type RejectedReasonCode } from './transitions'

export interface GuardResult {
  guard: string
  passed: boolean
  reasonCode?: string
  detail?: string
}

export const allPassed = (results: readonly GuardResult[]): boolean => results.every((r) => r.passed)

function isFreshPoll(poll: { polledAt: IsoZ; ok: boolean } | undefined, now: IsoZ, maxAgeHours = 24): boolean {
  if (!poll || !poll.ok) return false
  const ageHours = (Date.parse(now) - Date.parse(poll.polledAt)) / 3_600_000
  return ageHours >= 0 && ageHours <= maxAgeHours
}

// ── g_listing_expired shared threshold check ───────────────────────────────────────────
export function pastTransferBy(today: IsoDate, transferBy: IsoDate): boolean {
  return diffDays(today, transferBy) < 0 // today > transferBy
}

/** ADR text: "work ≥120-day commitments until cycle known — waived once consent_cycle_days_p50
 *  is measured (from ≥3 consents)." `consentCycleKnown` is that measured-ness, computed by the
 *  caller (it needs a count of prior consents this module does not have visibility into). */
export function minRemainingDaysRule(expiresOn: IsoDate, today: IsoDate, consentCycleKnown: boolean): GuardResult {
  if (consentCycleKnown) {
    return { guard: 'min_remaining_days', passed: true, detail: 'waived: consent_cycle_days_p50 measured from ≥3 consents' }
  }
  const remaining = diffDays(today, expiresOn)
  const passed = remaining >= 120
  return {
    guard: 'min_remaining_days',
    passed,
    reasonCode: passed ? undefined : 'under_120_days',
    detail: `${remaining} days remaining`,
  }
}

// ── listing guards ──────────────────────────────────────────────────────────────────
export interface GAttestedCtx {
  now: IsoZ
  attestationPoll?: { polledAt: IsoZ; ok: boolean }
}
/** integrity §1.12, as 0402 left it (founder, 9 Oct 2026): a fresh poll (≤24h, ok), and nothing
 *  else. The source-document and verified clauses are gone — a listing waits neither for the
 *  Order Form nor for the second person; an unverified commitment's committed rate is checked
 *  automatically before the offer exists (lib/actions/market-seller/rules.ts
 *  `committedRateCheck`). */
export function gAttested(ctx: GAttestedCtx): GuardResult[] {
  return [{ guard: 'g_attested.fresh_poll', passed: isFreshPoll(ctx.attestationPoll, ctx.now) }]
}

export interface GKybCtx {
  seller: { kybTier: KybTier; hasActiveTrustedPayoutAccount: boolean }
}
const KYB_ORDER: readonly KybTier[] = ['T0', 'T1', 'T2', 'T3']
export function gKyb(ctx: GKybCtx): GuardResult[] {
  return [
    { guard: 'g_kyb.tier_t2_plus', passed: KYB_ORDER.indexOf(ctx.seller.kybTier) >= KYB_ORDER.indexOf('T2') },
    { guard: 'g_kyb.trusted_payout_account', passed: ctx.seller.hasActiveTrustedPayoutAccount },
  ]
}

export interface GPrecheckCtx {
  today: IsoDate
  expiresOn: IsoDate
  consentCycleKnown: boolean
  consentAuthorityActive: boolean
  instrumentRefusedInWriting: boolean
  provenanceDeclaration: { present: boolean; routedToRejection: boolean }
}
export function gPrecheck(ctx: GPrecheckCtx): GuardResult[] {
  return [
    { guard: 'g_precheck.consent_authority_active', passed: ctx.consentAuthorityActive },
    { guard: 'g_precheck.not_refused_in_writing', passed: !ctx.instrumentRefusedInWriting, reasonCode: ctx.instrumentRefusedInWriting ? 'class_refused_in_writing' : undefined },
    minRemainingDaysRule(ctx.expiresOn, ctx.today, ctx.consentCycleKnown),
    {
      guard: 'g_precheck.provenance_declaration',
      passed: ctx.provenanceDeclaration.present && !ctx.provenanceDeclaration.routedToRejection,
      reasonCode: !ctx.provenanceDeclaration.present ? 'unverified_commitment' : ctx.provenanceDeclaration.routedToRejection ? 'credit_broker' : undefined,
    },
  ]
}

export interface GListedCtx {
  now: IsoZ
  attestationPoll?: { polledAt: IsoZ; ok: boolean }
  corridorStatus: 'open' | 'empty'
  screenBand: 'green' | 'amber' | 'red'
  screenReviewApproved: boolean
  distressAttestationPresent: boolean
  sellerSuspended: boolean
  /** 0402 (b): the listing's source declaration is under compliance's review and not `cleared` —
   *  it routes to review (`manual_review`) or carries a decision, and the decision is not
   *  `cleared`. Absent = no review open. */
  provenanceReviewPending?: boolean
}
export function gListed(ctx: GListedCtx): GuardResult[] {
  const screenOk = ctx.screenBand === 'green' || (ctx.screenBand === 'amber' && ctx.screenReviewApproved && ctx.distressAttestationPresent)
  const reviewPending = ctx.provenanceReviewPending === true
  return [
    { guard: 'g_listed.corridor_open', passed: ctx.corridorStatus === 'open', reasonCode: ctx.corridorStatus === 'open' ? undefined : 'corridor_empty' },
    { guard: 'g_listed.screen_ok', passed: screenOk },
    { guard: 'g_listed.provenance_review', passed: !reviewPending, reasonCode: reviewPending ? 'provenance_review_pending' : undefined },
    { guard: 'g_listed.fresh_poll', passed: isFreshPoll(ctx.attestationPoll, ctx.now) },
    { guard: 'g_listed.seller_not_suspended', passed: !ctx.sellerSuspended },
  ]
}

export interface GRejectedCtx {
  reasonCode: RejectedReasonCode
}
export function gRejected(ctx: GRejectedCtx): GuardResult[] {
  return [{ guard: 'g_rejected.reason_code', passed: (REJECTED_REASON_CODES as readonly string[]).includes(ctx.reasonCode) }]
}

export interface GListingExpiredCtx {
  today: IsoDate
  transferBy: IsoDate
}
export function gListingExpired(ctx: GListingExpiredCtx): GuardResult[] {
  return [{ guard: 'g_listing_expired.past_transfer_by', passed: pastTransferBy(ctx.today, ctx.transferBy) }]
}

export const listingEntryGuards = {
  attested: gAttested,
  kyb_cleared: gKyb,
  consent_precheck: gPrecheck,
  listed: gListed,
  rejected: gRejected,
  expired: gListingExpired,
} as const

// ── slice guards ─────────────────────────────────────────────────────────────────────
export interface GConsentRequestedCtx {
  now: IsoZ
  attestationPoll?: { polledAt: IsoZ; ok: boolean }
  consentRequestSent: boolean
  /** Founder decision 4 (0606): the buyer's confirmation of this Mode 1 match, when its option
   *  was on at the match. Absent or null = none was asked for; only `confirmed` lets the
   *  provider be asked. */
  buyerConfirmation?: BuyerConfirmationState | null
}
export function gConsentRequested(ctx: GConsentRequestedCtx): GuardResult[] {
  const bc = ctx.buyerConfirmation ?? null
  return [
    { guard: 'g_consent_requested.sent', passed: ctx.consentRequestSent },
    { guard: 'g_consent_requested.fresh_poll', passed: isFreshPoll(ctx.attestationPoll, ctx.now) },
    { guard: 'g_consent_requested.buyer_confirmed', passed: bc === null || bc === 'confirmed' },
  ]
}

export interface GConsentedCtx {
  consentInstrumentPresent: boolean
  fundsCollectedAt: IsoZ | null
}
export function gConsented(ctx: GConsentedCtx): GuardResult[] {
  return [
    { guard: 'g_consented.consent_instrument', passed: ctx.consentInstrumentPresent },
    { guard: 'g_consented.funds_collected', passed: ctx.fundsCollectedAt !== null },
  ]
}

export interface GExecutedCtx {
  now: IsoZ
  consentedAt: IsoZ
  executionConfirmation: { present: boolean; threeOps: boolean; executedAt: IsoZ | null } | null
  /** Advisory-only deadline the caller computed with `executionDeadline` (10 business days). */
  deadline: IsoDate
}
export function gExecuted(ctx: GExecutedCtx): GuardResult[] {
  const present = !!ctx.executionConfirmation?.present && !!ctx.executionConfirmation.threeOps
  const executedAt = ctx.executionConfirmation?.executedAt ?? null
  const onTime = executedAt !== null && diffDays(ctx.deadline, executedAt.slice(0, 10)) <= 0
  return [
    { guard: 'g_executed.confirmation_present', passed: present },
    // advisory: never blocks the transition, only annotates it (integrity.md: "else advisory")
    { guard: 'g_executed.within_10bd_advisory', passed: true, detail: onTime ? 'on time' : 'late (advisory only)' },
  ]
}

export interface GSettledCtx {
  payoutAt: IsoZ | null
  feeAssessmentFinalisedAt: IsoZ | null
}
export function gSettled(ctx: GSettledCtx): GuardResult[] {
  return [
    { guard: 'g_settled.payout_at', passed: ctx.payoutAt !== null },
    { guard: 'g_settled.fee_finalised', passed: ctx.feeAssessmentFinalisedAt !== null },
  ]
}

export interface GPrintedCtx {
  evidencePackComplete: boolean
  marketReferenceExists: boolean
  actorRole: string
  settledAt: IsoZ
  printedAt: IsoZ
  deadline: IsoDate
}
export function gPrinted(ctx: GPrintedCtx): GuardResult[] {
  const onTime = diffDays(ctx.deadline, ctx.printedAt.slice(0, 10)) <= 0
  return [
    { guard: 'g_printed.evidence_pack_complete', passed: ctx.evidencePackComplete },
    { guard: 'g_printed.market_reference_exists', passed: ctx.marketReferenceExists },
    { guard: 'g_printed.actor_index_admin', passed: ctx.actorRole === 'index_admin' },
    { guard: 'g_printed.within_2bd_advisory', passed: true, detail: onTime ? 'on time' : 'late (advisory only)' },
  ]
}

export interface GWithdrawnFromMatchedCtx {
  buyerDocumentedCostsPaid: boolean
  /** Founder decision 4 (0606): the buyer declined its confirmation — the buyer withdraws, at no
   *  one's cost. Absent = false. */
  buyerDeclined?: boolean
}
export function gWithdrawnFromMatched(ctx: GWithdrawnFromMatchedCtx): GuardResult[] {
  const declined = ctx.buyerDeclined === true
  return [
    {
      guard: 'g_withdrawn_from_matched.costs_paid',
      passed: ctx.buyerDocumentedCostsPaid || declined,
      ...(declined && !ctx.buyerDocumentedCostsPaid ? { detail: 'the buyer declined its confirmation' } : {}),
    },
  ]
}

export interface GSliceExpiredCtx {
  today: IsoDate
  transferBy: IsoDate
  /** SECURITY-R1 SEC-028: the slice sits at `consent_requested` with `funding_pending` and
   *  the buyer's funding window (`fundingDeadline`, two business days from the consent) has
   *  closed. The slice then expires like one past `transfer_by` — nothing was collected, no
   *  fee is due, and the reserved units go back to the listing. Absent = false. */
  fundingLapsed?: boolean
  /** Founder decision 4 (0606): the buyer's confirmation window closed with no decision (a
   *  pending or lapsed confirmation past its `due_at`). The slice expires at no cost, the units
   *  go back on offer. Absent = false. */
  confirmationLapsed?: boolean
}
export function gSliceExpired(ctx: GSliceExpiredCtx): GuardResult[] {
  const lapsed = ctx.fundingLapsed === true
  const unconfirmed = ctx.confirmationLapsed === true
  return [
    {
      guard: 'g_slice_expired.past_transfer_by',
      passed: pastTransferBy(ctx.today, ctx.transferBy) || lapsed || unconfirmed,
      ...(lapsed ? { detail: 'the buyer’s funding window closed (SEC-028)' } : unconfirmed ? { detail: 'the buyer’s confirmation window closed' } : {}),
    },
  ]
}

/** Refund/fee policy on an `expired` exit — full refund of anything collected, no fee. */
export function expiredRefundPolicy(fundsCollectedAmount: Decimal | null, zero: Decimal): { refundAmount: Decimal; fee: Decimal } {
  return { refundAmount: fundsCollectedAmount ?? zero, fee: zero }
}

export interface GRefusedCtx {
  writtenRefusalDocumentId: string | null
}
export function gRefused(ctx: GRefusedCtx): GuardResult[] {
  return [{ guard: 'g_refused.written_refusal', passed: !!ctx.writtenRefusalDocumentId }]
}

export interface GFailedExecutionCtx {
  today: IsoDate
  /** From `executionDeadline(consentedAt)` — 10 business days, computed by the caller. */
  deadline: IsoDate
  hasExecutionConfirmation: boolean
}
export function gFailedExecution(ctx: GFailedExecutionCtx): GuardResult[] {
  return [
    { guard: 'g_failed_execution.no_confirmation', passed: !ctx.hasExecutionConfirmation },
    { guard: 'g_failed_execution.past_deadline', passed: diffDays(ctx.deadline, ctx.today) > 0 },
  ]
}

export interface GRefundedCtx {
  refundIssued: boolean
  refundAmount: Decimal
  collectedAmount: Decimal
}
export function gRefunded(ctx: GRefundedCtx): GuardResult[] {
  return [
    { guard: 'g_refunded.issued', passed: ctx.refundIssued },
    { guard: 'g_refunded.full_amount', passed: ctx.refundAmount.eq(ctx.collectedAmount) },
  ]
}

export const sliceEntryGuards = {
  consent_requested: gConsentRequested,
  consented: gConsented,
  executed: gExecuted,
  settled: gSettled,
  printed: gPrinted,
  withdrawn: gWithdrawnFromMatched,
  expired: gSliceExpired,
  refused: gRefused,
  failed_execution: gFailedExecution,
  refunded: gRefunded,
} as const
