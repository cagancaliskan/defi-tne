/* The `ops.audit_event.action` catalogue.

   `AUDIT_ACTIONS_FIXED` is docs/design/panel/integrity.md §4.1, verbatim. The area blocks
   below it are the names the wave-2 packages actually write (their reports' requests, and
   what tests/unit/domain/audit/catalogue-coverage.test.ts finds in lib/, app/ and
   components/). A new audit name is added here in the same change that writes it; the
   coverage test fails otherwise.

   Enumerable families are templated from domain/enums.ts rather than hand-listed, so the
   two cannot drift: `listing.transition.<to>` per `LISTING_STATE`, `slice.transition.<to>`
   per `SLICE_STATE` (lib/actions/lifecycle/types.ts `transitionAuditAction`). `rfq.*` in
   the integrity doc is expanded to the three RFQ lifecycle actions the corpus names. */
import { LISTING_STATE, SLICE_STATE } from '@/domain/enums'

export const AUDIT_ACTIONS_FIXED = [
  'auth.sign_in',
  'auth.sign_up',
  'auth.sign_out',
  'auth.impersonate',
  'auth.impersonate.stop',
  'auth.password.forgot',
  'auth.password.reset',
  'auth.password.change',
  'auth.waitlist.verify_domain',
  'auth.waitlist.approve',
  'auth.waitlist.decline',
  'auth.invitation.create',
  'auth.invitation.cancel',
  'auth.invitation.accept',
  'auth.member.update_role',
  'auth.member.remove',
  'auth.organization.update',
  'auth.organization.set_active',
  'auth.session.revoke_others',
  'tenant.create',
  'barrier_crossing_attempt',
  'onboarding.profile',
  'onboarding.kyb.submit',
  'onboarding.providers',
  'onboarding.payout',
  'onboarding.acknowledgement.sign',
  'onboarding.domain_proof',
  'onboarding.complete',
  'connector.connect',
  'connector.probe_refuse',
  'connector.revoke',
  'connector.rotate',
  'connector.secret_read',
  'ingest.run',
  'commitment.load',
  'commitment.verify',
  'commitment.revise',
  'report.generate',
  'report.access',
  'report.revoke',
  'forecast.compute',
  'spread.compute',
  'lease.review',
  'alert.fire',
  'alert.suppress',
  'deal.stage',
  'deal.baseline_freeze',
  'recovery.record',
  'fee.compute',
  'fee.invoice',
  'fee.block',
  'attestation.poll',
  'match.create',
  'rfq.open',
  'rfq.close',
  'rfq.cancel',
  'quote.submit',
  'quote.reveal',
  'quote.accept',
  'consent.request',
  'consent.receive',
  'consent.refuse',
  'execution.confirm',
  'settlement.collect',
  'settlement.hold',
  'settlement.payout',
  'settlement.refund',
  'fee.waive',
  'evidence.complete',
  'print.enter',
  'index.point.assess',
  'index.point.publish',
  'index.point.revise',
  'index.point.suspend',
  'index.point.hold',
  'methodology.propose',
  'methodology.accept',
  'methodology.reject',
  'kyb.check',
  'kyb.tier',
  'screen.run',
  'screen.hit',
  'screen.dispose',
  'sanction.step',
  'sanction.lift',
  'payout_account.add',
  'payout_account.change',
  'halt.open',
  'halt.restore',
  'four_eyes.request',
  'four_eyes.approve',
  'barrier_read',
  'clock.override', // dev only
] as const

export type FixedAuditAction = (typeof AUDIT_ACTIONS_FIXED)[number]

