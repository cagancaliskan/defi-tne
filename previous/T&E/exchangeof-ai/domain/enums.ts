/* Every closed enum in the system, as data. docs/design/panel/integrity.md §1.1.

   Three rules:
   1. These arrays are the single source. P1 generates `CREATE TYPE` from `ENUMS` and a
      parity test asserts the database and this file agree.
   2. Never the bare word "phase". A provider's position is one of THREE separate enums —
      `INTEGRATION_DEPTH`, `PRICE_MODE`, `MARKET_FORM` — and `lint:enums` fails the build on
      the bare identifier.
   3. Enum codes are never translated. The UI renders `<StateChip code gloss>`: the code in
      mono exactly as it appears here, and a translated gloss beside it. */

// ── core ──────────────────────────────────────────────────────────────────
export const ORG_TYPE = ['customer', 'provider', 'te_staff', 'benchmark_admin', 'regulator_readonly'] as const
export type OrgType = (typeof ORG_TYPE)[number]

export const KYB_TIER = ['T0', 'T1', 'T2', 'T3'] as const
export type KybTier = (typeof KYB_TIER)[number]

/** DECISIONS-SPEC D6 (25 Sep 2026): who a customer account is for — a company, or one person
 *  acting for themselves. Fixed at creation (0048 `account_kind_fixed`); every other
 *  organisation type is a `company`. A one-person COMPANY is not a kind: it is derived (one
 *  active member, lib/ui/audience.ts `isSolo`), never stored. */
export const ACCOUNT_KIND = ['company', 'personal'] as const
export type AccountKind = (typeof ACCOUNT_KIND)[number]

export const SUBSCRIPTION_TIER = ['scan', 'team', 'business', 'enterprise'] as const
export type SubscriptionTier = (typeof SUBSCRIPTION_TIER)[number]

export const ACKNOWLEDGEMENT_KIND = [
  'finality',
  'mirror_intermediation_ban',
  'telemetry_licence',
  'marketing_constraints',
  'contributor_code',
  'imbalance_terms',
] as const
export type AcknowledgementKind = (typeof ACKNOWLEDGEMENT_KIND)[number]

export const USER_STATUS = ['waitlisted', 'active', 'suspended'] as const
export type UserStatus = (typeof USER_STATUS)[number]

export const LOCALE = ['en', 'tr'] as const
export type LocaleCode = (typeof LOCALE)[number]

// ── register ──────────────────────────────────────────────────────────────
export const PROVIDER_KIND = [
  'openai', 'anthropic', 'google_vertex', 'aws_bedrock', 'azure_foundry', 'mistral', 'groq',
  'deepseek', 'together', 'litellm', 'openrouter', 'portkey', 'helicone', 'manual_csv',
] as const
export type ProviderKind = (typeof PROVIDER_KIND)[number]

export const BILLING_CLASS = [
  'input_uncached', 'input_cache_write_5m', 'input_cache_write_1h', 'input_cache_read',
  'output_visible', 'output_reasoning', 'embedding_input', 'image_input', 'audio_second',
  'tool_call_metered', 'container_hour',
] as const
export type BillingClass = (typeof BILLING_CLASS)[number]

export const COMMITMENT_KIND = [
  'prepaid_credit', 'spend_minimum', 'reserved_throughput', 'guaranteed_capacity', 'cloud_commit', 'priority_tier',
] as const
export type CommitmentKind = (typeof COMMITMENT_KIND)[number]

export const ROLLOVER_TREATMENT = ['forfeit', 'rollover', 'partial_rollover', 'unknown'] as const
export type RolloverTreatment = (typeof ROLLOVER_TREATMENT)[number]

export const DATA_QUALITY = ['measured', 'derived', 'estimated', 'unmeasurable'] as const
export type DataQuality = (typeof DATA_QUALITY)[number]

export const VERIFICATION_STATE = ['unverified', 'verified', 'derived'] as const
export type VerificationState = (typeof VERIFICATION_STATE)[number]

export const RATE_BASIS = ['list', 'committed', 'promotional', 'derived'] as const
export type RateBasis = (typeof RATE_BASIS)[number]

export const FORECAST_QUALITY = ['high', 'medium', 'low', 'insufficient_history'] as const
export type ForecastQuality = (typeof FORECAST_QUALITY)[number]

