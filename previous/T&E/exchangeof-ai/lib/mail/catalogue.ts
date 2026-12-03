/* THE MAIL CATALOGUE (critic B19; Round 4 · Part 3 · Stage A, lane L2 — plan "PART 3", "Mail/chat/pager"; ADR-0017 §3
   decision 4). It replaces `adapters/mock/templates.ts`, which is now a re-export of this file kept for the tests that
   still import the old path.

   IDS ONLY. The bodies live in `messages/{en,tr}/mail.json`, because every user-facing string in this product goes
   through the copy gate in both locales and a string typed into code would bypass it. What this file owns is the LIST —
   the set of templates the system is allowed to send, each with the variables its body may interpolate — and, since
   Part 3, what the dispatcher needs to know about each one:

     · `class` — `transactional` (a message the person needs because of something they did or that happened to their
       account: a reset link, a notice, a receipt) or `commercial` (a message sent to promote, under Turkish law 6563 and
       the İYS register: the weekly prices email). A commercial mail goes out on the broadcast stream, carries a one-click
       List-Unsubscribe header, and is HELD for a recipient in Türkiye until the İYS registration exists (connect-list
       row 8). Which mails are commercial is F31's (counsel); the default here is "only the weekly prices email",
       pending the founder's line.
     · `sealedVars` — the variables that carry a bearer secret (a reset, invitation, confirmation, unsubscribe or
       recovery-cancel link: whoever holds it acts for the addressee). The outbox row keeps the body rendered with those
       values MASKED (lib/queries/auth/redact-links.ts keeps the link's shape and drops its key); the true values travel
       only inside `ops.outbox_message.sealed_vars`, envelope-encrypted (lib/crypto/envelope.ts), until the dispatcher
       sends the mail and nulls them (lib/mail/outbox.ts, lib/mail/dispatch.ts; debt register #79).
     · `unsubscribe` — for a commercial mail, the variable whose TRUE value is the List-Unsubscribe link.

   Numbers reach a body only as `{value}` placeholders already formatted by fmt-v0 (ADR-19), which is why every `vars`
   entry below is a string. */

/** Why a mail is sent (see the header). */
export type MailClass = 'transactional' | 'commercial'

export interface MailTemplate {
  id: string
  /** Where it comes from, so the reviewer can find the rule that makes it exist. */
  source: string
  /** The variable names the body may use. `{value}`-style, pre-formatted strings. */
  vars: readonly string[]
  /** transactional | commercial (the stream, the List-Unsubscribe header, the İYS hold). */
  class: MailClass
  /** The variables that carry a bearer secret: masked in the outbox row, sealed until sent. A subset of `vars`. */
  sealedVars: readonly string[]
  /** A commercial mail's unsubscribe link variable (List-Unsubscribe, one click). */
  unsubscribe?: string
}

type Options = { class?: MailClass; sealed?: readonly string[]; unsubscribe?: string }

function t(id: string, source: string, vars: readonly string[], opts: Options = {}): MailTemplate {
  const out: MailTemplate = { id, source, vars, class: opts.class ?? 'transactional', sealedVars: opts.sealed ?? [] }
  if (opts.unsubscribe) out.unsubscribe = opts.unsubscribe
  return out
}

