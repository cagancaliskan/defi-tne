/* Drizzle mirror of schema `market`. Layer 2·1 — listings, slices, consent, execution, settlement, fees, evidence (0007).

   GENERATED from the live database by introspection and then kept by hand. The hand-
   written SQL in db/migrations is the truth: every CHECK, trigger, EXCLUDE, policy and
   GRANT lives there, and drizzle-kit is never allowed to push. This file exists so that
   reads and writes are typed, and so that money arrives as a Decimal rather than a
   string that somebody will eventually pass to Number().

   tests/db/schema-drift.test.ts introspects information_schema and fails if any table or
   column named here has gone missing or changed type. */
import { sql } from 'drizzle-orm'
import { bigint, boolean, char, date, integer, jsonb, numeric, pgSchema, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { factor, money, rate, ratio } from '@/lib/db/numeric'
import { inet } from '@/lib/db/inet'
import { coreKybTier, marketAttestationStrength, marketBook, marketComparatorKind, marketConsentStatus, marketCorridorStatus, marketEconomicStructure, marketFeeEngine, marketInstrumentKind, marketIntegrationDepth, marketListingState, marketMarketForm, marketPaymentEventKind, marketPriceMode, marketQuoteState, marketRfqState, marketScreenBand, marketSettlementState, marketSliceState, registerProviderKind } from './enums'

export const marketSchema = pgSchema('market')

export const marketAttestationPoll = marketSchema.table('attestation_poll', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  listingId: uuid('listing_id').notNull(),
  polledAt: timestamp('polled_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  strength: marketAttestationStrength('strength').notNull(),
  remainingUnits: money('remaining_units'),
  result: text('result').notNull(),
  raw: jsonb('raw').notNull().default(sql`'{}'::jsonb`),
})
export type MarketAttestationPoll = typeof marketAttestationPoll.$inferSelect
export type NewMarketAttestationPoll = typeof marketAttestationPoll.$inferInsert

export const marketBuyerPaymentMethod = marketSchema.table('buyer_payment_method', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  /** 0503: NULL only while the hosted session is open or lapsed (`state` open | expired). */
  processorRef: text('processor_ref'),
  brand: text('brand'),
  last4: char('last4', { length: 4 }),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  active: boolean('active').notNull().default(sql`true`),
  addedAt: timestamp('added_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  /* 0503 (Round 4 · Part 3, lane L3b): the processor that holds the method, written by the platform from the
     processor's answer (lib/payments/method.ts). All NULL on a pre-Part-3 row. */
  processor: text('processor'),
  customerRef: text('customer_ref'),
  kind: text('kind'),
  state: text('state'),
  sessionRef: text('session_ref'),
  returnListingId: uuid('return_listing_id'),
  /** 0504 (the SEAMS lane): the instrument whose Ask sheet sent the person out — that sheet's way back. */
  returnInstrument: marketInstrumentKind('return_instrument'),
})
export type MarketBuyerPaymentMethod = typeof marketBuyerPaymentMethod.$inferSelect
export type NewMarketBuyerPaymentMethod = typeof marketBuyerPaymentMethod.$inferInsert

export const marketConsentAuthority = marketSchema.table('consent_authority', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  provider: registerProviderKind('provider').notNull(),
  instrument: marketInstrumentKind('instrument'),
  providerTenantId: uuid('provider_tenant_id'),
  personName: text('person_name').notNull(),
  role: text('role'),
  email: text('email'),
  channelEstablishedIndependently: boolean('channel_established_independently').notNull(),
  channelEvidenceDocumentId: uuid('channel_evidence_document_id'),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  providerUserId: uuid('provider_user_id'),
  active: boolean('active').notNull().default(sql`true`),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  createdBy: uuid('created_by'), // 0304_desk_integrity.sql (SEC-L4): registered by one person …
  verifiedBy: uuid('verified_by'), // … verified by another, against the channel evidence
})
export type MarketConsentAuthority = typeof marketConsentAuthority.$inferSelect
export type NewMarketConsentAuthority = typeof marketConsentAuthority.$inferInsert

export const marketConsentInstrument = marketSchema.table('consent_instrument', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  listingId: uuid('listing_id').notNull(),
  sliceId: uuid('slice_id').notNull(),
  consentRequestId: uuid('consent_request_id').notNull(),
  signedByAuthorityId: uuid('signed_by_authority_id').notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  documentId: uuid('document_id').notNull(),
  perTransaction: boolean('per_transaction').notNull().default(sql`true`),
  carveOutRef: text('carve_out_ref'),
  /** 0604 (SEC-006): the person who recorded the consent, stamped by the database. */
  recordedBy: uuid('recorded_by'),
  /** 0609 (Round 4 · Part 2, a standing carve-out stands as consent; L-TRANSFERS): 'per_transaction'
   *  (a signed letter for this slice) | 'standing_carve_out' (covered by a signed, applied carve-out;
   *  `market.carve_out_covers`). Mirror written in W0 by C0a. */
  basis: text('basis').notNull().default(sql`'per_transaction'::text`),
  /** 0609: the carve-out proposal that covers this slice; set exactly when `basis` is
   *  'standing_carve_out' (CHECK). */
  carveOutProposalId: uuid('carve_out_proposal_id'),
})
export type MarketConsentInstrument = typeof marketConsentInstrument.$inferSelect
export type NewMarketConsentInstrument = typeof marketConsentInstrument.$inferInsert

