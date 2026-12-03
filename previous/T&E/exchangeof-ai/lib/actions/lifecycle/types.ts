/* The transition service's vocabulary. ADR-01; 20 §3 (every state's entry condition, its
   owner and its clock); integrity.md §1.12.

   Three things live here and nowhere else:

   1. `TransitionResult` — what every caller in every package gets back. It is a
      discriminated union with a REFUSAL arm that carries a reason CODE and the corpus
      rule that produced it, because a refusal is the product working (product.md §0) and
      has to be renderable as `<Refusal reasonCode corpusRule>` without the caller
      inventing a sentence.

   2. `REASON_RULES` — the code → corpus-rule catalogue. Codes are identifiers: the same
      bytes in both locales, the same bytes in the `audit_event` row and in the
      `slice_state_event.guard_results` jsonb. Only the sentence beside them is
      translated (`messages/{en,tr}/transfers.json`). The DB guards in
      `db/migrations/0007_market.sql` raise exactly these codes in the exception DETAIL
      (`reason=<code>`), so `reasonOf()` can lift a database refusal into the same shape
      as a TypeScript one and the two halves cannot describe the same rule differently.

   3. `TransitionCtx` — the session a transition runs under. It is `SessionContext`
      (P1's `withSession`) plus the client's idempotency key and the actor's ip, which the
      audit row needs. */
import type { ListingState, SliceState } from '@/domain/enums'
import type { GuardResult } from '@/domain/lifecycle'
import type { SessionContext, Tx } from '@/lib/db/withSession'

export type LifecycleKind = 'listing' | 'slice'

/** The target state, narrowed by kind at the call site. */
export type StateOf<K extends LifecycleKind> = K extends 'listing' ? ListingState : SliceState
export type AnyState = ListingState | SliceState

export interface TransitionCtx extends SessionContext {
  /** Client-generated, per COMMON.md §9 / Invariant 23. Two calls with one key are one. */
  idempotencyKey?: string
  ip?: string | null
}

export interface TransitionOptions {
  /** Written to `exit_reason` on an exit row and to the audit detail on every row. */
  reason?: string
  /** Extra audit detail. Identifiers only — never a value, never a credential. */
  payload?: Record<string, string | number | boolean | null>
  /**
   * Run inside a transaction the caller already opened. ADR-04's "in the same
   * transaction" is the reason this exists: `fundOnConsent` writes the consent
   * instrument, collects the money and moves the slice to `consented` atomically, and
   * three separate `withSession` calls would not be atomic at all.
   */
  tx?: Tx
  /** Skip the attestation re-poll (the job already polled this cycle). 08 §2.5. */
  skipRepoll?: boolean
  /**
   * With `tx`: the audit rows this move wants written, handed back so the caller writes
   * them after ITS commit. Without a sink they are written immediately.
   */
  auditSink?: AuditIntentLike[]
}

/** `writeAudit`'s input, restated structurally so this file imports no query module. */
export interface AuditIntentLike {
  tenantId: string | null
  actorUserId: string | null
  actorRole?: string | null
  action: string
  resource?: string
  ip?: string | null
  meta?: Record<string, string | number | boolean | null>
}

export type TransitionResult =
  | {
      ok: true
      kind: LifecycleKind
      id: string
      state: AnyState
      /** Empty when the row was already in the target state (an idempotent replay). */
      guardResults: readonly GuardResult[]
      /** `ops.audit_event.id`, or null when the chain could not be written. */
      auditId: string | null
      /** True when the row was already at `to` and nothing was written. */
      alreadyThere: boolean
    }
  | {
      ok: false
      kind: LifecycleKind
      id: string
      /** The state the row is still in. */
      state: AnyState | null
      reasonCode: ReasonCode | (string & {})
      corpusRule: string
      guardResults: readonly GuardResult[]
      detail?: string
    }

export function isRefusal(r: TransitionResult): r is Extract<TransitionResult, { ok: false }> {
  return !r.ok
}