export const LEASE_VERDICT = ['lease', 'service', 'judgement_required'] as const
export type LeaseVerdict = (typeof LEASE_VERDICT)[number]

export const LEASE_FRAMEWORK = ['ifrs16', 'asc842'] as const
export type LeaseFramework = (typeof LEASE_FRAMEWORK)[number]

export const ALERT_TYPE = [
  'strand_risk_opened', 'strand_risk_critical', 'strand_lock_imminent', 'commitment_expiring',
  'run_rate_break', 'price_change_detected', 'ingest_stale', 'substitution_signal',
] as const
export type AlertType = (typeof ALERT_TYPE)[number]

export const ALERT_CHANNEL = ['email', 'in_app', 'slack', 'internal_page'] as const
export type AlertChannel = (typeof ALERT_CHANNEL)[number]

export const REPORT_KIND = ['scan', 'monthly', 'lease', 'desk_baseline'] as const
export type ReportKind = (typeof REPORT_KIND)[number]

// ── index ─────────────────────────────────────────────────────────────────
export const REFERENCE_BASIS = [
  'venue_print', 'desk_brokered', 'venue_quote', 'panel_contributed', 'observed_bilateral', 'posted_rate', 'modelled',
] as const
export type ReferenceBasis = (typeof REFERENCE_BASIS)[number]

export const OVERSIGHT_DECISION_KIND = [
  'methodology_change', 'expert_judgment', 'exclusion', 'override', 'cessation', 'revision',
] as const
export type OversightDecisionKind = (typeof OVERSIGHT_DECISION_KIND)[number]

export const SERIES_STATE = ['draft', 'published', 'suspended', 'delisted'] as const
export type SeriesState = (typeof SERIES_STATE)[number]

export const LICENCE_TIER = ['free_headline', 'terminal', 'feed', 'redistribution', 'settlement'] as const
export type LicenceTier = (typeof LICENCE_TIER)[number]

// ── desk ──────────────────────────────────────────────────────────────────
export const DEAL_STAGE = [
  'identified', 'qualified', 'baseline_frozen', 'engaged', 'provider_submitted', 'provider_approved', 'realised', 'closed_lost',
] as const
export type DealStage = (typeof DEAL_STAGE)[number]

export const DEAL_PLAY = [
  'internal_realloc', 'azure_exchange', 'vertex_scope_change', 'openai_gc_repoint', 'renegotiation', 'consented_reassignment',
] as const
export type DealPlay = (typeof DEAL_PLAY)[number]

export const RECOVERY_KIND = ['reallocated', 'exchanged', 'scope_changed', 'repointed', 'renegotiated', 'reassigned'] as const
export type RecoveryKind = (typeof RECOVERY_KIND)[number]

export const LEAD_SIDE = ['seller', 'buyer'] as const
export type LeadSide = (typeof LEAD_SIDE)[number]

// ── market ────────────────────────────────────────────────────────────────
/** The three enums that replace the bare word. A provider is described by all three. */
export const INTEGRATION_DEPTH = ['consented', 'partner', 'native'] as const
export type IntegrationDepth = (typeof INTEGRATION_DEPTH)[number]

export const PRICE_MODE = ['desk', 'rfq', 'posted'] as const
export type PriceMode = (typeof PRICE_MODE)[number]

export const MARKET_FORM = ['assignment', 'standardised'] as const
export type MarketForm = (typeof MARKET_FORM)[number]

export const INSTRUMENT_KIND = ['azure_ptu', 'openai_gc', 'vertex_gsu', 'bedrock_pt', 'anthropic_pt', 'neocloud_top'] as const
export type InstrumentKind = (typeof INSTRUMENT_KIND)[number]

export const ECONOMIC_STRUCTURE = ['prepaid', 'take_or_pay'] as const
export type EconomicStructure = (typeof ECONOMIC_STRUCTURE)[number]

export const CONSENT_STATUS = ['standing', 'obtainable', 'unknown'] as const
export type ConsentStatus = (typeof CONSENT_STATUS)[number]

export const ATTESTATION_STRENGTH = ['strong', 'weak'] as const
export type AttestationStrength = (typeof ATTESTATION_STRENGTH)[number]

