/* The refusal catalogue for the compliance area (staff Layer 1). Mirrors components/desk/
   refusals.ts's shape but owned here (components/compliance/**) so this package never
   hand-edits another package's closed enum.

   A refusal is a product feature (product.md §0): it renders as one sentence
   (`compliance.shared.refused.<code>`) with the reason CODE and the corpus rule it enforces
   in a Details fold (components/app/refusal.tsx), and it writes an audit_event. */
import { corpusRule } from '@/lib/actions/lifecycle/types'

export const COMPLIANCE_REFUSALS = {
  /** integrity §2.3 — the static permission matrix. */
  permission_denied: 'integrity §2.3 — the static permission matrix',
  /** 09 §6(d) — a waitlist entry already decided may not be decided again. */
  already_decided: '09 §6(d) — a waitlist/KYB/appeal decision is made once',
  /** 08 §2.1 T2 — a bank account not in the applicant's own name/jurisdiction refuses tier grant. */
  kyb_t2_bank_mismatch: '08 §2.1 — T2 requires a bank account in the applicant’s own name and jurisdiction',
  /** 08 §2.5 — the amber hold may be released only with a signed distress attestation. */
  distress_attestation_required: '08 §2.4/§2.5 — the amber band is released only with a signed distress attestation',
  /** 08 §6 — overturning an appeal (or lifting a suspension, restoring a halt, changing a
   *  payout destination, an index override) needs an approved four-eyes action on file
   *  before the action publishes — this is the generic "not yet" refusal; the more specific
   *  same-person / revenue-owner reasons below fire once a verdict exists but disqualifies. */
  four_eyes_required: '08 §6 — four-eyes authorisation, approver distinct from requester and not the revenue owner',
  four_eyes_same_person: '08 §6 — the approver may not be the person who requested the action',
  four_eyes_revenue_owner: '08 §6 — the approver may not carry the revenue-owner tag for this line',
  four_eyes_not_requested: '08 §6 — no pending four-eyes request exists for this subject',
  /** 08 §6 — one approval authorises one change; once used it is spent (0902 four_eyes_once). */
  four_eyes_already_executed: '08 §6 — a four-eyes approval authorises one change and has already been used',
  /** 08 §6 — a newer request for the same account replaced this one, or the account's
   *  reference is no longer the one the request was made against. */
  payout_request_stale: '08 §6 — the payout change applied is the latest one the owner asked for, against the account as it stands',
  /** 08 §3.4 — the ladder step sequence is forward, one step, never skipped. */
  ladder_step_out_of_sequence: '08 §3.4 — the sanction ladder advances one step at a time',
  /** 08 §3.5 — an appeal is decided once, within the 10-business-day window, then published. */
  appeal_already_decided: '08 §3.5 — an appeal decision is made once and then published',
  /** 08 §5 TM — a transaction-monitoring alert's disposition is recorded once and triaged inside 2 business days. */
  tm_alert_already_disposed: '08 §5 — a transaction-monitoring alert’s disposition is recorded once',
  /** the referenced row does not exist, or is not in the state this action expects. */
  not_found: 'the referenced row does not exist, or is not in the expected state',
  /** 08 §6, 08 §11 — an impersonated session only reads (lib/auth/access.ts
   *  `IMPERSONATION_REFUSED_PERMISSIONS`): no four-eyes signature, and no halt either — calling
   *  a halt (lib/actions/compliance/halts.ts asserts the scope's verb) is refused the same way. */
  impersonation_refused: '08 §6; 08 §11 — an impersonated session only reads: a halt, a decision or a four-eyes signature is a named person’s own act, in their own session',
  /** SEC-011 — every four-eyes approve and every apply (payout, ladder, halt restore, appeal
   *  overturn) asks for the password again within ten minutes (lib/auth/step-up.ts
   *  `requireStepUp`; the same bytes as its `STEP_UP_RULE`, which a client bundle may not
   *  import). */
  step_up_required: 'SEC-011 — a sensitive act needs the password, and the two-step code when it is on, confirmed in the last ten minutes',
  /** SEC-052, 08 §2.4 — the distress statement is the seller's own, signed in the listing
   *  wizard; an officer can no longer record one on the seller's behalf. */
  attestation_from_seller: '08 §2.4 — the distress attestation is signed by the seller, on the seller’s own listing, never recorded by staff',
  /** A held session (lib/auth/access.ts `holdRefusal`; the Transfers actor carries it too,
   *  lib/actions/transfers/actor.ts `actorHoldRefusal`): the seat acts only once two-step
   *  sign-in is on and the trading prohibition is current. Lifted on Account › Security. */
  mfa_required: 'SECURITY-R1 §2 SEC-011 — this role needs two-step sign-in: a password and a code from an authenticator app',
  trading_prohibition_stale: '04 §8 GOV4 — a staff or index seat acts only under a trading prohibition signed or reaffirmed in the last year',
  /** 03 §5, Invariant 2 (Round 4 · Part 3, lane L3a; F7) — a two-person "refund now" applies only to the collection
   *  the clock left for a person: executed, 28 days old, neither paid out nor refunded. */
  refund_not_due: '03 §5; Invariant 2 — a refund now applies only to a collection the 28-day clock could not refund: executed, neither paid out nor refunded, at day 28',
  /** ADR-0017 §3 decision 5; founder F8 (Round 4 · Part 3, the SEAMS lane, item 8) — a dispute is recorded settled once,
   *  while it is open and the payout it holds has not gone. */
  dispute_not_open: 'ADR-0017 §3 decision 5; founder F8 — a dispute is settled once, while it is open and before the payout it holds',
  /* ── the terms check (W2-L6; DECISIONS-SPEC D8) ── */
  /** 0204 — a terms check is decided, withdrawn or superseded once. */
  request_not_open: 'DECISIONS-SPEC D8 — a terms check is decided once; this one is no longer open',
  /** 0204 — the check is of the terms the customer asked about; the commitment moved since. */
  terms_changed: 'DECISIONS-SPEC D8; 16 §4.4 — a terms check is of the terms as asked; the commitment changed since',
  /** SEC-024 — the same two rate checks the customer's own verification makes. */
  committed_rate_not_positive: '16 §4.4; SEC-024 — the committed rate is a per-unit price and must be greater than zero',
  attested_rate_implausible: 'ADR-14; 16 §4.4 — the attested rate is not smaller than the commitment amount it is a per-unit figure of',
  /* W2-L7 (25 Sep 2026). A person already on the venue is a flag on their T1 check that cannot be
     cleared (0908), and authority is proved before anything trades: a T1+ clear of a company with
     live grants needs the evidence confirmed (J41). */
  /** J31 — one person, one account: a check flagged `duplicate_identity` is declined, never cleared. */
  duplicate_identity: 'DECISIONS-SPEC §1.3 J31 — one person holds one account; a check whose identity is already on another account is declined, never cleared, and the applicant is not told why',
  /** J41 — the sole member's own declaration is confirmed against the signing-authority evidence. */
  sole_member_unconfirmed: 'DECISIONS-SPEC §1.3 J41 — before anything trades, the signing-authority evidence names the person who acts for the company on their own sign-up declaration',
  /** J41 — every grant holder is named by the signing-authority evidence. */
  authority_unconfirmed: 'DECISIONS-SPEC §1.3 J41 — before anything trades, the signing-authority evidence names everyone who can sell or buy for the company',
  /* ── SECURITY-R2 (hand-off H-15): the codes the round added to compliance's acts ── */
  /** SEC2-009 — J31 is judged on the details as they are at the decision, not as submitted. */
  identity_changed_since_submission: 'DECISIONS-SPEC §1.3 J31; SECURITY-R2 SEC2-009 — a person check is decided on the details it was opened with; details changed since are submitted again',
  /** SEC2-001 — on the registry path the company takes the registry's name; another name needs a note. */
  registry_name_mismatch: 'DECISIONS-SPEC D9; SECURITY-R2 SEC2-001 — on the registry path the company is named as the registry names it, unless the approver records why not',
  /** SEC2-010 — on the registry path the number is the one the registry checked. */
  registration_override_refused: 'DECISIONS-SPEC D9; SECURITY-R2 SEC2-010 — on the registry path the registration number is the one the registry checked',
  /** SEC2-001 — the registry names the person, but their ID document did not match. */
  representative_identity_unmatched: 'DECISIONS-SPEC D9; SECURITY-R2 SEC2-001 — the registry path proves a person: the ID document matches the officer the registry names',
  /** SEC2-030 — the J41 tick is of the holders the file showed. */
  authority_changed: 'DECISIONS-SPEC §1.3 J41; SECURITY-R2 SEC2-030 — the authority tick confirms the holders shown; who can sign or buy changed since',
  /** SEC2-007 — the checker confirms after opening the Order Form. */
  order_form_not_opened: 'DECISIONS-SPEC D8; SECURITY-R2 SEC2-007 — the terms are confirmed against the Order Form, opened by the person confirming',
  /** SEC2-023 — the party is the name the company asked under. */
  party_changed: 'DECISIONS-SPEC D8; SECURITY-R2 SEC2-023 — a terms check is of the party as it asked; a renamed company asks again',
  /** F5; B1-S N-2 — nothing is checked while a term is still to be entered. */
  terms_not_entered: 'DECISIONS-SPEC F5 — every term is entered before the terms are verified or checked',
} as const

export type ComplianceRefusalCode = keyof typeof COMPLIANCE_REFUSALS

export function complianceRefusalRule(code: ComplianceRefusalCode): string {
  return COMPLIANCE_REFUSALS[code]
}

/** `complianceRefusalRule` for this package's own codes; falls back to P5-E's lifecycle
 *  catalogue for a refusal that reached compliance through a shared primitive (e.g. a
 *  listing/slice-adjacent lifecycle reason surfaced on a compliance page). */
export function anyRefusalRule(code: string): string {
  if (code in COMPLIANCE_REFUSALS) return COMPLIANCE_REFUSALS[code as ComplianceRefusalCode]
  return corpusRule(code)
}