/* ── the reason catalogue ─────────────────────────────────────────────────────────────
   Every code the TypeScript guards produce and every code `market.refuse()` raises in
   0007_market.sql, with the corpus rule it enforces. Adding a guard means adding a row
   here: `tests/actions/transfers/reasons.test.ts` asserts that every guard name in
   `domain/lifecycle` resolves to a rule, so a silent "something went wrong" cannot creep
   back in. */
export const REASON_RULES = {
  // ── matrix and terminality (20 §3) ──────────────────────────────────────────────────
  transition_not_in_matrix: '20 §3; ADR-01 — the table of exits is the whole table',
  no_exit_after_executed: '20 §3 — there is no exit after executed',
  terminal_state: '20 §3 — the row has already exited',
  row_not_found: 'ADR-01 — a transition names a row that exists',

  // ── listing guards (integrity.md §1.12) ─────────────────────────────────────────────
  attestation_stale: '08 §2.5 — an attestation older than 24 hours is not an attestation',
  attestation_failed: '08 §2.5 — a hard attestation failure suspends the listing within one cycle',
  commitment_unevidenced: '16 §4.4 — the commitment carries its source document',
  commitment_unverified: '05 §2.3.3 — a second human verifies the terms before they are listable',
  kyb_failed: '08 §2.1 — a seller is T2 or above',
  no_trusted_payout_account: '08 §6 — an active payout account in the seller’s own name',
  class_refused_in_writing: '19 §2 — the provider has refused this class in writing',
  authority_unknown: '19 §5 — verbal comfort is not consent; the signer is on the register',
  provenance_missing: '08 §2.3 — a signed provenance declaration, and never from a credit broker',
  credit_broker: '08 §2.3 — inventory from a credit broker is refused',
  promotional: 'R2; 08 §2.3 — promotional, trial and grant credits are never listable',
  term_too_short: '20 §3 — until the consent cycle is measured we work 120-day terms',
  under_120_days: '20 §3 — until the consent cycle is measured we work 120-day terms',
  transfer_by_too_late: '20 §3 — transfer_by leaves the measured consent cycle before expiry',
  corridor_empty: '20 §5 — there is no price that helps both sides, and no override in v0',
  not_screened: '08 §2.4; ADR-02 — nothing is listed unscreened',
  stolen_inventory_red: '08 §2.4 — the screen returned red',
  amber_review_pending: '08 §2.4 — an amber band is held for a four-business-hour review',
  /** 0402 (plan 3b): an offer whose source declaration went to compliance waits for it to be cleared. */
  provenance_review_pending: '08 §2.3 — a source declaration under review holds the offer until compliance clears it',
  distress_attestation_missing: '08 §2.4 — an amber listing carries a signed distress attestation',
  seller_suspended: '08 §3.4 — the seller is suspended on the ladder',
  rejection_reason_unknown: '20 §3; domain/lifecycle — a rejection carries a documented reason code',
  not_yet_expired: '20 §3 — transfer_by has not passed',

  // ── match (20 §5; 08 §2.3) ──────────────────────────────────────────────────────────
  price_outside_corridor: '20 §5 — the transfer price sits inside the corridor',
  /** SECURITY-R2 SEC2-004 (0607): never the number — the desk is told only that the seller does not accept it. */
  below_seller_floor: '20 §4 Mode 1 — a match is never below the lowest price the seller signed for',
  corridor_uncomputed: '20 §5 — the corridor is computed before the listing can be matched',
  currency_mismatch: '05 §6 — the match prices in the listing’s settlement currency',
  over_reserved: '08 §2.3 — reserved units never exceed the listing',
  mode_one_slice_only: 'ADR-01 — an indivisible listing carries exactly one slice',
  listing_exceeds_attested: '08 §2.3 — the listing never exceeds the attested remaining units',
  self_match: '20 §2 — a seller may not buy its own slice',
  party_not_customer: 'Invariant 10 — T&E is never a principal; staff and index cannot trade',
  listing_not_listed: '20 §3 — a match is made against a listed offer',
  buyer_concentration: '08 §2.1 — no single buyer takes more than 20% of an instrument’s quarter',
  buyer_tier_required: '20 §7 — a buyer is T1 or above',
  buyer_payment_method_missing: 'ADR-04 — the buyer holds a verified payment method before a match',
  buyer_acknowledgement_missing: 'ADR-04; ADR-15 — the mirror-intermediation acknowledgement is signed',
  buyer_nda_missing: 'ADR-04; 20 §2 — the rate is seen under an accepted NDA',
  buyer_provider_ref_missing: '19 §2 op. 1 — the buyer names its own provider account',

  // ── consent (19 §5; 20 §3) ──────────────────────────────────────────────────────────
  consent_request_missing: '19 §5 — the consent request has been sent',
  consent_instrument_missing: '19 §5 — a signed consent instrument, from a person on the register',
  authority_not_on_register: '19 §5 — the signer is on the consent-authority register and active',
  refusal_undocumented: '19 §5 — a refusal is a written refusal, and no fee is due',
  funds_not_collected: 'ADR-04 — the money is collected on consent, in the same transaction',
  funding_failed: 'ADR-04 — a failed collection leaves the slice at consent_requested with a retry',

  // ── execution (20 §3; 19 §2) ────────────────────────────────────────────────────────
  execution_unconfirmed: '20 §3 — the provider confirms the three operations',
  execution_three_operations: '19 §2 — provisioned, billing re-attributed, obligation netted: all three',
  execution_statement_incomplete: '05 §4.4 — the provider states what it bills the buyer: an amount and its units, both or neither',
  execution_statement_invalid: '05 §4.4 — the statement\'s amount and units are plain numbers, the units above zero',
  already_executed: '20 §3 — the provider has confirmed execution',
  execution_window_open: '20 §3; integrity.md §5 choice 11 — the provider has ten business days',
  failed_execution: '20 §8 A7 — a failed execution is refunded in full and logged against the provider',

  // ── settlement (Invariant 2; 03 §5; 05 §4.4) ────────────────────────────────────────
  payout_missing: '20 §6 — the payout is made before the slice is settled',
  payout_past_deadline: '03 §5; Invariant 2 — the payout is made within 28 days of collection',
  payout_held: '08 §6 — a first payout to a new destination waits 24 hours',
  halt_open: '08 §11 — a halt covering this payout is open',
  recon_break_open: 'Invariant 22; 05 §4.4 — an unresolved break blocks this counterparty',
  fee_not_finalised: 'Invariant 2 — the fee is finalised and invoiced separately, never netted',
  settlement_missing: '05 §4.1 — there is no settlement row to pay out',
  already_paid_out: 'Invariant 23 — the payout has already been made',
  ledger_unbalanced: '05 §4.4 — every journal entry balances, in one currency',

  // ── fees (20 §6) ────────────────────────────────────────────────────────────────────
  buyer_fee_without_guarantee: '20 §6 — the buyer fee exists only where the buyer guarantee does',
  provider_share_not_native: '19 §4 rung 5 — a provider revenue share exists only at native depth',
  fee_waiver_cap: '20 §6 — the launch waiver covers the first three prints',
  invoice_currency_refused: '03 §4; Invariant 7 — a TR-resident party is invoiced in TRY with a USD reference',

  // ── evidence and print (20 §9; ADR-03) ──────────────────────────────────────────────
  evidence_pack_incomplete: '20 §9; ADR-03 — a print needs a complete evidence pack',
  no_market_reference: 'ADR-03 — the print is entered across the barrier by market.print()',
  actor_not_index_admin: 'ADR-03; ADR-10 — only the index administrator enters a print',
  already_printed: 'ADR-03 — the slice has already been printed',
  desk_principal: 'Invariant 10 — T&E is never a principal',
  broker_attestation_missing: '20 §9 — the pack carries the broker-not-principal attestation',
  settled_price_unsigned: '20 §9 — the settled price is signed by both parties',
  /** Round 3 · Stage 5 (ADR-0015; SEC2-005 for posted offers): the seller's signed ask and the
   *  buyer's order prove the price of a posted-offer trade, in place of two signatures. */
  posted_price_unproven: '20 §9; ADR-0015 — on a posted offer the signed offer’s ask and the buyer’s order name the trade price and units',
  /** SECURITY-R2 SEC2-005 (L5): settlement waits until each side has a person who can sign the
   *  settled price; a one-sided document is never created and never sealed. */
  seller_signer_missing: '20 §9; SECURITY-R2 SEC2-005 — the settled price is signed by a person at the seller as well as the buyer',
  buyer_signer_missing: '20 §9; SECURITY-R2 SEC2-005 — the settled price is signed by a person at the buyer as well as the seller',
  /** SECURITY-R2 SEC2-029 (L5): the frozen signer list is re-read against its own hash. */
  signed_copy_unreadable: '20 §9; SECURITY-R2 SEC2-029 — a signed document is read back byte for byte before it is relied on',

  // ── shared ──────────────────────────────────────────────────────────────────────────
  guard_unknown: 'integrity.md §1.12 — every transition names a guard that exists',
  moments_out_of_order: 'Invariant 3 — consented_at < executed_at < settled_at ≤ printed_at',
  not_party: 'Invariant 14 — only a party to the slice, its consent authority or the desk acts on it',
  actor_not_authority: '19 §5 — only the consent authority on the register signs or refuses',
  slice_unknown: 'ADR-01 — a transition names a slice that exists',
  not_settled: '20 §3 — a print follows settlement and nothing else',
  ubo_overlap_not_a_print: 'Invariant 10 — a trade between parties sharing a beneficial owner is recorded, never printed',
  buyer_costs_undocumented: '20 §3; ADR-18 — withdrawing after a match costs the seller the buyer’s documented costs',
  refund_missing: '20 §3 — the collected money is refunded in full before the exit completes',
  refund_not_full: '20 §3 — a refund gives back everything collected; no fee is kept',
  unverified_commitment: '08 §2.3 — a signed provenance declaration accompanies the listing',
  promotional_not_listable: 'R2; 08 §2.3 — promotional, trial and grant credits are never listable',
  commitment_not_owned: '20 §2 — a seller lists only its own commitment',
  waiver_cap: '20 §6 — the launch waiver covers the first three prints, ever',
  funding_pending: 'ADR-04 — the collection failed; the buyer retries before consent can complete',
  funding_not_pending: 'ADR-04 — there is no failed collection to retry',
  consent_already_answered: '19 §5 — the provider has already answered this request',
  payer_payment_method_missing: 'ADR-04 — the paying party holds a verified payment method',
  /** Round 4 · Part 3 (the SEAMS lane, item 5): a method is used only for money that routes to its processor
   *  (lib/actions/transfers/core/processor.ts `resolvePayer`), so the match asks for one AT the trade's processor. */
  payment_method_processor_mismatch: 'ADR-04; ADR-0017 §3 decision 5 — the buyer holds a verified payment method at the processor this trade is paid through',
  payee_account_missing: '08 §6 — the payee has an active payout account in its own name',
  /** Round 4 · Part 3 (lane L3a; deviation 1, founder F4): the money's route is read at the match. */
  payee_processor_unavailable: 'ADR-0017 §3 decision 5; deviation 1 — a Turkish payee in the USD book is paid only once iyzico confirms it settles USD to Turkey (founder F4)',
  /** Round 4 · Part 3 (0610): the processor's own switch on the payee's account. */
  payee_payouts_disabled: 'ADR-0017 §3 decision 5 — the payee’s account at the processor can receive a payout',
  /** Round 4 · Part 3 (0610): an open dispute holds the release (founder F8). */
  dispute_open: 'ADR-0017 §3 decision 5 — no payout while the payer disputes the payment at the processor',
  /** Round 4 · Part 3 (the SEAMS lane, item 8; founder F8 pending): a dispute recorded as lost is a chargeback. */
  dispute_lost: 'ADR-0017 §3 decision 5; founder F8 — no payout of money the payer’s bank took back in a lost dispute',
  /** Round 4 · Part 3 (deviation 4): the processor refused a release for a reason the catalogue has no narrower word for. */
  payout_failed: '03 §5; ADR-0017 §3 decision 5 — the processor did not make the payout; the desk retries inside the 28 days',
  state_mismatch: '20 §3 — this step belongs to a different state of the slice',
  quote_not_acceptable: '20 §4; ADR-12 — a quote is accepted after reveal and inside its 48 hours',
  execution_reported_failed: '20 §8 A7 — the provider reported a failed execution; it is logged against its record',
  permission_denied: 'integrity §2.3 — the static permission matrix',

  // ── security round 1 (SECURITY-R1 SEC-001 … SEC-067; 0604) ─────────────────────────
  /** Either party is admin-suspended, on a suspended/delisted sanction step, or holds an
   *  undisposed sanctions hit (`market.party_trading_blocked`). One neutral word for all
   *  three: the counterparty is never told which. */
  party_suspended: '08 §3.4; 08 §11 — trading is paused for a party that is suspended or under review',
  book_mismatch: '20 §7 — a TR↔TR trade clears in TRY and a cross-border trade in USD; the book is read from both parties',
  ask_changed: '20 §4 Mode 3 — a lift binds at the ask the buyer saw, never a later one',
  quote_price_red: '08 §2.4; ADR-02 — a price the screen reads as red is never offered or matched',
  document_mismatch: '19 §5; 20 §9 — a document is evidence only for its own transfer: its kind, its owner and its slice',
  consent_needs_document: '19 §5 — a consent recorded on the provider’s behalf carries the provider’s written document',
  /** Fix round (verifier 2 #6): a refusal the desk records for the provider carries the provider's own written answer. */
  refusal_needs_document: '19 §5 — a refusal recorded on the provider’s behalf carries the provider’s written response',
  second_person_required: '19 §5; 20 §3 — whoever sent the request does not record the consent, and whoever recorded the consent does not confirm the execution',
  not_a_signer: '20 §9 — the settled price is signed by the person named on it, as themselves',
  staff_is_party: 'Invariant 10; ADR-09 — a T&E seat never matches a trade for an organisation it also sits in',
  fx_rate_missing: '05 §6 — a rate in another currency is converted with a dated FX row, never assumed one to one',
  below_min_lot: '20 §2 — a slice is at least the minimum lot, unless it takes the rest of the offer',
  listing_has_live_slices: '20 §2; 08 §2.3 — an offer is not withdrawn from under a live transfer',
  /** What a customer reader sees in place of a halt or a reconciliation break on its own
   *  payout (SEC-008): the review is real, its cause is not the counterparty's to know. */
  payout_under_review: '03 §5 — a payout is made once its checks pass, inside the 28 days',
  evidence_pack_frozen: '20 §9 — a completed evidence pack is never rewritten',
  /** lib/actions/transfers/run.ts refuses every operation to an impersonated actor. */
  impersonation_refused: '08 §6 — an impersonated session only reads: a match, a signature, a collection or an exit is the person’s own act, in their own session',
  tenant_mismatch: 'Invariant 14 — a row belongs to the tenant reading it',

  // ── the buyer's confirmation (founder decision 4, D4; 0606; decisions/buyer-confirm.md §5) ──
  buyer_confirmation_pending: 'founder decision 4 — the buyer asked to confirm price and units before the provider is asked',
  buyer_confirmer_missing: 'founder decision 4 — the buyer asked to confirm, so a match needs somebody who can buy for it now',
  confirmation_not_pending: 'founder decision 4 — a confirmation is decided once, while it waits',
  confirmation_lapsed: 'founder decision 4; SEC-028 pattern — two business days without a decision end the transfer at no cost',
  terms_changed: 'founder decision 4; 20 §4 — the buyer confirms exactly the price and units it was shown',
  confirmation_text_changed: 'founder decision 4 — the buyer signs exactly the words it was shown, in their version',
  not_a_confirmer: 'founder decision 4; ADR-0003 #9 — only a person who can buy for the organisation confirms or declines',
  confirmation_terms_mismatch: 'founder decision 4; 20 §4 — a confirmation carries exactly the terms of its Mode 1 match',
  confirmation_not_required: 'founder decision 4 — a confirmation exists only when the buyer chose the option',
  confirmation_window_short: 'founder decision 4 — the buyer has the full confirmation window',
  confirmation_decided: 'founder decision 4 — a confirmation is decided once and its terms never move',
  policy_customer_only: 'founder decision 4 — only a customer organisation buys, so only it has the option',
  policy_owner_admin_only: 'founder decision 4 — an owner or an admin of the organisation changes the option',
  policy_not_the_session: 'founder decision 4 — the option is changed by the person whose session changes it',
  policy_append_only: 'founder decision 4 — every change of the option is a new row; its history is never rewritten',
  confirmer_missing: 'founder decision 4 — the option is turned on only when somebody can buy for the organisation',

  // ── Round 4 · Part 2 (W0 sentences in transfers.reason; L-TRANSFERS catalogues them) ──────
  /** 0113 (L-AUTHORITY; founder Q2): the listing → listed and slice-insert backstops. */
  authority_review_pending: 'ADR-0003 #9 amended; founder Q2 (11 Oct 2026) — trading waits until compliance has reviewed a new seller or buyer authority, within two business days',
  /** 0609: a carve-out basis requires a signed, applied standing carve-out that covers the slice. */
  carve_out_not_covering: '19 §3 Phase B — a standing carve-out stands as consent only for its provider, class and instrument, while applied, within its quarterly cap',
  /** A W0 stub that is not built yet (the refusal every Round 4 · Part 2 stub answered with). */
  not_built: 'Round 4 · Part 2 — this step is not built yet',
} as const

