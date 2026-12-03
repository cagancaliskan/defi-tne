/* Drizzle mirror of schema `core`. Tenancy, the org profile, subscriptions, acknowledgements, documents (0004_core.sql).

   GENERATED from the live database by introspection and then kept by hand. The hand-
   written SQL in db/migrations is the truth: every CHECK, trigger, EXCLUDE, policy and
   GRANT lives there, and drizzle-kit is never allowed to push. This file exists so that
   reads and writes are typed, and so that money arrives as a Decimal rather than a
   string that somebody will eventually pass to Number().

   tests/db/schema-drift.test.ts introspects information_schema and fails if any table or
   column named here has gone missing or changed type. */
import { sql } from 'drizzle-orm'
import { bigint, boolean, char, date, integer, jsonb, pgSchema, primaryKey, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { money } from '@/lib/db/numeric'
import { inet } from '@/lib/db/inet'
import { coreAccountKind, coreAcknowledgementKind, coreKybTier, coreOrgType, coreSubscriptionTier } from './enums'

export const coreSchema = pgSchema('core')

export const coreAcknowledgement = coreSchema.table('acknowledgement', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  kind: coreAcknowledgementKind('kind').notNull(),
  version: text('version').notNull(),
  signedBy: uuid('signed_by').notNull(),
  signedAt: timestamp('signed_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  ip: inet('ip'),
  documentId: uuid('document_id'),
})
export type CoreAcknowledgement = typeof coreAcknowledgement.$inferSelect
export type NewCoreAcknowledgement = typeof coreAcknowledgement.$inferInsert

export const coreDocument = coreSchema.table('document', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id'),
  kind: text('kind').notNull(),
  storageKey: text('storage_key').notNull(),
  sha256: char('sha256', { length: 64 }).notNull(),
  byteSize: bigint('byte_size', { mode: 'bigint' }),
  mime: text('mime'),
  uploadedBy: uuid('uploaded_by'),
  uploadedAt: timestamp('uploaded_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type CoreDocument = typeof coreDocument.$inferSelect
export type NewCoreDocument = typeof coreDocument.$inferInsert

/* 0101_owner_authority_grants.sql (W2-L1, F1; ADR-0003 #9) and 0105: an owner's `sign` / `buy` grant.
   Append-only — revocation is a stamp (`revoked_*`), never a delete; one live row per tenant,
   person and authority. The trigger and the policies are in the SQL; `core.v_member_authority`
   (the view over officers and live grants) is read through raw SQL and not mirrored. */
export const coreMemberGrant = coreSchema.table('member_grant', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  authority: text('authority').notNull(),
  grantedBy: uuid('granted_by').notNull(),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  revokedBy: uuid('revoked_by'),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  revokeReason: text('revoke_reason'),
  // 0105 (DECISIONS-SPEC D7): `owner` or `sole_member` — who gave it; immutable.
  basis: text('basis').notNull().default(sql`'owner'::text`),
})
export type CoreMemberGrant = typeof coreMemberGrant.$inferSelect
export type NewCoreMemberGrant = typeof coreMemberGrant.$inferInsert

export const coreOrgRole = coreSchema.table('org_role', {
  orgType: coreOrgType('org_type').notNull(),
  role: text('role').notNull(),
  description: text('description').notNull(),
}, (t) => [primaryKey({ columns: [t.orgType, t.role] })])
export type CoreOrgRole = typeof coreOrgRole.$inferSelect
export type NewCoreOrgRole = typeof coreOrgRole.$inferInsert

export const coreStaffTag = coreSchema.table('staff_tag', {
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  tag: text('tag').notNull(),
  addedAt: timestamp('added_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
}, (t) => [primaryKey({ columns: [t.tenantId, t.userId, t.tag] })])
export type CoreStaffTag = typeof coreStaffTag.$inferSelect
export type NewCoreStaffTag = typeof coreStaffTag.$inferInsert

export const coreSubscription = coreSchema.table('subscription', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  tier: coreSubscriptionTier('tier').notNull(),
  platformFee: money('platform_fee').notNull(),
  feeCurrency: char('fee_currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  bps: integer('bps').notNull().default(sql`0`),
  sumCapUsd: money('sum_cap_usd'),
  annualMinUsd: money('annual_min_usd'),
  connectorsCap: integer('connectors_cap'),
  refresh: text('refresh'),
  designPartner: boolean('design_partner').notNull().default(sql`false`),
  startsOn: date('starts_on').notNull(),
  endsOn: date('ends_on'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type CoreSubscription = typeof coreSubscription.$inferSelect
export type NewCoreSubscription = typeof coreSubscription.$inferInsert

export const coreSubscriptionTierSpec = coreSchema.table('subscription_tier_spec', {
  tier: coreSubscriptionTier('tier').notNull().primaryKey(),
  floorFee: money('floor_fee').notNull(),
  currency: char('currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  bps: integer('bps').notNull().default(sql`0`),
  sumCapUsd: money('sum_cap_usd'),
  annualMinUsd: money('annual_min_usd'),
  connectorsCap: integer('connectors_cap'),
  refresh: text('refresh').notNull(),
  note: text('note'),
})
export type CoreSubscriptionTierSpec = typeof coreSubscriptionTierSpec.$inferSelect
export type NewCoreSubscriptionTierSpec = typeof coreSubscriptionTierSpec.$inferInsert

/** 0114 (Round 4 · Part 3, lane L9; ADR-0017 §3 decision 12): what an invoice addressed to the organisation needs — its
 *  tax number and kind, the tax office, the GİB e-Fatura alias and the billing email. Staff-shaped; no tenant privilege. */
export const coreTenantTaxIdentity = coreSchema.table('tenant_tax_identity', {
  tenantId: uuid('tenant_id').notNull().primaryKey(),
  taxIdKind: text('tax_id_kind').notNull(),
  taxId: text('tax_id').notNull(),
  taxOffice: text('tax_office'),
  einvoiceAlias: text('einvoice_alias'),
  billingEmail: text('billing_email'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  updatedBy: uuid('updated_by'),
})
export type CoreTenantTaxIdentity = typeof coreTenantTaxIdentity.$inferSelect

export const coreTenant = coreSchema.table('tenant', {
  id: uuid('id').notNull().primaryKey(),
  slug: text('slug').notNull(),
  displayName: text('display_name').notNull(),
  orgType: coreOrgType('org_type').notNull(),
  kybTier: coreKybTier('kyb_tier').notNull().default(sql`'T0'::kyb_tier`),
  jurisdiction: char('jurisdiction', { length: 2 }).notNull(),
  taxResidency: char('tax_residency', { length: 2 }).notNull(),
  registeredAddress: jsonb('registered_address').notNull(),
  registrationNumber: text('registration_number'),
  corporateDomain: text('corporate_domain'),
  domainDnsProofAt: timestamp('domain_dns_proof_at', { withTimezone: true }),
  primaryTimezone: text('primary_timezone').notNull().default(sql`'UTC'::text`),
  sellerSince: date('seller_since'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  // 1001_admin_org_suspend.sql — the single-approver admin suspension, separate from CB4 ops.halt
  adminSuspendedAt: timestamp('admin_suspended_at', { withTimezone: true }),
  adminSuspendedBy: uuid('admin_suspended_by'),
  adminSuspendedReason: text('admin_suspended_reason'),
  // 0048_account_kind.sql (DECISIONS-SPEC D6, D9) — who the account is for, fixed at creation
  // (`account_kind_fixed`), and how it was admitted; NULL on tenants created before 0048.
  accountKind: coreAccountKind('account_kind').notNull().default(sql`'company'::core.account_kind`),
  admissionBasis: text('admission_basis'),
})
export type CoreTenant = typeof coreTenant.$inferSelect
export type NewCoreTenant = typeof coreTenant.$inferInsert

export const coreTradingProhibitionRecord = coreSchema.table('trading_prohibition_record', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid('user_id').notNull(),
  tenantId: uuid('tenant_id').notNull(),
  signedAt: timestamp('signed_at', { withTimezone: true }).notNull(),
  reaffirmedAt: timestamp('reaffirmed_at', { withTimezone: true }),
  documentId: uuid('document_id'),
})
export type CoreTradingProhibitionRecord = typeof coreTradingProhibitionRecord.$inferSelect
export type NewCoreTradingProhibitionRecord = typeof coreTradingProhibitionRecord.$inferInsert

export const coreWaitlistEntry = coreSchema.table('waitlist_entry', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  email: text('email').notNull(),
  company: text('company'),
  corporateDomain: text('corporate_domain'),
  note: text('note'),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  approvedBy: uuid('approved_by'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  rejectedAt: timestamp('rejected_at', { withTimezone: true }),
  rejectedReason: text('rejected_reason'),
  createdOrgId: uuid('created_org_id'),
  jurisdiction: char('jurisdiction', { length: 2 }),
  domainDnsProofAt: timestamp('domain_dns_proof_at', { withTimezone: true }),
  // 0048_account_kind.sql — the sign-up's kind and admission basis, the registry path's case and
  // liveness references and its result (D9, J32, J38), and the two sign-up declarations.
  accountKind: coreAccountKind('account_kind').notNull().default(sql`'company'::core.account_kind`),
  admissionBasis: text('admission_basis').notNull().default(sql`'domain_proof'::text`),
  registrationNumber: text('registration_number'),
  representativeCaseRef: text('representative_case_ref'),
  representativeLivenessRef: text('representative_liveness_ref'),
  representativeVerifiedAt: timestamp('representative_verified_at', { withTimezone: true }),
  representativeLivenessConsentAt: timestamp('representative_liveness_consent_at', { withTimezone: true }),
  actsForCompanyDeclaredAt: timestamp('acts_for_company_declared_at', { withTimezone: true }),
  businessUseDeclaredAt: timestamp('business_use_declared_at', { withTimezone: true }),
  // 0050_admission_identity.sql (SEC2-001): the vendor matched the applicant's ID document to the
  // officer the registry names, and the company's name as the registry holds it.
  representativeIdentityMatchedAt: timestamp('representative_identity_matched_at', { withTimezone: true }),
  registryLegalName: text('registry_legal_name'),
  // 0115_representative_async.sql (Round 4 · Part 3, L4): whether the vendor has answered the registry path's case
  // and video check yet (pending → completed), and when the answer was recorded.
  representativeReviewState: text('representative_review_state'),
  representativeReviewedAt: timestamp('representative_reviewed_at', { withTimezone: true }),
})
export type CoreWaitlistEntry = typeof coreWaitlistEntry.$inferSelect
export type NewCoreWaitlistEntry = typeof coreWaitlistEntry.$inferInsert

/* 0049_personal_identity.sql (W2-L7; DECISIONS-SPEC D10, J25, J29–J31): a personal account's
   person. Written only through `core.save_personal_identity(…)` and `core.declare_own_account(…)`
   (SECURITY DEFINER; an owner of the personal tenant, in their own session); read by the tenant
   itself, `app_compliance` and the regulator — never by `app_staff`. `person_hash` is a keyed hash,
   never a name; the tax and person-key indexes are plain (J31: a duplicate is a flag on the T1
   check, 0908, never a refusal an applicant reads). */
export const corePersonalIdentity = coreSchema.table('personal_identity', {
  tenantId: uuid('tenant_id').notNull().primaryKey(),
  legalName: text('legal_name').notNull(),
  dateOfBirth: date('date_of_birth'),
  nationality: char('nationality', { length: 2 }),
  residence: char('residence', { length: 2 }).notNull(),
  taxIdScheme: text('tax_id_scheme'),
  taxId: text('tax_id'),
  tradingName: text('trading_name'),
  personHash: text('person_hash'),
  ownAccountDeclaredAt: timestamp('own_account_declared_at', { withTimezone: true }),
  ownAccountVersion: text('own_account_version'),
  ownAccountDocumentId: uuid('own_account_document_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  // 0050 (SEC2-009): moves with the identity; 0909 refuses to clear a check it has moved past.
  identityVersion: integer('identity_version').notNull().default(sql`1`),
})
export type CorePersonalIdentity = typeof corePersonalIdentity.$inferSelect
export type NewCorePersonalIdentity = typeof corePersonalIdentity.$inferInsert

/* 0107_trader_departments.sql (Round 3 · Stage 3): a customer company's departments — a label and
   a filter, never a permission. Written by an owner or an admin through `asStaff(session.userId)`
   (class S: no tenant write); the trigger checks the person's seat, that the company is a customer
   company, and that an archived department never changes again. `name` is trimmed, 1–80
   characters, unique per company among live rows (case-insensitive). Never deleted. */
export const coreDepartment = coreSchema.table('department', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
})
export type CoreDepartment = typeof coreDepartment.$inferSelect
export type NewCoreDepartment = typeof coreDepartment.$inferInsert

/* 0107: the department a person belongs to in a company — at most one (primary key tenant_id,
   user_id); no row is "No department". Same company as the department, the person holds a seat
   there (trigger). Archiving the department deletes its rows. */
export const coreMemberDepartment = coreSchema.table('member_department', {
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  departmentId: uuid('department_id').notNull(),
}, (t) => [primaryKey({ columns: [t.tenantId, t.userId] })])
export type CoreMemberDepartment = typeof coreMemberDepartment.$inferSelect
export type NewCoreMemberDepartment = typeof coreMemberDepartment.$inferInsert

/* 0914_core_lead.sql (Round 3 · Stage 6, lane B; plan Part 5a): a message from /contact — the
   waitlist, a question, or an AI provider enrolling — from a person with no account. Written signed
   out as app_staff, born unhandled and uninvited (RLS); the desk records "Invite to apply" and
   "Mark handled" as itself. Staff and the regulator read it; no tenant reads it. Kept twelve months
   (lib/jobs/retention.ts). `kind` waitlist | contact; `interest` buy | sell | both | provider |
   question; `message` at most 2000 characters. */
export const coreLead = coreSchema.table('lead', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  kind: text('kind').notNull(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  company: text('company'),
  interest: text('interest').notNull(),
  message: text('message'),
  locale: text('locale').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  handledAt: timestamp('handled_at', { withTimezone: true }),
  handledBy: uuid('handled_by'),
  invitedAt: timestamp('invited_at', { withTimezone: true }),
  invitedBy: uuid('invited_by'),
  note: text('note'),
})
export type CoreLead = typeof coreLead.$inferSelect
export type NewCoreLead = typeof coreLead.$inferInsert

/* 0112 (Round 4 · Part 2, debt register #47; founder Q-F7: a video check and a 72-hour hold;
   L-AUTH writes the migration — this mirror is W0's, C0a). Recovery from a lost phone, a state of
   /mfa: the person ticks consent, passes the liveness check (adapters' Liveness, mock), and the
   `two_step_recovery` job (1009) clears two-step once `completes_at` (started + 72 h) passes
   uncancelled; the mails carry a one-time cancel link whose SHA-256 alone is kept. One open row per
   person and three a month; staff, index and regulator seats are excluded. `state` open |
   cancelled | done. */
export const coreTwoStepRecovery = coreSchema.table('two_step_recovery', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid('user_id').notNull(),
  state: text('state').notNull().default(sql`'open'::text`),
  consentedAt: timestamp('consented_at', { withTimezone: true }).notNull(),
  livenessRef: text('liveness_ref'),
  cancelTokenSha256: char('cancel_token_sha256', { length: 64 }).notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  completesAt: timestamp('completes_at', { withTimezone: true }).notNull(),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
})
export type CoreTwoStepRecovery = typeof coreTwoStepRecovery.$inferSelect
export type NewCoreTwoStepRecovery = typeof coreTwoStepRecovery.$inferInsert

/* 1007 (Round 4 · Part 2, the weekly prices email; L-PRICES writes the migration — this mirror is
   W0's, C0a). A person with no account who asked for the published prices by mail. Born
   `pending`; the `prices.confirm` link (48 h) makes it `confirmed`; unsubscribe deletes the row (the
   audit keeps `email_sha256`); retention deletes pending rows older than seven days. Only token
   hashes are kept. `email_sha256` is the SHA-256 hex of the normalised address (UNIQUE): the plan
   called it `email_key`, renamed because CLAUDE.md rule 14 (`lint:schema`) bans *key* columns.
   `last_sent_week` is the ISO week of the last `prices.weekly` (`2026-W42`). RLS as core.lead. */
export const corePricesSubscriber = coreSchema.table('prices_subscriber', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  email: text('email').notNull(),
  emailSha256: char('email_sha256', { length: 64 }).notNull(),
  locale: text('locale').notNull(),
  status: text('status').notNull().default(sql`'pending'::text`),
  confirmTokenSha256: char('confirm_token_sha256', { length: 64 }),
  confirmExpiresAt: timestamp('confirm_expires_at', { withTimezone: true }),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  unsubscribeTokenSha256: char('unsubscribe_token_sha256', { length: 64 }).notNull(),
  lastSentWeek: text('last_sent_week'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type CorePricesSubscriber = typeof corePricesSubscriber.$inferSelect
export type NewCorePricesSubscriber = typeof corePricesSubscriber.$inferInsert

/* 0053 (Round 4 · Part 3 · Stage A, lane L5; ADR-0017 §3 decision 8): the first-party e-signature. Written only by the
   SECURITY DEFINER doors core.esign_create / esign_sign / esign_decline (adapters/real/esign.ts); staff and the
   regulator read; a tenant reads through core.esign_envelopes_visible. Envelope ids are uuid v5 (the mock's kept). */
export const coreEsignEnvelope = coreSchema.table('esign_envelope', {
  id: uuid('id').primaryKey(),
  title: text('title').notNull(),
  kind: text('kind').notNull(),
  documentSha256: char('document_sha256', { length: 64 }).notNull(),
  state: text('state').notNull().default(sql`'sent'::text`),
  signedAt: timestamp('signed_at', { withTimezone: true }),
  countersignatureRef: char('countersignature_ref', { length: 64 }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  completionSha256: char('completion_sha256', { length: 64 }),
  declinedReason: text('declined_reason'),
  declinedAt: timestamp('declined_at', { withTimezone: true }),
  origin: text('origin').notNull().default(sql`'first_party'::text`),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type CoreEsignEnvelope = typeof coreEsignEnvelope.$inferSelect

export const coreEsignSigner = coreSchema.table(
  'esign_signer',
  {
    envelopeId: uuid('envelope_id').notNull(),
    userId: uuid('user_id').notNull(),
    role: text('role').notNull(),
    name: text('name').notNull(),
    position: smallint('position').notNull(),
  },
  (t) => [primaryKey({ columns: [t.envelopeId, t.userId] })],
)
export type CoreEsignSigner = typeof coreEsignSigner.$inferSelect

export const coreEsignSignature = coreSchema.table('esign_signature', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  envelopeId: uuid('envelope_id').notNull(),
  userId: uuid('user_id').notNull(),
  role: text('role').notNull(),
  tenantId: uuid('tenant_id'),
  ip: inet('ip'),
  userAgent: text('user_agent'),
  consentTextKey: text('consent_text_key').notNull(),
  consentTextSha256: char('consent_text_sha256', { length: 64 }).notNull(),
  documentSha256: char('document_sha256', { length: 64 }).notNull(),
  sessionSha256: char('session_sha256', { length: 64 }),
  mfaAt: timestamp('mfa_at', { withTimezone: true }),
  auditEventId: bigint('audit_event_id', { mode: 'number' }),
  origin: text('origin').notNull().default(sql`'first_party'::text`),
  signedAt: timestamp('signed_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type CoreEsignSignature = typeof coreEsignSignature.$inferSelect
