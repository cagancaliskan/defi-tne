/* Drizzle mirror of schema `desk`. Layer 1 — leads, deals, the frozen baseline, recovery, desk fees (0006_desk.sql;
   0304_desk_integrity.sql adds desk.recovery_confirmation).

   GENERATED from the live database by introspection and then kept by hand. The hand-
   written SQL in db/migrations is the truth: every CHECK, trigger, EXCLUDE, policy and
   GRANT lives there, and drizzle-kit is never allowed to push. This file exists so that
   reads and writes are typed, and so that money arrives as a Decimal rather than a
   string that somebody will eventually pass to Number().

   tests/db/schema-drift.test.ts introspects information_schema and fails if any table or
   column named here has gone missing or changed type. */
import { sql } from 'drizzle-orm'
import { boolean, char, date, integer, pgSchema, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { factor, money, ratio } from '@/lib/db/numeric'
import { deskDealPlay, deskDealStage, deskLeadSide, deskRecoveryKind, marketInstrumentKind, registerProviderKind } from './enums'

export const deskSchema = pgSchema('desk')

export const deskAzureExchangeBudget = deskSchema.table('azure_exchange_budget', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  billingProfileRef: text('billing_profile_ref').notNull(),
  windowStart: date('window_start').notNull(),
  refundedToDate: money('refunded_to_date').notNull().default(sql`0`),
  capAmount: money('cap_amount').notNull().default(sql`50000`),
  currency: char('currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type DeskAzureExchangeBudget = typeof deskAzureExchangeBudget.$inferSelect
export type NewDeskAzureExchangeBudget = typeof deskAzureExchangeBudget.$inferInsert

export const deskDeal = deskSchema.table('deal', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  leadId: uuid('lead_id'),
  commitmentId: uuid('commitment_id'),
  stage: deskDealStage('stage').notNull().default(sql`'identified'::deal_stage`),
  play: deskDealPlay('play'),
  ownerUserId: uuid('owner_user_id'),
  baselineForecastId: uuid('baseline_forecast_id'),
  baselineDocumentId: uuid('baseline_document_id'),
  baselineStranded: money('baseline_stranded'),
  baselineCurrency: char('baseline_currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  baselineSignedAt: timestamp('baseline_signed_at', { withTimezone: true }),
  baselineSignedBy: uuid('baseline_signed_by'),
  feeRate: ratio('fee_rate').notNull().default(sql`0.15`),
  feeFloor: money('fee_floor'),
  feeCap: money('fee_cap'),
  realisedStranded: money('realised_stranded'),
  realisedModelVersion: text('realised_model_version'),
  measuredAt: timestamp('measured_at', { withTimezone: true }),
  projectedStrandingUsd: money('projected_stranding_usd'),
  intraGroup: boolean('intra_group').notNull().default(sql`false`),
  listingId: uuid('listing_id'),
  openedAt: timestamp('opened_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  baselineEnvelopeId: text('baseline_envelope_id'), // 0303_desk_deal_envelope.sql
  baselineCountersigner: uuid('baseline_countersigner'), // 0304 §2 (fix round): the officer the envelope names
})
export type DeskDeal = typeof deskDeal.$inferSelect
export type NewDeskDeal = typeof deskDeal.$inferInsert

export const deskDealStageEvent = deskSchema.table('deal_stage_event', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  dealId: uuid('deal_id').notNull(),
  fromStage: deskDealStage('from_stage').notNull(),
  toStage: deskDealStage('to_stage').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  actor: uuid('actor'),
  note: text('note'),
})
export type DeskDealStageEvent = typeof deskDealStageEvent.$inferSelect
export type NewDeskDealStageEvent = typeof deskDealStageEvent.$inferInsert

export const deskFeeInvoice = deskSchema.table('fee_invoice', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  dealId: uuid('deal_id').notNull(),
  recovered: money('recovered').notNull(),
  fee: money('fee').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  // 0304 §3b (fix round): the bill in the invoiced party's currency.
  invoicedAmount: money('invoiced_amount'),
  invoicedCurrency: char('invoiced_currency', { length: 3 }),
  usdRef: money('usd_ref'),
  fxRateId: uuid('fx_rate_id'),
  recomputeFee: money('recompute_fee'),
  recomputeDeltaPct: factor('recompute_delta_pct'),
  blocked: boolean('blocked').generatedAlwaysAs(sql`(COALESCE(recompute_delta_pct, (0)::numeric) > 1.0)`),
  stripeInvoiceRef: text('stripe_invoice_ref'),
  issuedAt: timestamp('issued_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  /** 0611 (lane L9; ADR-0017 §3 decision 12): the issuer, the tax and the issuing lifecycle. A row moves only through
   *  the definer door `desk.fee_invoice_record` (append-only by grant, Invariant 15). */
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
export type DeskFeeInvoice = typeof deskFeeInvoice.$inferSelect
export type NewDeskFeeInvoice = typeof deskFeeInvoice.$inferInsert

export const deskLead = deskSchema.table('lead', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  side: deskLeadSide('side').notNull(),
  commitmentId: uuid('commitment_id'),
  instrument: marketInstrumentKind('instrument'),
  projectedStrandingUsd: money('projected_stranding_usd'),
  currency: char('currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  source: text('source').notNull().default(sql`'auto'::text`),
  status: text('status').notNull().default(sql`'open'::text`),
  ownerUserId: uuid('owner_user_id'),
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type DeskLead = typeof deskLead.$inferSelect
export type NewDeskLead = typeof deskLead.$inferInsert

export const deskPlaybookStep = deskSchema.table('playbook_step', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  dealId: uuid('deal_id').notNull(),
  seq: integer('seq').notNull(),
  step: text('step').notNull(),
  status: text('status').notNull().default(sql`'pending'::text`),
  refusedReason: text('refused_reason'),
  startedAt: timestamp('started_at', { withTimezone: true }),
  doneAt: timestamp('done_at', { withTimezone: true }),
})
export type DeskPlaybookStep = typeof deskPlaybookStep.$inferSelect
export type NewDeskPlaybookStep = typeof deskPlaybookStep.$inferInsert

export const deskProviderContact = deskSchema.table('provider_contact', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  provider: registerProviderKind('provider').notNull(),
  personName: text('person_name').notNull(),
  role: text('role'),
  email: text('email'),
  relationshipStrength: integer('relationship_strength').notNull().default(sql`1`),
  lastContactAt: timestamp('last_contact_at', { withTimezone: true }),
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type DeskProviderContact = typeof deskProviderContact.$inferSelect
export type NewDeskProviderContact = typeof deskProviderContact.$inferInsert

export const deskRecoveryEvent = deskSchema.table('recovery_event', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  dealId: uuid('deal_id').notNull(),
  kind: deskRecoveryKind('kind').notNull(),
  amount: money('amount').notNull(),
  currency: char('currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  evidenceDocumentId: uuid('evidence_document_id').notNull(),
  evidenceUri: text('evidence_uri').notNull(),
  occurredOn: date('occurred_on').notNull(),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  recordedBy: uuid('recorded_by'),
})
export type DeskRecoveryEvent = typeof deskRecoveryEvent.$inferSelect
export type NewDeskRecoveryEvent = typeof deskRecoveryEvent.$inferInsert

/* 0304_desk_integrity.sql — a recovery counts toward the fee once a second person confirms it:
   one insert-only row per event, never by its recorder (trigger `recovery_confirmed_by_second_person`). */
export const deskRecoveryConfirmation = deskSchema.table('recovery_confirmation', {
  recoveryEventId: uuid('recovery_event_id').notNull().primaryKey(),
  confirmedBy: uuid('confirmed_by').notNull(),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type DeskRecoveryConfirmation = typeof deskRecoveryConfirmation.$inferSelect
export type NewDeskRecoveryConfirmation = typeof deskRecoveryConfirmation.$inferInsert

/* ── added after 0014: 0300_desk_provider.sql, 0301_desk_manual_metric.sql ── */

export const deskManualMetric = deskSchema.table('manual_metric', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  metricCode: text('metric_code').notNull(),
  weekStart: date('week_start').notNull(),
  reading: money('reading').notNull(),
  note: text('note'),
  updatedBy: uuid('updated_by'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type DeskManualMetric = typeof deskManualMetric.$inferSelect
export type NewDeskManualMetric = typeof deskManualMetric.$inferInsert

export const deskOfferLadderEntry = deskSchema.table('offer_ladder_entry', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  provider: registerProviderKind('provider').notNull(),
  rung: smallint('rung').notNull(),
  ceilingUsd: money('ceiling_usd'),
  offeredAt: timestamp('offered_at', { withTimezone: true }),
  declinedAt: timestamp('declined_at', { withTimezone: true }),
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type DeskOfferLadderEntry = typeof deskOfferLadderEntry.$inferSelect
export type NewDeskOfferLadderEntry = typeof deskOfferLadderEntry.$inferInsert

export const deskProviderRecord = deskSchema.table('provider_record', {
  provider: registerProviderKind('provider').notNull().primaryKey(),
  neverListed: boolean('never_listed').notNull().default(sql`false`),
  neverListedReason: text('never_listed_reason'),
  neverListedAt: timestamp('never_listed_at', { withTimezone: true }),
  phaseExitAToBAt: timestamp('phase_exit_a_to_b_at', { withTimezone: true }),
  phaseExitAToBEvidence: text('phase_exit_a_to_b_evidence'),
  phaseExitBToCAt: timestamp('phase_exit_b_to_c_at', { withTimezone: true }),
  phaseExitBToCEvidence: text('phase_exit_b_to_c_evidence'),
  carveOuts: text('carve_outs').array().notNull().default(sql`'{}'::text[]`),
  note: text('note'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type DeskProviderRecord = typeof deskProviderRecord.$inferSelect
export type NewDeskProviderRecord = typeof deskProviderRecord.$inferInsert

/* 0305 (Round 4 · Part 2, debt register #66: "Last week" beside every figure; L-DESK writes the
   migration — this mirror is W0's, C0a). One row per figure per week, written once by the
   `desk_weekly_snapshot` job (1010) on Monday 00:05 UTC for the week that just ended. `figure_code`
   names the figure as Desk › Reports does (e.g. `market.slices_matched`); `reading` is its value
   (a count, a ratio or an amount — `currency` is set only for an amount). A figure the read could
   not measure gets no row ("Last week: not saved"), never a zero (rule 2). UNIQUE (week_start,
   figure_code). */
export const deskWeeklyFigure = deskSchema.table('weekly_figure', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  weekStart: date('week_start').notNull(),
  figureCode: text('figure_code').notNull(),
  reading: money('reading').notNull(),
  currency: char('currency', { length: 3 }),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type DeskWeeklyFigure = typeof deskWeeklyFigure.$inferSelect
export type NewDeskWeeklyFigure = typeof deskWeeklyFigure.$inferInsert
