/* Drizzle mirror of schema `compliance`. KYB, sanctions, provenance, transaction monitoring, the ladder (0009).

   GENERATED from the live database by introspection and then kept by hand. The hand-
   written SQL in db/migrations is the truth: every CHECK, trigger, EXCLUDE, policy and
   GRANT lives there, and drizzle-kit is never allowed to push. This file exists so that
   reads and writes are typed, and so that money arrives as a Decimal rather than a
   string that somebody will eventually pass to Number().

   tests/db/schema-drift.test.ts introspects information_schema and fails if any table or
   column named here has gone missing or changed type. */
import { sql } from 'drizzle-orm'
import { boolean, char, date, integer, jsonb, numeric, pgSchema, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { factor, money, rate, ratio } from '@/lib/db/numeric'
import { complianceKybStatus, complianceSanctionStep, complianceSanctionsList, complianceScreenResult, complianceTmRule, coreKybTier, marketComparatorKind, marketScreenBand } from './enums'

export const complianceSchema = pgSchema('compliance')

export const complianceConcentrationSnapshot = complianceSchema.table('concentration_snapshot', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  asOf: date('as_of').notNull(),
  scope: text('scope').notNull(),
  subjectRef: text('subject_ref').notNull(),
  share: ratio('share').notNull(),
  cap: ratio('cap').notNull(),
  breached: boolean('breached').generatedAlwaysAs(sql`(share > cap)`),
  detail: jsonb('detail').notNull().default(sql`'{}'::jsonb`),
})
export type ComplianceConcentrationSnapshot = typeof complianceConcentrationSnapshot.$inferSelect
export type NewComplianceConcentrationSnapshot = typeof complianceConcentrationSnapshot.$inferInsert

