/* The canonical role catalogue and permission verbs. ADR-09, integrity §2.1–2.3.
   Data only — Better Auth wiring (`createAccessControl`, `ac.newRole`) is P2's, and P2
   builds it FROM this file so the two cannot drift. Authored in P0, frozen in P2.

   A permission is a verb on a resource. Four-eyes verbs require a `four_eyes_action` id
   whose `approved_by <> requested_by`, both holding the permission, and the approver
   must not carry the `revenue_owner:*` tag for that revenue line (ops.four_eyes_action
   CHECK + TS tag check).

   READS ARE VERBS TOO (25 Sep 2026, founder answer 5; ADR-0012). Until then every staff role
   held one bundle — `register.read`, `desk.read`, `compliance.read` and two more — and every
   seat inside an area read every page of it: the desk read sanctions results, the officers
   read every deal's fee, IT read every KYB file. A staff read is now named for the job that
   needs it (`compliance.case.read`, `desk.sheet.read`, …), and one table,
   `PAGE_READ` in lib/auth/page-read.ts, says which of them opens each staff page (any of).
   A read verb a role does not need is a read it does not get: nothing here grants a page by
   default. The desk and the desk lead no longer enter the Compliance area at all (F6,
   lib/queries/auth/shell.ts `AREAS_BY_ROLE`). Write verbs are unchanged except three: the
   two that were held and never checked (`desk.waitlist.approve`, `desk.fee_schedule.write`)
   are gone, and confirming a consent authority is its own verb (`desk.authority.confirm`)
   instead of a read the handler narrowed. */
import type { OrgType } from '@/domain/enums'

export const CUSTOMER_ROLES = [
  'owner', 'admin', 'finops', 'finance', 'engineer', 'viewer', 'signing_officer', 'buyer_officer', 'trader',
] as const
export const PROVIDER_ROLES = ['account_owner', 'provider_engineer', 'provider_viewer'] as const
export const STAFF_ROLES = [
  'desk', 'desk_lead', 'compliance', 'head_compliance', 'ops_admin', 'officer_ceo', 'officer_cto', 'officer_fin',
] as const
export const BENCHMARK_ROLES = ['index_admin', 'oversight_member', 'oversight_independent', 'index_analyst'] as const
export const REGULATOR_ROLES = ['reader'] as const

export const ROLES_BY_ORG_TYPE = {
  customer: CUSTOMER_ROLES,
  provider: PROVIDER_ROLES,
  te_staff: STAFF_ROLES,
  benchmark_admin: BENCHMARK_ROLES,
  regulator_readonly: REGULATOR_ROLES,
} as const satisfies Record<OrgType, readonly string[]>

/** The role an invitation offers before anyone touches the select: the one that can do the
 *  least in its organisation type. The select used to open on the first entry of
 *  `ROLES_BY_ORG_TYPE` — `owner`, every write verb the organisation has — so an invite sent
 *  without a second look handed a stranger the keys (24 Sep 2026, Wave 0). Customer and
 *  provider organisations each have a read-only role to fall back to; a type without an
 *  entry here offers no default and the inviter picks. tests/unit/lib/roles.test.ts holds
 *  "the least" against `PERMS`. */
export const DEFAULT_INVITE_ROLE = {
  customer: 'viewer',
  provider: 'provider_viewer',
} as const satisfies Partial<Record<OrgType, string>>

export type CustomerRole = (typeof CUSTOMER_ROLES)[number]
export type ProviderRole = (typeof PROVIDER_ROLES)[number]
export type StaffRole = (typeof STAFF_ROLES)[number]
export type BenchmarkRole = (typeof BENCHMARK_ROLES)[number]
export type RegulatorRole = (typeof REGULATOR_ROLES)[number]
export type Role = CustomerRole | ProviderRole | StaffRole | BenchmarkRole | RegulatorRole

export const ALL_ROLES: readonly Role[] = [
  ...CUSTOMER_ROLES, ...PROVIDER_ROLES, ...STAFF_ROLES, ...BENCHMARK_ROLES, ...REGULATOR_ROLES,
]

export function orgTypeOfRole(role: Role): OrgType {
  for (const [t, roles] of Object.entries(ROLES_BY_ORG_TYPE) as [OrgType, readonly string[]][]) {
    if (roles.includes(role)) return t
  }
  throw new Error(`orgTypeOfRole: unknown role ${role}`)
}