export const marketConsentRequest = marketSchema.table('consent_request', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  listingId: uuid('listing_id').notNull(),
  sliceId: uuid('slice_id').notNull(),
  authorityId: uuid('authority_id').notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  channel: text('channel').notNull(),
  letterDocumentId: uuid('letter_document_id'),
  sliceScheduleDocumentId: uuid('slice_schedule_document_id'),
  state: text('state').notNull().default(sql`'sent'::text`),
  respondedAt: timestamp('responded_at', { withTimezone: true }),
  refusalDocumentId: uuid('refusal_document_id'),
  /** 0604 (SEC-006): the person who sent the request, stamped by the database. */
  sentBy: uuid('sent_by'),
  daysToConsent: integer('days_to_consent').generatedAlwaysAs(sql`
CASE
    WHEN (responded_at IS NULL) THEN NULL::integer
    ELSE (floor((EXTRACT(epoch FROM (responded_at - sent_at)) / (86400)::numeric)))::integer
END`),
})
export type MarketConsentRequest = typeof marketConsentRequest.$inferSelect
export type NewMarketConsentRequest = typeof marketConsentRequest.$inferInsert

export const marketEvidencePack = marketSchema.table('evidence_pack', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  buyerTenantId: uuid('buyer_tenant_id').notNull(),
  listingId: uuid('listing_id').notNull(),
  sliceId: uuid('slice_id').notNull(),
  sellerScheduleDocumentId: uuid('seller_schedule_document_id'),
  buyerScheduleDocumentId: uuid('buyer_schedule_document_id'),
  consentInstrumentId: uuid('consent_instrument_id'),
  executionConfirmationId: uuid('execution_confirmation_id'),
  settlementId: uuid('settlement_id'),
  settledPriceDocumentId: uuid('settled_price_document_id'),
  units: money('units'),
  unit: text('unit'),
  instrument: marketInstrumentKind('instrument'),
  constraints: jsonb('constraints'),
  remainingTermBucket: text('remaining_term_bucket'),
  corridorAtMatch: jsonb('corridor_at_match'),
  referenceBasis: jsonb('reference_basis'),
  hoursToClose: numeric('hours_to_close', { precision: 10, scale: 2 }),
  uboOverlapResult: boolean('ubo_overlap_result'),
  brokerNotPrincipalAttestedBy: uuid('broker_not_principal_attested_by'),
  brokerNotPrincipalAttestedAt: timestamp('broker_not_principal_attested_at', { withTimezone: true }),
  packSha256: char('pack_sha256', { length: 64 }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  /** 0604 (SEC-063): what `pack_sha256` covers (its RFC 8785 canonical JSON). */
  manifest: jsonb('manifest'),
  /** 0604 §8 (fix round): set when the index returns the sealed pack; the re-seal clears it. */
  returnedAt: timestamp('returned_at', { withTimezone: true }),
  complete: boolean('complete').generatedAlwaysAs(sql`((seller_schedule_document_id IS NOT NULL) AND (buyer_schedule_document_id IS NOT NULL) AND (consent_instrument_id IS NOT NULL) AND (execution_confirmation_id IS NOT NULL) AND (settlement_id IS NOT NULL) AND (settled_price_document_id IS NOT NULL) AND (ubo_overlap_result IS NOT NULL) AND (broker_not_principal_attested_by IS NOT NULL) AND (broker_not_principal_attested_at IS NOT NULL) AND (pack_sha256 IS NOT NULL))`),
})
export type MarketEvidencePack = typeof marketEvidencePack.$inferSelect
export type NewMarketEvidencePack = typeof marketEvidencePack.$inferInsert

/** 0604 §8 (fix round): every seal an index rejection returned. Insert-only; written by
 *  market.return_evidence_pack() alone. */
export const marketEvidencePackSeal = marketSchema.table('evidence_pack_seal', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  evidencePackId: uuid('evidence_pack_id').notNull(),
  sliceId: uuid('slice_id').notNull(),
  packSha256: text('pack_sha256').notNull(),
  manifest: jsonb('manifest'),
  completedAt: timestamp('completed_at', { withTimezone: true }).notNull(),
  returnedAt: timestamp('returned_at', { withTimezone: true }).notNull(),
  returnedBy: uuid('returned_by'),
})
export type MarketEvidencePackSeal = typeof marketEvidencePackSeal.$inferSelect

