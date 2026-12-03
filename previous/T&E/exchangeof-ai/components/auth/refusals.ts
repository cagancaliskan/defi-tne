/* The refusal catalogue for auth, onboarding and settings.

   A refusal is a product feature, not an error (product.md §0): it renders in --critical
   with a reason CODE and the corpus rule it enforces, and it writes an `audit_event`. The
   CODE and the RULE are identifiers, not copy — they are the same bytes in both locales,
   they are what the audit row records and what a reader quotes back to us — so they live
   here in TypeScript and never in `messages/**`. Only the sentence is translated. */

export const AUTH_REFUSALS = {
  /** 08 §2.1; DECISIONS-SPEC D9 (W2): a free-mail address never proves a company — a company
   *  proves its own domain or passes the registry and identity check; a person applies with any
   *  address, for a personal account. */
  free_mail_domain: '08 §2.1; DECISIONS-SPEC §1.1 D9 — a free-mail address never proves a company: a company proves its own domain or passes the registry and identity check',
  /** ADR-09 / integrity §2.4: no shared personnel across the barrier. */
  org_type_exclusivity: 'ADR-09; 04 §8 GOV3 — no shared personnel',
  /** GOV3: an operating seat may not read the index administrator. */
  barrier_crossing: '04 §8 GOV3 — the information barrier is physical',
  /** GOV4: the trading prohibition is reaffirmed annually. */
  trading_prohibition_stale: '04 §8 GOV4 — annual reaffirmation',
  /** ADR-11: organisations are created by createTenant() only. */
  org_creation_refused: 'ADR-11 — an organisation is created by waitlist approval, invitation or seed',
  /** PRD §2.9: a lockout, and no account enumeration. */
  sign_in_locked: 'PRD §2.9 — lockout after repeated failures',
  /** An invitation is single-use and short-lived. */
  invitation_expired: 'ADR-11 — an invitation expires 48h after it is sent',
  /** 08 §2.1 T2 / TM4: payout account in the entity's own name and jurisdiction. */
  payout_name_mismatch: '08 §2.1 T2 — payout account in the entity’s own name and jurisdiction',
  /** 08 §6: two named people for a payout destination change. */
  payout_change_four_eyes: '08 §6 — four-eyes authorisation on a payout destination',
  /** 08 §2.1: residency drives the settlement currency rule. */
  residency_required: '20 §7; 03 §4 — residency decides the settlement currency',
  /** An organisation keeps at least one owner. */
  last_owner: 'ADR-11 — an organisation keeps at least one owner',
  /** The permission matrix refused the verb. */
  permission_denied: 'integrity §2.3 — the static permission matrix',
  /** 20 §7: listing needs T2. */
  tier_required: '20 §7 — nothing is listed below T2',
  /** 09 §6(d) / product.md §1.1: the decision rests on the application, and an application
   *  that names no organisation or no country of residence cannot be approved into a
   *  tenant — `core.tenant.jurisdiction` and `display_name` are NOT NULL. */
  waitlist_application_incomplete: '09 §6(d); product.md §1.1 — the application declares the organisation and its country',
  /** 08 §2.1: the entity profile is complete before the KYB ladder is climbed. */
  profile_incomplete: '08 §2.1 — the registered address is declared before a KYB case opens',
  /** 08 §6 / ADR-11: only a customer seat is impersonated, and an impersonated session
   *  neither signs a four-eyes step nor adds or changes a payout destination. */
  impersonation_refused: '08 §6; ADR-11 — only a customer seat is impersonated, and an impersonated session only reads: it signs, accepts and changes nothing in the customer’s name',
  /** ADR-09 / 0100: a seat carries one role of its own organisation's type. */
  role_not_in_org: 'ADR-09; ADR-0003 #9 — a seat holds one role of its own organisation’s type',
  /** ADR-11: an owner seat is given, changed or removed by an owner. */
  owner_by_owner_only: 'ADR-11; ADR-0003 #9 — only an owner makes, changes or removes an owner',

  /* ── SECURITY-R1 (25 Sep 2026, W1-L3) ─────────────────────────────────────────────────
     The codes the security round's server lanes began answering with before this catalogue
     knew them. Until they were here, `refusalRule()` answered undefined for each and the
     actions widened the type by hand (`'…' as string as AuthRefusalCode`); those casts are
     harmless now and go when their files are next touched. The citation is the finding's own
     id in the security round's synthesis (SECURITY-R1 §2), beside the corpus rule it enforces
     where there is one. */

  /** SEC-011: a sensitive act needs a fresh confirmation (lib/auth/step-up.ts). */
  step_up_required: 'SECURITY-R1 §2 SEC-011 — a sensitive act needs the password, and the two-step code when it is on, confirmed in the last ten minutes',
  /** SEC-011: the confirmation itself was wrong. */
  step_up_failed: 'SECURITY-R1 §2 SEC-011 — confirming needs the account’s own password, and the two-step code when it is on',
  /** SEC-011 / SEC-012: five wrong confirmations in fifteen minutes. */
  step_up_locked: 'SECURITY-R1 §2 SEC-011, SEC-012 — five wrong confirmations in fifteen minutes pause confirming, and the person is told',
  /** SEC-001: a suspended person holds no session and accepts no invitation. */
  account_suspended: 'SECURITY-R1 §2 SEC-001 — a suspended account signs in to nothing and joins nothing until it is restored',
  /** SEC-001: a suspended organisation stops trading and changes nothing. */
  tenant_suspended: 'SECURITY-R1 §2 SEC-001 — a suspended organisation changes nothing until it is restored',
  /** SEC-011: the hold on a seat that needs two-step sign-in without it. */
  mfa_required: 'SECURITY-R1 §2 SEC-011 — this role needs two-step sign-in: a password and a code from an authenticator app',
  /** SEC-011: the code step. */
  mfa_code_invalid: 'SECURITY-R1 §2 SEC-011 — the code is the one the authenticator app shows now, or a recovery code not used before',
  /** SEC-011 / PRD §2.9: repeated wrong codes lock the code step. */
  mfa_locked: 'SECURITY-R1 §2 SEC-011; PRD §2.9 — repeated wrong codes lock the code step for a while',
  /** SEC-011: enrolment happens once. */
  mfa_already_on: 'SECURITY-R1 §2 SEC-011 — two-step sign-in is turned on once, with the password and a first code',
  /** SEC-011: only a live second factor is changed or turned off. */
  mfa_not_on: 'SECURITY-R1 §2 SEC-011 — only two-step sign-in that is on can be changed or turned off',
  /** SEC-011: the first code follows the password. */
  mfa_not_started: 'SECURITY-R1 §2 SEC-011 — two-step sign-in is turned on with the password first, then a first code',
  /** SEC-011: a required seat keeps its second factor. */
  mfa_required_for_role: 'SECURITY-R1 §2 SEC-011 — a role that needs two-step sign-in cannot turn it off',
  /** SEC-011: the sign-in challenge lasts ten minutes and five tries. */
  mfa_challenge_expired: 'SECURITY-R1 §2 SEC-011 — the code step after the password lasts ten minutes and allows five tries',
  /** SEC-011: nobody clears their own second factor from the members page. */
  mfa_reset_self: 'SECURITY-R1 §2 SEC-011 — a person’s own two-step sign-in is reset by another owner or admin, never by themselves',
  /** SEC-011 fix round: the second factor is the person's, not the seat's. */
  mfa_reset_elsewhere: 'SECURITY-R1 §2 SEC-011 — two-step sign-in guards every organisation a person sits in, so only Exchange of AI support resets it for someone with a seat elsewhere',
  /** 08 §6 / SEC-014: an impersonation says why it happens. */
  impersonation_reason_required: '08 §6; SECURITY-R1 §2 SEC-014 — an impersonation records its reason, such as the support ticket',
  /** SEC-002: only a verified mailbox accepts an invitation. */
  invitation_email_unverified: 'SECURITY-R1 §2 SEC-002 — an invitation is accepted only by an account whose email address is confirmed',
  /** SEC-002 fix round: a new account is made only from the mailed link. */
  invitation_link_required: 'SECURITY-R1 §2 SEC-002 — a new account is created from an invitation only through the link in its email',
  /** SEC-054: one network gets a bounded number of sign-ups an hour. */
  sign_up_limited: 'SECURITY-R1 §2 SEC-054 — sign-ups from one network are metered',
  /** SEC-004: payout destinations wait while a changed identity is re-verified. */
  identity_reverification_pending: 'SECURITY-R1 §2 SEC-004; 08 §2.1 T2 — no payout destination is added or changed while a changed identity is being verified again',
  /** SEC-004: once verified, identity changes go through settings, where KYB sees them. */
  profile_locked_use_settings: 'SECURITY-R1 §2 SEC-004 — a verified organisation changes its identity in settings, where company verification sees the change',
  /** SEC-040 / 08 §2.1 T0: the domain is proved before approval. */
  domain_unproven: 'SECURITY-R1 §2 SEC-040; 08 §2.1 — the applicant proves control of the corporate domain before approval',
  /** SEC-040: the applicant's address is confirmed before approval. */
  email_unverified: 'SECURITY-R1 §2 SEC-040 — the applicant confirms their email address before approval',
  /** SEC-040 / ADR-11: one organisation per domain; the rest arrive by invitation. */
  domain_already_tenant: 'SECURITY-R1 §2 SEC-040; ADR-11 — a domain already on the venue brings new people in by invitation',

  /* ── WAVE 2 (C0; DECISIONS-SPEC §2.5) ─────────────────────────────────────────────────
     Declared before their writers — admission and personal accounts (W2-L7) and the buyer's
     confirmation setting (W2-L8) — so either lands in any order. The sentences are the lanes'
     (`auth.refusals.*`, `settings.refusals.*`); `registration_already_tenant` is a refusal
     compliance meets at approval and its sentence is `compliance.shared.refused.*` — never an
     applicant's (J31: no existence oracle). */

  /** D9: a company without its own domain is admitted on the registry and identity check. */
  representative_unverified: 'DECISIONS-SPEC §1.1 D9; 08 §2.1 — a company without its own email domain is admitted once the registry names the applicant and their identity and liveness are checked',
  /** J31: one company per registration number, refused to compliance at approval only. */
  registration_already_tenant: 'DECISIONS-SPEC §1.1 D9, §1.3 J31; ADR-11 — a registration already on the venue brings new people in by invitation, and no applicant is told',
  /** D13: a personal account has one seat, for ever (0105's trigger holds it). */
  personal_account_single_member: 'DECISIONS-SPEC §1.1 D13 — a personal account has exactly one person; colleagues need a company account',
  /** D11: personal texts are not signable until counsel approves them (lib/auth/personal-texts.ts). */
  personal_texts_pending: 'DECISIONS-SPEC §1.1 D11; R27 — the personal versions of the binding texts are not in force until counsel approves them',
  /** D6: an account's kind is fixed at creation (0048 `account_kind_fixed`). */
  account_kind_fixed: 'DECISIONS-SPEC §1.1 D6 — an account is a company or a personal account from creation, and stays one',
  /** J32: a video check starts only after an explicit consent tick (KVKK/GDPR biometrics). */
  liveness_consent_missing: 'DECISIONS-SPEC §1.3 J32 — a video check of a face starts only after the person ticks their explicit consent',
  /** D4: the buyer's confirmation needs someone who can buy for the company. */
  confirmer_missing: 'DECISIONS-SPEC §1.1 D4 — the buyer confirms a price only through a person who can buy for it, so the setting needs one',
  /** D4: a setting set to the value it already has is not a change. */
  already_set: 'DECISIONS-SPEC §1.1 D4 — the setting is recorded as an append-only change, and this is not one',
  /** D4: only a customer that buys has the buyer-confirmation setting. */
  policy_customer_only: 'DECISIONS-SPEC §1.1 D4 — only a customer organisation that buys has the buyer-confirmation setting',

  /* ── WAVE 2 · OWNER AUTHORITY GRANTS (W2-L1, F1; ADR-0003 #9 amended) ─────────────────
     The sentences are `settings.members.authority.refused.*` and `settings.members.selfChange`;
     the database answers the first three and `grants_live` too (0101), so a path that skips the
     action still meets the rule. */
  /** 0101: only an owner holds a grant. */
  grant_owner_only: 'ADR-0003 #9 (amended 24 Sep 2026) — only an owner of the organisation holds the sign or buy authority',
  /** 0101: only an owner gives or takes away a grant. */
  grant_by_owner_only: 'ADR-0003 #9 (amended 24 Sep 2026) — only an owner gives or takes away the sign or buy authority',
  /** 0101: grants exist only in customer organisations (GOV3: never staff, index, provider, regulator). */
  grant_customer_only: 'ADR-0003 #9 (amended 24 Sep 2026); 04 §8 GOV3 — the sign and buy authority exists only in customer organisations',
  /** 0101: one live grant per person and authority. */
  already_granted: 'ADR-0003 #9 (amended 24 Sep 2026) — a person holds each authority once; the ledger is append-only',
  /** 0101: only a live grant is taken away. */
  not_granted: 'ADR-0003 #9 (amended 24 Sep 2026) — only an authority the person holds can be taken away',
  /** ADR-0003 #9 rule (5): nobody changes their own role. */
  member_self_change: 'ADR-0003 #9 (amended 24 Sep 2026) rule 5 — nobody changes their own role; another owner does',
  /** 0101: a grant never outlives the owner seat. */
  grants_live: 'ADR-0003 #9 (amended 24 Sep 2026) rule 3 — an owner’s authority is taken away, and recorded, before the seat changes or goes',

  /* ── SECURITY ROUND 2 (hand-off H-15) ─────────────────────────────────────────────────
     The lanes throw these as strings (`… as string as AuthRefusalCode`); the sentences are the
     lanes' fragments: `auth.refusals.officer_by_owner_only`, `onboarding.refusals.kyb_in_review`,
     and `compliance.shared.refused.*` for the two the approver meets on /compliance/waitlist
     (whose refusal reads this catalogue's rule). */
  /** SEC2-002 (0106): an admin keeps every other role, but only an owner confers the officer seats. */
  officer_by_owner_only: 'ADR-0003 #9; SECURITY-R2 SEC2-002 — only an owner appoints or changes a signing or buying officer',
  /** SEC2-009: identity is not edited while a check of it is open (J31's duplicate is recomputed at clear). */
  kyb_in_review: 'DECISIONS-SPEC §1.3 J31; SECURITY-R2 SEC2-009 — the details under a check stay as they were while it runs',
  /** SEC2-001: the registry names the company; a different name needs the approver's note. */
  registry_name_mismatch: 'DECISIONS-SPEC §1.1 D9; SECURITY-R2 SEC2-001 — on the registry path the company is named as the registry names it, unless a note says why not',
  /** SEC2-010: on the registry path the number is the one the registry checked. */
  registration_override_refused: 'DECISIONS-SPEC §1.3 J31; SECURITY-R2 SEC2-010 — on the registry path the registration number is the one the registry checked',

  /* ── THE EMAIL CONFIRMATION LINK (SEC-L2; founder decision 29 Sep 2026, option A) ──────────
     lib/actions/auth/email-verify.ts. The sentences are `auth.refusals.*`. */
  /** One answer for an unknown, a used and an expired link: the page cannot tell them apart. */
  email_link_expired: 'SECURITY-R1 §2 SEC-040, SEC-L2 — an email confirmation link works once, for one day',
  /** "Send the link again" is metered per account, like forgot-password. */
  email_verify_limited: 'SECURITY-R1 §2 SEC-003, SEC-L2 — confirmation links for one account are metered',

  /* ── DEPARTMENTS (Round 3 · Stage 3, 0107; lib/actions/settings/departments.ts) ────────────
     The sentences are `settings.departments.refusals.*`. */
  /** A personal account has one person; departments group a company's people. */
  department_company_only: 'Round 3 plan Part 2; 0107 §5 — departments exist only in a company account',
  /** Two live departments of one company never share a name, case ignored. */
  department_name_taken: 'Round 3 plan Part 2; 0107 §5 — a company names each of its live departments once',
  /** An archived department is final: nobody joins it and it does not change. */
  department_archived: 'Round 3 plan Part 2; 0107 §6 — an archived department takes no one and does not change; make a new one',

  /* ── /CONTACT (Round 3 · Stage 6, lane B; lib/actions/public/leads.ts) ─────────────────────
     The sentence is `auth.refusals.lead_limited`. */
  /** CLAUDE.md rule 8 (no CAPTCHA): one network gets a bounded number of messages an hour, the
   *  same meter as sign-up (SEC-054). */
  lead_limited: 'SECURITY-R1 §2 SEC-054; Round 3 plan Part 5a — /contact messages from one network are metered',

  /* ── PASSKEYS (Round 4 · Part 2, debt register #3; founder Q4; lib/auth/passkey-policy.ts) ──
     The sentences are `auth.refusals.*` and `account.refusals.*` (C0b). */
  /** Q4: a passkey is added only by someone with two-step sign-in on, after "Confirm it's you". */
  passkey_needs_two_step: 'ADR-0017 (Round 4 Q4) — a passkey is added only by a person whose two-step sign-in is on, after confirming it is them',
  /** The passkey named is not one of this person's. */
  passkey_not_found: 'ADR-0017 (Round 4 Q4) — a person removes only a passkey on their own account',
  /** Q4: the device confirmed nothing, or not with user verification. */
  passkey_verification_failed: 'ADR-0017 (Round 4 Q4) — a passkey counts only when the device verifies the person (fingerprint, face or screen lock)',
  /** A bounded number of passkeys per person. */
  passkey_limit: 'ADR-0017 (Round 4 Q4); lib/auth/passkey-policy.ts PASSKEY_LIMIT — a person holds a bounded number of passkeys',

  /* ── RECOVERY FROM A LOST PHONE (Round 4 · Part 2, debt register #47; founder Q-F7) ──────
     lib/actions/auth/recovery.ts. The sentences are `auth.refusals.*` (C0b). */
  /** One open recovery per person (0112's partial unique index). */
  recovery_already_open: 'ADR-0017 (Q-F7); 0112 — one recovery is open per person at a time',
  /** The cancel or the job finds nothing open. */
  recovery_not_open: 'ADR-0017 (Q-F7); 0112 — only an open recovery is cancelled or completed',
  /** Three a month. */
  recovery_limited: 'ADR-0017 (Q-F7); 0112 — at most three recoveries per person in thirty days',
  /** Staff, index and regulator seats are reset by Exchange of AI support; and only a two-step that is on is recovered. */
  recovery_not_available: 'ADR-0017 (Q-F7) — recovery is for a customer or provider seat whose two-step sign-in is on; staff, index and regulator seats are reset by Exchange of AI support',
  /** The video check did not pass. */
  recovery_check_failed: 'ADR-0017 (Q-F7); DECISIONS-SPEC §1.3 J32 — two-step sign-in is turned off only after the video check passes',
  /** The cancel link works once, while the recovery is open. */
  recovery_link_invalid: 'ADR-0017 (Q-F7) — the cancel link works once, while the recovery is open',
} as const