/* A SEAT'S ROLE BELONGS TO ITS ORGANISATION'S TYPE (0100, the membership perimeter; ADR-09).

   Every role is a valid string, so the matrix alone would happily give `ops_admin`'s verbs to a
   seat in a customer organisation, or `index_admin`'s — which is the index barrier crossed from
   the inside. The database refuses such a seat at COMMIT (`auth.assert_role_fits_org`, 0100);
   this is the same rule in TypeScript, for the places that meet a seat before or without the
   database: the invitation belt, `membershipsOf` (which drops a misfit and logs it), and `can` /
   `mayEnterArea` (which answer false for one). One slug, exactly: a comma-joined Better Auth role
   (`owner,signing_officer`) is no role at all. The `string` in the signature is deliberate — the
   value comes from `auth.member.role`, which is text. */
export function roleFits(orgType: OrgType | null, role: Role | string | null): boolean {
  if (orgType === null || role === null) return false
  const roles: readonly string[] | undefined = (ROLES_BY_ORG_TYPE as Record<string, readonly string[]>)[orgType]
  return roles !== undefined && roles.includes(role)
}

/** ADR-09: a user may not be a member of both. Enforced by trigger and `beforeAddMember`. */
export const EXCLUSIVE_ORG_TYPES = ['te_staff', 'benchmark_admin'] as const satisfies readonly OrgType[]

/** Staff tags used by the four-eyes rule: the approver may not own the revenue line. */
export const REVENUE_OWNER_TAGS = ['revenue_owner:desk', 'revenue_owner:settlement', 'revenue_owner:index'] as const
export type RevenueOwnerTag = (typeof REVENUE_OWNER_TAGS)[number]

/** The Index root layout refuses and logs a session holding any of these (GOV3 barrier). */
export const INDEX_BARRIER_REFUSED_ROLES: readonly Role[] = [...STAFF_ROLES]

/** Every staff/index member needs a trading_prohibition_record younger than this (GOV4). */
export const TRADING_PROHIBITION_MAX_AGE_DAYS = 365

/* TWO-STEP SIGN-IN (SECURITY-R1 SEC-011, founder question 2 — built as its default).

   REQUIRED for every seat that can move money, change who holds a seat, decide for the venue,
   publish the index or read across tenants: every te_staff, benchmark_admin and
   regulator_readonly seat; the provider's consent authority; the customer's owner, admin,
   seller (`signing_officer`), buyer (`buyer_officer`) and trader (`trader`, Round 3 · Stage 3) —
   every owner holding a W2 grant is an owner already.
   OPTIONAL — may turn it on, may turn it off — for the seats that only read or prepare:
   finops, finance, engineer, viewer, provider_engineer, provider_viewer.

   A person holding ANY required seat is held at enrolment until two-step sign-in is on
   (lib/auth/mfa.ts `mfaHold`): switching organisation is one click, so the rule follows the
   person, not the active seat. tests/unit/auth/mfa-policy.test.ts holds the partition: every
   role is in exactly one of the two lists. */
export const TWO_STEP_REQUIRED_ROLES: readonly Role[] = [
  ...STAFF_ROLES, ...BENCHMARK_ROLES, ...REGULATOR_ROLES,
  'account_owner', 'owner', 'admin', 'signing_officer', 'buyer_officer', 'trader',
]
export const TWO_STEP_OPTIONAL_ROLES: readonly Role[] = ['finops', 'finance', 'engineer', 'viewer', 'provider_engineer', 'provider_viewer']

/** "Trust this browser for 30 days" is offered only to a person whose every seat is in one of
 *  these organisation types — never to staff, the index administrator or the regulator
 *  (SEC-011). */
export const TRUST_DEVICE_ORG_TYPES = ['customer', 'provider'] as const satisfies readonly OrgType[]

/** SEC-035: the organisation types whose sessions end after 30 minutes idle and 12 hours in
 *  all (founder question 10, built as its default). Customers are covered by step-up. */
export const SHORT_SESSION_ORG_TYPES = ['te_staff', 'benchmark_admin', 'regulator_readonly'] as const satisfies readonly OrgType[]