export const marketExecutionConfirmation = marketSchema.table('execution_confirmation', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  listingId: uuid('listing_id').notNull(),
  sliceId: uuid('slice_id').notNull(),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  confirmedByAuthorityId: uuid('confirmed_by_authority_id'),
  opProvisioned: boolean('op_provisioned').notNull(),
  opBillingReattributed: boolean('op_billing_reattributed').notNull(),
  opObligationNetted: boolean('op_obligation_netted').notNull(),
  buyerProviderTenantRef: text('buyer_provider_tenant_ref').notNull(),
  documentId: uuid('document_id').notNull(),
  /** 0604 (SEC-006): the person who confirmed the execution, stamped by the database. */
  recordedBy: uuid('recorded_by'),
})
export type MarketExecutionConfirmation = typeof marketExecutionConfirmation.$inferSelect
export type NewMarketExecutionConfirmation = typeof marketExecutionConfirmation.$inferInsert

export const marketFeeAssessment = marketSchema.table('fee_assessment', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  buyerTenantId: uuid('buyer_tenant_id'),
  listingId: uuid('listing_id').notNull(),
  sliceId: uuid('slice_id').notNull(),
  scheduleId: uuid('schedule_id').notNull(),
  baseFaceValue: money('base_face_value').notNull(),
  baseCurrency: char('base_currency', { length: 3 }).notNull(),
  sellerFee: money('seller_fee').notNull().default(sql`0`),
  buyerFee: money('buyer_fee').notNull().default(sql`0`),
  providerShare: money('provider_share').notNull().default(sql`0`),
  providerTenantId: uuid('provider_tenant_id'),
  invoiceCurrency: char('invoice_currency', { length: 3 }).notNull(),
  usdRef: money('usd_ref'),
  waived: boolean('waived').notNull().default(sql`false`),
  waiverId: uuid('waiver_id'),
  assessedAt: timestamp('assessed_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  finalisedAt: timestamp('finalised_at', { withTimezone: true }),
  status: text('status').notNull().default(sql`'assessed'::text`),
  /** 0604 (SEC-010): the dated FX row the committed rate was converted with. */
  baseFxRateId: uuid('base_fx_rate_id'),
})
export type MarketFeeAssessment = typeof marketFeeAssessment.$inferSelect
export type NewMarketFeeAssessment = typeof marketFeeAssessment.$inferInsert

export const marketFeeInvoice = marketSchema.table('fee_invoice', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  feeAssessmentId: uuid('fee_assessment_id').notNull(),
  partyTenantId: uuid('party_tenant_id').notNull(),
  side: text('side').notNull(),
  amount: money('amount').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  usdRef: money('usd_ref'),
  stripeInvoiceRef: text('stripe_invoice_ref'),
  issuedAt: timestamp('issued_at', { withTimezone: true }).default(sql`ops.now()`),
  /** 0611 (lane L9; ADR-0017 §3 decision 12): the issuer, the tax and the issuing lifecycle. A row moves only through
   *  the definer door `market.fee_invoice_record` (append-only by grant, Invariant 15). */
  issuer: text('issuer'),
  netAmount: money('net_amount'),
  taxAmount: money('tax_amount'),
  grossAmount: money('gross_amount'),
  taxRate: ratio('tax_rate'),
  taxRegime: text('tax_regime'),
  taxExemptionCode: text('tax_exemption_code'),
  status: text('status').notNull().default('issued'),
  waitingOn: text('waiting_on'),
  failureCode: text('failure_code'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }),
  einvoiceKind: text('einvoice_kind'),
  ettn: uuid('ettn'),
  pdfDocumentId: uuid('pdf_document_id'),
  providerRef: text('provider_ref'),
})
export type MarketFeeInvoice = typeof marketFeeInvoice.$inferSelect
export type NewMarketFeeInvoice = typeof marketFeeInvoice.$inferInsert

export const marketFeeSchedule = marketSchema.table('fee_schedule', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  code: text('code').notNull(),
  priceMode: marketPriceMode('price_mode'),
  marketForm: marketMarketForm('market_form').notNull().default(sql`'assignment'::market_form`),
  sellerRate: ratio('seller_rate'),
  buyerRate: ratio('buyer_rate'),
  buyerRequiresGuarantee: boolean('buyer_requires_guarantee').notNull().default(sql`false`),
  providerShareCap: ratio('provider_share_cap'),
  flatAmountUsd: money('flat_amount_usd'),
  engine: marketFeeEngine('engine').notNull().default(sql`'face_value'::fee_engine`),
  provenanceTag: text('provenance_tag').notNull().default(sql`'EST'::text`),
  note: text('note'),
  effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull(),
  effectiveTo: timestamp('effective_to', { withTimezone: true }),
})
export type MarketFeeSchedule = typeof marketFeeSchedule.$inferSelect
export type NewMarketFeeSchedule = typeof marketFeeSchedule.$inferInsert