/** ADR-01: the listing is the offer; its lifecycle ends at `listed` plus the exits. */
export const LISTING_STATE = [
  'intake', 'attested', 'kyb_cleared', 'consent_precheck', 'listed',
  'rejected', 'withdrawn', 'expired',
] as const
export type ListingState = (typeof LISTING_STATE)[number]

/** ADR-01: the slice carries the lifecycle from `matched` onward. */
export const SLICE_STATE = [
  'matched', 'consent_requested', 'consented', 'executed', 'settled', 'printed',
  'withdrawn', 'expired', 'refused', 'failed_execution', 'refunded',
] as const
export type SliceState = (typeof SLICE_STATE)[number]

export const CORRIDOR_STATUS = ['open', 'empty'] as const
export type CorridorStatus = (typeof CORRIDOR_STATUS)[number]

export const SCREEN_BAND = ['green', 'amber', 'red'] as const
export type ScreenBand = (typeof SCREEN_BAND)[number]

export const COMPARATOR_KIND = ['list_rate_equivalent', 'index'] as const
export type ComparatorKind = (typeof COMPARATOR_KIND)[number]

export const BOOK = ['usd_cross_border', 'try_domestic'] as const
export type Book = (typeof BOOK)[number]

export const SETTLEMENT_CURRENCY = ['USD', 'TRY'] as const
export type SettlementCurrency = (typeof SETTLEMENT_CURRENCY)[number]

export const RFQ_STATE = ['open', 'closed', 'cancelled'] as const
export type RfqState = (typeof RFQ_STATE)[number]

export const QUOTE_STATE = ['sealed', 'revealed', 'accepted', 'declined', 'expired'] as const
export type QuoteState = (typeof QUOTE_STATE)[number]

export const SETTLEMENT_STATE = ['collected', 'held', 'paid_out', 'refunded'] as const
export type SettlementState = (typeof SETTLEMENT_STATE)[number]

export const PAYMENT_EVENT_KIND = ['collect', 'hold', 'release', 'payout', 'refund'] as const
export type PaymentEventKind = (typeof PAYMENT_EVENT_KIND)[number]

/** `notional_take` is the 2·2 venue hook — enum value present, engine unimplemented. */
export const FEE_ENGINE = ['face_value', 'desk_success', 'notional_take'] as const
export type FeeEngine = (typeof FEE_ENGINE)[number]

export const DELIVERY_BASIS = ['immediate'] as const
export type DeliveryBasis = (typeof DELIVERY_BASIS)[number]

export const EXECUTION_OPERATION = ['repoint', 'reassign', 'exchange_reservation'] as const
export type ExecutionOperation = (typeof EXECUTION_OPERATION)[number]

// ── compliance ────────────────────────────────────────────────────────────
/** Full 08 §3.4 ladder. 2·1 uses `warning, suspended, delisted`; the rest are 2·2 hooks. */
export const SANCTION_STEP = ['observation', 'warning', 'provisional', 'deranked', 'suspended', 'delisted', 'clawback'] as const
export type SanctionStep = (typeof SANCTION_STEP)[number]

export const TM_RULE = ['TM1', 'TM2', 'TM3', 'TM4', 'TM5', 'TM6', 'TM7', 'TM8', 'TM9', 'TM10'] as const
export type TmRule = (typeof TM_RULE)[number]

export const SCREEN_RESULT = ['clear', 'near_miss', 'hit'] as const
export type ScreenResult = (typeof SCREEN_RESULT)[number]

export const KYB_STATUS = ['pending', 'cleared', 'failed', 'expired'] as const
export type KybStatus = (typeof KYB_STATUS)[number]

export const SANCTIONS_LIST = ['OFAC', 'EU', 'UK', 'UN', 'TR_6415', 'TR_7262', 'BIS'] as const
export type SanctionsList = (typeof SANCTIONS_LIST)[number]

// ── ledger ────────────────────────────────────────────────────────────────
export const ACCOUNT_TYPE = [
  'buyer_receivable', 'seller_payable', 'fee_receivable', 'processor_clearing', 'fx', 'refund_payable',
] as const
export type AccountType = (typeof ACCOUNT_TYPE)[number]

// ── ops ───────────────────────────────────────────────────────────────────
export const HALT_SCOPE = [
  'seller', 'settlement_run', 'index_publication', 'provider_listings', 'instrument_listings', 'secret_reads', 'all',
] as const
export type HaltScope = (typeof HALT_SCOPE)[number]

