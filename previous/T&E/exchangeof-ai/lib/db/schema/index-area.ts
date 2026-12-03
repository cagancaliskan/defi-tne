/* Drizzle mirror of schema `index`. Layer 3, behind the barrier — references, series, methodology, oversight (0008).

   GENERATED from the live database by introspection and then kept by hand. The hand-
   written SQL in db/migrations is the truth: every CHECK, trigger, EXCLUDE, policy and
   GRANT lives there, and drizzle-kit is never allowed to push. This file exists so that
   reads and writes are typed, and so that money arrives as a Decimal rather than a
   string that somebody will eventually pass to Number().

   tests/db/schema-drift.test.ts introspects information_schema and fails if any table or
   column named here has gone missing or changed type. */
import { sql } from 'drizzle-orm'
import { boolean, char, date, integer, jsonb, numeric, pgSchema, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { money, rate, ratio } from '@/lib/db/numeric'
import { indexLicenceTier, indexOversightDecisionKind, indexReferenceBasis, indexSeriesState, marketInstrumentKind } from './enums'

export const indexSchema = pgSchema('index')

export const indexBarrierTestLog = indexSchema.table('barrier_test_log', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  testedAt: timestamp('tested_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  testerUserId: uuid('tester_user_id'),
  findings: jsonb('findings').notNull().default(sql`'{}'::jsonb`),
  documentId: uuid('document_id'),
})
export type IndexBarrierTestLog = typeof indexBarrierTestLog.$inferSelect
export type NewIndexBarrierTestLog = typeof indexBarrierTestLog.$inferInsert

export const indexCoiRegister = indexSchema.table('coi_register', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid('user_id').notNull(),
  nature: text('nature').notNull(),
  declaredAt: timestamp('declared_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  mitigation: text('mitigation'),
  reviewedBy: uuid('reviewed_by'),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
})
export type IndexCoiRegister = typeof indexCoiRegister.$inferSelect
export type NewIndexCoiRegister = typeof indexCoiRegister.$inferInsert

export const indexContributor = indexSchema.table('contributor', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  accountableSubmitterUserId: uuid('accountable_submitter_user_id'),
  codeOfConductDocumentId: uuid('code_of_conduct_document_id'),
  signedAt: timestamp('signed_at', { withTimezone: true }),
  quarterlyAttestedAt: timestamp('quarterly_attested_at', { withTimezone: true }),
  positionDisclosure: jsonb('position_disclosure').notNull().default(sql`'{}'::jsonb`),
  active: boolean('active').notNull().default(sql`true`),
})
export type IndexContributor = typeof indexContributor.$inferSelect
export type NewIndexContributor = typeof indexContributor.$inferInsert

