/* The refusal catalogue for the desk area (staff Layer 1). Mirrors components/auth/
   refusals.ts's shape (P2) but owned here (components/desk/**, docs/ownership.json
   B-desk) so the desk package does not hand-edit another package's closed enum.

   A refusal is a product feature (product.md §0): it renders in --critical with a reason
   CODE and the corpus rule it enforces, and it writes an audit_event. */
import { corpusRule } from '@/lib/actions/lifecycle/types'
import { routes, withQuery } from '@/lib/routes'

export const DESK_REFUSALS = {
  /** integrity §2.3 — the static permission matrix. */
  permission_denied: 'integrity §2.3 — the static permission matrix',
  /** 08 §6 — the seat holds the verb, but the session is an impersonation, which only reads
   *  (lib/auth/access.ts `assert`; `permissionRefusal` in lib/actions/desk/guard.ts). */
  impersonation_refused: '08 §6 — an impersonated session only reads: nothing is written in another person’s name',
  /** PRD §3 / plan Invariant 19: forecast + countersigned document + signed_at, before engagement. */
  baseline_incomplete: '05 §3 rule 1; PRD §3 CHECK baseline_before_engagement',
  /** 05 §3 rule 3: recovery evidence is never a bare assertion. */
  evidence_required: '05 §3 — a recovery event carries evidence_uri, never a bare assertion',
  /** plan Invariant 19: independent recompute, >1% discrepancy blocks issuance. */
  recompute_blocked: 'PRD §3 step 6; plan Invariant 19 — recompute discrepancy exceeds 1%',
  /** desk.deal_stage is forward-only, one step, except an exit to closed_lost. */
  stage_not_forward: '05 §3 — deal_stage is forward-only, one step at a time',
  /** 19 §5 register: a consent from a name not on the register is nothing. */
  authority_unlisted: '19 §5 — an authority not on the register is treated as verbal comfort, i.e. nothing',
  /** ADR-18 / 20 §5: the desk shows the corridor to both sides and never a reservation value or a recommended tick. */
  no_reservation_value: 'ADR-18; 20 §5 — the desk never exposes a reservation value or a recommended tick',
  /** market.instrument_rule / EXCLUDE on effective_from/effective_to. */
  overlapping_validity: '20 §9 — a bitemporal insert may not overlap an existing validity window',
  /** 08 §6: two named people, and the approver may not own the revenue line. */
  four_eyes_required: '08 §6 — four-eyes authorisation, approver distinct from requester and not the revenue owner',
  /** desk.fee_rate CHECK BETWEEN 0.05 AND 0.25. */
  fee_rate_out_of_band: 'PRD §3 CHECK — fee_rate must sit in [0.05, 0.25]',
  /** market.instrument_rule.refused_classes / provenance credit-broker auto-reject. */
  class_refused: '08 §2.3 — a refused class may not carry a desk action',
  /** SEC-006 (SECURITY-R1) — the same desk user who registered a consent authority may not
   *  also verify it; 0304's trigger holds the same rule. */
  authority_second_person: 'SEC-006 — a consent authority is confirmed by a desk person other than the one who created it',
  /** SEC-006 — confirming an authority needs the document that shows how the channel to that
   *  person was established, not another person's say-so alone. */
  authority_evidence_required: 'SEC-006 — confirming a consent authority carries its channel-evidence document',
  /** SEC-006; 19 §5 — a desk-recorded consent needs the provider's own written document, of
   *  the expected kind, owned by the slice's seller and naming this slice. Thrown by the
   *  Transfers core (lib/actions/transfers) before this package's own guard ever runs. */
  consent_needs_document: '19 §5 — a consent recorded on the provider’s behalf carries the provider’s written document',
  /** Fix round (verifier 2 #6) — a desk-recorded refusal is the provider's own written answer
   *  too, not only its acceptance. */
  refusal_needs_document: '19 §5 — a refusal recorded on the provider’s behalf carries the provider’s written response',
  /** SEC-006; 20 §3 — whoever sent the consent request does not record the answer, and
   *  whoever recorded the answer does not confirm the execution. */
  second_person_required: '19 §5; 20 §3 — whoever sent the request does not record the consent, and whoever recorded the consent does not confirm the execution',
  /** SEC-009 — an invoice bills what has come due since the last one; a second click with
   *  nothing new due is refused rather than billed again. */
  invoice_nothing_new: 'SEC-009 — an invoice covers the fee due since the last invoice; nothing already invoiced is billed twice',
  /** SEC-009 — once the customer has countersigned it, the baseline is fixed; it is never
   *  regenerated over a signed document, even from a revised forecast. */
  baseline_frozen: 'SEC-009 — a countersigned baseline is frozen and is never regenerated',
  /** SEC-009 — a recovery event needs a second desk person, the same discipline as a consent
   *  or an execution record. */
  recovery_second_person: 'SEC-009 — a recovery event is confirmed by a desk person other than the one who recorded it',
  /** 05 §3 — a recovery amount is recorded in the frozen baseline's own currency, never
   *  converted or assumed. */
  recovery_currency_mismatch: '05 §3 — a recovery event is recorded in the currency of the frozen baseline',
  /** Practical limit on the evidence upload (lib/actions/desk/guard.ts MAX_DESK_DOCUMENT_BYTES). */
  evidence_too_large: 'the desk’s evidence upload accepts a document up to 1.9 MB',
  /** Fix round (verifier 2 #4) — an invoice in another currency than the fee needs a dated FX
   *  row; never converted 1:1. */
  fx_rate_missing: '05 §6 — a rate in another currency is converted with a dated FX row, never assumed one to one',
  /** Fix round (verifier 1, defensive) — the Transfers actor now carries the session's hold
   *  (lib/actions/transfers/actor.ts `actorHoldRefusal`); a desk session held at two-step
   *  enrolment or a stale trading prohibition may do nothing through the Transfers core
   *  either, reads included. Same corpus line as components/auth/refusals.ts's own entry —
   *  one rule, wherever the code surfaces. */
  mfa_required: 'SECURITY-R1 §2 SEC-011 — this role needs two-step sign-in: a password and a code from an authenticator app',
  trading_prohibition_stale: '04 §8 GOV4 — annual reaffirmation',
  /** SLA clocks (20 §3) breached — attest/precheck/execution/print. */
  sla_breached: '20 §3 — the SLA clock for this stage has run out',
  /** desk.deal not found, or not owned by this session's visibility. */
  not_found: 'the referenced row does not exist',
  /** 19 §3 Phase B exit / 20 §5: the desk applies only a SIGNED carve-out proposal. */
  carve_out_not_signed: '19 §3; 19 §5 — a carve-out is applied only once the named authority has signed it',
  /** market.carve_out_proposal_applied_after_signed: applied_at is set once, never re-applied. */
  carve_out_already_applied: '19 §3 — this carve-out proposal is already applied',
  /** 20 §5: applying flips consent_status on the provider's currently-effective instrument_rule row(s). */
  carve_out_no_instrument_rule: '20 §5 — no currently-effective instrument_rule row for this provider (and instrument, if named) to apply the carve-out to',
  /** Founder decision 4 (0606): the buyer asked to confirm price and units before the provider
   *  is asked, and has not yet — the consent door, the guard and a trigger all refuse. Its
   *  sentence is the Transfers core's (`transfers.reason.buyer_confirmation_pending`). */
  buyer_confirmation_pending: 'founder decision 4 — the buyer asked to confirm price and units before the provider is asked',
  /** Founder decision 4: a buyer that confirms first has nobody who can buy for it now, so the
   *  desk does not match it (no seller's units are held for a window nobody could close). */
  buyer_confirmer_missing: 'founder decision 4 — the buyer asked to confirm, so a match needs somebody who can buy for it now',
  /* ── SECURITY-R2 (hand-offs H-7, H-8, H-15) ── */
  /** SEC2-025 — the desk's second-person acts (record a consent answer, record an execution,
   *  confirm an authority, confirm a recovery event, issue an invoice) ask for the password again
   *  within ten minutes (lib/auth/step-up.ts `requireStepUp`, through the desk guard's `stepUp`). */
  step_up_required: 'SEC-011; SECURITY-R2 SEC2-025 — a second-person act needs the password, and the two-step code when it is on, confirmed in the last ten minutes',
  /** SEC2-003 — the second person confirms a consent authority only after opening its channel
   *  evidence (a `desk.authorities.evidence_read` row of their own, after it was attached). */
  evidence_not_opened: 'SECURITY-R2 SEC2-003 — a consent authority is confirmed by a person who has opened its channel evidence',
  /** SEC2-003 — the confirm binds the name, role, address, provider, instrument and evidence the
   *  confirmer was shown; any of them changed since is refused. */
  authority_changed: 'SECURITY-R2 SEC2-003 — the confirmation is of the entry as shown; it changed after it was opened',
} as const

