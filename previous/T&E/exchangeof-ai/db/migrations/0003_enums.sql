-- 0003 · every closed enum, schema-qualified. GENERATED from domain/enums.ts `ENUMS`
-- (integrity.md §1.1). Owner P1.
--
-- domain/enums.ts is the single source; tests/db/enums.test.ts reads it back out of
-- pg_enum and fails on any drift in name, membership or ORDER. Order matters: several
-- CHECKs compare enum values with `<` / `>=` (`deal.stage < 'engaged'`,
-- `listing.seller_kyb_tier >= 'T2'`), and that comparison is by declaration order.
--
-- Never the bare word "phase": a provider's position is `market.integration_depth` ×
-- `market.price_mode` × `market.market_form` (CLAUDE.md rule 5, `pnpm lint:enums`).

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'core' AND ty.typname = 'org_type') THEN
    CREATE TYPE core.org_type AS ENUM ('customer', 'provider', 'te_staff', 'benchmark_admin', 'regulator_readonly');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'core' AND ty.typname = 'kyb_tier') THEN
    CREATE TYPE core.kyb_tier AS ENUM ('T0', 'T1', 'T2', 'T3');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'core' AND ty.typname = 'subscription_tier') THEN
    CREATE TYPE core.subscription_tier AS ENUM ('scan', 'team', 'business', 'enterprise');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'core' AND ty.typname = 'acknowledgement_kind') THEN
    CREATE TYPE core.acknowledgement_kind AS ENUM ('finality', 'mirror_intermediation_ban', 'telemetry_licence', 'marketing_constraints', 'contributor_code', 'imbalance_terms');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'core' AND ty.typname = 'user_status') THEN
    CREATE TYPE core.user_status AS ENUM ('waitlisted', 'active', 'suspended');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'core' AND ty.typname = 'locale') THEN
    CREATE TYPE core.locale AS ENUM ('en', 'tr');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'register' AND ty.typname = 'provider_kind') THEN
    CREATE TYPE register.provider_kind AS ENUM ('openai', 'anthropic', 'google_vertex', 'aws_bedrock', 'azure_foundry', 'mistral', 'groq', 'deepseek', 'together', 'litellm', 'openrouter', 'portkey', 'helicone', 'manual_csv');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'register' AND ty.typname = 'billing_class') THEN
    CREATE TYPE register.billing_class AS ENUM ('input_uncached', 'input_cache_write_5m', 'input_cache_write_1h', 'input_cache_read', 'output_visible', 'output_reasoning', 'embedding_input', 'image_input', 'audio_second', 'tool_call_metered', 'container_hour');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'register' AND ty.typname = 'commitment_kind') THEN
    CREATE TYPE register.commitment_kind AS ENUM ('prepaid_credit', 'spend_minimum', 'reserved_throughput', 'guaranteed_capacity', 'cloud_commit', 'priority_tier');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'register' AND ty.typname = 'rollover_treatment') THEN
    CREATE TYPE register.rollover_treatment AS ENUM ('forfeit', 'rollover', 'partial_rollover', 'unknown');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'register' AND ty.typname = 'data_quality') THEN
    CREATE TYPE register.data_quality AS ENUM ('measured', 'derived', 'estimated', 'unmeasurable');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'register' AND ty.typname = 'verification_state') THEN
    CREATE TYPE register.verification_state AS ENUM ('unverified', 'verified', 'derived');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'register' AND ty.typname = 'rate_basis') THEN
    CREATE TYPE register.rate_basis AS ENUM ('list', 'committed', 'promotional', 'derived');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'register' AND ty.typname = 'forecast_quality') THEN
    CREATE TYPE register.forecast_quality AS ENUM ('high', 'medium', 'low', 'insufficient_history');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'register' AND ty.typname = 'lease_verdict') THEN
    CREATE TYPE register.lease_verdict AS ENUM ('lease', 'service', 'judgement_required');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'register' AND ty.typname = 'lease_framework') THEN
    CREATE TYPE register.lease_framework AS ENUM ('ifrs16', 'asc842');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'register' AND ty.typname = 'alert_type') THEN
    CREATE TYPE register.alert_type AS ENUM ('strand_risk_opened', 'strand_risk_critical', 'strand_lock_imminent', 'commitment_expiring', 'run_rate_break', 'price_change_detected', 'ingest_stale', 'substitution_signal');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'register' AND ty.typname = 'alert_channel') THEN
    CREATE TYPE register.alert_channel AS ENUM ('email', 'in_app', 'slack', 'internal_page');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'register' AND ty.typname = 'report_kind') THEN
    CREATE TYPE register.report_kind AS ENUM ('scan', 'monthly', 'lease', 'desk_baseline');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'index' AND ty.typname = 'reference_basis') THEN
    CREATE TYPE index.reference_basis AS ENUM ('venue_print', 'desk_brokered', 'venue_quote', 'panel_contributed', 'observed_bilateral', 'posted_rate', 'modelled');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'index' AND ty.typname = 'oversight_decision_kind') THEN
    CREATE TYPE index.oversight_decision_kind AS ENUM ('methodology_change', 'expert_judgment', 'exclusion', 'override', 'cessation', 'revision');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'index' AND ty.typname = 'series_state') THEN
    CREATE TYPE index.series_state AS ENUM ('draft', 'published', 'suspended', 'delisted');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'index' AND ty.typname = 'licence_tier') THEN
    CREATE TYPE index.licence_tier AS ENUM ('free_headline', 'terminal', 'feed', 'redistribution', 'settlement');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'desk' AND ty.typname = 'deal_stage') THEN
    CREATE TYPE desk.deal_stage AS ENUM ('identified', 'qualified', 'baseline_frozen', 'engaged', 'provider_submitted', 'provider_approved', 'realised', 'closed_lost');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'desk' AND ty.typname = 'deal_play') THEN
    CREATE TYPE desk.deal_play AS ENUM ('internal_realloc', 'azure_exchange', 'vertex_scope_change', 'openai_gc_repoint', 'renegotiation', 'consented_reassignment');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'desk' AND ty.typname = 'recovery_kind') THEN
    CREATE TYPE desk.recovery_kind AS ENUM ('reallocated', 'exchanged', 'scope_changed', 'repointed', 'renegotiated', 'reassigned');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'desk' AND ty.typname = 'lead_side') THEN
    CREATE TYPE desk.lead_side AS ENUM ('seller', 'buyer');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'integration_depth') THEN
    CREATE TYPE market.integration_depth AS ENUM ('consented', 'partner', 'native');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'price_mode') THEN
    CREATE TYPE market.price_mode AS ENUM ('desk', 'rfq', 'posted');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'market_form') THEN
    CREATE TYPE market.market_form AS ENUM ('assignment', 'standardised');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'instrument_kind') THEN
    CREATE TYPE market.instrument_kind AS ENUM ('azure_ptu', 'openai_gc', 'vertex_gsu', 'bedrock_pt', 'anthropic_pt', 'neocloud_top');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'economic_structure') THEN
    CREATE TYPE market.economic_structure AS ENUM ('prepaid', 'take_or_pay');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'consent_status') THEN
    CREATE TYPE market.consent_status AS ENUM ('standing', 'obtainable', 'unknown');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'attestation_strength') THEN
    CREATE TYPE market.attestation_strength AS ENUM ('strong', 'weak');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'listing_state') THEN
    CREATE TYPE market.listing_state AS ENUM ('intake', 'attested', 'kyb_cleared', 'consent_precheck', 'listed', 'rejected', 'withdrawn', 'expired');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'slice_state') THEN
    CREATE TYPE market.slice_state AS ENUM ('matched', 'consent_requested', 'consented', 'executed', 'settled', 'printed', 'withdrawn', 'expired', 'refused', 'failed_execution', 'refunded');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'corridor_status') THEN
    CREATE TYPE market.corridor_status AS ENUM ('open', 'empty');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'screen_band') THEN
    CREATE TYPE market.screen_band AS ENUM ('green', 'amber', 'red');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'comparator_kind') THEN
    CREATE TYPE market.comparator_kind AS ENUM ('list_rate_equivalent', 'index');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'book') THEN
    CREATE TYPE market.book AS ENUM ('usd_cross_border', 'try_domestic');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'settlement_currency') THEN
    CREATE TYPE market.settlement_currency AS ENUM ('USD', 'TRY');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'rfq_state') THEN
    CREATE TYPE market.rfq_state AS ENUM ('open', 'closed', 'cancelled');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'quote_state') THEN
    CREATE TYPE market.quote_state AS ENUM ('sealed', 'revealed', 'accepted', 'declined', 'expired');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'settlement_state') THEN
    CREATE TYPE market.settlement_state AS ENUM ('collected', 'held', 'paid_out', 'refunded');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'payment_event_kind') THEN
    CREATE TYPE market.payment_event_kind AS ENUM ('collect', 'hold', 'release', 'payout', 'refund');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'fee_engine') THEN
    CREATE TYPE market.fee_engine AS ENUM ('face_value', 'desk_success', 'notional_take');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'delivery_basis') THEN
    CREATE TYPE market.delivery_basis AS ENUM ('immediate');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'market' AND ty.typname = 'execution_operation') THEN
    CREATE TYPE market.execution_operation AS ENUM ('repoint', 'reassign', 'exchange_reservation');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'compliance' AND ty.typname = 'sanction_step') THEN
    CREATE TYPE compliance.sanction_step AS ENUM ('observation', 'warning', 'provisional', 'deranked', 'suspended', 'delisted', 'clawback');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'compliance' AND ty.typname = 'tm_rule') THEN
    CREATE TYPE compliance.tm_rule AS ENUM ('TM1', 'TM2', 'TM3', 'TM4', 'TM5', 'TM6', 'TM7', 'TM8', 'TM9', 'TM10');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'compliance' AND ty.typname = 'screen_result') THEN
    CREATE TYPE compliance.screen_result AS ENUM ('clear', 'near_miss', 'hit');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'compliance' AND ty.typname = 'kyb_status') THEN
    CREATE TYPE compliance.kyb_status AS ENUM ('pending', 'cleared', 'failed', 'expired');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'compliance' AND ty.typname = 'sanctions_list') THEN
    CREATE TYPE compliance.sanctions_list AS ENUM ('OFAC', 'EU', 'UK', 'UN', 'TR_6415', 'TR_7262', 'BIS');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'ledger' AND ty.typname = 'account_type') THEN
    CREATE TYPE ledger.account_type AS ENUM ('buyer_receivable', 'seller_payable', 'fee_receivable', 'processor_clearing', 'fx', 'refund_payable');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'ops' AND ty.typname = 'halt_scope') THEN
    CREATE TYPE ops.halt_scope AS ENUM ('seller', 'settlement_run', 'index_publication', 'provider_listings', 'instrument_listings', 'secret_reads', 'all');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'ops' AND ty.typname = 'four_eyes_kind') THEN
    CREATE TYPE ops.four_eyes_kind AS ENUM ('payout_destination_change', 'guarantee_payment_over_25k', 'lift_suspension', 'index_override', 'halt_restore', 'methodology_change');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'ops' AND ty.typname = 'recon_kind') THEN
    CREATE TYPE ops.recon_kind AS ENUM ('connector_invoice', 'ledger_processor', 'ledger_provider_billing', 'index_recompute', 'desk_fee_recompute');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'ops' AND ty.typname = 'job_kind') THEN
    CREATE TYPE ops.job_kind AS ENUM ('nightly_refresh', 'alerts', 'digest', 'sanctions_delta', 'attestation_repoll', 'kyb_expiry', 'quote_expiry', 'transfer_by_expiry', 'payout_holds', 'sla_breach', 'index_recompute', 'three_flagged_days', 'delist_20bd', 'audit_verify', 'audit_ship', 'panel_aggregate', 'realise_at_expiry');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'ops' AND ty.typname = 'job_status') THEN
    CREATE TYPE ops.job_status AS ENUM ('queued', 'running', 'done', 'failed');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'ops' AND ty.typname = 'outbox_channel') THEN
    CREATE TYPE ops.outbox_channel AS ENUM ('email', 'slack');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'core' AND ty.typname = 'provenance_tag') THEN
    CREATE TYPE core.provenance_tag AS ENUM ('HARD', 'MED', 'SOFT', 'EST', 'UNVERIFIED');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace WHERE n.nspname = 'core' AND ty.typname = 'source_kind') THEN
    CREATE TYPE core.source_kind AS ENUM ('posted', 'transacted', 'quote', 'derived', 'estimate', 'assessment');
  END IF;
END $$;