// ── permission verbs ──────────────────────────────────────────────────────
export const PERMISSIONS = [
  // register (customer)
  'register.read', 'register.source.connect', 'register.source.revoke', 'register.commitment.write',
  'register.commitment.verify', 'register.report.generate', 'register.report.revoke', 'register.alert.prefs',
  'register.lease.review', 'register.export',
  // W2 (DECISIONS-SPEC D8): a compliance seat checks a commitment's terms against its Order Form
  // for a customer with no colleague who can — a write, staff-only, never a customer verb
  'register.commitment.verify_assisted',
  // settings / signatures
  'settings.org.write', 'settings.members.write', 'settings.billing.write', 'settings.payout.write',
  'settings.security.write', 'signature.sign', 'acknowledgement.sign',
  // W2 F1 (ADR-0003 #9): an owner gives or takes away the `sign` / `buy` grant
  'settings.authority.grant',
  // LP-5 hand-off (C0): the two settings pages that deal with money, read only by the seats that do
  'settings.payout.read', 'settings.billing.read',
  // market — seller side
  'listing.create', 'listing.transition.attested', 'listing.transition.kyb_cleared',
  'listing.transition.consent_precheck', 'listing.transition.listed', 'listing.withdraw', 'quote.submit',
  // market — buyer side
  'rfq.create', 'rfq.cancel', 'quote.accept', 'payment_method.write', 'nda.accept', 'slice.withdraw',
  // transfers (lifecycle from matched; sole owner lib/actions/lifecycle/transition.ts)
  'slice.transition.matched', 'slice.transition.consent_requested', 'slice.transition.consented',
  'slice.transition.executed', 'slice.transition.settled', 'slice.transition.printed',
  'slice.exit.refused', 'slice.exit.expired', 'slice.exit.failed_execution', 'slice.exit.refunded',
  'settlement.collect', 'settlement.payout', 'settlement.refund', 'fee.assess', 'fee.invoice', 'fee.waive',
  'evidence_pack.write',
  // desk (staff)
  'desk.read', 'desk.lead.write', 'desk.deal.write', 'desk.deal.baseline_freeze', 'desk.deal.recovery_event',
  'desk.deal.invoice', 'desk.match.create', 'desk.consent_request.create', 'desk.authority.write',
  'desk.instrument_rule.write', 'desk.reference.write', 'desk.reconciliation.read',
  // the staff reads narrower than the whole desk (ADR-0012): each opens the pages its job needs
  'desk.sheet.read', 'desk.pipeline.read', 'desk.transfer.read', 'desk.instruments.read', 'desk.ops.read',
  // SEC-006's second person: confirms a consent authority someone else registered
  'desk.authority.confirm',
  // the /desk/pipeline board: the staff verbs for 20 §2's listing states. Deliberately NOT the
  // seller's listing.transition.* verbs — Invariant 10 keeps every seller verb out of a staff role.
  'desk.listing.attest', 'desk.listing.precheck', 'desk.listing.reject',
  // provider portal
  'provider.read', 'provider.consent.sign', 'provider.consent.refuse', 'provider.execution.confirm',
  'provider.execution.report_failure', 'provider.carve_out.write',
  // compliance (staff)
  'compliance.case.read', 'compliance.overview.read', 'compliance.halts.read',
  'compliance.waitlist.approve', 'compliance.kyb.decide', 'compliance.sanctions.review',
  'compliance.provenance.decide', 'compliance.hold.release', 'compliance.tm.tune', 'compliance.ladder.step',
  'compliance.ladder.lift', 'compliance.appeal.decide', 'compliance.payout.approve',
  'compliance.payout_destination.approve',
  // halts (CB4–CB9)
  'halt.seller', 'halt.settlement_run', 'halt.provider_listings', 'halt.instrument_listings',
  'halt.index_publication', 'halt.secret_reads', 'halt.all', 'halt.restore',
  // index (benchmark_admin)
  'index.read', 'index.intake.accept', 'index.reference.hold', 'index.point.publish', 'index.point.revise',
  'index.series.suspend', 'index.methodology.propose', 'index.methodology.approve', 'index.oversight.decide',
  'index.contributor.write', 'index.coi.write', 'index.coi.read_all', 'index.entity.write', 'index.licence.write',
  'index.cessation.decide', 'index.override',
  // Round 3 · Stage 6 (plan Part 4d): the index administrator opens a new series
  'index.series.create',
  // admin (ops_admin)
  'admin.orgs', 'admin.users', 'admin.instruments', 'admin.flags', 'admin.mocks', 'admin.clock', 'admin.jobs',
  'admin.audit.read', 'admin.impersonate',
  // regulator
  'regulator.read',
] as const
export type Permission = (typeof PERMISSIONS)[number]