export const FOUR_EYES_KIND = [
  'payout_destination_change', 'guarantee_payment_over_25k', 'lift_suspension', 'index_override', 'halt_restore', 'methodology_change',
  // Round 4 · Part 3 (lane L3a, migration 0614): the two-person refund of a day-28 collection a halt covers (03 §5; F7).
  'refund_now',
] as const
export type FourEyesKind = (typeof FOUR_EYES_KIND)[number]

export const RECON_KIND = [
  'connector_invoice', 'ledger_processor', 'ledger_provider_billing', 'index_recompute', 'desk_fee_recompute',
] as const
export type ReconKind = (typeof RECON_KIND)[number]

/** ADR-17: the job kinds, in the order `pnpm clock advance` runs them. */
export const JOB_KIND = [
  'nightly_refresh', 'alerts', 'digest', 'sanctions_delta', 'attestation_repoll', 'kyb_expiry',
  'quote_expiry', 'transfer_by_expiry', 'payout_holds', 'sla_breach', 'index_recompute',
  'three_flagged_days', 'delist_20bd', 'audit_verify', 'audit_ship', 'panel_aggregate', 'realise_at_expiry',
  // added by P5-E's 0601_transfers.sql (ALTER TYPE … ADD VALUE, appended in this order)
  'execution_window', 'recon', 'settlement_run',
  // added by P5-H's 0900_compliance_appeals.sql (ALTER TYPE … ADD VALUE, same pattern)
  'monthly_full_screen', 'tm_rules', 'concentration', 'halt_notices', 'screen_review_sla',
  // added by 0019_job_kinds.sql (lib/jobs/index.ts quarterlyReview; lib/jobs/desk.ts)
  'quarterly_review', 'desk_handoff_leads', 'desk_sla_breach',
  // added by 1002_retention_and_erasure.sql (lib/jobs/retention.ts; SECURITY-R1 SEC-037)
  'retention',
  // added by 1004_job_kind_listing_advance.sql (lib/jobs/listing-advance.ts; Round 3 · Stage 4)
  'listing_advance',
  // added by 1005_job_kind_evidence_assembly.sql (lib/jobs/evidence-assembly.ts; Round 3 · Stage 5)
  'evidence_assembly',
  // added by 1008/1009/1010 (Round 4 · Part 2 · W0): the weekly prices email (lib/jobs/prices-digest.ts),
  // the lost-phone two-step recovery hold (lib/jobs/two-step-recovery.ts), the desk's "Last week"
  // figures (lib/jobs/desk-weekly-snapshot.ts) — one value per migration, appended in this order
  'prices_digest', 'two_step_recovery', 'desk_weekly_snapshot',
  // added by 1011–1017 (Round 4 · Part 3 · Stage A, lane L0 — every job kind of the real platform, created in
  // one place so no lane races on enum order; the bodies are the lanes' own, lib/jobs/<kind>.ts): the mail
  // dispatcher (L2), the webhook inbox worker (L2), the daily FX ingest (L6), the payment reconciler (L3a),
  // the day-21/26/28 refund clock (L3a), the verification poll (L4), the invoice issuer (L9) — one value per
  // migration, appended in this order. `sanctions_ingest` is RESERVED (1018, only if Sumsub's coverage letter
  // leaves a gap, ADR-0017 §3 decision 7): it is not an enum value until its migration exists.
  'outbox_dispatch', 'webhook_process', 'fx_ingest', 'processor_sync', 'refund_due', 'kyb_poll', 'invoice_issue',
] as const
export type JobKind = (typeof JOB_KIND)[number]

export const JOB_STATUS = ['queued', 'running', 'done', 'failed'] as const
export type JobStatus = (typeof JOB_STATUS)[number]

export const OUTBOX_CHANNEL = ['email', 'slack'] as const
export type OutboxChannel = (typeof OUTBOX_CHANNEL)[number]

/** ADR-19 / integrity §4.3: provenance tag on every corpus-sourced figure shown in-app. */
export const PROVENANCE_TAG = ['HARD', 'MED', 'SOFT', 'EST', 'UNVERIFIED'] as const
export type ProvenanceTag = (typeof PROVENANCE_TAG)[number]