/** Names the areas write beyond §4.1, grouped by the package that writes them. */
export const AUDIT_ACTIONS_AREA = {
  auth: [
    'auth.invite_member', 'auth.session.revoke',
    // The settings tabs describe one customer organisation; another kind of seat is refused
    // there and the attempt is recorded (components/auth/customer-gate.tsx).
    'settings.access_denied',
    // Round 3 · Stage 6 (lane B): /contact, signed out (lib/actions/public/leads.ts) — `lead:<id>`,
    // meta.outcome received | honeypot | email_limited.
    'public.lead.submit',
  ],
  onboarding: [
    'onboarding.access_denied', 'onboarding.profile.save', 'onboarding.kyb.liveness', 'onboarding.kyb.ubo.add', 'onboarding.payout.add',
    'onboarding.payout.change_requested', 'onboarding.provider_account.add', 'onboarding.provider_account.remove',
    // Round 4 · Part 3 (the SEAMS lane, item 3): the video check's door mailed to the person's own address
    // (lib/actions/onboarding/kyb.ts sendLivenessLinkAction) — `kyb_check:<id>`, meta.outcome queued.
    'onboarding.kyb.liveness_link',
  ],
  register: [
    // The Register is a tenant's own record; a seat whose role does not carry the area is
    // refused at the frame and the attempt is recorded (components/auth/customer-gate.tsx
    // #areaGate). The other seven areas already name theirs.
    'register.access_denied',
    'register.source.connect', 'register.source.revoke', 'register.csv', 'register.csv.validate', 'register.csv.load',
    'register.commitment.save', 'register.commitment.save.request', 'register.commitment.verify',
    'register.commitment.verify.request', 'register.lease.review', 'register.lease.review.request',
    'register.attribution.workload', 'register.attribution.workload.request', 'register.attribution.rule',
    'register.attribution.rule.request', 'register.attribution.toggle', 'register.attribution.toggle.request',
    'register.alert.acknowledge', 'register.alert.acknowledge.request', 'register.report.generate',
    'register.report.generate.request', 'register.report.revoke', 'register.report.revoke.request',
    'register.forecast.recompute', 'register.forecast.recompute.request', 'register.connector.run',
    'register.connector_refusal', 'register.export', 'settings.payout.change_request', 'settings.payout.change_requested',
    // TM4 raised from a payout change (lib/actions/{register,onboarding}/payout.ts)
    'compliance.tm_alert',
    /* Round 3 · Stage 3 (0208; lib/actions/register/department.ts): the department a commitment is
       filed under, or "No department" — `commitment:<id>`, meta.department the id or 'none'. */
    'register.commitment.department', 'register.commitment.department.request',
  ],
  desk: [
    'desk.access_denied', 'desk.friday.manual_metric_saved', 'desk.lead.note_added', 'desk.lead.auto_created',
    'desk.lead.introduced_to_matching', 'desk.deal.opened_from_lead', 'desk.deal.created', 'desk.deal.stage_advanced',
    'desk.deal.baseline_document_generated', 'desk.deal.baseline_countersigned', 'desk.deal.recovery_recorded', 'desk.deal.recovery_confirmed',
    'desk.deal.invoice_issued', 'desk.deal.closed_lost', 'desk.deal.realised', 'desk.pipeline.attested',
    'desk.pipeline.consent_prechecked', 'desk.pipeline.rejected', 'desk.matching.match_created',
    'desk.matching.match_refused', 'desk.consents.request_sent', 'desk.consents.response_recorded',
    'desk.executions.confirmed', 'desk.executions.reported_failed', 'desk.executions.checklist_incomplete',
    'desk.authorities.created', 'desk.authorities.confirmed', 'desk.authorities.deactivated', 'desk.providers.contact_recorded',
    'desk.providers.offer_ladder_logged', 'desk.providers.phase_exit_recorded', 'desk.providers.never_list_updated',
    'desk.providers.carve_out_added', 'desk.providers.carve_out_applied', 'desk.instruments.mode_changed', 'desk.reference.price_point_added',
    'desk.reference.instrument_rate_added', 'desk.reference.fx_rate_added', 'desk.renewals.observation_recorded',
    'desk.register_ops.sla_breached',
    /* Round 3 · Stage 5 (lib/actions/desk/standing-statement-action.ts): the desk lead's standing
       broker-not-principal statement — `document:<id>`, meta.validUntil and the sha256. */
    'desk.broker_statement.signed',
    /* Round 3 · Stage 6 (lane B; lib/actions/desk/enquiries.ts): Desk › Deals › Enquiries — "Invite to
       apply" and "Mark handled" on one /contact message, `lead:<id>`. */
    'desk.enquiry.invited', 'desk.enquiry.handled',
  ],
  marketSeller: [
    'market.access_denied', 'listing.wizard.commitment', 'listing.create', 'listing.sell', 'listing.provenance.declare',
    'attestation.probe_receipt', 'screen.distress_attestation', 'listing.wizard.precheck', 'listing.schedule.sign',
    'listing.delivery_start.request', 'listing.withdraw', 'listing.ask.update', 'signature.sign',
    // The Market workspace's blotter CSV (app/[locale]/(customer)/market/export/route.ts).
    'market.export',
  ],
  marketBuyer: [
    'market_buyer.browse.bid_lift', 'market_buyer.nda.accept', 'market_buyer.payment_method.add',
    // Round 3 · Stage 5 (lane B): the "Before you buy" sheet's one submit (lib/actions/market-buyer/buy.ts).
    'market_buyer.buy',
    'market_buyer.payment_method.deactivate', 'market_buyer.payment_method.verify', 'market_buyer.quote.accept',
    'market_buyer.quote.decline', 'market_buyer.rfq.cancel', 'market_buyer.rfq.create',
    /* Round 3 · Stage 6 (lane C's lib/actions/market/wants.ts; added by lane B, which edits this file):
       "capacities I want" — follow / unfollow an instrument (one switch, the guard names the row for
       what happened, as register.digest.subscribe / .unsubscribe do), and "Got it" on the bell's
       capacity row. */
    'market.want.follow', 'market.want.unfollow', 'market.want.seen',
  ],
  transfers: [
    'signature.settled_price',
    /* Round 4 · Part 3 (lane L5, migration 0053; ADR-0017 §3 decision 8): one first-party e-signature — written FIRST
       and required by adapters/real/esign.ts `sign`, on the signer's organisation's chain, `esign_envelope:<id>`, meta
       role / documentSha256 / consentTextKey; core.esign_sign stores its id on the signature row and refuses an act
       without its own. */
    'esign.sign',
  ],
  index: [
    'index.access_denied', 'index.intake.accept', 'index.intake.reject', 'index.reference.insert',
    'index.reference.hold', 'index.reference.release', 'index.series.restore_request', 'index.series.restore',
    'index.oversight.decide', 'index.entity.write', 'index.contributor.attest', 'index.coi.add',
    'index.barrier_test.record', 'index.licence.write', 'index.cessation.publish', 'index.cessation.fallback',
    'index.job.run', 'index.recompute.divergence',
    // W5-S (w5-staff-lists.md §11.2, migration 0912): an oversight member returns a restore request.
    'index.series.restore_returned',
    // Round 3 · Stage 6 (Part 4d): the index administrator opens a new series (`createSeriesAction`).
    'index.series.create',
  ],
  provider: [
    'provider.access_denied', 'provider.carve_out.propose', 'provider.carve_out.sign',
  ],
  compliance: [
    'compliance.access_denied', 'compliance.kyb.decide', 'compliance.kyb.approve', 'compliance.kyb.reject',
    'compliance.kyb.defer', 'compliance.sanctions.dispose', 'compliance.provenance.decide', 'compliance.holds.decided',
    'compliance.holds.distress_attestation_recorded', 'compliance.tm.triaged', 'compliance.tm.rule_tuned',
    'compliance.ladder.step_applied', 'compliance.ladder.lifted', 'compliance.appeals.filed',
    'compliance.appeals.decided', 'compliance.payouts.destination_changed', 'compliance.halts.halted',
    'compliance.halts.restored', 'compliance.four_eyes.requested', 'compliance.four_eyes.approved',
    'compliance.jobs.sanctions_delta', 'compliance.jobs.kyb_expired', 'compliance.jobs.halt_disclosed',
    // W5-S (w5-staff-lists.md §11.2, migration 0912): a second person returns a two-person request.
    'compliance.four_eyes.returned',
    // Round 4 · Part 3 (lane L4, migration 0916): the identity vendor's verdict recorded on a check, a video check or a
    // registry-path application — and, on a T1 check, the founder's F6 default clearing it (`autoCleared`). Staff chain.
    'compliance.kyb.vendor_verdict',
    // Round 4 · Part 3 (lane L3a, migration 0614; founder F7): the approved two-person "refund now" of a day-28
    // collection a halt covers — the approval's effect, naming the settlement and the amount (staff chain).
    'compliance.refund.now',
    // Round 4 · Part 3 (the SEAMS lane, item 8; founder F8 pending): a person records how the processor closed a dispute
    // — won (the payout may go) or lost (it may not) — naming the settlement, the outcome and the dispute id (staff chain).
    'compliance.dispute.settled',
    // Round 4 · Part 2 (debt register #68, SEC2-020): Compliance › Members searched by name or
    // organisation — the REQUIRED row before a row renders, carrying the query's keyed hash,
    // length and shape (`searchAuditFacts`), never its text; `{ outcome: 'refused', reason:
    // 'search_budget' }` when the officer's search budget is spent.
    'compliance.members.search',
  ],
  admin: [
    'admin.access_denied', 'regulator.access_denied', 'admin.orgs.suspend', 'admin.orgs.restore',
    'admin.users.set_status', 'admin.instruments.mode_changed', 'admin.flags.set', 'admin.clock.advance',
    'admin.clock.reset', 'admin.clock.set', 'admin.jobs.run_now',
    // Round 3 Part 4a: Admin › Test tools › "Run every job now" (lib/actions/admin/jobs.ts).
    'admin.jobs.run_all',
    // Round 3 · Stage 6 (Part 4d): Create organisation and Add instrument rule.
    'admin.orgs.create', 'admin.instruments.rule_added',
  ],
  report: [
    'digest.send',
  ],
  app: [
    // ERR state: one platform-chain row per unhandled server error; the boundary shows its id
    // (lib/db/request-error.ts, instrumentation.ts onRequestError).
    'app.request_error',
  ],
  /* Security round 1 (SECURITY-R1 §4, the SEC-C0 contract). Declared before their writers so
     the lanes that write them can land in any order; each line names its finding. */
  security: [
    // SEC-011 two-step sign-in (lib/actions/auth/mfa.ts): enrolment started, confirmed (on),
    // a sign-in code checked, a recovery code used, new recovery codes, turned off, and reset
    // for someone else by an owner/admin or ops_admin.
    'auth.mfa.enrol_start', 'auth.mfa.enable', 'auth.mfa.verify', 'auth.mfa.recovery_code',
    'auth.mfa.recovery_codes_regenerate', 'auth.mfa.disable', 'auth.mfa.reset',
    // SEC-011 step-up: the password (and code) confirmed (lib/actions/auth/step-up.ts).
    'auth.step_up',
    // SEC-011 / SEC-012: a Better Auth path the application closed, reached over HTTP by a
    // session that names a person (an anonymous knock stays a 404 with no row).
    'auth.http.refused',
    // SEC-033: a seat joined, on the organisation's own chain, at invitation acceptance.
    'auth.member.joined',
    // SEC-066: a person leaves an organisation themselves (not the last owner).
    'auth.member.leave',
    // SEC-014: impersonation start and stop, written to every chain the TARGET holds a seat in
    // (the operator's own chain keeps `auth.impersonate` / `auth.impersonate.stop`).
    'auth.impersonate.started', 'auth.impersonate.stopped',
    // SEC-015: the annual trading-prohibition statement, signed from Account › Security.
    'auth.trading_prohibition.sign',
    // SEC-035: a staff, index or regulator session ended for idleness or its absolute age.
    'auth.session.timeout',
    // SEC-034 / SEC-036: "This wasn't me" on an activity line, and the step-up lockout that
    // mails `security.password_attempts`.
    'security.not_me', 'security.password_attempts',
    // SEC-037: a person's name and address erased from the account (lib/actions/admin/erasure.ts).
    'admin.users.anonymise',
  ],
  /* Staff least privilege (LP-3; founder answer Q-F2, 25 Sep 2026): support finds a customer's
     people by searching — each search audited with its query and result count — and reveals one
     person's full email only by opening the row, with a reason (lib/actions/admin/users.ts). */
  leastPrivilege: [
    'admin.users.search', 'admin.users.reveal_email',
  ],
  /* Wave 2 (C0, BUILD-SPEC §3.0 and DECISIONS-SPEC §2.5): declared before their writers so the
     eight lanes can land in any order. */
  wave2: [
    // Sell screen 2's price check (W2-L4, R19): receipt → ownership poll → range → screen → precheck.
    'listing.price.check',
    // Owner authority grants (W2-L1, F1): given and taken away, on the tenant chain.
    'auth.member.grant_authority', 'auth.member.revoke_authority',
    // The terms check (W2-L6, D8): asked and withdrawn by the customer; read, confirmed and
    // returned by compliance (every read of a request's detail is audited).
    'register.terms_check.request', 'register.terms_check.withdraw', 'register.terms_check.read',
    'register.terms_check.confirm', 'register.terms_check.return',
    // Admission without a domain (W2-L7, D9, J38): the registry and identity check started.
    'auth.waitlist.representative_check',
    // A person's own-account statement at T1 (W2-L7, D10, J29).
    'onboarding.kyb.own_account',
    // The buyer's confirmation (W2-L8, D4): confirmed or declined by the buyer, and the option set.
    'slice.buyer_confirm', 'slice.buyer_decline', 'settings.buyer_confirmation.set',
  ],
  /* Security round 2 (SECURITY-R2 §4.2, the SEC2-C0 contract). Declared before their writers so
     the SR2 lanes can land in any order; each line names its finding or its B1-S item. */
  securityRound2: [
    // SEC2-010 (L1): a registration number that collides at profile save — a staff-chain row
    // beside the compliance-only `registration_collision` alert, never an applicant refusal.
    'onboarding.profile.registration_collision',
    // SEC2-003 (L6): the consent authority's evidence opened by the desk, a required row before
    // the bytes; `evidence_not_opened` reads it back before a confirmation.
    'desk.authorities.evidence_read',
    // SEC2-015 (L6): the organisations list — a search (query hash, count), one organisation
    // opened, and the interim whole list until W6 replaces the page. Each required, before rows.
    'admin.orgs.search', 'admin.orgs.view', 'admin.orgs.list',
    // SEC2-038 (L4): a seller discards an intake draft (`discardDraftAction`), freeing its units.
    'market.listing.discard',
    // B1-S N-3 (L9): the Order Form stored by the upload handler, and read back by the GET
    // handler (`{ what: 'order_form' }`; the colleague `order_form_not_opened` rule reads it).
    'register.document.upload', 'register.document.read',
    // B1-S N-7 (L3): the weekly digest turned on or off for oneself.
    'register.digest.subscribe', 'register.digest.unsubscribe',
  ],
  /* The applicant's email confirmation link (SEC-L2; founder decision 29 Sep 2026, option A;
     lib/actions/auth/email-verify.ts). `verify` and `verify_resend` are the two actions' outcome
     rows; `verify_sent` is a link issued (at sign-up or on "Send the link again") and `verified`
     the address confirmed, each with the account as its subject (`user:<id>`). */
  emailConfirmation: [
    'auth.email.verify', 'auth.email.verify_resend', 'auth.email.verify_sent', 'auth.email.verified',
  ],
  /* Departments (Round 3 · Stage 3, 0107; lib/actions/settings/departments.ts): a department made,
     renamed or archived (`department:<id>`), and a person placed in one or in none (`member:<id>`),
     each on the company's own chain by the owner or admin who did it. */
  departments: [
    'settings.department.create', 'settings.department.rename', 'settings.department.archive', 'settings.department.assign',
  ],
  /* Round 4 · Part 3 (lane L9, 0114; lib/actions/settings/tax-identity.ts): the invoice details saved — which facts are
     on file (kind, office, alias, email as booleans), never the number — on the company's chain, `tenant:<id>`. */
  taxIdentity: ['settings.tax_identity.save'],
  /* Round 4 · Part 3 (the SEAMS lane, item 9; lib/actions/settings/slack.ts): the organisation's Slack webhook saved
     (`saved` | `replaced`, never the URL) and a test message queued, on the company's chain, `tenant:<id>`. */
  slack: ['settings.slack_webhook.save', 'settings.slack_webhook.test'],
  /* Round 4 · Part 2 (W0, lane C0a). Declared before their writers so the W1 lanes can land in any
     order; each line names its lane and its debt-register row. */
  round4Part2: [
    // L-PRICES (the weekly prices email): the landing's subscribe, the confirmation link's button and
    // the unsubscribe link's button (lib/actions/public/prices.ts), `prices_subscriber:<id>`.
    'public.prices.subscribe', 'public.prices.confirmed', 'public.prices.unsubscribed',
    // L-AUTH #3 (lib/actions/auth/passkey.ts): a passkey added or removed, the sign-in challenge,
    // and a sign-in with one.
    'auth.passkey.add', 'auth.passkey.remove', 'auth.passkey.sign_in_options', 'auth.passkey.sign_in',
    // L-AUTH #47 (lib/actions/auth/recovery.ts; lib/jobs/two-step-recovery.ts): a recovery started,
    // cancelled from the mail's link, and done when the 72-hour hold ran out.
    'auth.two_step_recovery.start', 'auth.two_step_recovery.cancel', 'auth.two_step_recovery.done',
    // L-TRANSFERS #59 (lib/actions/transfers/refreeze.ts): a settled price re-frozen by the desk lead.
    'transfers.settled_price.refreeze',
    // L-TRANSFERS (a standing carve-out stands as consent): a consent recorded, `{ basis,
    // proposal_id, terms_sha256, quarter_used }`.
    'transfers.consent.recorded',
  ],
} as const