export const marketFeeWaiver = marketSchema.table('fee_waiver', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  feeAssessmentId: uuid('fee_assessment_id').notNull(),
  reason: text('reason').notNull(),
  wouldHaveBeen: money('would_have_been').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  approvedBy: uuid('approved_by').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type MarketFeeWaiver = typeof marketFeeWaiver.$inferSelect
export type NewMarketFeeWaiver = typeof marketFeeWaiver.$inferInsert

export const marketFutureDeliveryRequestLog = marketSchema.table('future_delivery_request_log', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  requestedOn: date('requested_on').notNull(),
  surface: text('surface').notNull(),
  note: text('note').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type MarketFutureDeliveryRequestLog = typeof marketFutureDeliveryRequestLog.$inferSelect
export type NewMarketFutureDeliveryRequestLog = typeof marketFutureDeliveryRequestLog.$inferInsert

export const marketInstrumentRule = marketSchema.table('instrument_rule', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  provider: registerProviderKind('provider').notNull(),
  instrument: marketInstrumentKind('instrument').notNull(),
  region: text('region').notNull().default(sql`'global'::text`),
  dataClass: text('data_class').notNull().default(sql`'D2'::text`),
  priceMode: marketPriceMode('price_mode').notNull().default(sql`'desk'::price_mode`),
  marketForm: marketMarketForm('market_form').notNull().default(sql`'assignment'::market_form`),
  integrationDepth: marketIntegrationDepth('integration_depth').notNull().default(sql`'consented'::integration_depth`),
  consentStatus: marketConsentStatus('consent_status').notNull().default(sql`'unknown'::consent_status`),
  refusedInWriting: boolean('refused_in_writing').notNull().default(sql`false`),
  refusalDocumentId: uuid('refusal_document_id'),
  minLot: money('min_lot'),
  unit: text('unit').notNull(),
  divisible: boolean('divisible').notNull().default(sql`false`),
  buyerGuarantee: boolean('buyer_guarantee').notNull().default(sql`false`),
  consentCycleDaysP50: integer('consent_cycle_days_p50'),
  refusedClasses: text('refused_classes').array().notNull().default(sql`'{promotional,startup,trial,grant}'::text[]`),
  effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull(),
  effectiveTo: timestamp('effective_to', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type MarketInstrumentRule = typeof marketInstrumentRule.$inferSelect
export type NewMarketInstrumentRule = typeof marketInstrumentRule.$inferInsert

export const marketListing = marketSchema.table('listing', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  commitmentId: uuid('commitment_id').notNull(),
  instrumentRuleId: uuid('instrument_rule_id').notNull(),
  state: marketListingState('state').notNull().default(sql`'intake'::listing_state`),
  units: money('units').notNull(),
  unitsAvailable: money('units_available').notNull(),
  unit: text('unit').notNull(),
  minLot: money('min_lot'),
  divisible: boolean('divisible').notNull().default(sql`false`),
  priceModeAtListing: marketPriceMode('price_mode_at_listing').notNull(),
  constraints: jsonb('constraints').notNull().default(sql`'{}'::jsonb`),
  economicStructure: marketEconomicStructure('economic_structure').notNull(),
  committedRate: rate('committed_rate').notNull(),
  committedRateCurrency: char('committed_rate_currency', { length: 3 }).notNull(),
  providerBillingToBuyer: rate('provider_billing_to_buyer').generatedAlwaysAs(sql`
CASE economic_structure
    WHEN 'prepaid'::economic_structure THEN (0)::numeric
    ELSE committed_rate
END`),
  exitCost: money('exit_cost'),
  exitCostCurrency: char('exit_cost_currency', { length: 3 }),
  useValue: money('use_value').notNull().default(sql`0`),
  remainingTermDays: integer('remaining_term_days'),
  expiresOn: date('expires_on').notNull(),
  transferBy: date('transfer_by'),
  ask: rate('ask'),
  askCurrency: char('ask_currency', { length: 3 }),
  consentStatus: marketConsentStatus('consent_status').notNull().default(sql`'unknown'::consent_status`),
  attestationStrength: marketAttestationStrength('attestation_strength'),
  attestationDocumentId: uuid('attestation_document_id'),
  attestationPolledAt: timestamp('attestation_polled_at', { withTimezone: true }),
  sellerKybTier: coreKybTier('seller_kyb_tier').notNull().default(sql`'T0'::kyb_tier`),
  buyerNdaAcceptedAt: timestamp('buyer_nda_accepted_at', { withTimezone: true }),
  settlementCurrency: char('settlement_currency', { length: 3 }).notNull(),
  usdRefFxRateId: uuid('usd_ref_fx_rate_id'),
  jurisdictionPair: char('jurisdiction_pair', { length: 5 }).notNull(),
  book: marketBook('book').notNull(),
  deliveryBasis: text('delivery_basis').notNull().default(sql`'immediate'::text`),
  deskPrincipal: boolean('desk_principal').notNull().default(sql`false`),
  corridorCeiling: rate('corridor_ceiling'),
  corridorFloor: rate('corridor_floor'),
  corridorStatus: marketCorridorStatus('corridor_status'),
  corridorGap: rate('corridor_gap'),
  corridorReferencePricePointId: uuid('corridor_reference_price_point_id'),
  corridorReferenceBasis: text('corridor_reference_basis'),
  corridorEngineVersion: text('corridor_engine_version').notNull().default(sql`'spread-v0.1'::text`),
  corridorComputedAt: timestamp('corridor_computed_at', { withTimezone: true }),
  screenBand: marketScreenBand('screen_band'),
  screenBasis: jsonb('screen_basis'),
  screenComparatorKind: marketComparatorKind('screen_comparator_kind'),
  screenComparatorRef: uuid('screen_comparator_ref'),
  screenRatio: factor('screen_ratio'),
  screenedAt: timestamp('screened_at', { withTimezone: true }),
  intakeAt: timestamp('intake_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  attestedAt: timestamp('attested_at', { withTimezone: true }),
  kybClearedAt: timestamp('kyb_cleared_at', { withTimezone: true }),
  consentPrecheckAt: timestamp('consent_precheck_at', { withTimezone: true }),
  listedAt: timestamp('listed_at', { withTimezone: true }),
  exitedAt: timestamp('exited_at', { withTimezone: true }),
  exitReason: text('exit_reason'),
  evidencePackId: uuid('evidence_pack_id'),
  createdBy: uuid('created_by'),
  // 0607 (SECURITY-R2 SEC2-004): the lowest price a desk or RFQ seller accepts, signed with the schedule.
  sellerFloorPrice: rate('seller_floor_price'),
  // 0402 (plan 3a/3b): 'verified' | 'auto' — what stood behind the offer when it was made. Derived
  // at INSERT from the commitment's data_quality and frozen after (market.derive_commitment_check);
  // the index intake holds an 'auto' trade's price out of the series until the commitment is verified.
  commitmentCheck: text('commitment_check').notNull().default(sql`'verified'::text`),
})
export type MarketListing = typeof marketListing.$inferSelect
export type NewMarketListing = typeof marketListing.$inferInsert

export const marketListingStateEvent = marketSchema.table('listing_state_event', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  listingId: uuid('listing_id').notNull(),
  fromState: marketListingState('from_state').notNull(),
  toState: marketListingState('to_state').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  actor: uuid('actor'),
  guardResults: jsonb('guard_results').notNull().default(sql`'{}'::jsonb`),
  note: text('note'),
})
export type MarketListingStateEvent = typeof marketListingStateEvent.$inferSelect
export type NewMarketListingStateEvent = typeof marketListingStateEvent.$inferInsert

export const marketListingTransition = marketSchema.table('listing_transition', {
  fromState: marketListingState('from_state').notNull(),
  toState: marketListingState('to_state').notNull(),
  exitKind: text('exit_kind').notNull(),
  guardName: text('guard_name').notNull(),
}, (t) => [primaryKey({ columns: [t.fromState, t.toState] })])
export type MarketListingTransition = typeof marketListingTransition.$inferSelect
export type NewMarketListingTransition = typeof marketListingTransition.$inferInsert

export const marketMatch = marketSchema.table('match', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  buyerTenantId: uuid('buyer_tenant_id').notNull(),
  listingId: uuid('listing_id').notNull(),
  sliceId: uuid('slice_id').notNull(),
  pricePerUnit: rate('price_per_unit').notNull(),
  priceCurrency: char('price_currency', { length: 3 }).notNull(),
  priceMode: marketPriceMode('price_mode').notNull(),
  quoteId: uuid('quote_id'),
  uboOverlapCheckedAt: timestamp('ubo_overlap_checked_at', { withTimezone: true }),
  uboOverlap: boolean('ubo_overlap').notNull(),
  isPrint: boolean('is_print').generatedAlwaysAs(sql`(NOT ubo_overlap)`),
  effectiveAllInPerUnit: rate('effective_all_in_per_unit'),
  netRecoveryPerUnit: rate('net_recovery_per_unit'),
  corridorSnapshot: jsonb('corridor_snapshot').notNull(),
  buyerDocumentedCosts: money('buyer_documented_costs'),
  costsCurrency: char('costs_currency', { length: 3 }),
  matchedAt: timestamp('matched_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type MarketMatch = typeof marketMatch.$inferSelect
export type NewMarketMatch = typeof marketMatch.$inferInsert

export const marketModeEvaluation = marketSchema.table('mode_evaluation', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  instrumentRuleId: uuid('instrument_rule_id').notNull(),
  asOf: date('as_of').notNull(),
  attestedListings: integer('attested_listings').notNull().default(sql`0`),
  activeBuyers: integer('active_buyers').notNull().default(sql`0`),
  activeSellers: integer('active_sellers').notNull().default(sql`0`),
  rfqsPerWeek: integer('rfqs_per_week').notNull().default(sql`0`),
  quoteDispersionPct: factor('quote_dispersion_pct'),
  recommendedMode: marketPriceMode('recommended_mode').notNull(),
  applied: boolean('applied').notNull().default(sql`false`),
})
export type MarketModeEvaluation = typeof marketModeEvaluation.$inferSelect
export type NewMarketModeEvaluation = typeof marketModeEvaluation.$inferInsert

export const marketPaymentEvent = marketSchema.table('payment_event', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  settlementId: uuid('settlement_id').notNull(),
  kind: marketPaymentEventKind('kind').notNull(),
  amount: money('amount').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  adapterRef: text('adapter_ref'),
  idempotencyKey: text('idempotency_key').notNull(),
  raw: jsonb('raw').notNull().default(sql`'{}'::jsonb`),
})
export type MarketPaymentEvent = typeof marketPaymentEvent.$inferSelect
export type NewMarketPaymentEvent = typeof marketPaymentEvent.$inferInsert

export const marketQuote = marketSchema.table('quote', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  rfqId: uuid('rfq_id').notNull(),
  listingId: uuid('listing_id'),
  pricePerUnit: rate('price_per_unit').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  units: money('units').notNull(),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  validUntil: timestamp('valid_until', { withTimezone: true }).notNull(),
  revealedAt: timestamp('revealed_at', { withTimezone: true }),
  state: marketQuoteState('state').notNull().default(sql`'sealed'::quote_state`),
})
export type MarketQuote = typeof marketQuote.$inferSelect
export type NewMarketQuote = typeof marketQuote.$inferInsert

export const marketRfq = marketSchema.table('rfq', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  instrumentRuleId: uuid('instrument_rule_id').notNull(),
  units: money('units').notNull(),
  unit: text('unit').notNull(),
  region: text('region'),
  dataClass: text('data_class'),
  transferBy: date('transfer_by'),
  deadlineAt: timestamp('deadline_at', { withTimezone: true }).notNull(),
  state: marketRfqState('state').notNull().default(sql`'open'::rfq_state`),
  openedAt: timestamp('opened_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  closedAt: timestamp('closed_at', { withTimezone: true }),
})
export type MarketRfq = typeof marketRfq.$inferSelect
export type NewMarketRfq = typeof marketRfq.$inferInsert

export const marketSellerProbeReceipt = marketSchema.table('seller_probe_receipt', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  listingId: uuid('listing_id').notNull(),
  documentId: uuid('document_id').notNull(),
  observedAt: timestamp('observed_at', { withTimezone: true }).notNull(),
  headroom: jsonb('headroom').notNull().default(sql`'{}'::jsonb`),
  acceptedBy: uuid('accepted_by'),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
})
export type MarketSellerProbeReceipt = typeof marketSellerProbeReceipt.$inferSelect
export type NewMarketSellerProbeReceipt = typeof marketSellerProbeReceipt.$inferInsert

export const marketSettlement = marketSchema.table('settlement', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  buyerTenantId: uuid('buyer_tenant_id').notNull(),
  listingId: uuid('listing_id').notNull(),
  sliceId: uuid('slice_id').notNull(),
  transferAmount: money('transfer_amount').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  usdRef: money('usd_ref'),
  fxRateId: uuid('fx_rate_id'),
  payerTenantId: uuid('payer_tenant_id').notNull(),
  payeeTenantId: uuid('payee_tenant_id').notNull(),
  fundsCollectedAt: timestamp('funds_collected_at', { withTimezone: true }).notNull(),
  payoutAt: timestamp('payout_at', { withTimezone: true }),
  payoutAmount: money('payout_amount'),
  refundedAt: timestamp('refunded_at', { withTimezone: true }),
  firstSettlementHoldUntil: timestamp('first_settlement_hold_until', { withTimezone: true }),
  state: marketSettlementState('state').notNull().default(sql`'collected'::settlement_state`),
  processorRef: text('processor_ref'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  /** 0604 (SEC-007): the destination the payout went to, stamped at payout. */
  payeeAccountId: uuid('payee_account_id'),
  /** 0610: the processor the money went through, and the payee's account there (the release pays it). */
  processor: text('processor'),
  payeeProcessorRef: text('payee_processor_ref'),
  /** 0610: an open dispute at the processor holds the release (`dispute_open`). */
  disputeState: text('dispute_state'),
  disputeRef: text('dispute_ref'),
  disputeOpenedAt: timestamp('dispute_opened_at', { withTimezone: true }),
  /** 0610: the refund_due job's last mark (day21 | day26 | day28). */
  refundClockStage: text('refund_clock_stage'),
})
export type MarketSettlement = typeof marketSettlement.$inferSelect
export type NewMarketSettlement = typeof marketSettlement.$inferInsert

export const marketSlaBreach = marketSchema.table('sla_breach', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  subjectType: text('subject_type').notNull(),
  subjectRef: uuid('subject_ref').notNull(),
  sla: text('sla').notNull(),
  dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
  breachedAt: timestamp('breached_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  note: text('note'),
})
export type MarketSlaBreach = typeof marketSlaBreach.$inferSelect
export type NewMarketSlaBreach = typeof marketSlaBreach.$inferInsert

export const marketSlice = marketSchema.table('slice', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  buyerTenantId: uuid('buyer_tenant_id').notNull(),
  listingId: uuid('listing_id').notNull(),
  state: marketSliceState('state').notNull().default(sql`'matched'::slice_state`),
  units: money('units').notNull(),
  deliveryBasis: text('delivery_basis').notNull().default(sql`'immediate'::text`),
  fundingPending: boolean('funding_pending').notNull().default(sql`false`),
  providerRef: text('provider_ref'),
  reservedAt: timestamp('reserved_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  releasedAt: timestamp('released_at', { withTimezone: true }),
  matchedAt: timestamp('matched_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  consentRequestedAt: timestamp('consent_requested_at', { withTimezone: true }),
  consentedAt: timestamp('consented_at', { withTimezone: true }),
  fundsCollectedAt: timestamp('funds_collected_at', { withTimezone: true }),
  executedAt: timestamp('executed_at', { withTimezone: true }),
  settledAt: timestamp('settled_at', { withTimezone: true }),
  printedAt: timestamp('printed_at', { withTimezone: true }),
  exitedAt: timestamp('exited_at', { withTimezone: true }),
  exitReason: text('exit_reason'),
})
export type MarketSlice = typeof marketSlice.$inferSelect
export type NewMarketSlice = typeof marketSlice.$inferInsert

export const marketSliceStateEvent = marketSchema.table('slice_state_event', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  sliceId: uuid('slice_id').notNull(),
  fromState: marketSliceState('from_state').notNull(),
  toState: marketSliceState('to_state').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  actor: uuid('actor'),
  guardResults: jsonb('guard_results').notNull().default(sql`'{}'::jsonb`),
  note: text('note'),
})
export type MarketSliceStateEvent = typeof marketSliceStateEvent.$inferSelect
export type NewMarketSliceStateEvent = typeof marketSliceStateEvent.$inferInsert

export const marketSliceTransition = marketSchema.table('slice_transition', {
  fromState: marketSliceState('from_state').notNull(),
  toState: marketSliceState('to_state').notNull(),
  exitKind: text('exit_kind').notNull(),
  guardName: text('guard_name').notNull(),
}, (t) => [primaryKey({ columns: [t.fromState, t.toState] })])
export type MarketSliceTransition = typeof marketSliceTransition.$inferSelect
export type NewMarketSliceTransition = typeof marketSliceTransition.$inferInsert

/* ── added after 0014: 0501_market_buyer.sql, 0800_provider_carveout.sql ── */

export const marketBuyerNdaAcceptance = marketSchema.table('buyer_nda_acceptance', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  version: text('version').notNull().default(sql`'nda-v1'::text`),
  acceptedBy: uuid('accepted_by').notNull(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  ip: inet('ip'),
  documentId: uuid('document_id'),
})
export type MarketBuyerNdaAcceptance = typeof marketBuyerNdaAcceptance.$inferSelect
export type NewMarketBuyerNdaAcceptance = typeof marketBuyerNdaAcceptance.$inferInsert

export const marketCarveOutProposal = marketSchema.table('carve_out_proposal', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  provider: registerProviderKind('provider').notNull(),
  instrument: marketInstrumentKind('instrument'),
  class: text('class').notNull(),
  capPerQuarter: money('cap_per_quarter'),
  capCurrency: char('cap_currency', { length: 3 }),
  evidencePackAsConsentRecord: boolean('evidence_pack_as_consent_record').notNull().default(sql`false`),
  proposedByTenantId: uuid('proposed_by_tenant_id'),
  proposedByUserId: uuid('proposed_by_user_id'),
  proposedAt: timestamp('proposed_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  proposalDocumentId: uuid('proposal_document_id'),
  signedByUserId: uuid('signed_by_user_id'),
  signedAt: timestamp('signed_at', { withTimezone: true }),
  signedDocumentId: uuid('signed_document_id'),
  appliedAt: timestamp('applied_at', { withTimezone: true }),
  appliedByUserId: uuid('applied_by_user_id'),
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  /** 0803 (SEC-L5, SEC-031): the sha256 of the terms the provider signed. Mirrored here
   *  because this file is SEC-L3's during the security round. */
  termsSha256: char('terms_sha256', { length: 64 }),
})
export type MarketCarveOutProposal = typeof marketCarveOutProposal.$inferSelect
export type NewMarketCarveOutProposal = typeof marketCarveOutProposal.$inferInsert

/* ── added by 0606_buyer_confirmation.sql (W2-L8; founder decision 4, D4) ──
   The buyer's option (append-only; latest `seq` wins; none = off) and one confirmation per Mode 1
   slice matched while it was on. Every rule is the migration's; this is the typed mirror. */

export const marketBuyerConfirmationPolicy = marketSchema.table('buyer_confirmation_policy', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  seq: bigint('seq', { mode: 'bigint' }).generatedAlwaysAsIdentity().notNull(),
  tenantId: uuid('tenant_id').notNull(),
  required: boolean('required').notNull(),
  setBy: uuid('set_by').notNull(),
  setAt: timestamp('set_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type MarketBuyerConfirmationPolicy = typeof marketBuyerConfirmationPolicy.$inferSelect
export type NewMarketBuyerConfirmationPolicy = typeof marketBuyerConfirmationPolicy.$inferInsert

export const marketBuyerConfirmation = marketSchema.table('buyer_confirmation', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  buyerTenantId: uuid('buyer_tenant_id').notNull(),
  sliceId: uuid('slice_id').notNull(),
  matchId: uuid('match_id').notNull(),
  state: text('state').notNull().default(sql`'pending'::text`),
  pricePerUnit: rate('price_per_unit').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  units: money('units').notNull(),
  unit: text('unit').notNull(),
  billingMoves: boolean('billing_moves').notNull(),
  requiredAt: timestamp('required_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  dueOn: date('due_on').notNull(),
  dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  documentId: uuid('document_id'),
  envelopeId: text('envelope_id'),
  textVersion: text('text_version'),
  textLocale: text('text_locale'),
  textSha256: char('text_sha256', { length: 64 }),
  declineReason: text('decline_reason'),
})
export type MarketBuyerConfirmation = typeof marketBuyerConfirmation.$inferSelect
export type NewMarketBuyerConfirmation = typeof marketBuyerConfirmation.$inferInsert

/* ── added by 0915_market_want.sql (Round 3 · Stage 6, lane C) ──
   "Tell me when this is offered" (side buy) / "… requested" (side sell): one person's switch per
   organisation, instrument and side. The matcher stamps notified_*; the person's "Got it" stamps
   seen_at. Every rule is the migration's; this is the typed mirror. */

export const marketWant = marketSchema.table('want', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  instrument: marketInstrumentKind('instrument').notNull(),
  side: text('side').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  notifiedAt: timestamp('notified_at', { withTimezone: true }),
  notifiedRef: text('notified_ref'),
  seenAt: timestamp('seen_at', { withTimezone: true }),
})
export type MarketWant = typeof marketWant.$inferSelect
export type NewMarketWant = typeof marketWant.$inferInsert

/** 0610 (Round 4 · Part 3, ADR-0017 §3 decision 5): who a tenant is at a processor — the paying customer and the paid
 *  account, one row per (tenant, processor). `origin = 'adopted'` only on the mock processor. */
export const marketProcessorParty = marketSchema.table('processor_party', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  processor: text('processor').notNull(),
  customerRef: text('customer_ref'),
  accountRef: text('account_ref'),
  payoutsEnabled: boolean('payouts_enabled').notNull().default(false),
  requirementsDue: text('requirements_due').array().notNull().default(sql`'{}'::text[]`),
  origin: text('origin').notNull().default('onboarded'),
  statusCheckedAt: timestamp('status_checked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type MarketProcessorParty = typeof marketProcessorParty.$inferSelect

/** 0610 (deviation 4): every money call is an intent row first — written in the business transaction, called after the
 *  commit, completed by a second transaction or by the reconciler (lib/actions/transfers/core/processor.ts). */
export const marketProcessorOperation = marketSchema.table('processor_operation', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  kind: text('kind').notNull(),
  idempotencyKey: text('idempotency_key').notNull(),
  processor: text('processor').notNull(),
  sliceId: uuid('slice_id').notNull(),
  settlementId: uuid('settlement_id'),
  payerTenantId: uuid('payer_tenant_id').notNull(),
  payeeTenantId: uuid('payee_tenant_id').notNull(),
  amount: money('amount').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  request: jsonb('request').notNull().default(sql`'{}'::jsonb`),
  state: text('state').notNull().default('intent'),
  pendingWhy: text('pending_why'),
  failureCode: text('failure_code'),
  processorRef: text('processor_ref'),
  attempts: integer('attempts').notNull().default(sql`0`),
  lastAttemptAt: timestamp('last_attempt_at', { withTimezone: true }),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  resultAt: timestamp('result_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  createdBy: uuid('created_by'),
})
export type MarketProcessorOperation = typeof marketProcessorOperation.$inferSelect

/* 0612_provider_billing_observation.sql (Round 4 · Part 3, lane L10): the provider's execution statement — the
   obligation leg of the reconciliation (lib/jobs/recon.ts). Written once by the broker; only the outcome columns move. */
export const marketProviderBillingObservation = marketSchema.table('provider_billing_observation', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  sliceId: uuid('slice_id').notNull(),
  executionConfirmationId: uuid('execution_confirmation_id').notNull(),
  sellerTenantId: uuid('seller_tenant_id').notNull(),
  buyerTenantId: uuid('buyer_tenant_id').notNull(),
  provider: registerProviderKind('provider').notNull(),
  buyerProviderRef: text('buyer_provider_ref').notNull(),
  statementAmount: money('statement_amount').notNull(),
  statementCurrency: char('statement_currency', { length: 3 }).notNull(),
  statementUnits: money('statement_units').notNull(),
  statementUnit: text('statement_unit').notNull(),
  periodStart: date('period_start').notNull(),
  periodEnd: date('period_end').notNull(),
  statedBy: uuid('stated_by'),
  statedAt: timestamp('stated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  verdict: text('verdict'),
  connectorAmount: money('connector_amount'),
  connectorRows: integer('connector_rows'),
  deltaPct: factor('delta_pct'),
  checkedAt: timestamp('checked_at', { withTimezone: true }),
})
export type MarketProviderBillingObservation = typeof marketProviderBillingObservation.$inferSelect