/** ADR-07: only `transacted` renders in --signal amber. */
export const SOURCE_KIND = ['posted', 'transacted', 'quote', 'derived', 'estimate', 'assessment'] as const
export type SourceKind = (typeof SOURCE_KIND)[number]

// ── registry (for P1's CREATE TYPE generation and the parity test) ────────
export const ENUMS = {
  'core.org_type': ORG_TYPE,
  'core.kyb_tier': KYB_TIER,
  'core.account_kind': ACCOUNT_KIND,
  'core.subscription_tier': SUBSCRIPTION_TIER,
  'core.acknowledgement_kind': ACKNOWLEDGEMENT_KIND,
  'core.user_status': USER_STATUS,
  'core.locale': LOCALE,
  'register.provider_kind': PROVIDER_KIND,
  'register.billing_class': BILLING_CLASS,
  'register.commitment_kind': COMMITMENT_KIND,
  'register.rollover_treatment': ROLLOVER_TREATMENT,
  'register.data_quality': DATA_QUALITY,
  'register.verification_state': VERIFICATION_STATE,
  'register.rate_basis': RATE_BASIS,
  'register.forecast_quality': FORECAST_QUALITY,
  'register.lease_verdict': LEASE_VERDICT,
  'register.lease_framework': LEASE_FRAMEWORK,
  'register.alert_type': ALERT_TYPE,
  'register.alert_channel': ALERT_CHANNEL,
  'register.report_kind': REPORT_KIND,
  'index.reference_basis': REFERENCE_BASIS,
  'index.oversight_decision_kind': OVERSIGHT_DECISION_KIND,
  'index.series_state': SERIES_STATE,
  'index.licence_tier': LICENCE_TIER,
  'desk.deal_stage': DEAL_STAGE,
  'desk.deal_play': DEAL_PLAY,
  'desk.recovery_kind': RECOVERY_KIND,
  'desk.lead_side': LEAD_SIDE,
  'market.integration_depth': INTEGRATION_DEPTH,
  'market.price_mode': PRICE_MODE,
  'market.market_form': MARKET_FORM,
  'market.instrument_kind': INSTRUMENT_KIND,
  'market.economic_structure': ECONOMIC_STRUCTURE,
  'market.consent_status': CONSENT_STATUS,
  'market.attestation_strength': ATTESTATION_STRENGTH,
  'market.listing_state': LISTING_STATE,
  'market.slice_state': SLICE_STATE,
  'market.corridor_status': CORRIDOR_STATUS,
  'market.screen_band': SCREEN_BAND,
  'market.comparator_kind': COMPARATOR_KIND,
  'market.book': BOOK,
  'market.settlement_currency': SETTLEMENT_CURRENCY,
  'market.rfq_state': RFQ_STATE,
  'market.quote_state': QUOTE_STATE,
  'market.settlement_state': SETTLEMENT_STATE,
  'market.payment_event_kind': PAYMENT_EVENT_KIND,
  'market.fee_engine': FEE_ENGINE,
  'market.delivery_basis': DELIVERY_BASIS,
  'market.execution_operation': EXECUTION_OPERATION,
  'compliance.sanction_step': SANCTION_STEP,
  'compliance.tm_rule': TM_RULE,
  'compliance.screen_result': SCREEN_RESULT,
  'compliance.kyb_status': KYB_STATUS,
  'compliance.sanctions_list': SANCTIONS_LIST,
  'ledger.account_type': ACCOUNT_TYPE,
  'ops.halt_scope': HALT_SCOPE,
  'ops.four_eyes_kind': FOUR_EYES_KIND,
  'ops.recon_kind': RECON_KIND,
  'ops.job_kind': JOB_KIND,
  'ops.job_status': JOB_STATUS,
  'ops.outbox_channel': OUTBOX_CHANNEL,
  'core.provenance_tag': PROVENANCE_TAG,
  'core.source_kind': SOURCE_KIND,
} as const satisfies Record<`${string}.${string}`, readonly string[]>

export type EnumName = keyof typeof ENUMS

/** Type guard: is `v` a member of the closed set `values`? */
export function isOneOf<const T extends readonly string[]>(values: T, v: unknown): v is T[number] {
  return typeof v === 'string' && (values as readonly string[]).includes(v)
}