/* THE READ VERBS — the whole of what an impersonated session may do (Wave 0 round 3, 24 Sep
   2026; 08 §6).

   Support impersonates a customer to SEE what the customer sees. Every other verb writes,
   signs, accepts, withdraws or moves something in the customer's name, and an impersonated
   session carries the customer's user id — so whatever it did would be recorded as the
   customer's own act: a finality acknowledgement signed "by" the owner, a quote accepted, an
   owner seat added. `lib/auth/access.ts` therefore refuses an impersonated session every
   permission NOT listed here, with its own code (`impersonation_refused`).

   The partition is written this way round on purpose: the read side is the short, explicit
   list, and everything else is a write BY CONSTRUCTION (`WRITE_VERBS`). A verb added to
   `PERMISSIONS` tomorrow is refused under impersonation until somebody decides, here and in
   review, that it only reads. tests/actions/auth/access.test.ts holds both halves: every
   permission is in exactly one, and every read verb is named as a read or an export.

   `register.export` is here because it is a read: a CSV of rows the seat can already see,
   nothing changed and nothing signed. `admin.audit.read` and the staff/index/regulator reads are
   here for completeness — only a customer seat can be impersonated (lib/actions/auth/
   impersonate.ts), and Better Auth's own impersonation endpoint is closed over HTTP
   (lib/auth/server.ts). `index.coi.read_all` is a read of the whole conflict register
   rather than the reader's own rows (ADR-0012); the name says "all", the verb only reads. */
export const READ_VERBS = [
  'register.read', 'register.export',
  'settings.payout.read', 'settings.billing.read',
  'desk.read', 'desk.reconciliation.read',
  'desk.sheet.read', 'desk.pipeline.read', 'desk.transfer.read', 'desk.instruments.read', 'desk.ops.read',
  'provider.read',
  'compliance.case.read', 'compliance.overview.read', 'compliance.halts.read',
  'index.read', 'index.coi.read_all',
  'admin.audit.read',
  'regulator.read',
] as const satisfies readonly Permission[]
export type ReadVerb = (typeof READ_VERBS)[number]

const READ_SET: ReadonlySet<Permission> = new Set<Permission>(READ_VERBS)

/** Every permission that writes, signs, accepts or moves something — the complement of
 *  `READ_VERBS`, so an unclassified new verb lands here. */
export const WRITE_VERBS: readonly Permission[] = PERMISSIONS.filter((p) => !READ_SET.has(p))

/** True for a verb that only reads (`READ_VERBS`). */
export function isReadVerb(permission: Permission): boolean {
  return READ_SET.has(permission)
}

/** Verbs that need a four-eyes action. Mapped to `ops.four_eyes_kind`. */
export const FOUR_EYES_PERMISSIONS = {
  'compliance.payout_destination.approve': 'payout_destination_change',
  'compliance.payout.approve': 'guarantee_payment_over_25k',
  'compliance.ladder.lift': 'lift_suspension',
  'index.override': 'index_override',
  'halt.restore': 'halt_restore',
  'index.methodology.approve': 'methodology_change',
} as const satisfies Partial<Record<Permission, string>>

const CUSTOMER_READ: Permission[] = ['register.read']
/* No staff read bundle (ADR-0012). `STAFF_READ` gave all eight staff roles the same five reads,
   `register.read` among them — a customer verb no staff path checks. Each staff role below
   names its own reads, and `PAGE_READ` (lib/auth/page-read.ts) is what they open.

     desk, desk_lead            the whole desk (`desk.read`) and reconciliation; no compliance read
     compliance, head_compliance every case (`compliance.case.read`); the pipeline, consent and
                                execution records they investigate; the authorities they confirm
     ops_admin                  instrument rules and register-ops health on the desk; the halts
                                page; the admin area
     the three officers         the Friday sheet, the compliance counts, the halts page (fin: and
                                reconciliation) */