export type AreaAuditAction = (typeof AUDIT_ACTIONS_AREA)[keyof typeof AUDIT_ACTIONS_AREA][number]

/** `listing.transition.<to>`, one per `LISTING_STATE` value. */
export const LISTING_TRANSITION_ACTIONS = LISTING_STATE.map((s) => `listing.transition.${s}` as const)

export type ListingTransitionAction = (typeof LISTING_TRANSITION_ACTIONS)[number]

/** `slice.transition.<to>`, one per `SLICE_STATE` value (ADR-01: the lifecycle from `matched`). */
export const SLICE_TRANSITION_ACTIONS = SLICE_STATE.map((s) => `slice.transition.${s}` as const)

export type SliceTransitionAction = (typeof SLICE_TRANSITION_ACTIONS)[number]

export type AuditAction = FixedAuditAction | AreaAuditAction | ListingTransitionAction | SliceTransitionAction

/** The full catalogue: §4.1 first, then the areas, then the templated transitions. */
export const AUDIT_ACTIONS: readonly AuditAction[] = [
  ...AUDIT_ACTIONS_FIXED,
  ...Object.values(AUDIT_ACTIONS_AREA).flat(),
  ...LISTING_TRANSITION_ACTIONS,
  ...SLICE_TRANSITION_ACTIONS,
]

export function listingTransitionAction(to: (typeof LISTING_STATE)[number]): ListingTransitionAction {
  return `listing.transition.${to}`
}

export function sliceTransitionAction(to: (typeof SLICE_STATE)[number]): SliceTransitionAction {
  return `slice.transition.${to}`
}

export function isAuditAction(v: unknown): v is AuditAction {
  return typeof v === 'string' && (AUDIT_ACTIONS as readonly string[]).includes(v)
}