export type AuthRefusalCode = keyof typeof AUTH_REFUSALS

export function refusalRule(code: AuthRefusalCode): string {
  return AUTH_REFUSALS[code]
}

/** The rule for a code that arrived as a string — a hold, a server refusal the caller cannot
 *  type — or undefined when the catalogue does not know it (<Refusal> then prints no rule). */
export function anyAuthRule(code: string): string | undefined {
  return Object.hasOwn(AUTH_REFUSALS, code) ? AUTH_REFUSALS[code as AuthRefusalCode] : undefined
}

/** Free-mail domains refused at signup (ADR-11, `databaseHooks.user.create.before`).
 *  The list is deliberately short and boring: it is a filter on consumer mailboxes, not a
 *  reputation service, and it never reaches the network. */
export const FREE_MAIL_DOMAINS: readonly string[] = [
  'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'msn.com',
  'yahoo.com', 'yahoo.co.uk', 'ymail.com', 'icloud.com', 'me.com', 'mac.com',
  'proton.me', 'protonmail.com', 'pm.me', 'aol.com', 'gmx.com', 'gmx.de', 'mail.com',
  'zoho.com', 'yandex.com', 'yandex.ru', 'mail.ru', 'tutanota.com', 'tuta.io',
  'fastmail.com', 'hey.com', 'hotmail.co.uk', 'live.co.uk', 'orange.fr', 'web.de',
  't-online.de', 'libero.it', 'naver.com', 'qq.com', '163.com', '126.com',
  'yandex.com.tr', 'mynet.com', 'superonline.com',
]

const FREE_MAIL_SET = new Set(FREE_MAIL_DOMAINS)

export function emailDomain(email: string): string {
  const at = email.lastIndexOf('@')
  return at === -1 ? '' : email.slice(at + 1).trim().toLowerCase()
}

/** True when the address is a consumer mailbox. Used by the Better Auth create hook and
 *  by the signup form so the refusal is shown before the round trip. */
export function isFreeMail(email: string): boolean {
  return FREE_MAIL_SET.has(emailDomain(email))
}