const DESK_READ: Permission[] = ['desk.read', 'desk.reconciliation.read']
const CASE_READ: Permission[] = ['compliance.case.read', 'desk.pipeline.read', 'desk.transfer.read']
const OFFICER_READ: Permission[] = ['desk.sheet.read', 'compliance.overview.read', 'compliance.halts.read']
const HALTS_OFFICER: Permission[] = ['halt.seller', 'halt.settlement_run', 'halt.provider_listings', 'halt.instrument_listings', 'halt.all', 'halt.restore']

/* THE TWO ACTING SEATS AND THEIR UNION. On screen: the Seller (`signing_officer`), the Buyer
   (`buyer_officer`) and, since Round 3 · Stage 3 (9 Oct 2026), the Trader (`trader`), who sells and
   buys for the company. The trader's verbs are the union of the other two — DERIVED here, never
   listed a second time, so a verb added to either side reaches the trader too. Like the two it
   unites it is an owner's to appoint (lib/actions/auth/guard.ts `OFFICER_ROLES`; 0107 §2) and holds
   both legs of `core.v_member_authority` (0107 §4). */
const SELLER_PERMS: readonly Permission[] = [
  ...CUSTOMER_READ, 'settings.payout.read', 'signature.sign', 'acknowledgement.sign', 'listing.create',
  'listing.transition.attested', 'listing.transition.kyb_cleared', 'listing.transition.consent_precheck',
  'listing.transition.listed', 'listing.withdraw', 'quote.submit', 'register.commitment.verify',
]
const BUYER_PERMS: readonly Permission[] = [
  ...CUSTOMER_READ, 'rfq.create', 'rfq.cancel', 'quote.accept', 'payment_method.write', 'nda.accept',
  'slice.withdraw', 'acknowledgement.sign',
]
const TRADER_PERMS: readonly Permission[] = [...new Set<Permission>([...SELLER_PERMS, ...BUYER_PERMS])]

