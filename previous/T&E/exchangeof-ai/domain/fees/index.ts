/* fees — three engines, a schedule not a negotiation (20 §6; 06-v2 §1; 05 §3;
   `docs/design/panel/integrity.md` §3.8).

   The base is the face value of the slice at the committed rate — `units ×
   committed_rate` — never the transfer price. Three reasons (20 §6; 06-v2 §1): it is
   sign-independent, so the schedule survives a negative transfer price; it is
   provider-verifiable, so a provider fee share can be computed from a number the
   provider already holds; and it does not fall to zero when a slice clears near zero,
   which is exactly when the desk did the most work. `feeAssignment` therefore does not
   even take the transfer/clearing price as an input — the corridor (`domain/corridor`)
   carries the fee instead: a slice that cannot clear it is refused as
   `corridor_status = 'empty'` rather than cleared at the seller's expense (20 §5, D10).

   Rates below are [EST — FOUNDER INPUT] per 20 §6 (also `content/facts.ts` `fee.*`,
   `founderInput: true`); the band the corpus supports is 5–15% (01 L14). They are
   embedded here as literals — not read from `content/facts.ts` — because `domain/*` is
   pure and has no dependency on `content/*` (content depends on domain/enums, not the
   reverse); see this package's report for a drift risk this creates and a defect
   spotted in `content/facts.ts`'s own labelling of these same rates. */
import { Decimal, ZERO, dec, type DecimalLike } from '@/domain/decimal'
import type { DealPlay, FeeEngine, IntegrationDepth, MarketForm, PriceMode, ProvenanceTag } from '@/domain/enums'

export class NotBuilt extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'NotBuilt'
  }
}

// ── the schedule (20 §6 table) ─────────────────────────────────────────────
const SELLER_FEE_RATE: Record<PriceMode, Decimal> = {
  desk: new Decimal('0.10'), // Mode 1 · Desk
  rfq: new Decimal('0.08'), // Mode 2 · RFQ
  posted: new Decimal('0.08'), // Mode 3 · Posted/book
}
const BUYER_FEE_RATE_GUARANTEE = new Decimal('0.02') // Mode 3 only, buyer-facing execution guarantee required
const PROVIDER_SHARE_CAP_RATE = new Decimal('0.50') // ≤50% of the seller fee, native only
const WAIVER_LAUNCH_COUNT = 3 // first three prints may be waived [FOUNDER INPUT]

// ── engine selection ────────────────────────────────────────────────────────
/** `play` present ⇒ a Layer 1 Desk recovery engagement (intra-group reallocation
 *  included) — `desk_success`, regardless of `marketForm`, and never a print. Otherwise
 *  the market's own form: `assignment` ⇒ `face_value`, `standardised` ⇒ `notional_take`
 *  (2·2 DGT venue — out of scope; `feeStandardised` throws). */
export function selectEngine(marketForm?: MarketForm, play?: DealPlay): FeeEngine {
  if (play) return 'desk_success'
  if (marketForm === 'assignment') return 'face_value'
  if (marketForm === 'standardised') return 'notional_take'
  throw new Error('selectEngine: refused — no marketForm or play given to select a fee engine')
}

// ── face_value (2·1 assignment market) ──────────────────────────────────────
export interface FeeAssignmentInput {
  priceMode: PriceMode
  marketForm: 'assignment'
  integrationDepth: IntegrationDepth
  units: DecimalLike
  committedRate: DecimalLike
  /** Mode 3 only: a provider-execution guarantee is what allows the 2% buyer fee (20 §6). */
  buyerGuarantee: boolean
  /** How many of this seller's prints have already gone through (0-based). */
  waiverCount: number
}

export interface FeeAssessment {
  baseFaceValue: Decimal
  sellerFee: Decimal
  buyerFee: Decimal
  /** 50% of the (post-waiver) seller fee — the cap `providerShare` enforces, not a grant. */
  providerShareCap: Decimal
  waived: boolean
  /** The seller fee that would have applied had the launch waiver not zeroed it —
   *  logged either way (20 §6). */
  wouldHaveBeen: Decimal
}