/** Every template the system may send. `messages/{en,tr}/mail.json` hold one body per id. */
export const MAIL_TEMPLATES: readonly MailTemplate[] = [
  // ── account and access (ADR-11; founder decision "Signup") ──
  // SEC-L2 (founder decision 29 Sep 2026, option A): the receipt carries the one-time link that
  // confirms the address — approval refuses an unconfirmed one (SEC-040). `verifyUrl` is masked
  // before the outbox row is written (lib/queries/auth/redact-links.ts).
  t('waitlist.received', 'founder decision: open signup → waitlist; SEC-L2 confirmation link', ['name', 'company', 'verifyUrl'], { sealed: ['verifyUrl'] }),
  // SEC-L2: the same link on its own — "Send the link again" on the Waitlist page.
  t('auth.verify_email', 'SEC-L2: the applicant confirms their email address before approval (SEC-040)', ['name', 'verifyUrl'], { sealed: ['verifyUrl'] }),
  t('waitlist.approved', 'founder decision: desk/compliance approves → T0 Reader', ['name', 'inviteUrl']),
  t('waitlist.declined', 'founder decision: waitlist triage', ['name', 'reason']),
  // Round 3 · Stage 6 (lane B; plan Part 5a): /contact. The receipt carries NO link and says the same
  // whether or not the address is known anywhere; the invitation carries the plain sign-up page,
  // which opens nothing by itself (an application is reviewed like any other).
  t('lead.received', 'plan Part 5a: a /contact message or a waitlist request is received — no link', ['name', 'kind']),
  t('lead.invite', 'plan Part 5a: the desk invites a /contact sender to request access', ['name', 'signupUrl']),
  t('invitation.sent', 'ADR-11 sendInvitationEmail', ['inviterName', 'orgName', 'role', 'inviteUrl'], { sealed: ['inviteUrl'] }),
  // `expiresAt` left the list with SECURITY-R1 SEC-003: Better Auth stamps the token's expiry
  // on the wall clock, which the business clock cannot restate truthfully, and no caller ever
  // passed it — the body printed a literal `{expiresAt}`. The body now says the link stops
  // working an hour after the message was sent.
  t('password.reset', 'Better Auth', ['name', 'resetUrl'], { sealed: ['resetUrl'] }),
  t('kyb.decision', '08 §2.1 KYB tiers', ['orgName', 'tier', 'outcome', 'nextStep']),
  t('credential.rotation_due', '16 §10.2 180-day rotation', ['provider', 'accountName', 'rotatedAt']),

  // ── the eight alert types (PRD §2.8, `domain/enums` ALERT_TYPE) plus the Azure cliff
  //    bucket (Invariant 21) and the weekly digest ──
  t('alert.strand_risk_opened', 'PRD §2.8', ['commitment', 'value', 'observedAt']),
  t('alert.strand_risk_critical', 'PRD §2.8; CCs the finance role', ['commitment', 'value', 'lockDate']),
  t('alert.strand_lock_imminent', 'PRD §2.8; strand-v0 lock date', ['commitment', 'lockDate', 'value']),
  t('alert.commitment_expiring', 'PRD §2.8; Azure cliff buckets cliff-90/30/7 (Invariant 21)', ['commitment', 'endsOn', 'bucket', 'value']),
  t('alert.run_rate_break', 'PRD §2.8', ['workload', 'value', 'observedAt']),
  t('alert.price_change_detected', 'PRD §2.8', ['model', 'oldValue', 'newValue', 'effectiveFrom']),
  t('alert.ingest_stale', 'PRD §2.8; also pages ops.internal_alert', ['provider', 'lastSuccessAt']),
  t('alert.substitution_signal', 'PRD §2.8; the served-provider column', ['model', 'servedProvider', 'value']),
  t('digest.weekly', 'PRD §6 weekly digest, Monday 08:00 tenant-local', ['periodStart', 'periodEnd', 'headline', 'decile']),
  t('recon.blocked_month', 'Invariant 22; the >2% block the report refuses to headline', ['month', 'value', 'band']),

  // ── the assignment market (20 §3, §4, §8) ──
  t('consent.request', '20 §8 A3; the consent request letter', ['sliceRef', 'buyerName', 'sellerName', 'instrument', 'units']),
  t('consent.schedule_attached', '20 §9 evidence pack item', ['sliceRef', 'documentName']),
  t('consent.received', '20 §3', ['sliceRef', 'providerName', 'consentedAt']),
  t('consent.refused', '20 §3 exit `refused`', ['sliceRef', 'providerName', 'reason']),
  t('quote.revealed', '20 §4 Mode 2, validity from reveal', ['rfqRef', 'validUntil']),
  t('funds.collected', 'ADR-04 fundOnConsent', ['sliceRef', 'value', 'collectedAt']),
  t('payout.sent', '20 §3; Invariant 2', ['sliceRef', 'value', 'paidAt']),
  t('payout.refunded', '20 §3 refunds', ['sliceRef', 'value', 'reason']),
  t('fee.invoice_issued', '20 §6 fee invoiced separately', ['invoiceNumber', 'value', 'currency', 'dueAt']),
  t('execution.failed', '20 §3 exit `failed_execution`', ['sliceRef', 'providerName', 'reason']),

  // ── governance and controls (08 §6, §11) ──
  t('four_eyes.requested', '08 §6 four-eyes', ['kind', 'subjectRef', 'requestedBy']),
  t('four_eyes.approved', '08 §6 four-eyes', ['kind', 'subjectRef', 'approvedBy']),
  t('halt.notice', '08 §11 CB4: affected members within four hours', ['scope', 'haltedAt', 'whatItMeans']),
  t('report.link_issued', '16 §10.8 report links, 14-day expiry', ['reportName', 'url', 'expiresAt'], { sealed: ['url'] }),
  t('report.link_revoked', '16 §10.8', ['reportName', 'revokedAt']),

  // ── security notices (SECURITY-R1 SEC-034; sent only through lib/notify/security.ts) ──
  //    Two sentences each — what happened and when, then "if this wasn't you" — in the
  //    recipient's own locale, with no link to follow: the reader opens Exchange of AI
  //    themselves. `time` is a fmt-v0 `stamp`; `name` is the recipient.
  t('security.new_sign_in', 'SEC-034: a sign-in from a device not seen in thirty days', ['name', 'time', 'device']),
  t('security.password_changed', 'SEC-034: the password was changed or reset', ['name', 'time']),
  t('security.sessions_ended', 'SEC-034: sessions were ended', ['name', 'time']),
  t('security.two_step_changed', 'SEC-011, SEC-034: two-step sign-in turned on or off, codes renewed, or reset', ['name', 'time']),
  t('security.password_attempts', 'SEC-011: five wrong confirmations in fifteen minutes', ['name', 'time']),
  t('security.account_suspended', 'SEC-001, SEC-034: the account was suspended', ['name', 'time']),
  t('security.member_invited', 'SEC-034: a seat was offered in the organisation', ['name', 'orgName', 'memberEmail', 'actorName', 'time']),
  t('security.member_joined', 'SEC-033, SEC-034: an invitation was accepted', ['name', 'orgName', 'memberName', 'time']),
  t('security.member_removed', 'SEC-034: a seat was removed', ['name', 'orgName', 'memberName', 'actorName', 'time']),
  t('security.member_role_changed', 'SEC-034: a seat changed role', ['name', 'orgName', 'memberName', 'actorName', 'time']),
  t('security.owner_changed', 'SEC-034: an owner seat was given, changed or removed', ['name', 'orgName', 'memberName', 'actorName', 'time']),
  t('security.payout_change_requested', 'SEC-007, SEC-034: a payout destination change was requested', ['name', 'orgName', 'actorName', 'time']),
  t('security.payout_change_applied', 'SEC-007, SEC-034: a payout destination change took effect', ['name', 'orgName', 'time']),
  t('security.org_identity_changed', 'SEC-004, SEC-034: the legal identity of the organisation changed', ['name', 'orgName', 'actorName', 'time']),
  t('security.impersonation_started', 'SEC-014, SEC-034: Exchange of AI support opened an account read-only', ['name', 'orgName', 'memberName', 'time', 'supportReason']),

  // ── the audit chain's interim anchor (SECURITY-R1 SEC-032; sent only by lib/jobs/audit.ts
  //    `sendAnchor`, to the operating desk's compliance seats and AUDIT_ANCHOR_TO) ──
  //    `digest` is the sha256 of every chain head; `chains` a fmt-v0 count. Hourly, and only
  //    when a head moved (the outbox key is the digest), until a KMS-signed head in
  //    object-locked storage replaces it (debt #5; founder question 13).
  // Fix round (verifier 3 #3): the heads themselves travel in the mail (`heads`), not only their
  // digest — the list kept in the database is exactly what its attacker can rewrite.
  t('audit.anchor', 'SEC-032: the hourly audit chain heads, fixed outside the database', ['time', 'chains', 'digest', 'heads']),

  // ── Wave 2 (C0; DECISIONS-SPEC §2.5, J27): every new template, declared once so the lanes that
  //    send them land in any order. No mail carries a price or a counterparty's name. ──
  // Owner authority grants (W2-L1, F1): every owner is told.
  t('authority.granted', 'ADR-0003 #9 (W2 F1): an owner gave the sign or buy authority; every owner is told', ['byName', 'memberName', 'orgName', 'authority']),
  t('authority.revoked', 'ADR-0003 #9 (W2 F1): an owner took the sign or buy authority away; every owner is told', ['byName', 'memberName', 'orgName', 'authority']),
  // The terms check (W2-L6, D8): to the person who asked.
  t('terms_check.confirmed', 'DECISIONS-SPEC D8: compliance checked a commitment against its Order Form', ['commitment']),
  t('terms_check.returned', 'DECISIONS-SPEC D8: compliance could not confirm a commitment; the reason is on its page', ['commitment']),
  // The buyer's confirmation (W2-L8, D4): to the people who can buy for the buyer; the seller's
  // sign holders are told only that the buyer did not go ahead.
  // Round 4 · Part 2 (#49): the four mails that speak of "nobody" or "your company" carry `audience`
  // ('personal' | 'company'), so a personal account never reads "your company": the body holds an
  // `{audience, select, personal {…} other {…}}` branch (adapters/mock/interpolate.ts resolves it; a
  // missing `audience` reads as `other`). `transfer.ended_before_consent` has no such wording and
  // ignores it.
  t('transfer.matched', 'DECISIONS-SPEC D4: a Mode 1 match, the buyer\'s option off — information only, no price', ['name', 'instrument', 'audience']),
  t('transfer.confirm_requested', 'DECISIONS-SPEC D4: a Mode 1 match waits for the buyer\'s confirmation', ['name', 'instrument', 'dueAt', 'audience']),
  t('transfer.confirm_due', 'DECISIONS-SPEC D4; founder Q-F5: the three reminders — one business day, four hours and one hour before the deadline', ['name', 'instrument', 'dueAt', 'audience']),
  t('transfer.confirm_lapsed', 'DECISIONS-SPEC D4: nobody confirmed in time; the transfer ended at no cost', ['name', 'instrument', 'audience']),
  t('transfer.ended_before_consent', 'DECISIONS-SPEC D4: to the seller — the buyer declined or let it lapse, one neutral sentence', ['name', 'instrument']),
  // The option itself, through lib/notify/security.ts: owners and admins, cannot be turned off.
  t('security.buyer_confirmation_changed', 'DECISIONS-SPEC D4: the buyer-confirmation option was turned on or off', ['name', 'orgName', 'actorName', 'time']),
  // ── Round 3 · Stage 6 (lane C, 0915 `market.want`): "capacities I want". One mail per follower
  //    per event, at most one a day per follow (lib/market/wants.ts). Names the instrument and
  //    links to the Market opened on it — never a party, a price or a quantity. ──
  t('want.offered', 'Round 3 Stage 6 (plan Part 4d): an instrument a buyer follows was offered', ['name', 'instrument', 'url']),
  t('want.asked', 'Round 3 Stage 6 (plan Part 4d): an instrument a seller follows was asked for', ['name', 'instrument', 'url']),
  // ── Round 4 · Part 2 (W0 · C0b): the prices email, two-step recovery, consent by carve-out ──
  // The weekly prices email (plan Part 2 "The weekly prices email"): to a subscriber, who has no
  // account and no name. `confirmUrl` and `unsubscribeUrl` carry a one-time token and are masked
  // before the outbox row is written (lib/queries/auth/redact-links.ts); `seriesLines` is one line per
  // published series, formatted through lib/fmt (value, kind word, as-of UTC date) — the one variable
  // besides `heads` that keeps its line breaks (adapters/mock/interpolate.ts STRUCTURED_VARS).
  t('prices.confirm', 'Part 2 prices email: the double opt-in link, 48 hours, one use', ['confirmUrl'], { sealed: ['confirmUrl'] }),
  t('prices.weekly', 'Part 2 prices email: Mondays 07:00 UTC, each published series once, only in a week with something published', ['weekOf', 'seriesLines', 'url', 'unsubscribeUrl'], { class: 'commercial', sealed: ['unsubscribeUrl'], unsubscribe: 'unsubscribeUrl' }),
  // Two-step recovery from a lost phone (#47; founder Q-F7: video check + 72 h hold). To the account's
  // own address. `cancelUrl` carries a one-time token and is masked like the others.
  t('two_step.recovery_started', '#47: a recovery of two-step sign-in began; it completes after the 72-hour hold unless cancelled', ['name', 'time', 'doneAt', 'cancelUrl'], { sealed: ['cancelUrl'] }),
  t('two_step.recovery_done', '#47: the hold ended and two-step sign-in was turned off', ['name', 'time']),
  t('two_step.recovery_cancelled', '#47: the recovery was cancelled with the link', ['name', 'time']),
  // Consent recorded by a standing carve-out (0609; plan Part 2 "A standing carve-out stands as consent"):
  // to the authority on the provider's register, in place of a request. No price, no counterparty.
  t('consent.recorded_by_carve_out', '0609: consent to this transfer stands under the standing carve-out the provider signed — a notice, no answer needed', ['sliceRef', 'providerName', 'signedOn', 'instrument', 'units']),
  // ── Round 4 · Part 3 (lane L3b; plan "Payments": `authentication_required` → pending + actionLink by mail and a Home
  // row). To the payer organisation's buying seats, once per collect operation. `url` is the app's own door
  // (`/go/payment-action?id=<slice>`), which opens nothing without a signed-in seat that may pay — no secret, so
  // nothing to seal. The processor's page is never linked directly.
  t('payment.action_required', 'Part 3 "Payments" (ADR-0017 §3): a collection the payer\'s bank wants confirmed (3-D Secure) — the door to the processor\'s page', ['name', 'instrument', 'url']),
  // ── Round 4 · Part 3 (the SEAMS lane, item 3; lane L4's hand-over): "Send the link to my phone" on the verify sheet's
  // video step. To the signed-in person's own address, once per check per day. `url` is the app's own door
  // (`/go/liveness?id=<check>`), which signs the person in and checks the check is theirs before the vendor's session
  // starts — no secret, so nothing to seal (lib/identity/liveness-link.ts).
  t('identity.liveness_link', 'Part 3 "Identity" (ADR-0017 §3 decision 6): the video check\'s door, mailed to the person to open on a phone', ['name', 'url']),
] as const

export const MAIL_TEMPLATE_IDS: readonly string[] = MAIL_TEMPLATES.map((x) => x.id)

const BY_ID = new Map(MAIL_TEMPLATES.map((x) => [x.id, x]))

export function mailTemplate(id: string): MailTemplate | undefined {
  return BY_ID.get(id)
}

/** The templates of one class. */
export function templatesOfClass(c: MailClass): readonly MailTemplate[] {
  return MAIL_TEMPLATES.filter((x) => x.class === c)
}

// Defined in adapters/errors.ts.
export { UnknownTemplateError } from '@/adapters/errors'