export const complianceDistressAttestation = complianceSchema.table('distress_attestation', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  listingId: uuid('listing_id').notNull(),
  expiryWithinDays: integer('expiry_within_days').notNull(),
  attestationPollId: uuid('attestation_poll_id'),
  signedBy: uuid('signed_by').notNull(),
  documentId: uuid('document_id'),
  at: timestamp('at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type ComplianceDistressAttestation = typeof complianceDistressAttestation.$inferSelect
export type NewComplianceDistressAttestation = typeof complianceDistressAttestation.$inferInsert

export const complianceKybCheck = complianceSchema.table('kyb_check', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  tierRequested: coreKybTier('tier_requested').notNull(),
  tierGranted: coreKybTier('tier_granted'),
  vendorRef: text('vendor_ref'),
  status: complianceKybStatus('status').notNull().default(sql`'pending'::kyb_status`),
  collected: jsonb('collected').notNull().default(sql`'{}'::jsonb`),
  bankAccountInOwnName: boolean('bank_account_in_own_name'),
  bankJurisdiction: char('bank_jurisdiction', { length: 2 }),
  incorporationDate: date('incorporation_date'),
  videoLivenessAt: timestamp('video_liveness_at', { withTimezone: true }),
  adverseMediaResult: text('adverse_media_result'),
  checkedAt: timestamp('checked_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  eventTrigger: text('event_trigger'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  // 0908_person_kyc.sql (W2-L7; D10, J31, J32): who the check is about (follows the account's
  // kind), a person's identity document, the video-check consent stamp, and the duplicate-person
  // flag (set on insert only; a flagged check is never cleared). The identity columns and the
  // flag are app_compliance's to read.
  subjectKind: text('subject_kind').notNull().default(sql`'entity'::text`),
  idDocumentKind: text('id_document_kind'),
  idDocumentCountry: char('id_document_country', { length: 2 }),
  identityCheckedAt: timestamp('identity_checked_at', { withTimezone: true }),
  livenessConsentAt: timestamp('liveness_consent_at', { withTimezone: true }),
  duplicateIdentity: boolean('duplicate_identity').notNull().default(false),
  // 0909_person_kyc_recheck.sql (SEC2-009, SEC2-033): the person's identity version when the check
  // opened (a clear is refused once it has moved), and the Liveness session bound to the check.
  identityVersion: integer('identity_version'),
  videoLivenessRef: text('video_liveness_ref'),
  // 0916_kyb_vendor_verdict.sql (Round 4 · Part 3, L4): the identity vendor's review and answer, the video check's
  // state, and the founder's F6 default when it cleared a T1 check. vendor_status and liveness_status are where the
  // applicant stands (app_staff reads them); the answer, its labels and the stamps are app_compliance's.
  vendorStatus: text('vendor_status'),
  vendorAnswer: text('vendor_answer'),
  vendorRejectType: text('vendor_reject_type'),
  vendorLabels: text('vendor_labels').array().notNull().default(sql`'{}'::text[]`),
  vendorReviewedAt: timestamp('vendor_reviewed_at', { withTimezone: true }),
  livenessStatus: text('liveness_status'),
  livenessCheckedAt: timestamp('liveness_checked_at', { withTimezone: true }),
  decidedByPolicy: text('decided_by_policy'),
})
export type ComplianceKybCheck = typeof complianceKybCheck.$inferSelect
export type NewComplianceKybCheck = typeof complianceKybCheck.$inferInsert

export const complianceKybUbo = complianceSchema.table('kyb_ubo', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  kybCheckId: uuid('kyb_check_id').notNull(),
  nameHash: char('name_hash', { length: 64 }).notNull(),
  sharePct: numeric('share_pct', { precision: 5, scale: 2 }).notNull(),
  pep: boolean('pep').notNull().default(sql`false`),
  sanctionsScreenId: uuid('sanctions_screen_id'),
  screeningRequired: boolean('screening_required').generatedAlwaysAs(sql`(share_pct >= (25)::numeric)`),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type ComplianceKybUbo = typeof complianceKybUbo.$inferSelect
export type NewComplianceKybUbo = typeof complianceKybUbo.$inferInsert

export const complianceProvenanceDeclaration = complianceSchema.table('provenance_declaration', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  listingId: uuid('listing_id').notNull(),
  signedBy: uuid('signed_by').notNull(),
  signedAt: timestamp('signed_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  acquisitionDate: date('acquisition_date'),
  channel: text('channel'),
  counterparty: text('counterparty'),
  promotionalAny: boolean('promotional_any').notNull().default(sql`false`),
  grantedAny: boolean('granted_any').notNull().default(sql`false`),
  thirdPartyAcquired: boolean('third_party_acquired').notNull().default(sql`false`),
  fromCreditBroker: boolean('from_credit_broker').notNull().default(sql`false`),
  noDispute: boolean('no_dispute').notNull().default(sql`true`),
  agreementPermitsDelivery: boolean('agreement_permits_delivery').notNull().default(sql`true`),
  notEncumbered: boolean('not_encumbered').notNull().default(sql`true`),
  // 0913: widened to every unusual answer and a non-empty note (it is the column the queue and
  // 0402's provenance_review_pending hold read).
  manualReview: boolean('manual_review').generatedAlwaysAs(
    sql`(promotional_any OR granted_any OR third_party_acquired OR (NOT no_dispute) OR (NOT agreement_permits_delivery) OR (NOT not_encumbered) OR ((note IS NOT NULL) AND (btrim(note) <> ''::text)))`,
  ),
  documentId: uuid('document_id'),
  retainUntil: date('retain_until').notNull(),
  // 0900_compliance_appeals.sql
  reviewedBy: uuid('reviewed_by'),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  decision: text('decision'),
  decisionNote: text('decision_note'),
  // 0913: the seller's own words (≤ 500), NULL when none; signed with the declaration.
  note: text('note'),
})
export type ComplianceProvenanceDeclaration = typeof complianceProvenanceDeclaration.$inferSelect
export type NewComplianceProvenanceDeclaration = typeof complianceProvenanceDeclaration.$inferInsert

export const complianceSanctionEvent = complianceSchema.table('sanction_event', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  step: complianceSanctionStep('step').notNull(),
  trigger: text('trigger').notNull(),
  evidence: jsonb('evidence').notNull().default(sql`'{}'::jsonb`),
  authorityUserId: uuid('authority_user_id'),
  public: boolean('public').notNull().default(sql`false`),
  at: timestamp('at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  liftedAt: timestamp('lifted_at', { withTimezone: true }),
  liftFourEyesId: uuid('lift_four_eyes_id'),
})
export type ComplianceSanctionEvent = typeof complianceSanctionEvent.$inferSelect
export type NewComplianceSanctionEvent = typeof complianceSanctionEvent.$inferInsert

export const complianceSanctionsScreen = complianceSchema.table('sanctions_screen', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id'),
  subjectType: text('subject_type').notNull(),
  subjectRef: text('subject_ref').notNull(),
  lists: complianceSanctionsList('lists').array().notNull(),
  result: complianceScreenResult('result').notNull(),
  score: ratio('score'),
  disposition: text('disposition'),
  disposedBy: uuid('disposed_by'),
  screenedAt: timestamp('screened_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  deltaRun: boolean('delta_run').notNull().default(sql`false`),
  // 0906_compliance_perimeter.sql (SECURITY-R1 SEC-008): the disposition is saved once, with its moment.
  disposedAt: timestamp('disposed_at', { withTimezone: true }),
  // 0906 (fix round): `confirmed` opens the seller halt; `false_positive` opens nothing.
  dispositionOutcome: text('disposition_outcome'),
  // 0916 (Round 4 · Part 3, L4): which screen produced the row, and the vendor's case for its subject.
  source: text('source').notNull().default(sql`'legacy'::text`),
  vendorRef: text('vendor_ref'),
})
export type ComplianceSanctionsScreen = typeof complianceSanctionsScreen.$inferSelect
export type NewComplianceSanctionsScreen = typeof complianceSanctionsScreen.$inferInsert

export const complianceScreenReview = complianceSchema.table('screen_review', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  listingId: uuid('listing_id').notNull(),
  band: marketScreenBand('band').notNull(),
  openedAt: timestamp('opened_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
  // 0900_compliance_appeals.sql
  reviewedBy: uuid('reviewed_by'),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  outcome: text('outcome'),
  note: text('note'),
})
export type ComplianceScreenReview = typeof complianceScreenReview.$inferSelect
export type NewComplianceScreenReview = typeof complianceScreenReview.$inferInsert

export const complianceTmAlert = complianceSchema.table('tm_alert', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  rule: complianceTmRule('rule').notNull(),
  subjectTenantId: uuid('subject_tenant_id'),
  evidence: jsonb('evidence').notNull().default(sql`'{}'::jsonb`),
  openedAt: timestamp('opened_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  ownerUserId: uuid('owner_user_id'),
  triageDueAt: timestamp('triage_due_at', { withTimezone: true }).notNull().default(sql`add_business_days(ops.now(), 2)`),
  disposition: text('disposition'),
  disposedAt: timestamp('disposed_at', { withTimezone: true }),
  falsePositive: boolean('false_positive'),
  caseRef: text('case_ref'),
})
export type ComplianceTmAlert = typeof complianceTmAlert.$inferSelect
export type NewComplianceTmAlert = typeof complianceTmAlert.$inferInsert

export const complianceTmTuningLog = complianceSchema.table('tm_tuning_log', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  rule: complianceTmRule('rule').notNull(),
  before: jsonb('before').notNull(),
  after: jsonb('after').notNull(),
  rationale: text('rationale').notNull(),
  changedBy: uuid('changed_by'),
  at: timestamp('at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type ComplianceTmTuningLog = typeof complianceTmTuningLog.$inferSelect
export type NewComplianceTmTuningLog = typeof complianceTmTuningLog.$inferInsert

export const complianceTrustedPayoutAccount = complianceSchema.table('trusted_payout_account', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  processorExternalAccountRef: text('processor_external_account_ref').notNull(),
  accountHolderName: text('account_holder_name').notNull(),
  bankJurisdiction: char('bank_jurisdiction', { length: 2 }),
  addedAt: timestamp('added_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  firstSettlementHoldUntil: timestamp('first_settlement_hold_until', { withTimezone: true }).generatedAlwaysAs(sql`hold_24h(added_at)`),
  active: boolean('active').notNull().default(sql`true`),
  changeFourEyesId: uuid('change_four_eyes_id'),
  /* 0917 (Round 4 · Part 3, lane L3b): the processor that reported the destination, its payouts switch as last
     reported, and the bank account's last four digits (lib/payments/payee.ts). All NULL on a typed destination. */
  processor: text('processor'),
  payoutsEnabled: boolean('payouts_enabled'),
  last4: char('last4', { length: 4 }),
})
export type ComplianceTrustedPayoutAccount = typeof complianceTrustedPayoutAccount.$inferSelect
export type NewComplianceTrustedPayoutAccount = typeof complianceTrustedPayoutAccount.$inferInsert

/* ── added after 0014: 0900_compliance_appeals.sql ── */

export const complianceAppeal = complianceSchema.table('appeal', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  sanctionEventId: uuid('sanction_event_id').notNull(),
  filedBy: uuid('filed_by'),
  filedAt: timestamp('filed_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  dueAt: timestamp('due_at', { withTimezone: true }).notNull().default(sql`add_business_days(ops.now(), 10)`),
  evidenceDocumentId: uuid('evidence_document_id'),
  decision: text('decision'),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  decisionNote: text('decision_note'),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  restoredAt: timestamp('restored_at', { withTimezone: true }),
  feeCreditAmount: money('fee_credit_amount'),
  feeCreditCurrency: char('fee_credit_currency', { length: 3 }),
})
export type ComplianceAppeal = typeof complianceAppeal.$inferSelect
export type NewComplianceAppeal = typeof complianceAppeal.$inferInsert

/* ── 0906_compliance_perimeter.sql (SECURITY-R1 SEC-025): every price screen, append-only ── */

export const complianceScreenAttempt = complianceSchema.table('screen_attempt', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  surface: text('surface').notNull(),
  listingId: uuid('listing_id'),
  quoteId: uuid('quote_id'),
  band: marketScreenBand('band').notNull(),
  ratio: factor('ratio'),
  pricePerUnit: rate('price_per_unit').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  comparatorKind: marketComparatorKind('comparator_kind'),
  screenBasis: jsonb('screen_basis').notNull().default(sql`'{}'::jsonb`),
  attemptedBy: uuid('attempted_by'),
  attemptedAt: timestamp('attempted_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type ComplianceScreenAttempt = typeof complianceScreenAttempt.$inferSelect
export type NewComplianceScreenAttempt = typeof complianceScreenAttempt.$inferInsert

/* ── 0916_kyb_vendor_verdict.sql (Round 4 · Part 3, L4): a sanctions screen the vendor has not answered yet ── */

export const complianceScreenRequest = complianceSchema.table('screen_request', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  subjectType: text('subject_type').notNull(),
  subjectRef: text('subject_ref').notNull(),
  kybCheckId: uuid('kyb_check_id'),
  kybUboId: uuid('kyb_ubo_id'),
  source: text('source').notNull(),
  vendorRef: text('vendor_ref').notNull(),
  reason: text('reason').notNull(),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  sanctionsScreenId: uuid('sanctions_screen_id'),
})
export type ComplianceScreenRequest = typeof complianceScreenRequest.$inferSelect
export type NewComplianceScreenRequest = typeof complianceScreenRequest.$inferInsert
