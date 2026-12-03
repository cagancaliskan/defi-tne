# Exchange of AI — Domain Integrity Plan (schema · authorization · pure domain modules · evidence trail · decisions on corpus silences)

Corpus basis: 05 §2.3.3 (L249–500), §2.4–§6; 16 §3.4, §5.2–§5.3, §6, §7, §8, §10, §11; 20 §2–§12; 19 §2–§6; 08 §2, §3.4, §5, §6, §11; 04 §8.2–§8.5; 03 §4/§5 lines; 18 §Numbers; website `scripts/deny.ts`, `lib/fmt.ts`, `app/tokens.css`. Project root: `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/`.

Conventions used below: every money column is `numeric(20,6)` with a sibling `*_currency char(3)`; rates `numeric(20,10)`; times `timestamptz` UTC; `id uuid PRIMARY KEY DEFAULT gen_random_uuid()` unless stated; `at` columns default `ops.now()` (the clock function, §1.13). "RLS-T" = tenant-scoped table with the standard policy set (§1.14). "AO" = append-only (REVOKE UPDATE, DELETE FROM app_tenant, app_staff, app_index; only `app_migrator` retains DDL).

---

## 1. Postgres schema

Schemas (physical information barrier, §2.4): `auth` (Better Auth), `core` (tenancy, org profile, subscriptions), `register` (Layer 0), `desk` (Layer 1), `market` (2·1), `index` (Layer 3, own DB role), `compliance`, `ledger`, `ops` (audit, clock, halts, four-eyes, outbox, reconciliation).

### 1.1 Enums (closed; never a bare "phase")

| Enum | Values |
|---|---|
| `core.org_type` | `customer, provider, te_staff, benchmark_admin, regulator_readonly` |
| `core.kyb_tier` | `T0, T1, T2, T3` (08 §2.1) |
| `core.subscription_tier` | `scan, team, business, enterprise` |
| `register.provider_kind` | 05's 14 values: `openai, anthropic, google_vertex, aws_bedrock, azure_foundry, mistral, groq, deepseek, together, litellm, openrouter, portkey, helicone, manual_csv` |
| `register.billing_class` | the 11: `input_uncached, input_cache_write_5m, input_cache_write_1h, input_cache_read, output_visible, output_reasoning, embedding_input, image_input, audio_second, tool_call_metered, container_hour` |
| `register.commitment_kind` | `prepaid_credit, spend_minimum, reserved_throughput, guaranteed_capacity, cloud_commit, priority_tier` |
| `register.rollover_treatment` | `forfeit, rollover, partial_rollover, unknown` |
| `register.data_quality` | `measured, derived, estimated, unmeasurable` |
| `register.verification_state` | `unverified, verified, derived` |
| `register.rate_basis` | `list, committed, promotional, derived` (`derived` only on `price_point`, 20 §5) |
| `register.forecast_quality` | `high, medium, low, insufficient_history` |
| `register.lease_verdict` / `lease_framework` | `lease, service, judgement_required` / `ifrs16, asc842` |
| `register.alert_type` | `strand_risk_opened, strand_risk_critical, strand_lock_imminent, commitment_expiring, run_rate_break, price_change_detected, ingest_stale, substitution_signal` |
| `register.alert_channel` | `email, in_app, slack, internal_page` |
| `index.reference_basis` | `venue_print, desk_brokered, venue_quote, panel_contributed, observed_bilateral, posted_rate, modelled` |
| `desk.deal_stage` | `identified, qualified, baseline_frozen, engaged, provider_submitted, provider_approved, realised, closed_lost` |
| `desk.deal_play` | `internal_realloc, azure_exchange, vertex_scope_change, openai_gc_repoint, renegotiation, consented_reassignment` |
| `desk.recovery_kind` | `reallocated, exchanged, scope_changed, repointed, renegotiated, reassigned` |
| `market.integration_depth` | `consented, partner, native` |
| `market.price_mode` | `desk, rfq, posted` |
| `market.market_form` | `assignment, standardised` |
| `market.instrument_kind` | `azure_ptu, openai_gc, vertex_gsu, bedrock_pt, anthropic_pt, neocloud_top` |
| `market.economic_structure` | `prepaid, take_or_pay` |
| `market.consent_status` | `standing, obtainable, unknown` |
| `market.attestation_strength` | `strong, weak` |
| `market.listing_state` | happy: `intake, attested, kyb_cleared, consent_precheck, listed, matched, consent_requested, consented, executed, settled, printed`; exits: `rejected, withdrawn, expired, refused, failed_execution, refunded` |
| `market.corridor_status` | `open, empty` |
| `market.screen_band` | `green, amber, red` |
| `market.comparator_kind` | `list_rate_equivalent, index` |
| `market.book` | `usd_cross_border, try_domestic` (05 §6 segregated books) |
| `market.rfq_state` / `quote_state` | `open, closed, cancelled` / `sealed, revealed, accepted, declined, expired` |
| `market.settlement_state` | `collected, held, paid_out, refunded` |
| `market.payment_event_kind` | `collect, hold, release, payout, refund` |
| `market.fee_engine` | `face_value, desk_success, notional_take` (third is the 2·2 hook, unimplemented) |
| `compliance.sanction_step` | `observation, warning, provisional, deranked, suspended, delisted, clawback` (08 §3.4; 2·1 uses `warning, suspended, delisted`) |
| `compliance.tm_rule` | `TM1 … TM10` |
| `compliance.screen_result` | `clear, near_miss, hit` |
| `ops.halt_scope` | `seller, settlement_run, index_publication, provider_listings, instrument_listings, all` |
| `ops.four_eyes_kind` | `payout_destination_change, guarantee_payment_over_25k, lift_suspension, index_override, halt_restore, methodology_change` |
| `ledger.account_type` | `buyer_receivable, seller_payable, fee_receivable, processor_clearing, fx, refund_payable` |
| `ops.recon_kind` | `connector_invoice, ledger_processor, ledger_provider_billing, index_recompute, desk_fee_recompute` |
| `index.oversight_decision_kind` | `methodology_change, expert_judgment, exclusion, override, cessation, revision` |

### 1.2 Tenancy, orgs, users (`auth`, `core`)

Better Auth (organization plugin) owns `auth.user, auth.session, auth.account, auth.verification, auth.organization, auth.member, auth.invitation`. Rule: **`core.tenant.id = auth.organization.id`** (1:1, FK, created by a DB trigger on organization insert). One org = one tenant = one RLS boundary.

| Table | Key columns / constraints |
|---|---|
| `core.tenant` | `id uuid PK REFERENCES auth.organization(id)`, `slug UNIQUE`, `display_name`, `org_type core.org_type NOT NULL`, `kyb_tier core.kyb_tier NOT NULL DEFAULT 'T0'`, `jurisdiction char(2) NOT NULL` (ISO 3166), `tax_residency char(2) NOT NULL`, `registered_address jsonb NOT NULL`, `registration_number`, `corporate_domain`, `domain_dns_proof_at`, `primary_timezone text NOT NULL DEFAULT 'UTC'`, `created_at`. CHECK: `org_type='customer' OR kyb_tier='T0'` (only customers climb tiers). Exactly one row with `org_type='te_staff'` and one with `benchmark_admin` (partial unique index on org_type for those two values). |
| `core.org_role` | `(tenant_id, role text) PK` — the per-org-type role catalogue seeded by migration (§2.1). |
| `core.waitlist_entry` | `email UNIQUE`, `company`, `requested_at`, `approved_by uuid REFERENCES auth.user`, `approved_at`, `rejected_at`, `created_org_id`. Approval creates organization + tenant at T0 and an invitation. |
| `core.subscription` | RLS-T. `tier`, `platform_fee numeric(20,6) NOT NULL`, `fee_currency`, `bps int NOT NULL DEFAULT 0`, `sum_cap_usd numeric(20,6)`, `annual_min_usd numeric(20,6)`, `connectors_cap int`, `refresh text`, `design_partner boolean`, `starts_on, ends_on`. Seeded defaults: scan → 0/30 days/1 report; team → 1,500/mo, cap 750,000/yr, 3 connectors, weekly; business → 3,500/mo, cap 5,000,000/yr, 12 bps above; enterprise → 8,500/mo floor, 8 bps, min 150,000/yr. CHECK `platform_fee >= tier_floor(tier)` (never discount below tier). Trigger: `COUNT(design_partner) <= 6` across all rows. |
| `core.trading_prohibition_record` | `user_id uuid REFERENCES auth.user`, `tenant_id` (te_staff or benchmark_admin), `signed_at NOT NULL`, `reaffirmed_at`, `document_id`. Middleware refuses staff/index sessions whose latest `signed_at`/`reaffirmed_at` is older than 365 days (GOV4). |
| `core.document` | RLS-T (tenant_id nullable for platform docs). `kind text`, `storage_key`, `sha256 char(64) NOT NULL`, `byte_size`, `mime`, `uploaded_by`, `uploaded_at`. **Every evidence reference in the system is a FK to this table; the hash is the evidence.** AO. |

### 1.3 Register (`register`)