/** The static permission matrix. `assert(session, permission)` in lib/authz (P2) reads it. */
export const PERMS: Record<Role, readonly Permission[]> = {
  // customer
  owner: [
    ...CUSTOMER_READ, 'register.source.connect', 'register.source.revoke', 'register.commitment.write',
    'register.report.generate', 'register.report.revoke', 'register.alert.prefs', 'register.export',
    'settings.org.write', 'settings.members.write', 'settings.billing.write', 'settings.payout.write',
    'settings.security.write', 'acknowledgement.sign', 'listing.withdraw', 'slice.withdraw',
    // W2 F1: only an owner gives or takes away a grant (ADR-0003 #9)
    'settings.authority.grant',
    // D14: an owner reviews accounting checks when the company has no active finance seat; the
    // action refuses `finance_reviews` otherwise (W2-L6), so the separation stays for teams
    'register.lease.review',
    'settings.payout.read', 'settings.billing.read',
  ],
  admin: [
    ...CUSTOMER_READ, 'register.source.connect', 'register.source.revoke', 'register.commitment.write',
    'register.report.generate', 'register.report.revoke', 'register.alert.prefs', 'register.export',
    'settings.org.write', 'settings.members.write', 'settings.security.write',
    'settings.billing.read',
  ],
  finops: [...CUSTOMER_READ, 'register.commitment.write', 'register.report.generate', 'register.alert.prefs', 'register.export', 'settings.billing.read'],
  finance: [...CUSTOMER_READ, 'register.lease.review', 'register.export', 'settings.payout.read', 'settings.billing.read'],
  engineer: [...CUSTOMER_READ],
  viewer: [...CUSTOMER_READ],
  signing_officer: SELLER_PERMS,
  buyer_officer: BUYER_PERMS,
  // Round 3 · Stage 3: one seat that sells AND buys — the union, derived, never retyped.
  trader: TRADER_PERMS,
  // provider
  account_owner: ['provider.read', 'provider.consent.sign', 'provider.consent.refuse', 'provider.carve_out.write'],
  provider_engineer: ['provider.read', 'provider.execution.confirm', 'provider.execution.report_failure'],
  provider_viewer: ['provider.read'],
  // te_staff
  desk: [
    ...DESK_READ, 'desk.lead.write', 'desk.deal.write', 'desk.deal.baseline_freeze', 'desk.deal.recovery_event',
    'desk.deal.invoice', 'desk.match.create', 'desk.consent_request.create', 'desk.authority.write',
    'desk.listing.attest', 'desk.listing.precheck', 'desk.listing.reject',
    'slice.transition.matched', 'slice.transition.consent_requested',
    'slice.transition.consented', 'slice.transition.executed', 'slice.transition.settled',
    'slice.exit.refused', 'slice.exit.expired', 'slice.exit.failed_execution', 'slice.exit.refunded',
    'settlement.collect', 'settlement.payout', 'settlement.refund', 'fee.assess', 'fee.invoice', 'evidence_pack.write',
  ],
  desk_lead: [
    ...DESK_READ, 'desk.lead.write', 'desk.deal.write', 'desk.deal.baseline_freeze', 'desk.deal.recovery_event',
    'desk.deal.invoice', 'desk.match.create', 'desk.consent_request.create', 'desk.authority.write',
    'desk.authority.confirm', 'desk.listing.attest', 'desk.listing.precheck', 'desk.listing.reject',
    'slice.transition.matched', 'slice.transition.consent_requested',
    'slice.transition.consented', 'slice.transition.executed', 'slice.transition.settled',
    'slice.exit.refused', 'slice.exit.expired', 'slice.exit.failed_execution', 'slice.exit.refunded',
    'settlement.collect', 'settlement.payout', 'settlement.refund', 'fee.assess', 'fee.invoice', 'fee.waive',
    'evidence_pack.write', 'desk.reference.write',
  ],
  compliance: [
    ...CASE_READ, 'register.commitment.verify_assisted', 'compliance.waitlist.approve', 'compliance.kyb.decide', 'compliance.sanctions.review',
    'compliance.provenance.decide', 'compliance.hold.release', 'compliance.tm.tune', 'compliance.ladder.step',
    'compliance.ladder.lift', 'compliance.appeal.decide', 'compliance.payout.approve',
    'compliance.payout_destination.approve',
    // the walkthrough has compliance approve the consent precheck on the Anadolu Enerji TRY listing
    'desk.listing.precheck', 'desk.authority.confirm',
    'halt.seller', 'halt.settlement_run', 'halt.restore',
  ],
  head_compliance: [
    ...CASE_READ, 'register.commitment.verify_assisted', 'compliance.waitlist.approve', 'compliance.kyb.decide', 'compliance.sanctions.review',
    'compliance.provenance.decide', 'compliance.hold.release', 'compliance.tm.tune', 'compliance.ladder.step',
    'compliance.ladder.lift', 'compliance.appeal.decide', 'compliance.payout.approve',
    'compliance.payout_destination.approve',
    // the walkthrough has compliance approve the consent precheck on the Anadolu Enerji TRY listing
    'desk.listing.precheck', 'desk.authority.confirm',
    'halt.seller', 'halt.settlement_run', 'halt.provider_listings',
    'halt.instrument_listings', 'halt.index_publication', 'halt.secret_reads', 'halt.restore',
  ],
  ops_admin: [
    'desk.instruments.read', 'desk.ops.read', 'compliance.halts.read',
    'desk.instrument_rule.write', 'admin.orgs', 'admin.users',
    'admin.instruments', 'admin.flags', 'admin.mocks', 'admin.clock', 'admin.jobs', 'admin.audit.read',
    'admin.impersonate', 'halt.secret_reads',
  ],
  officer_ceo: [...OFFICER_READ, ...HALTS_OFFICER, 'halt.index_publication'],
  officer_cto: [...OFFICER_READ, ...HALTS_OFFICER, 'halt.secret_reads'],
  officer_fin: [...OFFICER_READ, 'desk.reconciliation.read', ...HALTS_OFFICER],
  // benchmark_admin
  index_admin: [
    'index.read', 'index.intake.accept', 'index.reference.hold', 'index.point.publish', 'index.point.revise',
    'index.series.suspend', 'index.methodology.propose', 'index.contributor.write', 'index.coi.write',
    'index.entity.write', 'index.licence.write', 'slice.transition.printed', 'index.coi.read_all',
    'index.series.create',
  ],
  oversight_member: ['index.read', 'index.coi.read_all', 'index.methodology.approve', 'index.oversight.decide', 'index.coi.write', 'index.cessation.decide', 'index.override'],
  oversight_independent: ['index.read', 'index.coi.read_all', 'index.methodology.approve', 'index.oversight.decide', 'index.coi.write', 'index.cessation.decide', 'index.override'],
  index_analyst: ['index.read'],
  // regulator
  reader: ['regulator.read'],
}