export type DeskRefusalCode = keyof typeof DESK_REFUSALS

export function deskRefusalRule(code: DeskRefusalCode): string {
  return DESK_REFUSALS[code]
}

/** `deskRefusalRule` for this package's own codes; falls back to P5-E's lifecycle
 *  catalogue (`lib/actions/lifecycle/types.ts`'s `corpusRule`) for a refusal that reached
 *  the desk through `transition()` — the pipeline/matching/consent/execution pages call
 *  into that service and must render its reasons too, not only this file's thirteen. */
export function anyRefusalRule(code: string): string {
  if (code in DESK_REFUSALS) return DESK_REFUSALS[code as DeskRefusalCode]
  return corpusRule(code)
}

/* WHERE TO GO NEXT.

   A refusal was a dead end everywhere in this area: the code, the corpus rule, an audit id,
   and nothing to press. Several of these refusals are about a fact that lives on another
   desk board — a name missing from the consent-authority register, a class the instrument
   rule refuses, a reconciliation break that blocks invoicing — so the banner can say where
   to go and not only what stopped.

   Only codes with a real destination appear. A refusal like `permission_denied` or
   `four_eyes_required` is about the seat or a second person, not a page, and gets no link
   rather than a link that leads nowhere useful.

   WAVE 6 (W6-L1, 26 Sep 2026; w6-staff-merges.md §3.1). Each destination is the board's new home:
   People who can consent is a view of Providers, the pipeline is Transfers, reconciliation is a
   view of Reports, and instrument rules are Admin › Rules (ops_admin's; the label map only offers
   a destination the seat opens). */
export const DESK_REFUSAL_REMEDY: Partial<Record<DeskRefusalCode, string>> = {
  authority_unlisted: withQuery(routes.desk.providers, { view: 'people' }),
  sla_breached: routes.desk.transfers,
  class_refused: routes.admin.rules,
  carve_out_no_instrument_rule: routes.admin.rules,
  // Signed carve-outs are put into effect beside the rules they change (LP-2, ADR-0012; Admin › Rules since W6).
  carve_out_already_applied: routes.admin.rules,
  recompute_blocked: withQuery(routes.desk.reports, { view: 'reconciliation' }),
  stage_not_forward: routes.desk.deals,
  not_found: routes.desk.root,
  /* A held session (SECURITY-R1: two-step enrolment, a stale trading prohibition) is lifted
     on the account page, whatever desk board the hold was met on. */
  mfa_required: routes.account.security,
  trading_prohibition_stale: routes.account.security,
}

export function deskRefusalRemedy(code: string): string | null {
  return (code in DESK_REFUSAL_REMEDY ? DESK_REFUSAL_REMEDY[code as DeskRefusalCode] : undefined) ?? null
}