export function feeAssignment(s: FeeAssignmentInput): FeeAssessment {
  const units = dec(s.units)
  const committedRate = dec(s.committedRate)
  // Sign-independent: face value is |units × committed_rate|, never signed by a transfer
  // price this function never receives.
  const baseFaceValue = units.times(committedRate).abs()

  const wouldHaveBeen = SELLER_FEE_RATE[s.priceMode].times(baseFaceValue)
  const waived = s.waiverCount < WAIVER_LAUNCH_COUNT
  const sellerFee = waived ? ZERO : wouldHaveBeen

  const buyerFeeRate = s.priceMode === 'posted' && s.buyerGuarantee ? BUYER_FEE_RATE_GUARANTEE : ZERO
  const buyerFee = buyerFeeRate.times(baseFaceValue)

  const providerShareCap = sellerFee.times(PROVIDER_SHARE_CAP_RATE)

  return { baseFaceValue, sellerFee, buyerFee, providerShareCap, waived, wouldHaveBeen }
}

/** Only against native operations; never a share of Register or index revenue (20 §6;
 *  19 §4 rung 5). `requestedShare` is a dollar amount, compared directly against
 *  `0.5 × sellerFee` — never a fraction. Refuses (throws) rather than silently zeroing:
 *  a non-native or over-cap request is a caller bug, not a business-as-usual 0. */
export function providerShare(sellerFee: DecimalLike, depth: IntegrationDepth, requestedShare: DecimalLike): Decimal {
  const fee = dec(sellerFee)
  const requested = dec(requestedShare)
  if (requested.isZero()) return ZERO
  if (depth !== 'native') {
    throw new Error('providerShare: refused — a provider share applies only against native integration depth (20 §6)')
  }
  const cap = fee.times(PROVIDER_SHARE_CAP_RATE)
  if (requested.gt(cap)) {
    throw new Error(`providerShare: refused — requested ${requested.toString()} exceeds the 50% cap ${cap.toString()} of the seller fee`)
  }
  return requested
}

// ── desk_success (Layer 1 Desk, 05 §3 / 06-v2 §1) ──────────────────────────
// One formula, one implementation: `domain/desk-fee` owns it (with the recompute guard,
// the frozen-baseline gate and the stage sequence that use it). The `desk_success` engine
// name this module exposes is a re-export, so the two can never drift.
export { deskFee as feeDesk, type DeskFeeResult as FeeDeskResult } from '@/domain/desk-fee'

// ── notional_take (2·2 standardised venue) — out of scope ──────────────────
export function feeStandardised(): never {
  throw new NotBuilt("market_form='standardised' out of scope (2·2 DGT venue — plan founder decisions)")
}

// ── invoicing currency (03 §4; 20 §7; plan Invariant 7) ────────────────────
export interface InvoiceCurrencyResult {
  currency: 'TRY' | 'USD'
  /** TRY invoices always carry a USD reference alongside (ADR-06; 03 §4). */
  usdRef: boolean
  invoicingEntity: 'TR' | 'US'
}

/** T&E's invoice to a TR-resident party is TRY with a USD reference; every other party
 *  is invoiced in USD (03 §4: "Your own commission invoice to a Turkish customer must
 *  also be in TRY"; plan Invariant 7). Driven by the invoiced PARTY's residency —
 *  `invoicingEntity` is carried through on the result for the audit record but does not
 *  itself change the currency in v0 (the corpus does not give a case where it would;
 *  flagged in this package's report). */
export function invoiceCurrency(partyResidency: string, invoicingEntity: 'TR' | 'US'): InvoiceCurrencyResult {
  const currency: 'TRY' | 'USD' = partyResidency === 'TR' ? 'TRY' : 'USD'
  return { currency, usdRef: currency === 'TRY', invoicingEntity }
}

// ── withdrawn-after-match buyer cost (plan ADR-18) ──────────────────────────
export interface FeeScheduleRow {
  kind: string
  value: DecimalLike
  currency: string
  tag: ProvenanceTag
  source: string
}

/** ADR-18: the withdrawn-after-match buyer cost is a `fee_schedule` ROW tagged `[EST]`,
 *  never a constant in this module — it must be read from data the caller supplies. */
export function withdrawnAfterMatchCost(schedule: readonly FeeScheduleRow[]): Decimal {
  const row = schedule.find((r) => r.kind === 'withdrawn_after_match')
  if (!row) {
    throw new Error('withdrawnAfterMatchCost: refused — no fee_schedule row for kind="withdrawn_after_match" (ADR-18)')
  }
  return dec(row.value)
}
