/* The refusal catalogue for the Register (Layer 0).

   A refusal is a product feature, not an error (product.md §0). The CODE and the RULE are
   identifiers rather than copy — the same bytes in both locales, the same bytes in the
   audit row — so they live here and never in `messages/**`. Only the sentence is
   translated, and it is keyed by the code in `messages/{en,tr}/register.json`. */

export const REGISTER_REFUSALS = {
  /** Invariant 1 / 16 · 16 §10.3: a connector that can write is refused at the door. */
  write_capable_credential: '16 §10.3; Invariant 16 — a connector that can write, administer or bill is refused; name the narrower read-only role',
  /** Invariant 1 · 08 §2.2: an inference key is discarded, its prefix recorded. */
  request_path_key: '16 §10.3; 08 §2.2 — T&E never holds an inference key; the prefix is recorded and the value discarded',
  /** PRD §2.2.1: the scope set must be the read-only one the runbook names. */
  over_scoped_credential: 'PRD §2.2.1 — the granted scopes exceed the read-only set this adapter asks for',
  /** 16 §5.3: validation is the gate, not a warning. */
  validation_blocked: '16 §5.3 — a hard check failed; the load is the gate, not a warning',
  /** 16 §5.2: the adapter is chosen, never sniffed. */
  adapter_mismatch: '16 §5.2 — the adapter is chosen by the operator and never guessed from the file',
  /** Invariant 18 / 22: check 10 over 2% blocks the month. */
  recon_delta_blocked: '16 §3.4 item 6; Invariant 22 — the month is over the 2% reconciliation band',
  /** Invariant 18: no dollar headline without a reconciled month. */
  report_recon_required: 'Invariant 18 — a dollar headline needs a reconciled month; the delta is printed instead',
  /** 16 §6.2: fewer than 28 days of history refuses the forecast. */
  forecast_insufficient_history: '16 §6.2 — under 28 days of history strand-v0 refuses rather than extrapolates',
  /** 16 §4.4: a term carries the clause it came from, or it is unknown. */
  clause_ref_required: '16 §4.4 — every term carries the clause it came from: unknown, not a guess',
  /** 16 §4.4: the second human is a different human. */
  verifier_must_differ: '16 §4.4 — the review is a second human, never the person who entered the terms',
  /** 16 §4.4: a commitment is verified once. */
  already_verified: '16 §4.4 — this record is already verified; edit it to open a new revision',
  /** Invariant 18: the 59(b)(iv) export reads reviewed rows only. */
  lease_unreviewed: 'Invariant 18 — the uncommenced-lease export reads reviewed rows only',
  /** 05 §2.9: a revoked source is revoked; reconnect rather than reuse. */
  source_revoked: '05 §2.9 — a revoked credential is revoked; connect a new one',
  /** 20 §7: nothing is listed below T2. */
  tier_required: '20 §7 — nothing is listed below T2',
  /** The static permission matrix refused the verb. */
  permission_denied: 'integrity §2.3 — the static permission matrix',
  /** 16 §4.4 / 0005 CHECK: a term ends after it starts. */
  term_invalid: '16 §4.4; register.commitment CHECK commitment_term — ends_on must be after starts_on',
  /** The row is not this tenant's, or does not exist (RLS answers both the same way). */
  not_found: 'Invariant 14 — a row outside this organisation does not exist for this session',
  /** 16 §5.2: the file could not be read by the adapter that was chosen. */
  csv_unreadable: '16 §5.2–§5.3 — the chosen adapter could not read this file; pick the adapter, never a guess',
  /** SEC-061: the Order Form is a PDF by its own bytes, never by its name or declared type. */
  order_form_not_pdf: '16 §4.4; SEC-061 — the Order Form must be a PDF, verified from its own bytes',
  /** SEC-011: a sensitive act needs a fresh confirmation, not only a signed-in session. */
  step_up_required: 'SECURITY-R1 §2 SEC-011 — a sensitive act needs the password, and the two-step code when it is on, confirmed in the last ten minutes',
  /** SEC-004: TM4 compares the payout holder with the LIVE identity; a change to it holds the
   *  payout door shut until compliance clears the re-check. */
  identity_reverification_pending: 'SECURITY-R1 §2 SEC-004; 08 §6 TM4 — the legal name, jurisdiction or registration this compares against is being re-verified; nothing is added or requested until that clears',
  /** 08 §6 TM4: a payout destination in someone else's name is refused, not flagged. */
  payout_name_mismatch: '08 §2.1 T2; 08 §6 TM4 — a payout account must be in the entity’s own name and jurisdiction',
  /** 08 §6: a change needs a first destination to change from. */
  payout_no_account: '08 §6 — the first destination is added at onboarding; a change needs one to change from',
  /** 08 §6: one reference, one trusted account — the (tenant, reference) pair is unique. */
  payout_reference_in_use: '08 §6 — a reference is on the trusted list once; it is already another of this organisation’s accounts',
  /** The report link has been revoked or has expired. */
  report_link_gone: '16 §10.8 — a report link expires after fourteen days and can be revoked',
  /** SEC-024: a committed rate is a per-unit price, so zero or below is refused rather than
   *  saved — at save (`termsProblem`) and again at verify. */
  committed_rate_not_positive: '16 §4.4; SEC-024 — the committed rate is a per-unit price and must be greater than zero',
  /** ADR-14 / 16 §4.4: a per-unit attested rate cannot be the whole commitment (P5-A#4 /
   *  P5-F review — the shape of a total mistakenly entered into the per-unit rate field),
   *  so it never becomes an observed_bilateral reference. */
  attested_rate_implausible: 'ADR-14; 16 §4.4 — the attested rate is not smaller than the commitment amount it is a per-unit figure of; it cannot be a per-unit rate',
  /** 08 §6: an impersonated session only reads (lib/auth/access.ts, `READ_VERBS`). Every
   *  write in this area — a source connected, a commitment entered or verified, a payout
   *  change asked for — answers this code under impersonation, so its rule and sentence
   *  speak of any write, not of the payout change they were first written for (Wave 0
   *  round 4, verdict3-1 #9). Same rule as the auth catalogue's (components/auth/refusals.ts). */
  impersonation_refused: '08 §6; ADR-11 — only a customer seat is impersonated, and an impersonated session only reads: it signs, accepts and changes nothing in the customer’s name',

  /* ── the terms check and the accounting sign-off (W2-L6; DECISIONS-SPEC D8, D14, J17) ── */
  /** 16 §4.4 / D8: a colleague who authored none of its terms can verify it; we check only where
   *  nobody here can. The refusal names them (`detail`). */
  colleague_can_verify: '16 §4.4; DECISIONS-SPEC D8 — a second person here who authored none of the terms verifies them; Exchange of AI checks only where nobody can',
  /** 16 §4.4 / 0204: one open request per commitment. */
  already_requested: '16 §4.4; DECISIONS-SPEC D8 — a commitment has one open terms check at a time',
  /** 16 §4.4 / 0204: the terms are compared with the Order Form, so it must be on file. */
  commitment_unevidenced: '16 §4.4 — the terms are checked against the Order Form, which must be on file first',
  /** 0209 (founder 9 Oct 2026; Round 3 · Stage 5 lane D): the ask — the remedy for an out-of-range
   *  committed rate — is the one place the Order Form is required: the rate is checked against it. */
  order_form_required: '16 §4.4; plan 3a; 0209 — the committed rate is checked against the contract, so asking us to check needs the Order Form on file',
  /** 0204: a request is decided, withdrawn or superseded once. */
  request_not_open: 'DECISIONS-SPEC §2.6, D8 — a terms check is decided, withdrawn or superseded once',
  /** 0204: a term moved while it was being checked; the check was of the old terms. */
  terms_changed: 'DECISIONS-SPEC §2.6, D8 — a terms check is of the terms as asked; an edit ends it',
  /** D14 / J17: an owner signs off accounting checks only where the company has no active
   *  finance seat. The refusal names who reviews (`detail`). */
  finance_reviews: 'Invariant 18; DECISIONS-SPEC D14, J17 — a finance seat reviews accounting checks; an owner does only where the company has none',

  /* ── Wave 3: terms not entered yet, the per-term save, the Order Form upload (B1-C0, 26 Sep
     2026; w3-register.md §5.4; BUILD-SPEC-W3-7 V4, V5). The actions and the upload handler that
     return these are B1-S's; the words land first so every screen can say them. ── */
  /** 16 §4.4 / F5: verification, the terms check, the accounting review and selling wait for
   *  every term, entered or marked "the Order Form doesn't say" (domain/register/terms.ts). */
  terms_not_entered: '16 §4.4; plan F5, narrowed by plan 3a / 0209 — a colleague verifies and the accounting review reads every term; our terms check and a listing need only the committed rate and the model lock',
  /** The per-term save carries the version it was read at; someone saved in between. */
  commitment_changed: '16 §4.4 — every save is a revision of the version it was read at; a later save is read first, never overwritten',
  /** V4 / SR2 PR-01: the upload handler caps the Order Form's size before storing it. */
  order_form_too_large: '16 §4.4; SECURITY-R2 PR-01 — the Order Form is one signed PDF, stored only under the upload size cap',

  /* ── SECURITY-R2 (hand-off H-15): the codes the round added to the Register's acts ── */
  /** SEC2-006 — a colleague verifies only once compliance has confirmed their authority (J41). */
  verifier_unconfirmed: '16 §4.4; DECISIONS-SPEC J41; SECURITY-R2 SEC2-006 — a colleague verifies only once the signing-authority evidence has been checked for them',
  /** SEC2-027 — terms nobody here entered are checked by Exchange of AI, never by a colleague. */
  verification_needs_compliance: '16 §4.4; SECURITY-R2 SEC2-027 — terms no person here entered are checked by Exchange of AI',
  /** SEC2-007 — the capacity type follows the provider; it is never typed. */
  instrument_provider_mismatch: '16 §4.4; SECURITY-R2 SEC2-007 — a commitment is filed under its provider’s own capacity type',
  /** SEC2-022 — a returned check is asked again only after what was returned changed. */
  terms_check_returned_unchanged: '16 §4.4; DECISIONS-SPEC D8; SECURITY-R2 SEC2-022 — a returned terms check is asked again only once the commitment changed',
  /** SEC2-007 / N-11 — a colleague verifies after opening the Order Form, as compliance does. */
  order_form_not_opened: '16 §4.4; SECURITY-R2 SEC2-007 — the terms are verified against the Order Form, opened by the person verifying',
  /** 0208 (Round 3 · Stage 3): a commitment is filed under a live department only; a row under one
   *  that later ends is kept for the record, but nothing new is filed there. */
  department_archived: 'Round 3 plan Part 2; 0208 §2 — a commitment is filed under a live department; an ended one takes nothing new',
  /** SEC2-022 — asking Exchange of AI to check terms has a daily limit per organisation. */
  terms_check_ask_limit: '16 §4.4; DECISIONS-SPEC D8; SECURITY-R2 SEC2-022 — an organisation asks for a limited number of terms checks a day',
} as const

export type RegisterRefusalCode = keyof typeof REGISTER_REFUSALS

export function registerRefusalRule(code: RegisterRefusalCode): string {
  return REGISTER_REFUSALS[code]
}

export function isRegisterRefusalCode(v: unknown): v is RegisterRefusalCode {
  return typeof v === 'string' && v in REGISTER_REFUSALS
}