export const indexEntityRecord = indexSchema.table('entity_record', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  legalName: text('legal_name').notNull(),
  registrationNumber: text('registration_number').notNull(),
  jurisdiction: char('jurisdiction', { length: 2 }).notNull(),
  incorporatedAt: date('incorporated_at').notNull(),
  independentChairUserId: uuid('independent_chair_user_id'),
  documentId: uuid('document_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type IndexEntityRecord = typeof indexEntityRecord.$inferSelect
export type NewIndexEntityRecord = typeof indexEntityRecord.$inferInsert

export const indexLicence = indexSchema.table('licence', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id'),
  kind: indexLicenceTier('kind').notNull(),
  priceAmount: money('price_amount').notNull().default(sql`0`),
  currency: char('currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  period: text('period').notNull().default(sql`'year'::text`),
  perContractAmount: money('per_contract_amount'),
  seats: integer('seats'),
  startsOn: date('starts_on'),
  endsOn: date('ends_on'),
  active: boolean('active').notNull().default(sql`true`),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type IndexLicence = typeof indexLicence.$inferSelect
export type NewIndexLicence = typeof indexLicence.$inferInsert

export const indexMarketReference = indexSchema.table('market_reference', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  instrument: marketInstrumentKind('instrument').notNull(),
  grade: text('grade'),
  region: text('region').notNull(),
  dataClass: text('data_class').notNull(),
  tenorStart: timestamp('tenor_start', { withTimezone: true }),
  tenorEnd: timestamp('tenor_end', { withTimezone: true }),
  basis: indexReferenceBasis('basis').notNull(),
  unit: text('unit').notNull(),
  rate: rate('rate').notNull(),
  rateP10: rate('rate_p10'),
  rateP90: rate('rate_p90'),
  currency: char('currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  nInputs: integer('n_inputs').notNull().default(sql`1`),
  inputHhi: numeric('input_hhi', { precision: 8, scale: 6 }),
  methodologyVersion: text('methodology_version'),
  effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull(),
  effectiveTo: timestamp('effective_to', { withTimezone: true }),
  observedAt: timestamp('observed_at', { withTimezone: true }).notNull(),
  consentInstrumentRef: text('consent_instrument_ref'),
  countersignatureRef: text('countersignature_ref'),
  deskPrincipal: boolean('desk_principal').notNull().default(sql`false`),
  listingId: uuid('listing_id'),
  sliceId: uuid('slice_id'),
  evidencePackId: uuid('evidence_pack_id'),
  sellerTenantId: uuid('seller_tenant_id'),
  buyerTenantId: uuid('buyer_tenant_id'),
  pairKey: char('pair_key', { length: 64 }),
  contributorTenantId: uuid('contributor_tenant_id'),
  isPrint: boolean('is_print').notNull().default(sql`false`),
  heldForReview: boolean('held_for_review').notNull().default(sql`false`),
  holdReason: text('hold_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  rank: integer('rank').generatedAlwaysAs(sql`
CASE basis
    WHEN 'venue_print'::reference_basis THEN 1
    WHEN 'desk_brokered'::reference_basis THEN 2
    WHEN 'panel_contributed'::reference_basis THEN 3
    WHEN 'observed_bilateral'::reference_basis THEN 3
    WHEN 'venue_quote'::reference_basis THEN 4
    WHEN 'posted_rate'::reference_basis THEN 5
    WHEN 'modelled'::reference_basis THEN 5
    ELSE NULL::integer
END`),
})
export type IndexMarketReference = typeof indexMarketReference.$inferSelect
export type NewIndexMarketReference = typeof indexMarketReference.$inferInsert

export const indexMethodology = indexSchema.table('methodology', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  version: text('version').notNull(),
  params: jsonb('params').notNull(),
  documentId: uuid('document_id'),
  signedSha256: char('signed_sha256', { length: 64 }),
  approvedDecisionId: uuid('approved_decision_id'),
  effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull(),
  consultationDays: integer('consultation_days').notNull().default(sql`60`),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type IndexMethodology = typeof indexMethodology.$inferSelect
export type NewIndexMethodology = typeof indexMethodology.$inferInsert

export const indexOversightDecision = indexSchema.table('oversight_decision', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  kind: indexOversightDecisionKind('kind').notNull(),
  subjectRef: text('subject_ref').notNull(),
  decidedAt: timestamp('decided_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  outcome: text('outcome').notNull(),
  minutesDocumentId: uuid('minutes_document_id').notNull(),
  rejectedBy: uuid('rejected_by').array().notNull().default(sql`'{}'::uuid[]`),
  fourEyesId: uuid('four_eyes_id'),
  note: text('note'),
})
export type IndexOversightDecision = typeof indexOversightDecision.$inferSelect
export type NewIndexOversightDecision = typeof indexOversightDecision.$inferInsert

export const indexOversightMember = indexSchema.table('oversight_member', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid('user_id').notNull(),
  displayName: text('display_name').notNull(),
  independent: boolean('independent').notNull(),
  noVenueVolumeInterest: boolean('no_venue_volume_interest').notNull().default(sql`false`),
  providerTenantId: uuid('provider_tenant_id'),
  appointedAt: timestamp('appointed_at', { withTimezone: true }).notNull(),
  endedAt: timestamp('ended_at', { withTimezone: true }),
})
export type IndexOversightMember = typeof indexOversightMember.$inferSelect
export type NewIndexOversightMember = typeof indexOversightMember.$inferInsert

export const indexRevision = indexSchema.table('revision', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  seriesPointId: uuid('series_point_id').notNull(),
  oldValue: rate('old_value'),
  newValue: rate('new_value'),
  currency: char('currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  reason: text('reason').notNull(),
  publishedAt: timestamp('published_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type IndexRevision = typeof indexRevision.$inferSelect
export type NewIndexRevision = typeof indexRevision.$inferInsert

export const indexSeries = indexSchema.table('series', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  code: text('code').notNull(),
  displayName: text('display_name').notNull(),
  instrument: marketInstrumentKind('instrument').notNull(),
  region: text('region').notNull(),
  dataClass: text('data_class').notNull(),
  tenorBucket: text('tenor_bucket').notNull(),
  unit: text('unit').notNull(),
  currency: char('currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  methodologyId: uuid('methodology_id'),
  state: indexSeriesState('state').notNull().default(sql`'draft'::series_state`),
  suspendedAt: timestamp('suspended_at', { withTimezone: true }),
  suspendedReason: text('suspended_reason'),
  delistedAt: timestamp('delisted_at', { withTimezone: true }),
  cessationFallback: text('cessation_fallback'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type IndexSeries = typeof indexSeries.$inferSelect
export type NewIndexSeries = typeof indexSeries.$inferInsert

export const indexSeriesPoint = indexSchema.table('series_point', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  seriesId: uuid('series_id').notNull(),
  asOf: date('as_of').notNull(),
  revisionNo: integer('revision_no').notNull().default(sql`0`),
  value: rate('value'),
  valueP10: rate('value_p10'),
  valueP90: rate('value_p90'),
  currency: char('currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  nTx: integer('n_tx').notNull().default(sql`0`),
  nPairs: integer('n_pairs').notNull().default(sql`0`),
  maxPairShare: ratio('max_pair_share'),
  maxContributorShare: ratio('max_contributor_share'),
  basisComposition: jsonb('basis_composition').notNull().default(sql`'{}'::jsonb`),
  flagged: boolean('flagged').notNull(),
  flagReason: text('flag_reason'),
  attribution: jsonb('attribution').notNull().default(sql`'{}'::jsonb`),
  methodologyVersion: text('methodology_version').notNull(),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  revisedAt: timestamp('revised_at', { withTimezone: true }),
  revisionReason: text('revision_reason'),
  lockedAt: timestamp('locked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type IndexSeriesPoint = typeof indexSeriesPoint.$inferSelect
export type NewIndexSeriesPoint = typeof indexSeriesPoint.$inferInsert

export const indexSeriesPointInput = indexSchema.table('series_point_input', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  seriesPointId: uuid('series_point_id').notNull(),
  marketReferenceId: uuid('market_reference_id').notNull(),
  weight: ratio('weight'),
  included: boolean('included').notNull(),
  exclusionReason: text('exclusion_reason'),
  decidedBy: uuid('decided_by'),
  at: timestamp('at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type IndexSeriesPointInput = typeof indexSeriesPointInput.$inferSelect
export type NewIndexSeriesPointInput = typeof indexSeriesPointInput.$inferInsert

/* ── added after 0014: 0702_index_area_surfaces.sql ── */

export const indexIntakeDecision = indexSchema.table('intake_decision', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  sliceId: uuid('slice_id').notNull(),
  evidencePackId: uuid('evidence_pack_id').notNull(),
  packSha256: char('pack_sha256', { length: 64 }),
  outcome: text('outcome').notNull(),
  reason: text('reason'),
  marketReferenceId: uuid('market_reference_id'),
  decidedBy: uuid('decided_by').notNull(),
  decidedAt: timestamp('decided_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type IndexIntakeDecision = typeof indexIntakeDecision.$inferSelect
export type NewIndexIntakeDecision = typeof indexIntakeDecision.$inferInsert