| Table | Key columns / constraints |
|---|---|
| `provider_account` (PRD name; doc 16's `source` shape) | RLS-T. `provider provider_kind`, `external_account_id`, `display_name`, `adapter text NOT NULL`, `secret_ref text` (**pointer into the mock secret store; never a value; no key column exists anywhere**), `granted_scopes text[]`, `CONSTRAINT read_only_scopes CHECK (NOT (granted_scopes && ARRAY['write','admin','billing.write','iam.write','*']))`, `probe_result jsonb` (mock probe: scope set, `refused_reason`), `ingest_enabled`, `earliest_available date` (GCP not-backfilled warning), `last_success_at`, `last_error jsonb`, `credential_rotated_at` (180-day reminder), `revoked_at`, `UNIQUE(tenant_id, provider, external_account_id)`. |
| `connector_refusal` | RLS-T, AO. `provider`, `reason enum-text ('write_capable','request_path_key','over_scoped')`, `key_prefix_detected text` (prefix only, e.g. `sk-`, never the value), `at`. A pasted inference key is written here as a fraud signal and to `compliance.tm_alert` (TM-side) — value discarded. |
| `ingest_run` | RLS-T, AO. `provider_account_id`, `adapter`, `statement_version int`, `started_at, finished_at`, `status ('ok','blocked','failed')`, `rows_in, rows_new, cost_delta`, `validation_report jsonb` (checks 1–10 with hard/soft outcomes), `input_sha256`. |
| `commitment` | RLS-T. PRD + 16 union: `provider_account_id`, `kind`, `amount, currency`, `amount_usd_ref, fx_rate_id`, `starts_on, ends_on CHECK(ends_on > starts_on)`, `rollover`, `model_locked, locked_models` + `lock_consistent` CHECK, `min_draw_per_period`, `overage_rate_basis ('list','contracted','unknown')`, `true_up_right`, `early_cancel_terms`, `termination_fee, termination_fee_currency` (NULL ⇒ spread ceiling suppressed), `exchangeable`, `final_exchange_used`, `exchange_policy_cliff date` (2027-02-01 for Azure), `scope_changeable`, `portable`, `parent_commitment_id uuid REFERENCES commitment(id)` (umbrella; totals count leaves only), `dedicated_hardware boolean NOT NULL DEFAULT false` (lease screen input), `source_document_id → core.document`, `clause_refs jsonb NOT NULL DEFAULT '{}'` (field → {document_id, page, quote}), `data_quality verification_state DEFAULT 'unverified'`, `verified_by, verified_at`, `promotional boolean NOT NULL DEFAULT false` (R2; CHECK later in market), `version int NOT NULL DEFAULT 1`. Index `(tenant_id, ends_on)`. |
| `commitment_revision` | RLS-T, AO. Trigger snapshot of every `commitment` UPDATE: `commitment_id, version, before jsonb, after jsonb, changed_by, at`. Versioned terms with the unverified flag preserved. |
| `commitment_step_change` | RLS-T. `commitment_id`, `effective_on`, `factor numeric(8,4)` (e.g. 1.40), `source ('announced_price','customer_declared')`, `note`. strand-v0 input. |
| `usage_line` | RLS-T, AO (grant). Exactly 16 §7 plus `served_provider text`, `qty_reference numeric(20,4)`, `tokenizer_delta_pct numeric(8,4) GENERATED ALWAYS AS (...) STORED`, `speed_tier`, `residency_flag`. `UNIQUE (tenant_id, source_id, source_line_id, statement_version, class)`; normaliser reads MAX(statement_version) via view `usage_line_current`. |
| `price_point` | Global (tenant_id nullable). Exactly PRD 05 columns incl. `speed_tier, residency_flag`, `rate_basis register.rate_basis`, `source_uri`, and the **`EXCLUDE USING gist`** over all key columns + `coalesce(tenant_id, zero-uuid)` + `tstzrange(effective_from, effective_to) WITH &&`. Needs `btree_gist`. |
| `model_grade_map` | `model_slug PK`, `grade text CHECK (grade IN ('G1','G2','G3','G4'))`, `source_uri`, `effective_from`. The static grade map (16 §6.1; the 2·2 hook). |
| `stranding_forecast` | RLS-T, AO. Exactly PRD columns; `model_version DEFAULT 'strand-v0.1'`; `seed` nullable (v0 deterministic) with CHECK `(model_version LIKE 'strand-v0%') OR seed IS NOT NULL`; `quality` uses `forecast_quality`; `UNIQUE (commitment_id, as_of, model_version)`. Kept separate from `report_run` because `desk.deal.baseline_forecast_id` must FK to an immutable row. |
| `commitment_spread` | RLS-T, AO. Exactly PRD columns (`reference_basis_mix jsonb`, `provision_relevant_usd`, `onerous_indicated`, `onerous_reason`, `routing_signal CHECK IN ('desk','venue','none')`) + `dollar_headline_suppressed boolean GENERATED` from mix > 0.80 posted/modelled computed in TS and stored as `posted_modelled_share numeric(5,4)`; CHECK `(provision_relevant_usd IS NULL) = (termination_fee_usd IS NULL)`. |
| `lease_assessment` | RLS-T, AO. Exactly PRD; `reviewed_by, reviewed_at`; view `lease_assessment_reviewed` (reviewed_by NOT NULL) is the only source for the 59(b)(iv) export. |
| `report_run` | RLS-T, AO. 16 §7 columns + `kind ('stranding_scan','monthly','on_demand')`, `results jsonb`, `input_hash`, `recon_delta_pct`, `url_token_sha256`, `expires_at NOT NULL` (created + 14 days), `revoked_at`, `noindex boolean DEFAULT true`. Renderer refuses dollar headline when `recon_delta_pct IS NULL OR > 0.5`. |
| `report_access` | AO. `report_run_id, at, ip_hash, ua_hash, token_matched boolean`. |
| `alert` | RLS-T. `commitment_id` (nullable for `ingest_stale`), `provider_account_id`, `alert_type`, `bucket text NOT NULL`, `severity`, `payload jsonb`, `fired_at`, `suppressed_reason text` ('open_desk_engagement','forecast_low_quality','cooldown'), **`UNIQUE (tenant_id, commitment_id, alert_type, bucket)`** (dedupe key; `commitment_id` coalesced to zero-uuid in a unique index expression). |
| `alert_delivery` | AO. `alert_id`, `channel alert_channel`, `recipient`, `queued_at, delivered_at`, `status`, `outbox_message_id`. |
| `weekly_digest` | RLS-T, AO. `week_start`, `scheduled_for` (Monday 08:00 tenant-local computed in TS from `primary_timezone`), `body jsonb`, `sent_at`. |
| `fx_rate` | Global. `(base char(3), quote char(3), rate_date date) UNIQUE`, `rate numeric(20,10)`, `source`. Mock adapter seeds USD/TRY daily. |

### 1.4 Desk (`desk`)

| Table | Key columns / constraints |
|---|---|
| `deal` | RLS-T (customer tenant), write by `app_staff`. PRD columns + `play desk.deal_play`, `baseline_forecast_id → register.stranding_forecast`, `baseline_stranded, baseline_currency`, `baseline_document_id → core.document` (countersigned PDF; hash), `baseline_signed_at, baseline_signed_by`, `fee_rate numeric(5,4) CHECK BETWEEN 0.05 AND 0.25 DEFAULT 0.15`, `fee_floor, fee_cap`, `realised_stranded, measured_at, realised_model_version`, `projected_stranding_usd` (hand-off ≥ 150,000 flag), `intra_group boolean` (pilot 1 — never a print), `listing_id → market.listing` (set when play = consented_reassignment), **`CONSTRAINT baseline_before_engagement CHECK (stage < 'engaged' OR (baseline_signed_at IS NOT NULL AND baseline_forecast_id IS NOT NULL AND baseline_document_id IS NOT NULL))`** (enum order gives `<`). |
| `deal_stage_event` | AO. `deal_id, from_stage, to_stage, at, actor, note`; BEFORE UPDATE OF stage trigger writes it and enforces forward-only except → `closed_lost`. |
| `recovery_event` | AO. `deal_id, kind desk.recovery_kind, amount, currency, evidence_document_id NOT NULL`, `evidence_uri text NOT NULL CHECK (length(evidence_uri) > 0)`, `occurred_on`. |
| `playbook_step` | `deal_id`, `seq int`, `step` seeded from runbook (c): freeze baseline → internal reallocation (2–4 wks) → Azure exchange before M6 (refused when `ends_on − today < 90 days`, or `final_exchange_used`, or today ≥ `exchange_policy_cliff` with no final exchange left; `$50,000` rolling-12-month reservations-wide cap tracked in `azure_exchange_budget`) → OpenAI GC re-pointing → Vertex GSU scope → renegotiation → consented reassignment (opens `market.listing` in `intake`). `status`, `started_at, done_at`. |
| `azure_exchange_budget` | RLS-T. `billing_profile_ref`, `window_start`, `refunded_to_date numeric(20,6)`, cap constant 50,000 USD rolling 12 months enforced in TS before proposing the play. |
| `provider_contact` | Staff-only. PRD columns, `relationship_strength int CHECK BETWEEN 1 AND 5`. |
| `fee_invoice` | RLS-T, AO. `deal_id`, `recovered numeric(20,6)`, `fee numeric(20,6)`, `currency` (TRY if customer `tax_residency='TR'`, else USD; `usd_ref` alongside), `recompute_fee`, `recompute_delta_pct`, `blocked boolean GENERATED ALWAYS AS (recompute_delta_pct > 1.0) STORED`, `stripe_invoice_ref`, `issued_at` with CHECK `(issued_at IS NULL OR NOT blocked)`. |

### 1.5 Assignment market (`market`)

Two-tenant tables carry `tenant_id` = **seller org** (RLS owner) and `buyer_tenant_id`; the RLS policy admits either side (§1.14).

| Table | Key columns / constraints |
|---|---|
| `instrument_rule` | Global, staff-written. `provider provider_kind`, `instrument instrument_kind`, `region`, `data_class`, `price_mode NOT NULL DEFAULT 'desk'`, `market_form NOT NULL DEFAULT 'assignment'`, `integration_depth NOT NULL DEFAULT 'consented'`, `consent_status NOT NULL DEFAULT 'unknown'`, `refused_in_writing boolean`, `refusal_document_id`, `min_lot numeric(20,6)`, `unit text NOT NULL` (PTU-month, GSU-month, TPM-window, GPU-hour, USD), `divisible boolean DEFAULT false`, `buyer_guarantee boolean DEFAULT false`, `consent_cycle_days_p50 int`, `refused_classes text[] DEFAULT '{promotional,startup,trial,grant}'`, `effective_from, effective_to`, `EXCLUDE USING gist (provider WITH =, instrument WITH =, region WITH =, data_class WITH =, tstzrange(effective_from,effective_to) WITH &&)`. CHECK `market_form = 'assignment'` for now is NOT added — the enum is the hook; instead `CHECK (market_form <> 'standardised' OR price_mode = 'posted')`. |
| `consent_authority` | Global, staff-written (19 §5 register). `provider`, `instrument`, `person_name`, `role`, `email`, `channel_established_independently boolean NOT NULL`, `channel_evidence_document_id`, `verified_at`, `provider_user_id → auth.user` (the mock provider-role account that "signs"), `active`. |
| `listing` | RLS-T (seller). `commitment_id → register.commitment`, `instrument_rule_id`, `state listing_state NOT NULL DEFAULT 'intake'`, `units numeric(20,6) CHECK > 0`, `unit`, `min_lot`, `divisible boolean DEFAULT false` (CHECK `NOT divisible OR price_mode <> 'desk'`), `constraints jsonb NOT NULL` (model_lock[], region, data_class, workload_restriction), `economic_structure`, `committed_rate numeric(20,10) NOT NULL`, `committed_rate_currency`, `provider_billing_to_buyer numeric(20,10) GENERATED ALWAYS AS (CASE economic_structure WHEN 'prepaid' THEN 0 ELSE committed_rate END) STORED`, `exit_cost numeric(20,6)`, `exit_cost_currency`, `use_value numeric(20,6) DEFAULT 0`, `remaining_term_days`, `expires_on date`, `transfer_by date`, `ask numeric(20,10)` **signed**, `ask_currency`, CHECK `(ask IS NULL OR price_mode_at_listing = 'posted')`, `price_mode_at_listing`, `consent_status`, `attestation_strength`, `attestation_document_id`, `attestation_polled_at`, `seller_kyb_tier CHECK >= 'T2'` (enum order), `settlement_currency char(3) NOT NULL`, `usd_ref_fx_rate_id`, `jurisdiction_pair char(5)` e.g. `TR-TR`, `book market.book NOT NULL`, **`CHECK ((jurisdiction_pair = 'TR-TR') = (settlement_currency = 'TRY'))`** and `CHECK ((book='try_domestic') = (jurisdiction_pair='TR-TR'))`, `delivery_basis text NOT NULL DEFAULT 'immediate' CHECK (delivery_basis = 'immediate')` (invariant 4, structural), corridor fields: `corridor_ceiling, corridor_floor numeric(20,10)`, `corridor_status`, `corridor_gap`, `corridor_reference_price_point_id → register.price_point`, `corridor_reference_basis`, `corridor_engine_version DEFAULT 'spread-v0.1'`, `corridor_computed_at`; screen fields: `screen_band`, `screen_basis jsonb`, `screen_comparator_kind`, `screen_comparator_ref uuid`, `screen_ratio numeric(8,4)`, `screened_at`; state timestamps `intake_at, attested_at, kyb_cleared_at, consent_precheck_at, listed_at, matched_at, consent_requested_at, consented_at, executed_at, settled_at, printed_at, exited_at, exit_reason`; **`CHECK (consented_at IS NULL OR executed_at IS NULL OR consented_at < executed_at)`** and **`CHECK (executed_at IS NULL OR settled_at IS NULL OR executed_at < settled_at)`**; `evidence_pack_id`; `desk_principal boolean NOT NULL DEFAULT false CHECK (desk_principal = false)`. Trigger `listing_party_is_customer`: seller org and buyer org must have `org_type = 'customer'` (staff cannot trade). Trigger `listing_commitment_listable`: refuses when `commitment.promotional` or `commitment.data_quality <> 'verified'` or `instrument_rule.refused_in_writing`. |
| `listing_transition` | Seed table: `(from_state, to_state, exit_kind, guard_name)` — the 20 §3 matrix (§1.12). |
| `listing_state_event` | AO. `listing_id, from_state, to_state, at, actor, guard_results jsonb, note`. |
| `attestation_poll` | AO. `listing_id, polled_at, strength, remaining_units, result ('ok','fail'), raw jsonb`. Required fresh (≤ 24h) at entry to `listed`, `matched`, `consent_requested`. |
| `slice` | RLS-T (seller) + `buyer_tenant_id`. `listing_id`, `units`, `reserved_at` (= match), `released_at` (on withdrawn/expired/refused/failed), `executed_at`, `provider_ref`. Trigger: `SUM(units reserved, unreleased) ≤ listing.units` and listing `units ≤ attestation_poll.remaining_units` (listing cap 08 §2.3). |
| `match` | RLS-T (seller) + `buyer_tenant_id`. `listing_id UNIQUE` (Mode 1: one buyer), `slice_id`, `price_per_unit numeric(20,10) NOT NULL` signed, `price_currency`, `price_mode`, `quote_id`, `ubo_overlap_checked_at`, `ubo_overlap boolean NOT NULL`, `is_print boolean GENERATED ALWAYS AS (NOT ubo_overlap) STORED`, `effective_all_in_per_unit`, `net_recovery_per_unit`, `corridor_snapshot jsonb NOT NULL`, `buyer_documented_costs numeric(20,6)` (for withdrawn-after-match), `matched_at`. CHECK price within `[corridor_floor, corridor_ceiling]`. |
| `rfq` | RLS-T (buyer as tenant_id here; note in policy). `instrument_rule_id`, `units, unit, region, data_class`, `transfer_by`, `deadline_at NOT NULL`, `state`, `opened_at`. No delivery-date column; `future_delivery_request_log` (AO: `tenant_id, requested_on, note`) records refused requests (20 §10 tripwire). |
| `quote` | RLS-T (seller) + `rfq_id`. `listing_id`, `price_per_unit` signed, `currency`, `submitted_at`, `valid_until timestamptz NOT NULL` (= submitted + 48h), `revealed_at` (= rfq.deadline_at), `state`, CHECK `submitted_at < rfq.deadline_at` via trigger. Buyer sees quotes only through view `quote_revealed` (`ops.now() >= rfq.deadline_at`). Unfilled expired quotes copied to `index.market_reference` at basis `venue_quote` by the index job. |
| `consent_request` | AO-ish (state updates allowed). `listing_id`, `authority_id → consent_authority`, `sent_at`, `channel`, `letter_document_id`, `slice_schedule_document_id`, `state ('sent','consented','refused','expired')`, `responded_at`. `days_to_consent` = `consented_at − sent_at`. |
| `consent_instrument` | AO. `listing_id`, `consent_request_id`, `signed_by_authority_id NOT NULL`, `received_at`, `document_id NOT NULL` (sha256 = the `consent_instrument_ref`), `per_transaction boolean NOT NULL DEFAULT true`, `carve_out_ref` (Phase B/C). Trigger: `signed_by_authority_id` must be `active` and on the register at `received_at`; else insert refused ("verbal comfort"). |
| `execution_confirmation` | AO. `listing_id UNIQUE`, `confirmed_at`, `confirmed_by_authority_id`, `op_provisioned boolean NOT NULL`, `op_billing_reattributed boolean NOT NULL`, `op_obligation_netted boolean NOT NULL`, **`CHECK (op_provisioned AND op_billing_reattributed AND op_obligation_netted)`**, `buyer_provider_tenant_ref text NOT NULL`, `document_id NOT NULL`. |
| `settlement` | RLS-T + buyer. `listing_id UNIQUE`, `transfer_amount numeric(20,6)` signed, `currency` (= listing.settlement_currency; CHECK), `usd_ref, fx_rate_id`, `payer_tenant_id, payee_tenant_id` (derived from sign), `funds_collected_at timestamptz NOT NULL`, `payout_at`, `refunded_at`, `first_settlement_hold_until` (from `trusted_payout_account`), `state`, `processor_ref`, **`CHECK (payout_at IS NULL OR payout_at <= funds_collected_at + interval '28 days')`**, `CHECK (payout_at IS NULL OR payout_at >= first_settlement_hold_until)`, `payout_amount numeric(20,6)` with **`CHECK (payout_amount = abs(transfer_amount))`** (never netted). Trigger: refuses payout when `ops.halt` open for this seller/settlement_run or `ops.reconciliation_run` has unresolved breaks for either counterparty. |
| `payment_event` | AO. `settlement_id`, `kind`, `amount, currency`, `at`, `adapter_ref`, `idempotency_key text UNIQUE`, `raw jsonb`. |
| `fee_schedule` | Global. `price_mode`, `market_form`, `seller_rate numeric(5,4)`, `buyer_rate numeric(5,4)`, `buyer_requires_guarantee boolean`, `provider_share_cap numeric(5,4)`, `engine fee_engine`, `effective_from/to` + EXCLUDE. Seed: desk/assignment 0.10/0/—; rfq 0.08/0; posted 0.08/0.02 (guarantee required); provider_share_cap 0.50 (native only); standardised rows have `engine='notional_take'`. |
| `fee_assessment` | RLS-T (seller). `listing_id`, `schedule_id`, `base_face_value numeric(20,6)` (= units × committed_rate), `base_currency`, `seller_fee, buyer_fee, provider_share numeric(20,6)`, `provider_tenant_id`, `invoice_currency char(3)` (TRY when the invoiced party is TR-resident), `usd_ref`, `waived boolean`, `waiver_id`, `assessed_at (match)`, `finalised_at (executed)`, `status`. CHECKs: `buyer_fee = 0 OR schedule.buyer_requires_guarantee AND instrument_rule.buyer_guarantee`; `provider_share <= 0.5 * seller_fee`; `provider_share = 0 OR instrument_rule.integration_depth = 'native'`; fee never due unless state ∈ {executed, settled, printed} (trigger on invoice). |
| `fee_waiver` | AO. `fee_assessment_id`, `reason ('launch_first_three')`, `would_have_been numeric(20,6)`, `currency`, `approved_by`, `at`. Trigger: at most 3 waivers ever with reason `launch_first_three`. |
| `fee_invoice` | AO. `fee_assessment_id`, `party_tenant_id`, `amount, currency`, `stripe_invoice_ref`, `issued_at`. Separate from `settlement` by construction. |
| `evidence_pack` | RLS-T (seller) + buyer, read by `app_index`. `listing_id UNIQUE`, `seller_schedule_document_id, buyer_schedule_document_id, consent_instrument_id, execution_confirmation_id, settlement_id, settled_price_document_id`, `units, unit, instrument, constraints jsonb, remaining_term_bucket`, `corridor_at_match jsonb`, `reference_basis jsonb`, `hours_to_close numeric(10,2)`, `ubo_overlap_result boolean`, `broker_not_principal_attested_by uuid`, `broker_not_principal_attested_at`, `pack_sha256 char(64)` (hash of the sorted item hashes), `complete boolean GENERATED` (all NOT NULL) , `completed_at`. |
| `mode_evaluation` | AO. `instrument_rule_id`, `as_of`, `attested_listings int`, `active_buyers int`, `active_sellers int`, `rfqs_per_week int`, `quote_dispersion_pct`, `recommended_mode`, `applied boolean`. Triggers: rfq ≥10 & ≥5; posted ≥20 / ≥50/wk / <5%; reversal after a quarter below. |

### 1.6 Index (`index`, DB role `app_index`)

| Table | Key columns / constraints |
|---|---|
| `market_reference` | Exactly 16 §7 + 05 §2.6 columns (`grade, region, data_class, tenor_start, tenor_end, basis, unit, rate, rate_p10, rate_p90, currency, n_inputs, input_hhi, methodology_version, effective_from/to, observed_at, consent_instrument_ref, countersignature_ref, desk_principal`) plus `instrument market.instrument_kind`, `listing_id → market.listing`, `evidence_pack_id`, `seller_tenant_id, buyer_tenant_id` (index-only visibility), `pair_key char(64)` (sha256 of sorted org ids), `contributor_tenant_id`, `is_print boolean`, `held_for_review boolean` (outlier ±30%), `rank int GENERATED` (1a venue_print, 1b desk_brokered, 2 panel_contributed/observed_bilateral, 4 venue_quote, 5 posted_rate/modelled). **CHECKs:** `rate >= 0` is **removed** for `basis IN ('desk_brokered','venue_print')` — rates on prints may be negative (20 §5); kept for posted/modelled. `CHECK (basis <> 'desk_brokered' OR (consent_instrument_ref IS NOT NULL AND countersignature_ref IS NOT NULL AND desk_principal IS FALSE AND evidence_pack_id IS NOT NULL AND is_print))`. EXCLUDE over (grade, region, data_class, basis, daterange, tstzrange) only for basis IN (posted_rate, modelled, panel_contributed) — prints legitimately overlap. |
| `series` | `code text UNIQUE` (`TE.<instrument>.<region>.<data_class>.<tenor>`), `instrument, region, data_class, tenor_bucket`, `methodology_id`, `suspended_at`, `suspended_reason`, `delisted_at`, `cessation_fallback text`. |
| `series_point` | AO except the single permitted revision. `series_id, as_of date`, `revision_no int NOT NULL DEFAULT 0 CHECK (revision_no <= 1)`, `value numeric(20,10)` (effective all-in $/unit), `value_p10, value_p90`, `currency`, `n_tx int`, `n_pairs int`, `max_pair_share numeric(5,4)`, `max_contributor_share numeric(5,4)`, `basis_composition jsonb`, `flagged boolean NOT NULL`, `flag_reason text`, `attribution jsonb NOT NULL` (`{pricing, mix, composition}`), `methodology_version text NOT NULL`, `published_at`, `revised_at`, `revision_reason`, `locked_at` (set when any consumer settles against it — none in scope; column exists), `UNIQUE (series_id, as_of, revision_no)`. **CHECK** `flagged OR (n_tx >= 5 AND n_pairs >= 3 AND max_pair_share <= 0.40 AND max_contributor_share <= 0.30)`; `CHECK (revised_at IS NULL OR (revised_at <= published_at + interval '48 hours' AND locked_at IS NULL))`. Trigger `three_flagged_days_suspend`: after insert, if the three latest `as_of` are flagged → set `series.suspended_at`. Public view `index.published_series_point` = `published_at IS NOT NULL`, exposes value, n_tx, n_pairs, basis_composition, methodology_version, attribution — never party fields. |
| `series_point_input` | AO. `series_point_id, market_reference_id, weight numeric(5,4), included boolean, exclusion_reason, decided_by`. The 5-year P18 trail of every input/exclusion. |
| `methodology` | AO. `version text UNIQUE`, `params jsonb` (dTok weights, R_out, ρ=4.0, thresholds 5/3/0.40/0.30, outlier band 0.30, revision window 48h), `document_id`, `signed_sha256`, `approved_decision_id`, `effective_from`, `consultation_days int` (60 for material changes). |
| `oversight_member` | `user_id`, `independent boolean`, `no_venue_volume_interest boolean`, `provider_tenant_id` (rung-4 seat; trigger: providers < 50% of members), `appointed_at, ended_at`. Trigger on `methodology` insert: ≥1 active member with `no_venue_volume_interest`. |
| `oversight_decision` | AO. `kind`, `subject_ref`, `decided_at`, `outcome ('accepted','rejected')`, `minutes_document_id NOT NULL`, `rejected_by uuid[]`, `four_eyes_id` (for `override`). Methodology rows require an `accepted` decision. |
| `contributor` | `tenant_id` (T3), `accountable_submitter_user_id`, `code_of_conduct_document_id`, `signed_at`, `quarterly_attested_at`, `position_disclosure jsonb`. |
| `coi_register` | AO. `user_id`, `nature`, `declared_at`, `mitigation`, `reviewed_by`. |
| `barrier_test_log` | AO. `tested_at`, `tester_user_id`, `findings jsonb`, `document_id`. (GOV3 annual test.) |
| `revision` | AO. `series_point_id`, `old_value, new_value`, `reason`, `published_at`. Feeds `/v1/index/restatements`. |
| `licence` | `tenant_id`, `kind ('terminal','feed','redistribution','settlement')`, price seeds 1,400/mo/seat · 45,000/yr · 180,000/yr · 420,000/yr + 0.035/contract; free tier = current-day headline. |

### 1.7 Compliance (`compliance`)

| Table | Key columns / constraints |
|---|---|
| `kyb_check` | RLS-T. `tier_requested, tier_granted`, `vendor_ref` (mock), `status`, `collected jsonb` (fields per tier from 08 §2.1), `bank_account_in_own_name boolean`, `bank_jurisdiction char(2)`, `incorporation_date`, `video_liveness_at`, `adverse_media_result`, `checked_at`, `expires_at` (annual), `event_trigger text`. Trigger on `tier_granted`: writes `core.tenant.kyb_tier`. CHECK `tier_granted >= 'T2' → bank_account_in_own_name AND bank_jurisdiction = tenant.jurisdiction`. New seller cap: `seller_since` + 90-day cap tracked in `concentration_snapshot`. |
| `kyb_ubo` | RLS-T. `kyb_check_id`, `name_hash`, `share_pct numeric(5,2) CHECK >= 25`, `pep boolean`, `sanctions_screen_id`. UBO overlap check at match = intersection of `name_hash` sets between seller and buyer (+ payout bank, domain). |
| `sanctions_screen` | AO. `subject_type ('org','ubo','director','bank','region')`, `subject_ref`, `lists text[]` (OFAC SDN/SSI/NS-MBS, EU, UK OFSI, UN, TR 6415/7262, BIS EL/DPL/UVL/MEU), `result screen_result`, `score`, `disposition`, `disposed_by`, `screened_at`, `delta_run boolean`. Nightly job: any `hit` → `ops.halt(scope=settlement_run)` for the tenant. |
| `provenance_declaration` | RLS-T, AO. `listing_id UNIQUE`, `signed_by`, `acquisition_date`, `channel`, `counterparty`, `promotional_any boolean`, `granted_any boolean`, `third_party_acquired boolean`, `from_credit_broker boolean`, `no_dispute boolean`, `agreement_permits_delivery boolean`, `not_encumbered boolean`, `document_id`, `retain_until date` (= signed + 8 years). Trigger: `from_credit_broker` → listing `rejected`; any of the first three true → `manual_review` flag. |
| `tm_alert` | AO + disposition. `rule tm_rule`, `subject_tenant_id`, `evidence jsonb`, `opened_at`, `owner_user_id`, `triage_due_at` (+2 business days), `disposition`, `false_positive boolean`, `case_ref`. 2·1 subset implemented: TM1, TM3, TM4, TM5, TM6, TM7, TM8, TM9; TM2 and TM10 exist as enum values gated on `market_form='standardised'`/guarantee. |
| `sanction_event` | AO. `tenant_id`, `step sanction_step`, `trigger`, `evidence jsonb`, `authority_user_id`, `public boolean`, `at`, `lifted_at`, `lift_four_eyes_id → ops.four_eyes_action` (**CHECK lifted_at IS NULL OR lift_four_eyes_id IS NOT NULL**). Red-band counter: 3 in 30d → `provenance_reaudit` task; 5 → `suspended`. |
| `concentration_snapshot` | AO. `as_of`, `scope ('buyer_instrument_quarter','amber_seller_90d','contributor','pair','new_seller_90d')`, `subject_ref`, `share numeric(5,4)`, `cap numeric(5,4)`, `breached boolean`. Caps: buyer 0.20 of quarterly transferred units per instrument; amber seller 0.20 of trailing-90-day attested notional; contributor 0.30; pair 0.40. |
| `trusted_payout_account` | RLS-T. `processor_external_account_ref`, `added_at`, `verified_at`, `first_settlement_hold_until timestamptz GENERATED ALWAYS AS (added_at + interval '24 hours') STORED`, `active`, `change_four_eyes_id NOT NULL` (payout-destination change = four-eyes). Trigger: re-KYB event on change. |
| `distress_attestation` | AO. `listing_id`, `expiry_within_days`, `attestation_poll_id`, `signed_by`, `at` — required for amber band. |
| `screen_review` | AO. `listing_id`, `band`, `opened_at`, `due_at` (= opened + 4 business hours), `reviewed_by`, `outcome`. |

### 1.8 Ledger (`ledger`)

| Table | Key columns / constraints |
|---|---|
| `account` | `(tenant_id, counterparty_tenant_id, currency, account_type) UNIQUE`. |
| `journal_entry` | AO. `idempotency_key text UNIQUE NOT NULL`, `external_ref`, `posted_at`, `description`, `reverses_entry_id → journal_entry`, `currency char(3) NOT NULL` (single currency per entry). |
| `journal_line` | AO. `entry_id`, `account_id`, `debit numeric(20,6) NOT NULL DEFAULT 0`, `credit numeric(20,6) NOT NULL DEFAULT 0`, `currency`, `CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))`, `CHECK (currency = entry.currency)` via trigger. **`CREATE CONSTRAINT TRIGGER journal_balanced AFTER INSERT ON journal_line DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ledger.assert_balanced()`** asserting `SUM(debit) = SUM(credit)` per `entry_id` at commit. |
| `ops.reconciliation_run` | AO. `kind recon_kind`, `ran_at`, `scope_ref`, `break_count int`, `breaks jsonb`, `max_break_abs numeric(20,6)`, `status ('clean','breaks_open','resolved')`, `blocks_counterparty_tenant_id`, `sev int`. Any break > 0.01 ⇒ `sev = 2`, blocks the next settlement run for that counterparty (settlement trigger checks). |

### 1.9 Ops (`ops`)

| Table | Key columns / constraints |
|---|---|
| `audit_event` | AO. `id bigint IDENTITY`, `tenant_id uuid` (NULL ⇒ platform chain), `actor_user_id`, `actor_role`, `action text`, `resource_type text`, `resource_id text`, `ip inet`, `at`, `detail jsonb`, `prev_hash char(64) NOT NULL`, `hash char(64) NOT NULL`. |
| `audit_chain_head` | `chain_key uuid PK` (tenant_id or zero-uuid), `last_hash`, `last_id`. Trigger on `audit_event` BEFORE INSERT: `SELECT … FOR UPDATE` head, assert `NEW.prev_hash = head.last_hash` (genesis `'0'×64`), then update head. Hash computed in TS (§3.14); DB guarantees linkage. RLS: tenant reads own chain (customer-visible audit view). |
| `clock_override` | Single row, dev-only (`CHECK (current_setting('app.env') = 'dev')` evaluated in trigger). `now_at timestamptz`, `set_by`, `set_at`. Function `ops.now()` = `coalesce((SELECT now_at FROM clock_override), now())`. |
| `halt` | AO + restore. `scope halt_scope`, `scope_ref`, `halted_by uuid NOT NULL`, `trigger text`, `evidence jsonb`, `halted_at`, `restored_at`, `restore_four_eyes_id`, `disclosed_to_members_at`. Trigger: restore requires four-eyes row whose two approvers ≠ `halted_by`'s revenue conflict (role tag check in TS; DB CHECK `approver_1 <> approver_2`). |
| `four_eyes_action` | AO. `kind four_eyes_kind`, `subject_ref`, `requested_by uuid NOT NULL`, `approved_by uuid`, **`CHECK (approved_by IS NULL OR approved_by <> requested_by)`**, `requested_at`, `approved_at`, `executed_at`, `amount, currency` (for `guarantee_payment_over_25k`: CHECK amount > 25000 when kind matches). |
| `outbox_message` | AO. `channel ('email','slack')`, `to`, `subject`, `body`, `queued_at`, `sent_at` (mock: rendered in-app). |
| `idempotency_key` | `key text PK`, `tenant_id`, `response_sha256`, `created_at` (24h replay). |
| `job_run` | `kind`, `started_at, finished_at, status, detail jsonb` — nightly refresh, alert eval, delta screen, index recompute, three-way recon. |

### 1.10 Materialised views (nightly + on demand)

`register.mv_committed_position` (① Σ leaves by 30/60/90/180/365 bucket × kind × model_locked; umbrella separate), `register.mv_consumption_path` (② p50 cumulative vs required run-rate line), `register.mv_stranding` (③ latest forecast per commitment), `register.mv_effective_price` (④ per provider/model family/team/blended, `Σ cost_usd_ref ÷ (Σ dtok_consumed/1e6)`, with cache efficiency, reasoning ratio, committed vs on-demand share), `market.mv_friday_five` (listings attested · matched · consented · executed · printed), `market.mv_weekly_dashboard` (slices executed · executed face value · median `days_to_consent` per provider · prints per series per window), `desk.mv_pipeline`. Every mv row carries `data_quality` and `completeness_pct` columns.

### 1.11 Grants (append-only by grant)

```sql
REVOKE UPDATE, DELETE ON register.usage_line, register.report_run, ops.audit_event,
  register.stranding_forecast, register.commitment_spread, register.lease_assessment,
  register.commitment_revision, register.ingest_run, desk.deal_stage_event, desk.recovery_event,
  market.listing_state_event, market.attestation_poll, market.consent_instrument,
  market.execution_confirmation, market.payment_event, market.fee_waiver, market.fee_invoice,
  compliance.sanctions_screen, compliance.sanction_event, compliance.provenance_declaration,
  ledger.journal_entry, ledger.journal_line, ops.reconciliation_run, ops.four_eyes_action,
  index.series_point_input, index.methodology, index.oversight_decision, index.revision, core.document
FROM app_tenant, app_staff, app_index, app_regulator;
```
No role has `BYPASSRLS`. `app_migrator` runs migrations only and is never a runtime connection.

### 1.12 The listing state machine — matrix and trigger

`market.listing_transition` seed (from 20 §3 chain + table of exits):

| from | to | exit_kind | guard |
|---|---|---|---|
| intake→attested→kyb_cleared→consent_precheck→listed→matched→consent_requested→consented→executed→settled→printed | — | happy | `g_attested, g_kyb, g_precheck, g_listed, g_matched, g_consent_requested, g_consented, g_executed, g_settled, g_printed` |
| intake, attested, kyb_cleared, consent_precheck | rejected | exit | `g_rejected` (reason ∈ attestation_failed, kyb_failed, class_refused_in_writing, authority_unknown, stolen_inventory_red, corridor_empty, credit_broker) |
| listed | withdrawn | exit | free |
| matched | withdrawn | exit | `match.buyer_documented_costs` paid (payment_event kind `collect` to buyer) |
| listed, matched, consent_requested, consented | expired | exit | `ops.now()::date > transfer_by`; refund in full if collected; no fee |
| consent_requested | refused | exit | provider written refusal `document_id`; no fee |
| consented | failed_execution | exit | no `execution_confirmation` by `consented_at + 10 business days`; logs against `consent_authority` record |
| failed_execution | refunded | exit | `payment_event.refund` for full amount |

Trigger (load-bearing sketch):

```sql
CREATE FUNCTION market.guard_listing_transition() RETURNS trigger AS $$
DECLARE t market.listing_transition;
BEGIN
  IF OLD.state = NEW.state THEN RETURN NEW; END IF;
  IF OLD.state IN ('executed','settled','printed') THEN
    RAISE EXCEPTION 'no exit after executed (20 §3)'; END IF;
  SELECT * INTO t FROM market.listing_transition
   WHERE from_state = OLD.state AND to_state = NEW.state;
  IF NOT FOUND THEN RAISE EXCEPTION 'transition % -> % not in matrix', OLD.state, NEW.state; END IF;
  PERFORM market.run_guard(t.guard, NEW);   -- raises with reason code on failure
  NEW := market.stamp_state_time(NEW);      -- sets <state>_at := ops.now()
  INSERT INTO market.listing_state_event(listing_id, from_state, to_state, at, actor, guard_results)
    VALUES (NEW.id, OLD.state, NEW.state, ops.now(), current_setting('app.user_id', true), market.last_guard_results());
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER listing_transition BEFORE UPDATE OF state ON market.listing
  FOR EACH ROW EXECUTE FUNCTION market.guard_listing_transition();
```

Guard contents (DB-side, because the data is in the DB): `g_attested` — fresh `attestation_poll` (≤24h, result ok), `commitment.source_document_id` with sha256, `commitment.data_quality='verified'`; `g_kyb` — seller `kyb_tier >= 'T2'`, active `trusted_payout_account`; `g_precheck` — `consent_authority` active row for (provider, instrument), `instrument_rule.refused_in_writing = false`, `transfer_by` computed ≤ `expires_on − consent_cycle_days_p50`, `expires_on − today >= 120` (only work ≥120-day commitments until cycle known — waived when `consent_cycle_days_p50` is measured), `provenance_declaration` present and not routed to rejection; `g_listed` — `corridor_status='open'`, `screen_band='green'` OR (`amber` AND `screen_review.outcome='approved'` AND `distress_attestation` present), fresh attestation poll, seller not `suspended`; `g_matched` — buyer `kyb_tier >= 'T1'`, buyer provider tenant ref verified, `match` row, `ubo_overlap_checked_at` set, fresh poll, `slice` reserved, buyer concentration < 0.20; `g_consent_requested` — `consent_request` sent, fresh poll; `g_consented` — `consent_instrument` row + `settlement.funds_collected_at` set (money collected on entry); `g_executed` — `execution_confirmation` row (three ops) and `executed_at ≤ consented_at + 10 business days` else advisory; `g_settled` — `settlement.payout_at` set (28-day CHECK already structural), `fee_assessment.finalised_at`; `g_printed` — `evidence_pack.complete`, `index.market_reference` row exists with `listing_id`, actor role ∈ index_admin, `printed_at ≤ settled_at + 2 business days` advisory.

### 1.13 Clock

`ops.now()` is the only time source in triggers/defaults. TS: `Clock` service (§3.15). `new Date()`, `Date.now()`, `toLocaleString` banned by ESLint in `app/` and `components/`; only `src/lib/clock.ts` may call them.

### 1.14 RLS policy template (every RLS-T table; FORCE)

```sql
ALTER TABLE register.commitment ENABLE ROW LEVEL SECURITY;
ALTER TABLE register.commitment FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_rw ON register.commitment TO app_tenant
  USING (tenant_id = core.current_tenant()) WITH CHECK (tenant_id = core.current_tenant());
CREATE POLICY staff_r  ON register.commitment FOR SELECT TO app_staff USING (true);
CREATE POLICY reg_r    ON register.commitment FOR SELECT TO app_regulator USING (true);
-- market two-sided tables:
CREATE POLICY party_rw ON market.listing TO app_tenant
  USING (tenant_id = core.current_tenant() OR buyer_tenant_id = core.current_tenant());
-- app_index has NO policy (default deny) on register/desk/market except evidence_pack + quote (venue_quote copy) + listing columns via a security-barrier view market.v_listing_for_index (no party names, no committed rates beyond what the pack holds).
```
`core.current_tenant()` = `nullif(current_setting('app.tenant_id', true), '')::uuid`. Set per transaction by `lib/db/withSession.ts`: `SET LOCAL ROLE <role-by-org_type>; SET LOCAL app.tenant_id = …; SET LOCAL app.user_id = …; SET LOCAL app.role = …; SET LOCAL app.env = …`. Column-level: `listing.committed_rate`, `provider_billing_to_buyer`, `exit_cost` are revoked from `app_tenant` and exposed through `market.v_listing_buyer` only where `buyer_nda_accepted_at IS NOT NULL` (qualified buyers under NDA, 20 §2). Cross-tenant test: a valid customer session attempting `SELECT` on another tenant's `commitment` returns 0 rows — asserted in CI.

---

## 2. Authorization model

### 2.1 Org types → roles (Better Auth organization plugin with `createAccessControl`; `member.role` holds the role slug)

| org_type | Roles | Read | Write |
|---|---|---|---|
| `customer` | `owner`, `admin`, `finops`, `finance` (CFO view, receives `strand_risk_critical` CC), `engineer` (cache/reasoning, invocation-logging card), `viewer`, `signing_officer` (T2 video-liveness subject; signs provenance declarations, finality acknowledgement, baseline countersign), `buyer_officer` (accepts quotes, funds), `auditor_ro` (customer's own auditor) | own tenant: register.*, own listings/matches/settlements/fees, own audit chain, published index headline | `owner/admin`: provider_account connect/revoke, commitments, subscription; `finops`: commitments, reports, alerts prefs; `signing_officer`: listing intake, declarations; `buyer_officer`: rfq, quote accept, payment method; `finance`: lease review (`reviewed_by`) only if also flagged accountant |
| `provider` | `account_owner` (consent authority), `provider_engineer` (execution confirmation), `provider_viewer` | consent requests addressed to them, their own instrument rules (read), anonymised stranding curve (rung 1, ≥5 tenants) | `account_owner`: sign `consent_instrument`/refusal; `provider_engineer`: `execution_confirmation`. Mocked flows: these are real users in the seed. |
| `te_staff` | `desk` (CF), `desk_lead`, `compliance` (Risk & Compliance lead), `head_compliance`, `ops_admin` (Ç), `officer_ceo`, `officer_cto`, `officer_fin` | all customer tenants (staff_r), desk.*, market.*, compliance.*, ledger.*, published index only | `desk`: deals, listings' desk transitions, matches, consent requests, waitlist approval; `compliance`: kyb, screens, sanction events, halts (seller / settlement_run), screen reviews, waitlist approval; `head_compliance`: halt index_publication; `officer_*`: halts per CB table; `ops_admin`: instrument_rule, fee_schedule, clock override (dev), impersonation (audited). No staff role can be a listing party (trigger). |
| `benchmark_admin` | `index_admin`, `oversight_member`, `oversight_independent`, `index_analyst` | index.*, evidence packs, `v_listing_for_index`, expired quotes; **no** desk.deal, no customer register data | `index_admin`: print entry, series_point publication, revision (once/48h), holds; `oversight_*`: decisions, methodology approval/rejection, CoI register; `index_admin` cannot approve methodology alone |
| `regulator_readonly` | `reader` | SELECT everything across all schemas (built before anyone asks) | nothing |

Signup: open signup → `core.waitlist_entry` (no organization yet); `desk` or `compliance` approves → organization + tenant T0 (`customer`) + invitation email (mock outbox). Invitation links create members directly. Provider, staff, benchmark, regulator orgs are seed/invite only.

### 2.2 Session → DB role mapping (`lib/db/withSession.ts`)

| org_type | SET LOCAL ROLE |
|---|---|
| customer, provider | `app_tenant` |
| te_staff | `app_staff` |
| benchmark_admin | `app_index` |
| regulator_readonly | `app_regulator` |

Active organization from Better Auth session = `app.tenant_id`. A user who is a member of two orgs switches active organization; there is never a query without `app.tenant_id` set (middleware throws).

### 2.3 Server-action authorization (`lib/authz.ts`)

`assert(session, permission)` with a static permission matrix `PERMS: Record<Role, Permission[]>` and Better Auth's `ac.newRole`. Permissions are verbs on resources (`listing.transition.matched`, `settlement.payout`, `index.point.publish`, `halt.restore`). Four-eyes verbs require a `four_eyes_action` id whose `approved_by` ≠ `requested_by`, both holding the permission; DB CHECK backs it.

### 2.4 Information barrier (GOV3) — enforced in three layers

1. **Schema + DB role**: `index.*` is granted to `app_index` and `app_regulator` only; `app_staff`/`app_tenant` see `index.published_series_point` and `index.methodology` (published) only. `app_index` has no grants on `desk.*`; on `market.*` only `evidence_pack`, `quote` (expired), and `v_listing_for_index`.
2. **Membership exclusivity**: a `auth.user` may not be a member of both the `te_staff` org and the `benchmark_admin` org (DB trigger on `auth.member`). "No shared personnel."
3. **Log + annual test**: every `app_index` query on `market.*` is audit-logged (`action='barrier_read'`); `index.barrier_test_log` records the annual test.

Employee-trading prohibition: `core.trading_prohibition_record` required for every member of `te_staff` and `benchmark_admin`; `listing_party_is_customer` trigger makes staff trading structurally impossible; `index.coi_register` holds declared interests.

### 2.5 Halt authority

`ops.halt` insert permitted by: `compliance` (seller, settlement_run), `head_compliance` (index_publication), any `officer_*` (any scope). Restore requires `four_eyes_action(kind='halt_restore')` with two distinct approvers, neither carrying the `revenue_owner` tag of the affected scope (`desk_lead` for seller/instrument halts, `officer_fin` for settlement). Members affected are notified via outbox within 4h (job).

---

## 3. Pure domain modules (`src/domain/*`, TS strict, decimal.js, no I/O) — signatures and required tests

All modules export `VERSION` constants and are the only place their arithmetic lives. Fixture tests in `src/domain/__fixtures__/`.

### 3.1 `fmt` (fmt-v0)
```ts
type DataQuality = 'measured'|'derived'|'estimated'|'unmeasurable'
type Unit = 'USD'|'TRY'|'$/M dTok'|'TRY/M dTok'|'$/GPU-hr'|'$/PTU-month'|'$/GSU-month'|'dTPM'|'%'|'×'|'days'|'count'
interface Figure { value: Decimal|null|'unmeasurable'; unit: Unit; decimals: number; observedAt: IsoZ; dataQuality: DataQuality; completenessPct: Decimal; sampleCount?: {nTx:number; nPairs:number}; published?: boolean }
num(v: Decimal, decimals: number): string          // en-US, U+2212, grouping
money(v: Decimal, currency: 'USD'|'TRY', decimals): string
pct(v: Decimal, decimals=1): string
date(iso: string): string; stamp(iso: IsoZ): string  // '26 Aug 2026', '26 Aug 2026 14:00 UTC'
display(f: Figure): string                          // throws if published && !sampleCount
machine(f: Figure): { value: string; unit: Unit; observed_at: IsoZ; data_quality; completeness_pct: string }
toCsvRow(fs: Figure[], columns: ColumnSpec[]): string[]  // full precision, unit column
toJson(fs): object; toWeb = display; toPdf = display
```

Tests: golden fixture (money, rates, %, counts, 0, null, unmeasurable, negative) rendered through web/pdf/csv/json diffed byte-for-byte; suite runs twice with `LC_ALL=tr_TR.UTF-8` (CI job sets env; Intl is forced `en-US` so bytes are identical); `display` throws on `published` without `sampleCount`; column precision fixed (`$2.19` beside `$11.06`); negatives use `−`; large money full in tables; `stamp` rejects non-Z ISO; `machine` never rounds (`2.190000`).

**19 Sep 2026 — the `Figure` interface above is unchanged.** fmt-v0 was not touched by the
provenance-density change (CLAUDE.md rule 1, ADR-0005): `display()` still throws on
`published && !sampleCount`, `stamp()` still rejects a non-Z ISO string, `machine()` still
never rounds, and the golden fixture still diffs web/pdf/csv/json byte-for-byte under both
locales. What changed is the COMPONENT that draws the figure, not the type it draws:
`<Figure density="quiet">` — the new default — renders the value, its unit and an optional
delta, and puts quality, source kind, n, pairs, completeness, the stamp, the methodology
version and the method link in a popover; `density="full"` keeps the old inline row for the
one figure a detail page is about and for anything printed. Every field this interface
requires is still required, still asserted at render, and still on the page — in the
popover, in the accessibility tree whether or not it is drawn, and inline on paper.

### 3.2 `dtok` (dtok-v0)
`dtok(cls: BillingClass, qty: Decimal, grade: Grade, opts: {batch?, longContext?, delivered?}): Decimal`; `R_OUT = {G1:5.0,G2:5.0,G3:4.0,G4:3.0}`; `BASE_WEIGHT` per 16 §6.1; `gradeOf(modelSlug, map): Grade`.
Tests: each weight; `input_cache_read` 0.10 vs delivered 1.00; batch ×0.50; long context ×2.00 on input classes only; image/audio/container return 0; 5:1 invariance ($3/$15 model yields identical $/M dTok at 10/90 and 90/10 mixes); reasoning cap ρ=4.0 counted (v0 folds, test asserts fold direction).

### 3.3 `ingest` (CanonicalRow + checks 1–10 + cache fixtures)
```ts
interface CanonicalRow { occurredOn: IsoDate; provider; accountRef: string; projectRef: string|null; model: string|null; billingClass: BillingClass|null; quantity: Decimal; unit: 'token'|'second'|'request'|'hour'|'usd'; cost: Decimal; currency: string }
validate(rows: CanonicalRow[], schema: AdapterSchema, ctx: {today: IsoDate; pricePoints; statedInvoice?: Decimal}): ValidationReport  // {checks: [{n, name, level:'hard'|'soft', passed, detail}], blocked: boolean}
naturalKey(row): string
reconcileMonth(sum: Decimal, stated: Decimal): {deltaPct: Decimal; verdict: 'pass'|'warn'|'block'}  // ≤0.5 pass, ≤2 warn, >2 block
anthropicToCanonical(raw): CanonicalRow[]  // input_tokens EXCLUSIVE of cache fields
openaiToCanonical(raw): CanonicalRow[]     // input_tokens INCLUSIVE of cached_tokens
```
Tests: check 1 header mismatch hard; check 2 future date hard; check 3 mixed currency hard; check 4 negative cost soft and reported; check 5 gaps enumerated; check 6 dup natural keys hard; check 7 re-load 0 new rows 0 delta (integration test); check 8 <90% soft, <60% hard; check 9 <60% classified ⇒ derived; check 10 0.4/1.9/2.1 → pass/warn/block. Cache fixtures: reconstructed cost within 0.5% of provider-reported for each; a sign-flip on either mapping fails by ≈ cache size.

### 3.4 `strand` (strand-v0)
```ts
strandV0(daily: Decimal[], remaining: Decimal, horizonDays: number, steps: StepChange[], p: {L: 5.0}): StrandResult | {quality:'insufficient_history', observedRunRate, requiredRunRate}
strandLockDate(daily, remaining, endsOn, today, clock: DateMath): IsoDate|null   // binary search, first d with p_strand > 0.95
exhaustionDateP50(...): IsoDate|null
applyRollover(r: StrandResult, rollover): {headline: StrandResult; deferredValue?: Decimal; optimisticBound?: StrandResult; ambiguityFlag: boolean}
```
Tests: <28 days refuses with run rates only; flat/growing/decaying synthetic commitments produce known p50/p10/p90 (numbers pinned); clamp g28 ∈ [0.5, 2.0]; Z90 = 1.2815515681605769; `L` printed in result; determinism (same input → identical output bytes); lock-date monotonic with remaining; `rollover='rollover'` ⇒ stranded 0 + deferred; `'unknown'` ⇒ forfeit headline + optimistic bound + flag; quality `medium` ≥ 90 days else `low`; dollar alert suppressed when quality low.

### 3.5 `spread` (spread-v0)
```ts
realisedCommittedRate(lines: UsageAgg[]): Rate   // Σcost(committed)/(Σdtok/1e6), 90d
sameMixListBenchmark(lines, listPoints): Rate
cheapestEquivalentGrade(grade, listPoints): {rate, provider}
obligedUnitsRemaining(remainingUsd, committedRate): Decimal
blastRadius(lines30d, futurePoints, overageBasis): {monthlyDeltaUsd, committedShare, onDemandShare}
basisMix(refs: MarketReference[]): Record<ReferenceBasis, Decimal>
dollarHeadlineSuppressed(mix): boolean   // posted_rate+modelled > 0.80
provisionRelevant(spreadTotal, terminationFee|null): Decimal|null   // LEAST; null ⇒ suppressed + gap named
onerousIndicated(committed, marketP50, mix): {flag: boolean; reason: string}
routingSignal(volumeProblem: boolean, priceProblem: boolean): 'desk'|'venue'|'none'
```
Tests: mix {posted_rate:1.00} suppresses; 0.79 un-suppresses; `provisionRelevant` null when fee unknown; `onerousIndicated.reason` never contains banned strings (runs the copy gate); routing: restructurable→desk, price-moved→venue.

### 3.6 `lease` (screen)
`leaseScreen(c: CommitmentTerms): {verdict, framework, precedent: ['IFRS16.B20','IFRIC-2019-03-saas'], rationale, draft: true}` — token-rate/PTU/GSU/prepaid/spend-minimum/GC/priority → `service`; `dedicated_hardware` → `judgement_required`; never `lease` from the screen. Tests: each kind; `dedicated_hardware` ⇒ judgement_required; export function refuses rows with `reviewedBy == null`.

### 3.7 `corridor` (spread-v0 §6.3 for slices)
```ts
interface CorridorInput { structure:'prepaid'|'take_or_pay'; listRate: Decimal; committed: Decimal; exitCost: Decimal|null; useValue: Decimal; sellerFeeRate: Decimal; buyerFeeRate: Decimal; waiver: boolean }
corridor(i): { ceiling, floor, status:'open'|'empty', gap: Decimal|null, sellerFeePerUnit, buyerFeePerUnit, bestAlternative }
effectiveAllIn(transfer, providerBilling, buyerFee): Decimal
netRecovery(transfer, sellerFee): Decimal
screen(P: Decimal, comparator: {kind:'list_rate_equivalent'|'index'; value: Decimal; ref: string; observedAt}, sellerAttestedRate: Decimal): { band:'green'|'amber'|'red'; ratio; screenBasis: {...} }
```
Tests (20 §5, exact): A prepaid 10/8 → ceiling 10.00, floor 0.80, open; B 10/8/exit 8 → 2.00 / −7.20 open; C 6/8/exit 8 → −2.00 / −7.20 open (seller pays); D 6/8/exit 1 → −2.00 / −0.20 empty gap 1.80; exit_cost 0 ⇒ floor = +fee; exit ≥ committed ⇒ floor = fee − committed; waiver ⇒ seller fee 0; buyer fee only when rate > 0. Screen: ratio ≥ 0.65 green; 0.45–0.65 amber; <0.45 red; P < 0.45 × attested rate red (second limb); the 60%-below rule (`ratio < 0.40`) is subsumed by red and asserted; `screenBasis` always present on red/amber results.

### 3.8 `fees` (three engines)
```ts
feeAssignment(s: {priceMode; marketForm:'assignment'; depth; units; committedRate; guarantee: boolean; waiverCount: number}): FeeAssessment  // base = units×committedRate, sign-independent
feeDesk(baseline, realised, rate=0.15, floor=0, cap?): { recovered, fee }   // clamp both
feeStandardised(): never   // throws NotImplemented('market_form=standardised out of scope')
selectEngine(marketForm, play?): 'face_value'|'desk_success'|'notional_take'
providerShare(sellerFee, depth, requestedShare): Decimal  // 0 unless native; ≤ 0.5×sellerFee
invoiceCurrency(partyResidency: string, invoicingEntity:'TR'|'US'): 'TRY'|'USD'
```
Tests: 10/0, 8/0, 8/2 (2 only with guarantee); negative transfer price yields the same fee as positive; near-zero clear still fees; 4th `launch_first_three` waiver refused; provider share 0.51 refused, non-native refused; desk: recovered clamped to [0, baseline], fee clamped to [floor, cap], rate outside 0.05–0.25 refused; TR resident ⇒ TRY with USD ref; independent recompute delta > 1% ⇒ `blocked`.

### 3.9 `lifecycle` (guard matrix mirror)
`TRANSITIONS: readonly {from, to, kind}[]` (single source; migration seed is generated from it); `canTransition(from, to)`; `entryGuards[state](ctx): GuardResult[]`; `businessDays(from, n, jurisdiction)`. Tests: happy chain; every exit from each listed source; exits from unlisted sources refused; anything from executed/settled/printed refused; `withdrawn` from `matched` requires costs; `expired` from `consented` yields full refund and zero fee; `failed_execution` only from `consented` and after 10 business days; parity test that the DB seed equals `TRANSITIONS`.

### 3.10 `rfq`
`openRfq(req, clock)`, `submitQuote(rfq, listing, price, clock)` (refused after deadline; `validUntil = +48h`), `revealQuotes(rfq, clock)` (only ≥ deadline), `acceptQuote` (hold → match instantiation), `expireQuotes` → `venue_quote` references, `modeTrigger(stats)` (rfq ≥10 listings & ≥5 buyers; posted ≥20 sellers & ≥50/wk & dispersion <5%; reversal after a quarter). Tests for each threshold boundary and the sealed-until-deadline invariant.

### 3.11 `index`
```ts
assessPoint(prints: Print[], caps={nTx:5,nPairs:3,pair:0.40,contributor:0.30}): SeriesPointDraft  // flagged + reason below threshold; related-party excluded before counting
attribution(prev: Basket, curr: Basket): {pricing, mix, composition}
revisionAllowed(point, now, hasSettlement): boolean   // revision_no 0, ≤48h, no settlement
suspendAfterThreeFlagged(points): boolean
outlierHold(price, lastUnflagged, band=0.30): boolean
comparatorFor(instrumentKey, series?: Series, listPoint): Comparator  // index only if an unflagged point exists
kAnon(contributors, min=5, maxShare=0.30)
```
Tests: 5 tx from 2 pairs → flagged; 5/3 with one pair 0.41 → flagged; contributor 0.31 → flagged; `desk_principal` or `!is_print` excluded; second revision refused; 49h refused; three flagged days suspends; attribution sums to the move.

### 3.12 `alerts`
`evaluate(snapshot: TenantSnapshot, clock, history: AlertHistory): AlertDecision[]` with per-type trigger functions exactly as PRD §2.8; `dedupeKey(tenant, commitment, type, bucket)`; cooldowns {opened 14d, critical 7d, lock once-then-digest, expiring per milestone, run_rate 3d, price per event, stale 24h, substitution 7d}; `suppressed` when open deal on commitment (stage ∉ {realised, closed_lost}) or `forecast_quality='low'` (dollar alerts); `commitment_expiring` buckets `T-90,T-60,T-30,T-14,T-7` and `cliff-90, cliff-30, cliff-7` for `exchange_policy_cliff` (2027-02-01) when `exchangeable AND NOT final_exchange_used`. Tests: fixture suite fires all eight; re-evaluation inside cooldown yields no duplicate; suppression with open deal; Azure cliff fires on cliff milestones independent of `ends_on`; digest built for Monday 08:00 tenant-local.

### 3.13 `reconcile`
`threeWay(ledger: Line[], processor: Txn[], providerBilling: Obs[]): Break[]` (> 0.01 absolute), `connectorVsInvoice`, `deskFeeRecompute`. Tests: 0.01 no break, 0.011 break; break blocks settlement for that counterparty only.

### 3.14 `audit`
`canonicalJson(o): string` (RFC 8785 JCS: sorted keys, no whitespace, numbers/decimals serialised as strings); `chainHash(prevHash, row): string` = sha256(prev || canonical); `verifyChain(rows): {ok, brokenAt?}`. Tests: key order independence; genesis; tamper detection; per-tenant independence.

### 3.15 `clock`
`interface Clock { now(): Date; today(tz): IsoDate; iso(): IsoZ }`, `SystemClock`, `OverrideClock(dbRow)`, `DateMath` (`addBusinessDays(d, n, 'TR'|'US')` with holiday tables 2026–2028, `transferBy(expiresOn, cycleDays)`, `payoutDeadline(fundsCollectedAt) = +28 days`, `quoteValidity(+48h)`, `executionWindow(+10 business days)`). Tests: weekend/holiday skipping both calendars; 28-day boundary inclusive.

### 3.16 `concentration`
`buyerShare(instrument, quarterUnits)`, `amberSellerShare`, `contributorShare`, `pairShare`, `newSellerCap(sellerSince, clock)` (90 days). Boundary tests at 0.20/0.30/0.40.

### 3.17 `copygate` (shared with CI)
`DENY` = website's 43 strings + `provision` (word-boundary; allowlist `Provisioned Throughput`, `provision question`), `onerous`, `your auditor`; `checkCopy(text): Violation[]`; `checkNumberFormat(sourceFile)` (no `toLocaleString`, `Intl.NumberFormat` outside `src/domain/fmt`, no `new Date()`/`Date.now()` in `app/`, `components/`). CI runs both over `messages/en.json`, `messages/tr.json`, and rendered report fixtures.

---

## 4. Audit and evidence trail

### 4.1 What is audited (`ops.audit_event.action`)
`auth.signin`, `auth.impersonate`, `org.waitlist_approve`, `connector.connect|probe_refuse|revoke|rotate|secret_read`, `ingest.run`, `commitment.load|verify|revise`, `report.generate|access|revoke`, `forecast.compute`, `spread.compute`, `lease.review`, `alert.fire|suppress`, `deal.stage`, `deal.baseline_freeze`, `recovery.record`, `fee.compute|invoice|block`, `listing.transition.<to>`, `attestation.poll`, `match.create`, `rfq.*`, `quote.submit|reveal|accept`, `consent.request|receive|refuse`, `execution.confirm`, `settlement.collect|hold|payout|refund`, `fee.waive`, `evidence.complete`, `print.enter`, `index.point.assess|publish|revise|suspend|hold`, `methodology.propose|accept|reject`, `kyb.check|tier`, `screen.run|hit|dispose`, `sanction.step|lift`, `payout_account.add|change`, `halt.open|restore`, `four_eyes.request|approve`, `barrier_read`, `clock.override` (dev). Every row: `(tenant_id, actor_user_id, actor_role, action, resource_type, resource_id, ip, at, detail, prev_hash, hash)`. Customer-visible view: own chain, with `verifyChain` status badge. Nightly `job_run(kind='audit_verify')` re-hashes every chain; a break opens Sev-1 (halt scope `all` proposed, officer confirms).

### 4.2 Evidence pack (stored objects, all `core.document` rows with sha256)
| # | Item (20 §9) | Object | Hash captured at |
|---|---|---|---|
| 1 | Seller slice schedule, signed | `document(kind='slice_schedule_seller')` | e-signature adapter callback (mock) |
| 2 | Buyer slice schedule, signed | `document('slice_schedule_buyer')` | same |
| 3 | Provider consent instrument | `consent_instrument.document_id` | provider-role user upload/sign |
| 4 | Provider execution confirmation (three ops) | `execution_confirmation.document_id` | provider_engineer confirm |
| 5 | Settled transfer price, signed | `document('settled_price')` — JSON of `settlement` row signed by both parties (mock e-sign) | settlement.paid_out |
| 6 | Settlement currency + FX reference | `settlement.currency`, `fx_rate_id` | settlement |
| 7 | units, unit, instrument, constraints, remaining-term bucket | copied from listing at `executed` | executed |
| 8 | Corridor at match + reference basis | `match.corridor_snapshot` + `listing.corridor_reference_price_point_id` | matched |
| 9 | `hours_to_close` | `printed_at − intake_at` in hours from `listing_state_event` | printed |
| 10 | UBO-overlap check result | `match.ubo_overlap` + `kyb_ubo` hashes compared | matched |
| 11 | Broker-not-principal attestation | `evidence_pack.broker_not_principal_attested_by/at` by `desk_lead`; `listing.desk_principal=false` CHECK | evidence completion |
| 12 | Pack hash | `pack_sha256` = sha256(sorted item hashes) — the `countersignature_ref` on `market_reference` is `evidence_pack.id + ':' + pack_sha256`; `consent_instrument_ref` = `consent_instrument.id + ':' + document.sha256` | completion |

Retention: `core.document` rows never deleted (AO); `provenance_declaration.retain_until` 8 years; index inputs 5 years minimum (never purged in scope). Report PDFs are `document` rows too (signed HTML → PDF → hash), so a disputed number four months later is reproducible from `report_run.results` + `input_hash`.

### 4.3 Provenance tagging of corpus figures shown in-app
`content/facts.ts`: every corpus-sourced number displayed (fee rates, thresholds, tier prices) carries `{value, source:'20 §6', tag:'EST'|'HARD'|'MED'|'SOFT'|'UNVERIFIED'}`; the UI renders the tag beside the figure; a number without a source entry fails a unit test ("a number without a source does not go out").

---

## 5. Where the corpus is silent — choices made

| # | Silence | Choice | Why |
|---|---|---|---|
| 1 | Which price is screened against the 60%/bands rule (ask, transfer, all-in) | Screen **effective all-in $/unit to the buyer** (transfer + provider billing + buyer fee), at listing (Mode 3 ask) and at match (agreed price) | It is the number the index publishes and the one comparable to list/index; a bare transfer price on take-or-pay is meaningless vs list |
| 2 | Bands (08 §2.4) defined against index; comparator is list until an unflagged series exists | Apply the same 0.65/0.45 bands to `list_rate_equivalent`; expect amber holds on deeply prepaid slices; `screen_basis` records comparator kind so the switch to index is auditable | Founder decision on comparator; 08's "destroys liquidity on purpose" accepts the cost |
| 3 | Buyer-side listing rate ("ask" absent in Modes 1–2) | Mode 1–2 price lives on `match.price_per_unit`; Mode 3 on `listing.ask` (CHECK) | 20 §2 |
| 4 | Two-tenant RLS ownership | `tenant_id` = seller; `buyer_tenant_id` sibling; policy admits either | Seller owns the record; buyer needs read of its own side |
| 5 | Where the print is written and by whom | `index.market_reference` insert by `app_index` only, triggered by evidence-pack completion queue; `printed` transition performed by `index_admin` | 20 §3 owner column; barrier |
| 6 | Whether `market_reference.rate >= 0` survives negative prints | CHECK relaxed for `desk_brokered`/`venue_print` only | 20 §5 signed prices; posted/modelled stay ≥ 0 |
| 7 | Azure cliff alert type | Bucket variants of `commitment_expiring` (`cliff-90/30/7`) rather than a ninth type | PRD fixes eight types; the cliff is an expiry-class event |
| 8 | Report PDF engine | `@react-pdf/renderer` from the same `Figure[]` as HTML (no browser) | Founder decision; fmt-v0 four-surface golden test |
| 9 | Hash function location for the audit chain | TS computes JCS hash; DB trigger enforces linkage via locked chain head | Testable canonicalisation; DB cannot do JCS reliably |
| 10 | Withdrawn-after-match cost | `match.buyer_documented_costs` flat, entered by desk; paid via `payment_event(kind='collect')` to buyer; default seed 500 USD tagged [EST] | 20 §3 "[EST: a flat fee]" |
| 11 | Execution window measure | 10 business days in the listing's `jurisdiction_pair` first leg calendar (TR or US) | Business-day calendars are needed anyway for T&E clocks |
| 12 | Trigger to allow work on <120-day commitments | Waived per instrument once `instrument_rule.consent_cycle_days_p50` is measured from ≥3 consents | "until consent cycle time is known" |
| 13 | Fee invoicing entity | `invoicing_entity` derived: TR customer ⇒ Turkish entity, TRY; else US entity, USD; `usd_ref` always | 03 §4; 20 §6 |
| 14 | Provider fee share accounting | `fee_assessment.provider_share` as a payable to the provider org; ledger entry `fee_receivable → provider_share_payable`; only when `integration_depth='native'` | 19 §4 rung 5 |
| 15 | Desk engagement suppressing alerts — which stages count as open | `identified..provider_approved` (everything before `realised`/`closed_lost`) | "open engagement" |
| 16 | Register `stranding_forecast` vs `report_run.results` duplication | Both: forecast rows are the FK target for deal baselines; `report_run.results` embeds them verbatim for reproducibility | 05 §3 needs `baseline_forecast_id`; 16 needs immutable report |
| 17 | Mode/market_form/depth defaults for seed | All instrument rules seeded `desk / assignment / consented`; Azure PTU `consent_status='obtainable'`; Bedrock PT `refused_in_writing=true` (June 2025 ban); Anthropic `unknown` | 19 §2/§5 |
| 18 | Index outlier hold band | 0.30 tagged [EST] in `methodology.params`, editable only through an oversight decision | 20 §5 (ii) |
| 19 | `kyb_tier` on provider/staff/index/regulator orgs | Fixed T0; only customers tier up (CHECK) | KYB tiers are counterparty tiers |
| 20 | Who approves waitlist | `desk` or `compliance` roles; recorded in audit | Founder: "desk/compliance approves" |
| 21 | Halt "revenue-affected officer" rule | Role tags (`revenue_owner:desk`, `revenue_owner:settlement`, `revenue_owner:index`) on staff members; restore approvers must lack the tag of the halted scope; DB enforces distinctness, TS enforces tag | 08 §11 |
| 22 | Series key for 2·1 | `(instrument, region, data_class, tenor_bucket)` per 20 §9, with `grade` column kept nullable on `market_reference` for the 2·2 hook | 20 §9 vs 04 §8.1 |
| 23 | Design-partner cap | Trigger ≤ 6 rows with `design_partner=true`, 12 months Business free encoded as `platform_fee=0, tier='business', ends_on = starts_on + 12 months` — the one permitted zero, flagged | Rule digest |
| 24 | Standardised-market hooks | `market_form` enum, `fee_engine='notional_take'` throwing, `model_grade_map`, `grade` nullable columns, TM2/TM10 enum values, `sanction_step` full ladder; no order book, prober, imbalance, fund, surveillance tables | Scope |

---

## 6. Implementation sequencing (schema-first)

1. `db/migrations/0001_roles_schemas.sql` (roles, schemas, `btree_gist`, `ops.now()`, clock table) → `0002_auth_core.sql` (Better Auth DDL + `core.*` + org-type triggers) → `0003_register.sql` (incl. `price_point` EXCLUDE, `usage_line` grants) → `0004_desk.sql` → `0005_market.sql` (transition seed + trigger, 28-day CHECK, TRY CHECK) → `0006_index.sql` → `0007_compliance.sql` → `0008_ledger.sql` (deferred constraint trigger) → `0009_ops_audit.sql` → `0010_rls.sql` (all policies; FORCE) → `0011_views_mvs.sql` → `0012_seed_rules.sql` (fee schedule, instrument rules, methodology v0, subscription tiers, alert cooldowns).
2. Drizzle schema files mirror DDL for typed reads (`src/lib/db/schema/*.ts`); hand SQL owns constraints/triggers/RLS; a CI test introspects `pg_constraint`/`pg_policy` and asserts the invariant list (28-day CHECK present, FORCE RLS on every `tenant_id` table, REVOKEs present, no `BYPASSRLS`).
3. Domain modules with fixture tests before any Server Action; Server Actions are thin: `withSession → authz.assert → domain fn → db write → audit.append`.
4. Seed: "Northwind Systems"-style customers (TR and US), one provider org per instrument with consent-authority users, staff org, benchmark org, regulator org; 12 months of usage across Anthropic/OpenAI/Azure CSV, three commitments (one locked, one saveable, one Azure pre-cliff), one full listing run to `printed` plus one of every exit, an index series below threshold (flagged) and one at threshold.

### Critical Files for Implementation
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/db/migrations/0005_market.sql` — listing record, transition matrix + guard trigger, 28-day/ordering/TRY/immediate-delivery CHECKs, settlement never-netted CHECK
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/db/migrations/0010_rls.sql` — FORCE RLS policies, role mapping, barrier grants, append-only REVOKEs
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/src/domain/corridor/corridor.ts` — corridor both signs, empty corridor, stolen-inventory bands with `screen_basis`
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/src/domain/lifecycle/transitions.ts` — single source of the 20 §3 matrix (DB seed generated from it) and entry guards
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/src/domain/fmt/fmt.ts` — fmt-v0 four surfaces, `Figure` contract, sample-count enforcement, tr_TR golden test