export type ReasonCode = keyof typeof REASON_RULES

export function corpusRule(code: string): string {
  return (REASON_RULES as Record<string, string | undefined>)[code] ?? 'integrity.md §1.12 — the transition guards'
}

export function isReasonCode(v: unknown): v is ReasonCode {
  return typeof v === 'string' && v in REASON_RULES
}

/* A Postgres error raised by `market.refuse()` carries `reason=<code>` in DETAIL and the
   code itself as the first token of the message. Lifting it here keeps one refusal shape
   for both halves of the guard: the TypeScript mirror and the database's own trigger. */
/** CHECK constraints whose name IS the rule — lifted to the reason code that names it. */
const CONSTRAINT_REASONS: Record<string, ReasonCode> = {
  settlement_payout_within_28_days: 'payout_past_deadline',
  settlement_payout_after_hold: 'payout_held',
  settlement_payout_never_netted: 'fee_not_finalised',
  execution_three_operations: 'execution_three_operations',
  slice_consent_before_execution: 'moments_out_of_order',
  slice_execution_before_settlement: 'moments_out_of_order',
  slice_settlement_before_print: 'moments_out_of_order',
  fee_provider_share_cap: 'provider_share_not_native',
  listing_desk_never_principal: 'desk_principal',
}

export function reasonOf(e: unknown): { code: string; detail: string } | null {
  if (typeof e !== 'object' || e === null) return null
  // Drizzle wraps the driver's error ("Failed query: …") and keeps the Postgres one as
  // `cause`; the reason code lives on the Postgres error.
  const cause = (e as { cause?: unknown }).cause
  if (cause && typeof cause === 'object' && !('code' in (e as object))) return reasonOf(cause)
  const err = e as { code?: string; detail?: string; message?: string; constraint_name?: string }
  if (err.code !== '23514' && err.code !== '42501') return null
  const fromDetail = err.detail?.match(/^reason=([a-z0-9_]+)$/)?.[1]
  // `market.refuse()` writes "code — message"; the older RAISEs in 0007/0009 write "code: message".
  const fromMessage = err.message?.match(/^([a-z0-9_]+)(?: — |: )/)?.[1]
  const fromConstraint = err.constraint_name ? CONSTRAINT_REASONS[err.constraint_name] : undefined
  const code = fromDetail ?? fromConstraint ?? fromMessage
  if (!code) return null
  if (err.code === '42501' && !fromMessage) return null
  return { code, detail: err.message ?? '' }
}

/** `listing.transition.<to>` / `slice.transition.<to>` — the audit action for a move. */
export function transitionAuditAction(kind: LifecycleKind, to: AnyState): string {
  return `${kind}.transition.${to}`
}
