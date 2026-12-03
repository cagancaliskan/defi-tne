/* The refusal catalogue for the seller side of the assignment market.

   A refusal is a product feature, not an error (product.md §0). The CODE and the RULE are
   identifiers, not copy: they are the same bytes in both locales, they are what the
   `audit_event` records and what a seller quotes back to us, so they live here in
   TypeScript and never in `messages/**`. Only the sentence is translated.

   Every code below is a rule the corpus wrote. Where the database refuses first (the
   `market.guard_listing` trigger in 0007 raises its own codes), the code here is the same
   word, so a refusal surfaced by the action and a refusal surfaced by the trigger read
   identically in the audit trail. */

export const MARKET_SELLER_REFUSALS = {
  // ── the perimeter tripwire (20 §10) ────────────────────────────────────
  /** Any request to list a slice for delivery at a future date. The answer is no, and the
   *  request is logged to `market.future_delivery_request_log`. */
  future_delivery_requested: '20 §10 — the market is spot; the entitlement is delivered now',

  // ── what is never a listing (20 §2; 08 §2.3; 19 R1/R2) ─────────────────
  credit_broker: '08 §2.3 — capacity acquired from a credit broker is not listable',
  promotional: '08 R2; 20 §2 — promotional, startup, trial and grant credits are never listable',
  /** No longer a sell refusal (founder, 9 Oct 2026: selling does not wait for the second
   *  person). Kept as the documented REJECTION reason compliance writes when it refuses a source
   *  declaration (lib/actions/compliance/provenance.ts; `REJECTION_FOR`). */
  unverified_commitment: '08 §2.3 — a listing stands on a source declaration compliance has not refused',
  /** B1-S N-2 (W3 A3 §5.4), narrowed 9 Oct 2026: only the terms a transfer reads (`SELL_TERMS`:
   *  committed rate, model lock) must be entered before a listing. */
  terms_not_entered: '16 §4.4 and F5; plan 3a — the committed rate and the model lock are entered before a listing',
  /** Plan 3a (founder, 9 Oct 2026): the automatic check that replaced the second person. An
   *  unverified commitment's committed rate sits inside [floor, ceiling] × the list rate
   *  (`committedRateCheck`); outside it the remedy is "Ask us to check". */
  committed_rate_out_of_range: 'plan 3a — an unchecked committed rate sits within the sanity band around the instrument list rate (20 §5)',
  class_refused_in_writing: '19 R1 — the provider has refused this class in writing',
  authority_unknown: '19 §5 — consent comes only from a name on the authority register',
  under_120_days: '20 §3 — until the consent cycle is measured we work only on commitments with 120+ days left',
  commitment_not_found: 'ADR-08; Invariant 14 — a listing names a commitment this organisation holds',
  instrument_unmapped: '20 §2 — the listing record names one of the six instruments; this commitment maps to none',
  committed_rate_missing: '20 §5 — the floor is computed from the committed rate recorded at intake (ADR-14)',
  expired_commitment: '20 §3 — a commitment past its expiry has nothing left to transfer',

  // ── the listing cap (08 §2.3) ──────────────────────────────────────────
  listing_cap_exceeded: '08 §2.3 — listed ≤ attested − already-listed − delivered',
  below_min_lot: "20 §2 — the provider's own minimum increment",
  not_divisible: '20 §2 — in Mode 1 one listing carries one slice',
  units_not_positive: '20 §2 — a slice offers a positive quantity in the instrument-native unit',

  // ── attestation (08 §2.2, §2.5) ────────────────────────────────────────
  attestation_failed: '08 §2.2 — no listing without a re-pollable delegated read-only attestation',
  attestation_stale: '08 §2.5 — an attestation older than 24 hours is not an attestation',
  key_material_refused: '08 §2.2; Invariant 1 — possession of an API key is anti-evidence: the receipt carries the response, never the key',
  probe_receipt_invalid: '08 §2.2 — a probe receipt is the signed rate-limit response the published script produces',
  probe_receipt_required: '08 §2.2 — a weak instrument needs the seller’s own signed rate-limit probe receipt',
  /** Round 4 · Part 3 (0213; the SEAMS lane, item 15): a real strong attestation asks the provider about ITS OWN id for
   *  the commitment; an Azure PTU or Bedrock provisioned-throughput commitment without one cannot be asked, and is
   *  held (not rejected) until the seller adds it in the commitment's More details. */
  provider_commitment_ref_missing: '08 §2.2; ADR-0017 §3 decision 15 — a strong attestation asks the provider about its own id for the commitment',

  // ── corridor and screen (20 §5; 08 §2.4; ADR-02, ADR-18) ───────────────
  corridor_empty: '20 §5 D10 — the floor exceeds the ceiling: no price leaves both sides better off after fees',
  stolen_inventory_red: '08 §2.4; 20 §5 — the price-floor circuit breaker',
  screen_amber_held: '08 §2.4 — the amber band is held for a four-business-hour review',
  reference_missing: '20 §5 — a corridor is never shown without its reference basis and date',
  /** The transfer walk (Z9, 10 Oct 2026): a price above the ceiling is refused at Sell, in the
   *  word the match refuses it with (0007 `market.assert_price_within_corridor`; createMatch). */
  price_outside_corridor: '20 §5 — above the ceiling the buyer pays more, all-in, than the provider’s list rate: no buyer is better off',

  // ── admission (20 §7; 08 §2.1) ─────────────────────────────────────────
  tier_required: '20 §7 — nothing is listed below KYB tier T2',
  finality_ack_missing: '20 §7 — a seller signs the acknowledgement of finality before anything is listed',
  no_trusted_payout_account: '08 §6 — a payout destination in the entity’s own name and jurisdiction',
  seller_suspended: '08 §3.4 — the seller is on the sanction ladder',

  // ── lifecycle (20 §3) ──────────────────────────────────────────────────
  transition_refused: '20 §3 — the transition-guard matrix',
  no_exit_from_state: '20 §3 — there is no exit from executed, settled or printed',
  withdraw_costs_unconfirmed: '20 §2 — a matched listing is withdrawn only by paying the buyer’s documented costs',
  /** SECURITY-R1 SEC-067: an offer is not withdrawn from under a transfer still running on it. */
  listing_has_live_slices: '20 §3 — an offer is withdrawn only once no transfer of its units is still running',

  // ── Mode 2 / Mode 3 (20 §4) ────────────────────────────────────────────
  quote_after_deadline: '20 §4 Mode 2 — a quote is refused at or after the deadline',
  quote_not_my_instrument: '20 §4 Mode 2 — a seller quotes only from a matching attested slice',
  ask_requires_posted: '20 §2 — an ask exists in Mode 3 only; Modes 1–2 carry no posted ask',
  listing_not_listed: '20 §2 — the ask is editable only while the listing is listed',

  // ── signatures ─────────────────────────────────────────────────────────
  envelope_unknown: 'critic C17 — the countersignature is an event, not a vendor’s optimism',
  not_a_signer: 'critic C17 — only a named party on the envelope may sign it',

  document_unavailable: 'critic C28 — a document is shown only when its bytes hash to the recorded sha256',
  /** W2-L5 (AM-W2-15): the bytes are hashed again at the click, and a signature is refused
   *  over bytes that no longer match the envelope's record. */
  document_changed: 'critic C28 — a signature is given only over bytes that still hash to the recorded sha256',

  // ── the wizard (product.md §4: URL-addressable steps, each server-validated) ──
  listing_not_found: 'Invariant 14 — a listing belongs to the organisation reading it',
  listing_not_draft: '20 §3 — the wizard edits a listing only while it is at intake',
  step_out_of_order: 'product.md §4 — each wizard step is validated against the steps before it',
  distress_not_required: '08 §2.4 — a distress attestation exists only for an amber hold',
  quote_rfq_not_found: '20 §4 Mode 2 — a quote answers a request this seller can see',
  /** SECURITY-R1 SEC-025: the quoted price, screened against the listing it binds to. */
  quote_price_red: '08 §2.4; ADR-02 — a price the screen reads as red is never offered or matched',
  /** SECURITY-R1 SEC-001: admin-suspended, suspended on the ladder, or an undisposed hit. */
  party_suspended: '08 §3.4; 08 §11 — trading is paused for a party that is suspended or under review',
  quote_units_exceed: '08 §2.3 — a quote never offers more than the attested slice still has available',
  rfq_not_open: '20 §4 Mode 2 — the request has closed or was cancelled',

  // ── the static permission matrix ───────────────────────────────────────
  permission_denied: 'integrity §2.3 — the static permission matrix',
  /** The seat holds the verb, but the session is an impersonation, which only reads
   *  (lib/auth/access.ts `assert`; `permissionRefusal` in ./guard). */
  impersonation_refused: '08 §6 — an impersonated session only reads: a listing, a quote or a signature is the seller’s own act, in their own session',
  /** A held session (SECURITY-R1): the Transfers actor carries the session's hold
   *  (lib/actions/transfers/actor.ts `actorHoldRefusal`); a hold that began mid-session is
   *  answered with it. Same rule as components/auth/refusals.ts. */
  mfa_required: 'SECURITY-R1 §2 SEC-011 — this role needs two-step sign-in: a password and a code from an authenticator app',
  trading_prohibition_stale: '04 §8 GOV4 — a seat acts only under a trading prohibition signed or reaffirmed in the last year',
  /** DECISIONS-SPEC D11, R32: a personal account signs personal versions of the source
   *  declaration and the transfer terms, which are not in force until counsel approves them
   *  (lib/auth/personal-texts.ts). Asked first in `declareProvenanceAction` and
   *  `signAndSubmitAction`. */
  personal_texts_pending: 'DECISIONS-SPEC §1.1 D11; R27 — the personal versions of the binding texts are not in force until counsel approves them',
  /** Round 4 · Part 2 (founder Q2, 11 Oct 2026; debt register #48): a person given a seller or
   *  trader seat, or an owner's grant, after T1 sells only once compliance clears the 0106
   *  authority review — two business days. Asked first in `sellAction`
   *  (`core.authority_review_pending`); 0113 holds `listing → listed` on the same answer. */
  authority_review_pending: 'founder Q2 (11 Oct 2026); SECURITY-R2 SEC2-006; 0106, 0113 — a person given authority after T1 trades once compliance clears the authority review, within two business days',
} as const

