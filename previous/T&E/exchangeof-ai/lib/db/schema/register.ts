/* Drizzle mirror of schema `register`. Layer 0 — sources, commitments, usage, the computed numbers, reports, alerts (0005).

   GENERATED from the live database by introspection and then kept by hand. The hand-
   written SQL in db/migrations is the truth: every CHECK, trigger, EXCLUDE, policy and
   GRANT lives there, and drizzle-kit is never allowed to push. This file exists so that
   reads and writes are typed, and so that money arrives as a Decimal rather than a
   string that somebody will eventually pass to Number().

   tests/db/schema-drift.test.ts introspects information_schema and fails if any table or
   column named here has gone missing or changed type. */
import { sql } from 'drizzle-orm'
import { bigint, boolean, char, date, integer, jsonb, pgSchema, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { factor, money, quantity, rate, ratio } from '@/lib/db/numeric'
import { marketEconomicStructure, marketInstrumentKind, registerAlertChannel, registerAlertType, registerBillingClass, registerCommitmentKind, registerDataQuality, registerForecastQuality, registerLeaseFramework, registerLeaseVerdict, registerProviderKind, registerRateBasis, registerReportKind, registerRolloverTreatment, registerVerificationState } from './enums'

export const registerSchema = pgSchema('register')

export const registerAlert = registerSchema.table('alert', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  commitmentId: uuid('commitment_id'),
  providerAccountId: uuid('provider_account_id'),
  alertType: registerAlertType('alert_type').notNull(),
  bucket: text('bucket').notNull(),
  severity: text('severity').notNull().default(sql`'info'::text`),
  payload: jsonb('payload').notNull().default(sql`'{}'::jsonb`),
  firedAt: timestamp('fired_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  suppressedReason: text('suppressed_reason'),
  acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
})
export type RegisterAlert = typeof registerAlert.$inferSelect
export type NewRegisterAlert = typeof registerAlert.$inferInsert

export const registerAlertDelivery = registerSchema.table('alert_delivery', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  alertId: uuid('alert_id').notNull(),
  channel: registerAlertChannel('channel').notNull(),
  recipient: text('recipient').notNull(),
  queuedAt: timestamp('queued_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  status: text('status').notNull().default(sql`'queued'::text`),
  outboxMessageId: uuid('outbox_message_id'),
})
export type RegisterAlertDelivery = typeof registerAlertDelivery.$inferSelect
export type NewRegisterAlertDelivery = typeof registerAlertDelivery.$inferInsert

export const registerAlertRule = registerSchema.table('alert_rule', {
  alertType: registerAlertType('alert_type').notNull().primaryKey(),
  cooldownHours: integer('cooldown_hours').notNull(),
  severityDefault: text('severity_default').notNull(),
  buckets: text('buckets').array().notNull().default(sql`'{}'::text[]`),
  ccRoles: text('cc_roles').array().notNull().default(sql`'{}'::text[]`),
  pagesInternal: boolean('pages_internal').notNull().default(sql`false`),
  note: text('note'),
})
export type RegisterAlertRule = typeof registerAlertRule.$inferSelect
export type NewRegisterAlertRule = typeof registerAlertRule.$inferInsert

export const registerAttributionRule = registerSchema.table('attribution_rule', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  seq: integer('seq').notNull(),
  match: jsonb('match').notNull(),
  workloadId: uuid('workload_id'),
  team: text('team'),
  active: boolean('active').notNull().default(sql`true`),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type RegisterAttributionRule = typeof registerAttributionRule.$inferSelect
export type NewRegisterAttributionRule = typeof registerAttributionRule.$inferInsert

export const registerCommitment = registerSchema.table('commitment', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  providerAccountId: uuid('provider_account_id'),
  provider: registerProviderKind('provider').notNull(),
  kind: registerCommitmentKind('kind').notNull(),
  label: text('label').notNull(),
  amount: money('amount').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  amountUsdRef: money('amount_usd_ref'),
  fxRateId: uuid('fx_rate_id'),
  startsOn: date('starts_on').notNull(),
  endsOn: date('ends_on').notNull(),
  rollover: registerRolloverTreatment('rollover').notNull().default(sql`'unknown'::rollover_treatment`),
  modelLocked: boolean('model_locked').notNull().default(sql`false`),
  lockedModels: text('locked_models').array().notNull().default(sql`'{}'::text[]`),
  minDrawPerPeriod: money('min_draw_per_period'),
  overageRateBasis: text('overage_rate_basis'),
  trueUpRight: boolean('true_up_right'),
  earlyCancelTerms: text('early_cancel_terms'),
  terminationFee: money('termination_fee'),
  terminationFeeCurrency: char('termination_fee_currency', { length: 3 }),
  exchangeable: boolean('exchangeable').notNull().default(sql`false`),
  finalExchangeUsed: boolean('final_exchange_used').notNull().default(sql`false`),
  exchangePolicyCliff: date('exchange_policy_cliff'),
  scopeChangeable: boolean('scope_changeable'),
  portable: boolean('portable'),
  parentCommitmentId: uuid('parent_commitment_id'),
  dedicatedHardware: boolean('dedicated_hardware').notNull().default(sql`false`),
  promotional: boolean('promotional').notNull().default(sql`false`),
  sourceDocumentId: uuid('source_document_id'),
  clauseRefs: jsonb('clause_refs').notNull().default(sql`'{}'::jsonb`),
  committedRate: rate('committed_rate'),
  committedRateUnit: text('committed_rate_unit'),
  committedRateCurrency: char('committed_rate_currency', { length: 3 }),
  dataQuality: registerVerificationState('data_quality').notNull().default(sql`'unverified'::verification_state`),
  verifiedBy: uuid('verified_by'),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  version: integer('version').notNull().default(sql`1`),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  // 0201_register_area.sql
  economicStructure: marketEconomicStructure('economic_structure'),
  instrument: marketInstrumentKind('instrument'),
  region: text('region'),
  dataClass: text('data_class'),
  // 0206_commitment_terms_pending.sql (B1-S N-1)
  termsPending: text('terms_pending').array().notNull().default(sql`'{}'::text[]`),
  // 0213_commitment_provider_ref.sql (Round 4 · Part 3, lane L10): what the real attestation asks the provider about
  providerCommitmentRef: text('provider_commitment_ref'),
  providerCommitmentKind: text('provider_commitment_kind'),
})
export type RegisterCommitment = typeof registerCommitment.$inferSelect
export type NewRegisterCommitment = typeof registerCommitment.$inferInsert

export const registerCommitmentRevision = registerSchema.table('commitment_revision', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  commitmentId: uuid('commitment_id').notNull(),
  version: integer('version').notNull(),
  before: jsonb('before').notNull(),
  after: jsonb('after').notNull(),
  changedBy: uuid('changed_by'),
  at: timestamp('at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type RegisterCommitmentRevision = typeof registerCommitmentRevision.$inferSelect
export type NewRegisterCommitmentRevision = typeof registerCommitmentRevision.$inferInsert

export const registerCommitmentSpread = registerSchema.table('commitment_spread', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  commitmentId: uuid('commitment_id').notNull(),
  asOf: date('as_of').notNull(),
  realisedCommittedRate: rate('realised_committed_rate'),
  sameMixListRate: rate('same_mix_list_rate'),
  cheapestEquivalentRate: rate('cheapest_equivalent_rate'),
  cheapestEquivalentProvider: text('cheapest_equivalent_provider'),
  obligedUnitsRemaining: quantity('obliged_units_remaining'),
  spreadTotalUsd: money('spread_total_usd'),
  currency: char('currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  referenceBasisMix: jsonb('reference_basis_mix').notNull().default(sql`'{}'::jsonb`),
  postedModelledShare: ratio('posted_modelled_share'),
  provisionRelevantUsd: money('provision_relevant_usd'),
  terminationFeeUsd: money('termination_fee_usd'),
  onerousIndicated: boolean('onerous_indicated').notNull().default(sql`false`),
  onerousReason: text('onerous_reason'),
  routingSignal: text('routing_signal').notNull().default(sql`'none'::text`),
  engineVersion: text('engine_version').notNull().default(sql`'spread-v0.1'::text`),
  computedAt: timestamp('computed_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  dollarHeadlineSuppressed: boolean('dollar_headline_suppressed').generatedAlwaysAs(sql`(COALESCE(posted_modelled_share, (1)::numeric) > 0.80)`),
})
export type RegisterCommitmentSpread = typeof registerCommitmentSpread.$inferSelect
export type NewRegisterCommitmentSpread = typeof registerCommitmentSpread.$inferInsert

export const registerCommitmentStepChange = registerSchema.table('commitment_step_change', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  commitmentId: uuid('commitment_id').notNull(),
  effectiveOn: date('effective_on').notNull(),
  factor: factor('factor').notNull(),
  source: text('source').notNull(),
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type RegisterCommitmentStepChange = typeof registerCommitmentStepChange.$inferSelect
export type NewRegisterCommitmentStepChange = typeof registerCommitmentStepChange.$inferInsert

export const registerConnectorRefusal = registerSchema.table('connector_refusal', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  provider: registerProviderKind('provider'),
  reason: text('reason').notNull(),
  keyPrefixDetected: text('key_prefix_detected'),
  detail: jsonb('detail'),
  at: timestamp('at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type RegisterConnectorRefusal = typeof registerConnectorRefusal.$inferSelect
export type NewRegisterConnectorRefusal = typeof registerConnectorRefusal.$inferInsert

// 0210_fx_observation.sql (Round 4 · Part 3, L6): what a central bank PUBLISHED, once, as published. Written by the
// fx_ingest job and never rewritten (app_staff holds INSERT and SELECT only). Global, no tenant_id.
export const registerFxObservation = registerSchema.table('fx_observation', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  source: text('source').notNull(),
  kind: text('kind').notNull(),
  base: char('base', { length: 3 }).notNull(),
  quote: char('quote', { length: 3 }).notNull(),
  rateDate: date('rate_date').notNull(),
  rate: rate('rate').notNull(),
  bulletinNo: text('bulletin_no'),
  payloadSha256: char('payload_sha256', { length: 64 }).notNull(),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type RegisterFxObservation = typeof registerFxObservation.$inferSelect
export type NewRegisterFxObservation = typeof registerFxObservation.$inferInsert

export const registerFxRate = registerSchema.table('fx_rate', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  base: char('base', { length: 3 }).notNull(),
  quote: char('quote', { length: 3 }).notNull(),
  rateDate: date('rate_date').notNull(),
  rate: rate('rate').notNull(),
  source: text('source').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  enteredBy: uuid('entered_by'), // 0304_desk_integrity.sql (SEC-L4): stamped from the session at runtime
  // 0210_fx_observation.sql: the observation a rate of record cites, and the rule that chose it ('tcmb/forex_buying/
  // same_day', 'seed:synthetic', NULL for a person's). Written only through register.fx_file_rate() or by the migrator.
  sourceObservationId: uuid('source_observation_id'),
  policy: text('policy'),
})
export type RegisterFxRate = typeof registerFxRate.$inferSelect
export type NewRegisterFxRate = typeof registerFxRate.$inferInsert

export const registerIngestRun = registerSchema.table('ingest_run', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  providerAccountId: uuid('provider_account_id'),
  adapter: text('adapter').notNull(),
  statementVersion: integer('statement_version').notNull().default(sql`1`),
  periodStart: date('period_start'),
  periodEnd: date('period_end'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  status: text('status').notNull().default(sql`'ok'::text`),
  rowsIn: integer('rows_in').notNull().default(sql`0`),
  rowsNew: integer('rows_new').notNull().default(sql`0`),
  costDelta: money('cost_delta').notNull().default(sql`0`),
  currency: char('currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  statedInvoiceTotal: money('stated_invoice_total'),
  reconDeltaPct: factor('recon_delta_pct'),
  validationReport: jsonb('validation_report').notNull().default(sql`'[]'::jsonb`),
  inputSha256: char('input_sha256', { length: 64 }),
})
export type RegisterIngestRun = typeof registerIngestRun.$inferSelect
export type NewRegisterIngestRun = typeof registerIngestRun.$inferInsert

export const registerInstrumentListRate = registerSchema.table('instrument_list_rate', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  instrument: marketInstrumentKind('instrument').notNull(),
  region: text('region').notNull().default(sql`'global'::text`),
  dataClass: text('data_class').notNull().default(sql`'D2'::text`),
  unit: text('unit').notNull(),
  rate: rate('rate').notNull(),
  currency: char('currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  rateBasis: registerRateBasis('rate_basis').notNull().default(sql`'list'::rate_basis`),
  sourceUri: text('source_uri'),
  observedAt: timestamp('observed_at', { withTimezone: true }).notNull(),
  effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull(),
  effectiveTo: timestamp('effective_to', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  enteredBy: uuid('entered_by'), // 0304_desk_integrity.sql (SEC-L4): stamped from the session at runtime
})
export type RegisterInstrumentListRate = typeof registerInstrumentListRate.$inferSelect
export type NewRegisterInstrumentListRate = typeof registerInstrumentListRate.$inferInsert

export const registerLeaseAssessment = registerSchema.table('lease_assessment', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  commitmentId: uuid('commitment_id').notNull(),
  asOf: date('as_of').notNull(),
  verdict: registerLeaseVerdict('verdict').notNull(),
  framework: registerLeaseFramework('framework').notNull(),
  precedent: text('precedent').array().notNull().default(sql`'{}'::text[]`),
  rationale: text('rationale').notNull(),
  engineVersion: text('engine_version').notNull().default(sql`'lease-v0'::text`),
  reviewedBy: uuid('reviewed_by'),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type RegisterLeaseAssessment = typeof registerLeaseAssessment.$inferSelect
export type NewRegisterLeaseAssessment = typeof registerLeaseAssessment.$inferInsert

export const registerModelGradeMap = registerSchema.table('model_grade_map', {
  modelSlug: text('model_slug').notNull().primaryKey(),
  grade: text('grade').notNull(),
  provider: registerProviderKind('provider'),
  sourceUri: text('source_uri'),
  effectiveFrom: date('effective_from').notNull(),
})
export type RegisterModelGradeMap = typeof registerModelGradeMap.$inferSelect
export type NewRegisterModelGradeMap = typeof registerModelGradeMap.$inferInsert

export const registerPanelAggregate = registerSchema.table('panel_aggregate', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  provider: registerProviderKind('provider').notNull(),
  instrument: marketInstrumentKind('instrument'),
  asOf: date('as_of').notNull(),
  tenantCount: integer('tenant_count').notNull(),
  maxTenantShare: ratio('max_tenant_share').notNull(),
  body: jsonb('body').notNull().default(sql`'{}'::jsonb`),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type RegisterPanelAggregate = typeof registerPanelAggregate.$inferSelect
export type NewRegisterPanelAggregate = typeof registerPanelAggregate.$inferInsert

export const registerPricePoint = registerSchema.table('price_point', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id'),
  provider: registerProviderKind('provider').notNull(),
  model: text('model').notNull(),
  class: registerBillingClass('class').notNull(),
  region: text('region').notNull().default(sql`'global'::text`),
  speedTier: text('speed_tier').notNull().default(sql`'standard'::text`),
  residencyFlag: text('residency_flag').notNull().default(sql`'none'::text`),
  unit: text('unit').notNull(),
  rate: rate('rate').notNull(),
  currency: char('currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  rateBasis: registerRateBasis('rate_basis').notNull().default(sql`'list'::rate_basis`),
  sourceUri: text('source_uri'),
  observedAt: timestamp('observed_at', { withTimezone: true }).notNull(),
  effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull(),
  effectiveTo: timestamp('effective_to', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  enteredBy: uuid('entered_by'), // 0304_desk_integrity.sql (SEC-L4): stamped from the session at runtime
})
export type RegisterPricePoint = typeof registerPricePoint.$inferSelect
export type NewRegisterPricePoint = typeof registerPricePoint.$inferInsert

export const registerProviderAccount = registerSchema.table('provider_account', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  provider: registerProviderKind('provider').notNull(),
  externalAccountId: text('external_account_id').notNull(),
  displayName: text('display_name').notNull(),
  adapter: text('adapter').notNull(),
  secretName: text('secret_name'),
  grantedScopes: text('granted_scopes').array().notNull().default(sql`'{}'::text[]`),
  probeResult: jsonb('probe_result'),
  ingestEnabled: boolean('ingest_enabled').notNull().default(sql`true`),
  earliestAvailable: date('earliest_available'),
  lastSuccessAt: timestamp('last_success_at', { withTimezone: true }),
  lastError: jsonb('last_error'),
  credentialRotatedAt: timestamp('credential_rotated_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  // 0211_provider_account_connection.sql (Round 4 · Part 3, lane L10): the non-secret facts of a keyless grant
  connection: jsonb('connection'),
})
export type RegisterProviderAccount = typeof registerProviderAccount.$inferSelect
export type NewRegisterProviderAccount = typeof registerProviderAccount.$inferInsert

export const registerRenewalObservation = registerSchema.table('renewal_observation', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  provider: registerProviderKind('provider').notNull(),
  cohort: text('cohort').notNull(),
  asOf: date('as_of').notNull(),
  treatedRenewalRate: ratio('treated_renewal_rate'),
  controlRenewalRate: ratio('control_renewal_rate'),
  deltaPp: factor('delta_pp'),
  nTreated: integer('n_treated').notNull(),
  nControl: integer('n_control').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type RegisterRenewalObservation = typeof registerRenewalObservation.$inferSelect
export type NewRegisterRenewalObservation = typeof registerRenewalObservation.$inferInsert

export const registerReportAccess = registerSchema.table('report_access', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  reportRunId: uuid('report_run_id').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  ipHash: char('ip_hash', { length: 64 }),
  uaHash: char('ua_hash', { length: 64 }),
  tokenMatched: boolean('token_matched').notNull(),
})
export type RegisterReportAccess = typeof registerReportAccess.$inferSelect
export type NewRegisterReportAccess = typeof registerReportAccess.$inferInsert

export const registerReportRun = registerSchema.table('report_run', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  kind: registerReportKind('kind').notNull(),
  reportLang: text('report_lang').notNull().default(sql`'en'::text`),
  params: jsonb('params').notNull().default(sql`'{}'::jsonb`),
  results: jsonb('results').notNull().default(sql`'{}'::jsonb`),
  inputHash: char('input_hash', { length: 64 }),
  reconDeltaPct: factor('recon_delta_pct'),
  documentId: uuid('document_id'),
  urlTokenSha256: char('url_token_sha256', { length: 64 }),
  noindex: boolean('noindex').notNull().default(sql`true`),
  generatedBy: uuid('generated_by'),
  generatedAt: timestamp('generated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
})
export type RegisterReportRun = typeof registerReportRun.$inferSelect
export type NewRegisterReportRun = typeof registerReportRun.$inferInsert

export const registerStrandingForecast = registerSchema.table('stranding_forecast', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  commitmentId: uuid('commitment_id').notNull(),
  asOf: date('as_of').notNull(),
  horizonDays: integer('horizon_days').notNull(),
  observedRunRate: money('observed_run_rate'),
  requiredRunRate: money('required_run_rate'),
  strandedP10: money('stranded_p10'),
  strandedP50: money('stranded_p50'),
  strandedP90: money('stranded_p90'),
  currency: char('currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  pStrand: ratio('p_strand'),
  exhaustionDateP50: date('exhaustion_date_p50'),
  lockDate: date('lock_date'),
  deferredValue: money('deferred_value'),
  ambiguityFlag: boolean('ambiguity_flag').notNull().default(sql`false`),
  quality: registerForecastQuality('quality').notNull(),
  modelVersion: text('model_version').notNull().default(sql`'strand-v0.1'::text`),
  params: jsonb('params').notNull().default(sql`'{}'::jsonb`),
  seed: bigint('seed', { mode: 'bigint' }),
  computedAt: timestamp('computed_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type RegisterStrandingForecast = typeof registerStrandingForecast.$inferSelect
export type NewRegisterStrandingForecast = typeof registerStrandingForecast.$inferInsert

export const registerUsageLine = registerSchema.table('usage_line', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  ingestRunId: uuid('ingest_run_id'),
  providerAccountId: uuid('provider_account_id'),
  sourceId: text('source_id').notNull(),
  sourceLineId: text('source_line_id').notNull(),
  statementVersion: integer('statement_version').notNull().default(sql`1`),
  occurredOn: date('occurred_on').notNull(),
  provider: registerProviderKind('provider').notNull(),
  servedProvider: text('served_provider'),
  accountRef: text('account_ref'),
  projectRef: text('project_ref'),
  teamRef: text('team_ref'),
  workloadRef: text('workload_ref'),
  model: text('model'),
  class: registerBillingClass('class'),
  quantity: quantity('quantity').notNull(),
  qtyReference: quantity('qty_reference'),
  unit: text('unit').notNull(),
  cost: money('cost').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  costUsdRef: money('cost_usd_ref'),
  fxRateId: uuid('fx_rate_id'),
  dtok: money('dtok'),
  speedTier: text('speed_tier'),
  residencyFlag: text('residency_flag'),
  dataQuality: registerDataQuality('data_quality').notNull().default(sql`'measured'::data_quality`),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  tokenizerDeltaPct: factor('tokenizer_delta_pct').generatedAlwaysAs(sql`
CASE
    WHEN ((qty_reference IS NULL) OR (qty_reference = (0)::numeric)) THEN NULL::numeric
    ELSE round((((quantity - qty_reference) / qty_reference) * (100)::numeric), 4)
END`),
})
export type RegisterUsageLine = typeof registerUsageLine.$inferSelect
export type NewRegisterUsageLine = typeof registerUsageLine.$inferInsert

export const registerWeeklyDigest = registerSchema.table('weekly_digest', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  weekStart: date('week_start').notNull(),
  scheduledFor: timestamp('scheduled_for', { withTimezone: true }).notNull(),
  body: jsonb('body').notNull().default(sql`'{}'::jsonb`),
  sentAt: timestamp('sent_at', { withTimezone: true }),
})
export type RegisterWeeklyDigest = typeof registerWeeklyDigest.$inferSelect
export type NewRegisterWeeklyDigest = typeof registerWeeklyDigest.$inferInsert

export const registerWorkload = registerSchema.table('workload', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  key: text('key').notNull(),
  displayName: text('display_name').notNull(),
  team: text('team'),
  ownerUserId: uuid('owner_user_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type RegisterWorkload = typeof registerWorkload.$inferSelect
export type NewRegisterWorkload = typeof registerWorkload.$inferInsert

/* ── added after 0014: 0201_register_area.sql ── */

export const registerCommitmentReference = registerSchema.table('commitment_reference', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  commitmentId: uuid('commitment_id').notNull(),
  commitmentVersion: integer('commitment_version').notNull(),
  marketReferenceId: uuid('market_reference_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type RegisterCommitmentReference = typeof registerCommitmentReference.$inferSelect
export type NewRegisterCommitmentReference = typeof registerCommitmentReference.$inferInsert

/* ── added by 0204_assisted_verification.sql (W2-L6, DECISIONS-SPEC D8) ──
   A customer with no colleague who can verify a commitment asks Exchange of AI to check its
   terms against the Order Form; a compliance seat decides it once. `state`:
   open | verified | returned | withdrawn | superseded; `return_reason`: the closed list in
   lib/queries/register/terms-check.ts RETURN_REASONS. The integrity trigger, RLS and grants are
   in the migration (compliance alone reads every row; the desk and ops read none). */
export const registerVerificationRequest = registerSchema.table('verification_request', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  commitmentId: uuid('commitment_id').notNull(),
  commitmentVersion: integer('commitment_version').notNull(),
  requestedBy: uuid('requested_by').notNull(),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  state: text('state').notNull().default('open'),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  returnReason: text('return_reason'),
  // 0205_verification_backstop.sql (SEC2-023)
  partyName: text('party_name'),
})
export type RegisterVerificationRequest = typeof registerVerificationRequest.$inferSelect
export type NewRegisterVerificationRequest = typeof registerVerificationRequest.$inferInsert

// 0207_digest_preference.sql (B1-S N-7)
export const registerDigestPreference = registerSchema.table('digest_preference', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  subscribed: boolean('subscribed').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type RegisterDigestPreference = typeof registerDigestPreference.$inferSelect
export type NewRegisterDigestPreference = typeof registerDigestPreference.$inferInsert

/* 0208_commitment_department.sql (Round 3 · Stage 3): the department a commitment belongs to — a
   label and a filter, not a term (so not a column of `commitment`, which 0205 would read as one).
   At most one per commitment; no row is "No department". Same company as the commitment and the
   department; written by an owner, admin or finops seat through `asStaff(session.userId)` (class S:
   no tenant write). Kept when the department is archived. */
export const registerCommitmentDepartment = registerSchema.table('commitment_department', {
  commitmentId: uuid('commitment_id').notNull().primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  departmentId: uuid('department_id').notNull(),
})
export type RegisterCommitmentDepartment = typeof registerCommitmentDepartment.$inferSelect
export type NewRegisterCommitmentDepartment = typeof registerCommitmentDepartment.$inferInsert

/* 0212 (Round 4 · Part 3 · Stage A, lane L5): the seller's probe receipt on file for a commitment ref — the fact that
   upgrades a weak attestation to strong (critic A1). Written by the broker (wizard.ts receiptStep, app_staff); read by
   the attestation through register.probe_receipt_on_file. 1206 copied mock.probe_receipt here. */
export const registerProbeReceipt = registerSchema.table('probe_receipt', {
  commitmentRef: text('commitment_ref').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  listingId: uuid('listing_id'),
  documentId: uuid('document_id'),
  documentSha256: char('document_sha256', { length: 64 }).notNull(),
  observedAt: timestamp('observed_at', { withTimezone: true }).notNull(),
  headroom: jsonb('headroom').notNull().default(sql`'{}'::jsonb`),
  origin: text('origin').notNull().default(sql`'app'::text`),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type RegisterProbeReceipt = typeof registerProbeReceipt.$inferSelect