/** The ROLE's verbs alone — for a question about a role with no seat behind it (the landing,
 *  `mayOpenRole`, the staff read belts). A question about a SEAT asks `permits`, which also
 *  counts the owner's grants; `hasPermission(session.role, …)` over a seat is the bug
 *  tests/perimeter/authority-grants.test.ts keeps out of app/, lib/ and components/. */
export function hasPermission(role: Role, permission: Permission): boolean {
  return PERMS[role].includes(permission)
}

/* OWNER AUTHORITY GRANTS (W2 F1, founder decision 24 Sep 2026; ADR-0003 #9).

   A seat still carries exactly one role, of its organisation's type (0100). In a customer
   organisation an `owner` seat may ALSO hold one or both named grants, recorded in
   `core.member_grant` (0101, W2-L1): `sign` ("Can sign for the company") carries exactly the
   verbs of `signing_officer`, `buy` ("Can buy for the company") exactly those of `buyer_officer`.
   The verb sets are DERIVED from `PERMS` below, so the matrix is still this one file; which owner
   holds which grant is membership data read with the seat at session start
   (lib/queries/auth/tenant.ts `membershipsOf`, `grants`). Nothing else holds a grant: a grant on
   any other role, on a staff, provider, index or regulator seat, or on a seat whose role does not
   fit its organisation (0100) confers nothing — `authorityFor` answers null for it.

   `basis` (0105, W2-L1; DECISIONS-SPEC D7): `owner` — given by an owner on /settings/members;
   `sole_member` — the only member of a new account, at waitlist approval, on their own sign-up
   declaration. The basis changes who gave it, never what it carries. */
export const AUTHORITY_GRANTS = ['sign', 'buy'] as const
export type AuthorityGrant = (typeof AUTHORITY_GRANTS)[number]

/** The officer role whose verbs each grant carries. */
export const AUTHORITY_ROLE = { sign: 'signing_officer', buy: 'buyer_officer' } as const satisfies Record<AuthorityGrant, CustomerRole>

/** The only role that may hold a grant. */
export const GRANT_HOLDER: CustomerRole = 'owner'

/** Each grant's verbs — the officer's, derived, never listed twice. */
export const GRANT_PERMS: Readonly<Record<AuthorityGrant, readonly Permission[]>> = {
  sign: PERMS[AUTHORITY_ROLE.sign],
  buy: PERMS[AUTHORITY_ROLE.buy],
}

/** Who gave a grant (`core.member_grant.basis`, 0105). */
export const GRANT_BASES = ['owner', 'sole_member'] as const
export type GrantBasis = (typeof GRANT_BASES)[number]

/** What a permission question is asked of: a seat's role, its organisation's type and, for a
 *  customer owner, the grants it holds. `AppSession`, `TenantContext` and the Transfers `Actor`
 *  all fit it. */
export type PermissionSubject = { role: Role | null; orgType: OrgType | null; grants?: readonly AuthorityGrant[] }

/** WHY the subject holds the verb: `'role'` when its role carries it, the grant that carries it
 *  for a customer owner, or null — for a seat whose role does not fit its organisation's type,
 *  no seat at all, or a verb neither carries. The role answers first: an owner's own verbs never
 *  depend on a grant. */
export function authorityFor(s: PermissionSubject, p: Permission): 'role' | AuthorityGrant | null {
  if (s.role === null || !roleFits(s.orgType, s.role)) return null
  if (PERMS[s.role].includes(p)) return 'role'
  if (s.role !== GRANT_HOLDER || s.orgType !== 'customer') return null
  for (const g of AUTHORITY_GRANTS) {
    if ((s.grants ?? []).includes(g) && GRANT_PERMS[g].includes(p)) return g
  }
  return null
}

/** True when the seat holds the verb — through its role or, for a customer owner, a grant. The
 *  static half of `can()` (lib/auth/access.ts), which adds the hold and the impersonation rule. */
export function permits(s: PermissionSubject, p: Permission): boolean {
  return authorityFor(s, p) !== null
}

export function isFourEyes(permission: Permission): permission is keyof typeof FOUR_EYES_PERMISSIONS {
  return permission in FOUR_EYES_PERMISSIONS
}