export type MarketSellerRefusalCode = keyof typeof MARKET_SELLER_REFUSALS

export function marketRefusalRule(code: MarketSellerRefusalCode): string {
  return MARKET_SELLER_REFUSALS[code]
}

/** The reason codes `market.listing.exit_reason` accepts (the DB `g_rejected` guard's
 *  list, which is `domain/lifecycle`'s `REJECTED_REASON_CODES`). A refusal that rejects a
 *  listing must map onto one of them; this is the mapping, in one place. */
export const REJECTION_FOR: Partial<Record<MarketSellerRefusalCode, string>> = {
  credit_broker: 'credit_broker',
  promotional: 'promotional',
  unverified_commitment: 'unverified_commitment',
  class_refused_in_writing: 'class_refused_in_writing',
  authority_unknown: 'authority_unknown',
  under_120_days: 'under_120_days',
  attestation_failed: 'attestation_failed',
  corridor_empty: 'corridor_empty',
  stolen_inventory_red: 'stolen_inventory_red',
}

/** Refusals that END a listing (a `rejected` exit) as opposed to HOLDING it where it is.
 *  The distinction is the product: a KYB tier that compliance has not yet raised, a stale
 *  poll or an amber review are "not yet", and rejecting on them would destroy the Anadolu
 *  Enerji demo (compliance approves T2 and the same listing moves on). A class refused in
 *  writing, an empty corridor, a red screen, a credit broker, promotional inventory and a
 *  term under the floor are facts that time does not repair. */
export function isTerminalRefusal(code: string): boolean {
  return ['credit_broker', 'promotional', 'class_refused_in_writing', 'under_120_days', 'term_too_short', 'attestation_failed', 'corridor_empty', 'stolen_inventory_red'].includes(code)
}

/** The reason code a terminal refusal writes into `listing.exit_reason`. */
export function rejectionReasonFor(code: string): string | null {
  if (code === 'term_too_short') return 'under_120_days'
  return isTerminalRefusal(code) ? code : null
}

export function isMarketSellerRefusalCode(v: unknown): v is MarketSellerRefusalCode {
  return typeof v === 'string' && v in MARKET_SELLER_REFUSALS
}
