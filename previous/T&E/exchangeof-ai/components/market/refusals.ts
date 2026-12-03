/* The refusal catalogue for the buyer side of the Market (browse, RFQ, eligibility).

   A refusal is a product feature, not an error (product.md §0): CODE and RULE are
   identifiers — the same bytes in both locales, the same bytes in the audit row — so they
   live here, never in `messages/**`. Only the sentence is translated, keyed by the code in
   `messages/{en,tr}/market-buyer.json`.

   This catalogue covers only the refusals THIS package decides before ever reaching the
   lifecycle transition service. A refusal that comes back from `lib/actions/lifecycle/
   transition` (P5-E) already carries its own `reasonCode` + `corpusRule`
   (`lib/actions/lifecycle/types.ts` `REASON_RULES`) and is rendered with THAT pair
   directly — it is never re-encoded through this file, so the two catalogues cannot
   describe the same rule differently. */
import { REASON_RULES } from '@/lib/actions/lifecycle/types'

export const MARKET_BUYER_REFUSALS = {
  /** 20 §7 — nothing trades below T1 on the buy side. */
  tier_required: '20 §7 — a buyer is T1 or above',
  /** 20 §7 — a buyer names its own, working provider account before it can receive a slice. */
  provider_account_unverified: '20 §7 — a verified provider account is required before trading',
  /** ADR-04 — the buyer holds a verified payment method before a match. */
  payment_method_missing: 'ADR-04 — the buyer holds a verified payment method before a match',
  payment_method_unverified: 'ADR-04 — the payment method is added but not yet verified',
  /** Round 4 · Part 3 (the SEAMS lane, item 5): the core's own rule — a verified method at THIS offer's processor. */
  payment_method_processor_mismatch: REASON_RULES.payment_method_processor_mismatch,
  /** ADR-04 / ADR-15 — the mirror-intermediation acknowledgement is signed at onboarding. */
  mirror_acknowledgement_missing: 'ADR-04; ADR-15 — the mirror-intermediation acknowledgement is signed',
  /** 20 §2 — provider_billing_to_buyer is seen only under an accepted NDA. */
  nda_not_accepted: '20 §2 — the rate is seen only under an accepted NDA',
  /** 20 §4 Mode 2/3 — the instrument is priced by the desk; RFQ/posted is not open yet. */
  instrument_not_rfq: '20 §4 Mode 2 — this instrument is desk-brokered; open a request to the desk',
  instrument_not_posted: '20 §4 Mode 3 — no instrument is in posted mode yet',
  /** Invariant 4; 20 §10 — no delivery date, ever, on any request. */
  future_delivery_refused: '20 §10; Invariant 4 — a future delivery date is refused and logged',
  /** 20 §4 — the RFQ deadline has not arrived; quotes stay sealed. */
  quotes_still_sealed: '20 §4 — quotes are sealed until the deadline; only the count is shown',
  /** 20 §4 — a quote is accepted only after reveal, and only inside its 48h validity. */
  quote_not_revealed: '20 §4 — a quote is accepted only after the deadline reveals it',
  quote_expired: 'ADR-12 — the quote’s 48-hour validity window has passed',
  rfq_not_open: '20 §4 — the request has already closed or was cancelled',
  /** integrity §2.3 — the static permission matrix. */
  permission_denied: 'integrity §2.3 — the static permission matrix',
  /** 08 §6 — the seat holds the verb, but the session is an impersonation, which only reads
   *  (lib/auth/access.ts `assert`; `permissionRefusal` in ./guard). */
  impersonation_refused: '08 §6 — an impersonated session only reads: a lift, a request or an acceptance is the buyer’s own act, in their own session',
  /** ADR-08 — every action runs against the active organisation. */
  no_active_organisation: 'ADR-08 — the active organisation lives in the session',
  /* SECURITY-R1 (25 Sep 2026): four codes the Transfers core raises inside the match
     transaction and a lift or an acceptance now meets. Their rule is the core's own
     (`REASON_RULES`, lib/actions/lifecycle/types.ts) — named here so the buyer's forms can
     find them, never re-worded, so the two catalogues cannot say one rule two ways. */
  /** SEC-026 — a lift binds at the ask the buyer saw (and within its maximum total). */
  ask_changed: REASON_RULES.ask_changed,
  /** SEC-027 — a quote is accepted once, after reveal and inside its validity. */
  quote_not_acceptable: REASON_RULES.quote_not_acceptable,
  /** SEC-030 — the book is read from both parties: TR↔TR in TRY, cross-border in USD. */
  book_mismatch: REASON_RULES.book_mismatch,
  /** A suspended organisation, on either side, trades nothing until it is restored. */
  party_suspended: REASON_RULES.party_suspended,
  /* A held session (SECURITY-R1): the Transfers actor carries the session's hold
     (lib/actions/transfers/actor.ts `actorHoldRefusal`), so a lift or an acceptance met by a
     hold that began mid-session answers with it. Same rule as components/auth/refusals.ts. */
  mfa_required: 'SECURITY-R1 §2 SEC-011 — this role needs two-step sign-in: a password and a code from an authenticator app',
  trading_prohibition_stale: '04 §8 GOV4 — a seat acts only under a trading prohibition signed or reaffirmed in the last year',
  /** W2 (DECISIONS-SPEC R32; C0 hand-off to W2-L5): a personal account signs no binding text —
   *  the confidentiality agreement, the pledge — while its personal versions are pending. */
  personal_texts_pending: 'DECISIONS-SPEC §1.1 D11; R27 — the personal versions of the binding texts are not in force until counsel approves them',
  /** Round 4 · Part 2 (founder Q2, 11 Oct 2026; debt register #48): a person given a buyer or
   *  trader seat, or an owner's grant, after T1 buys only once compliance clears the 0106
   *  authority review — two business days. Asked in `buyAction`; 0113 refuses the slice insert on
   *  the same answer (`core.authority_review_pending`), whichever door writes it. Same rule as
   *  lib/actions/market-seller/refusals.ts. */
  authority_review_pending: 'founder Q2 (11 Oct 2026); SECURITY-R2 SEC2-006; 0106, 0113 — a person given authority after T1 trades once compliance clears the authority review, within two business days',
} as const

export type MarketBuyerRefusalCode = keyof typeof MARKET_BUYER_REFUSALS

export function marketBuyerRefusalRule(code: MarketBuyerRefusalCode): string {
  return MARKET_BUYER_REFUSALS[code]
}

export function isMarketBuyerRefusalCode(v: unknown): v is MarketBuyerRefusalCode {
  return typeof v === 'string' && v in MARKET_BUYER_REFUSALS
}
