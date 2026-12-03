-- 0005 · register — Layer 0. Sources, commitments, usage, the four numbers, reports, alerts.
-- Owner P1. Corpus: 05 §2.3.3 (L249-500) · 16 §7 (usage_line, report_run) · 20 §5
-- (price_point / list rates) · PRD §2.3-§2.8 · integrity.md §1.3; ADR-14 (committed_rate
-- at intake), ADR-21 (alert dedupe).
--
-- Invariant 1 runs through this file: there is no key column. A provider credential is a
-- POINTER (`secret_name`) into the mock secret store, and a pasted inference key is
-- recorded as a refusal with its PREFIX only.

-- ── sources ───────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS register.provider_account (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  provider            register.provider_kind NOT NULL,
  external_account_id text NOT NULL,
  display_name        text NOT NULL,
  adapter             text NOT NULL,
  secret_name         text,                       -- a NAME in the secret store; never a value
  granted_scopes      text[] NOT NULL DEFAULT '{}',
  probe_result        jsonb,
  ingest_enabled      boolean NOT NULL DEFAULT true,
  earliest_available  date,                       -- GCP is not backfilled; say so on the page
  last_success_at     timestamptz,
  last_error          jsonb,
  credential_rotated_at timestamptz,              -- 180-day rotation reminder
  revoked_at          timestamptz,
  created_at          timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (tenant_id, provider, external_account_id),
  -- Invariant 16 · 16 §10.3: a connector that can write, administer or bill is refused at
  -- the door. This is structural, not a warning.
  CONSTRAINT read_only_scopes CHECK (
    NOT (granted_scopes && ARRAY['write', 'admin', 'billing.write', 'iam.write', '*']::text[])
  )
);
CREATE INDEX IF NOT EXISTS provider_account_tenant_idx ON register.provider_account (tenant_id);

-- A pasted inference key. The value is discarded before it reaches here; the prefix is a
-- fraud signal (08 §2.2) and also opens a TM alert.
CREATE TABLE IF NOT EXISTS register.connector_refusal (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  provider          register.provider_kind,
  reason            text NOT NULL CHECK (reason IN ('write_capable', 'request_path_key', 'over_scoped')),
  -- lint-schema: allow key_prefix_detected the PREFIX of a refused credential ('sk-', 'sk-ant-api03-'), never the value — this column is how Invariant 1 is evidenced (08 §2.2).
  key_prefix_detected text,
  detail            jsonb,
  at                timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT refusal_prefix_is_short CHECK (key_prefix_detected IS NULL OR length(key_prefix_detected) <= 16)
);
CREATE INDEX IF NOT EXISTS connector_refusal_tenant_idx ON register.connector_refusal (tenant_id, at);

CREATE TABLE IF NOT EXISTS register.ingest_run (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  provider_account_id uuid REFERENCES register.provider_account(id) ON DELETE SET NULL,
  adapter             text NOT NULL,
  statement_version   int NOT NULL DEFAULT 1,
  period_start        date,
  period_end          date,
  started_at          timestamptz NOT NULL DEFAULT ops.now(),
  finished_at         timestamptz,
  status              text NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'blocked', 'failed')),
  rows_in             int NOT NULL DEFAULT 0,
  rows_new            int NOT NULL DEFAULT 0,
  cost_delta          numeric(20,6) NOT NULL DEFAULT 0,
  currency            char(3) NOT NULL DEFAULT 'USD',
  stated_invoice_total numeric(20,6),
  recon_delta_pct     numeric(8,4),               -- check 10: ≤0.5 pass · ≤2 warn · >2 block
  validation_report   jsonb NOT NULL DEFAULT '[]',
  input_sha256        char(64)
);
CREATE INDEX IF NOT EXISTS ingest_run_tenant_idx ON register.ingest_run (tenant_id, started_at DESC);

-- ── commitments (PRD ∪ 16 §4.4) ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS register.commitment (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  provider_account_id   uuid REFERENCES register.provider_account(id) ON DELETE SET NULL,
  provider              register.provider_kind NOT NULL,
  kind                  register.commitment_kind NOT NULL,
  label                 text NOT NULL,
  amount                numeric(20,6) NOT NULL,
  currency              char(3) NOT NULL,
  amount_usd_ref        numeric(20,6),
  fx_rate_id            uuid,
  starts_on             date NOT NULL,
  ends_on               date NOT NULL,
  rollover              register.rollover_treatment NOT NULL DEFAULT 'unknown',
  model_locked          boolean NOT NULL DEFAULT false,
  locked_models         text[] NOT NULL DEFAULT '{}',
  min_draw_per_period   numeric(20,6),
  overage_rate_basis    text CHECK (overage_rate_basis IS NULL OR overage_rate_basis IN ('list', 'contracted', 'unknown')),
  true_up_right         boolean,
  early_cancel_terms    text,
  termination_fee       numeric(20,6),            -- NULL ⇒ the spread ceiling is suppressed
  termination_fee_currency char(3),
  exchangeable          boolean NOT NULL DEFAULT false,
  final_exchange_used   boolean NOT NULL DEFAULT false,
  exchange_policy_cliff date,                     -- Azure: 2027-02-01
  scope_changeable      boolean,
  portable              boolean,
  parent_commitment_id  uuid REFERENCES register.commitment(id) ON DELETE SET NULL,
  dedicated_hardware    boolean NOT NULL DEFAULT false,   -- the one lease-screen input
  promotional           boolean NOT NULL DEFAULT false,   -- R2: never listable
  source_document_id    uuid REFERENCES core.document(id),
  clause_refs           jsonb NOT NULL DEFAULT '{}',      -- field → {document_id, page, quote}
  -- ADR-14: the bilateral rate observed at intake; verifying inserts one
  -- index.market_reference(basis='observed_bilateral').
  committed_rate        numeric(20,10),
  committed_rate_unit   text,
  committed_rate_currency char(3),
  data_quality          register.verification_state NOT NULL DEFAULT 'unverified',
  verified_by           uuid REFERENCES auth."user"(id),
  verified_at           timestamptz,
  version               int NOT NULL DEFAULT 1,
  created_at            timestamptz NOT NULL DEFAULT ops.now(),
  updated_at            timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT commitment_term CHECK (ends_on > starts_on),
  CONSTRAINT commitment_lock_consistent CHECK (NOT model_locked OR cardinality(locked_models) > 0),
  CONSTRAINT commitment_termination_fee_currency CHECK ((termination_fee IS NULL) = (termination_fee_currency IS NULL)),
  CONSTRAINT commitment_rate_triplet CHECK (
    (committed_rate IS NULL) = (committed_rate_unit IS NULL)
    AND (committed_rate IS NULL) = (committed_rate_currency IS NULL)
  ),
  CONSTRAINT commitment_not_its_own_parent CHECK (parent_commitment_id IS DISTINCT FROM id),
  CONSTRAINT commitment_verified_has_verifier CHECK (data_quality <> 'verified' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS commitment_tenant_ends_idx ON register.commitment (tenant_id, ends_on);
CREATE INDEX IF NOT EXISTS commitment_parent_idx ON register.commitment (parent_commitment_id);

-- Versioned terms: every UPDATE is snapshotted. Append-only (0012).
CREATE TABLE IF NOT EXISTS register.commitment_revision (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  commitment_id uuid NOT NULL REFERENCES register.commitment(id) ON DELETE CASCADE,
  version       int NOT NULL,
  before        jsonb NOT NULL,
  after         jsonb NOT NULL,
  changed_by    uuid,
  at            timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (commitment_id, version)
);

CREATE OR REPLACE FUNCTION register.snapshot_commitment() RETURNS trigger AS $$
BEGIN
  IF to_jsonb(OLD) = to_jsonb(NEW) THEN RETURN NEW; END IF;
  NEW.version := OLD.version + 1;
  NEW.updated_at := ops.now();
  INSERT INTO register.commitment_revision (tenant_id, commitment_id, version, before, after, changed_by, at)
  VALUES (OLD.tenant_id, OLD.id, OLD.version, to_jsonb(OLD), to_jsonb(NEW), core.current_user(), ops.now());
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS commitment_revision_snapshot ON register.commitment;
CREATE TRIGGER commitment_revision_snapshot
  BEFORE UPDATE ON register.commitment
  FOR EACH ROW EXECUTE FUNCTION register.snapshot_commitment();

CREATE TABLE IF NOT EXISTS register.commitment_step_change (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  commitment_id uuid NOT NULL REFERENCES register.commitment(id) ON DELETE CASCADE,
  effective_on  date NOT NULL,
  factor        numeric(8,4) NOT NULL,            -- 1.40 = the +40% step
  source        text NOT NULL CHECK (source IN ('announced_price', 'customer_declared')),
  note          text,
  created_at    timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT step_change_factor_positive CHECK (factor > 0),
  UNIQUE (commitment_id, effective_on)
);

-- ── usage (16 §7) ─────────────────────────────────────────────────────────────────────
-- Append-only and idempotent by construction: the natural key is the unique index, so a
-- replayed statement inserts nothing and moves no cost (Invariant 22, chaos replay ×3).
CREATE TABLE IF NOT EXISTS register.usage_line (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  ingest_run_id      uuid REFERENCES register.ingest_run(id) ON DELETE SET NULL,
  provider_account_id uuid REFERENCES register.provider_account(id) ON DELETE SET NULL,
  source_id          text NOT NULL,
  source_line_id     text NOT NULL,
  statement_version  int NOT NULL DEFAULT 1,
  occurred_on        date NOT NULL,
  provider           register.provider_kind NOT NULL,
  served_provider    text,                        -- who actually served it (LiteLLM, OpenRouter)
  account_ref        text,
  project_ref        text,
  team_ref           text,
  workload_ref       text,
  model              text,
  class              register.billing_class,
  quantity           numeric(20,4) NOT NULL,
  qty_reference      numeric(20,4),               -- reference-tokenizer recount, when available
  unit               text NOT NULL CHECK (unit IN ('token', 'second', 'request', 'hour', 'usd')),
  cost               numeric(20,6) NOT NULL,
  currency           char(3) NOT NULL,
  cost_usd_ref       numeric(20,6),
  fx_rate_id         uuid,
  dtok               numeric(20,6),               -- dtok-v0 output, written by the normaliser
  speed_tier         text,
  residency_flag     text,
  data_quality       register.data_quality NOT NULL DEFAULT 'measured',
  created_at         timestamptz NOT NULL DEFAULT ops.now(),
  -- The tokenizer disagreement, as a number rather than a footnote.
  tokenizer_delta_pct numeric(8,4) GENERATED ALWAYS AS (
    CASE WHEN qty_reference IS NULL OR qty_reference = 0 THEN NULL
         ELSE round(((quantity - qty_reference) / qty_reference) * 100, 4) END
  ) STORED
);
-- `class` is nullable (check 9: an unclassified line is still a line), so the natural key
-- coalesces it. An enum→text cast is only STABLE in Postgres because ALTER TYPE … RENAME
-- VALUE exists; we never rename a label — domain/enums.ts is the source and the parity
-- test would fail — so the wrapper is honestly IMMUTABLE and the index can use it.
CREATE OR REPLACE FUNCTION register.class_key(c register.billing_class) RETURNS text AS $$
  SELECT coalesce(c::text, '')
$$ LANGUAGE sql IMMUTABLE;

CREATE UNIQUE INDEX IF NOT EXISTS usage_line_idem
  ON register.usage_line (tenant_id, source_id, source_line_id, statement_version, register.class_key(class));
CREATE INDEX IF NOT EXISTS usage_line_tenant_day ON register.usage_line (tenant_id, occurred_on);

-- The normaliser reads the latest restatement only.
CREATE OR REPLACE VIEW register.usage_line_current AS
SELECT u.*
  FROM register.usage_line u
  JOIN (
    SELECT tenant_id, source_id, source_line_id, coalesce(class::text, '') AS class_key,
           max(statement_version) AS v
      FROM register.usage_line
     GROUP BY 1, 2, 3, 4
  ) latest
    ON latest.tenant_id = u.tenant_id
   AND latest.source_id = u.source_id
   AND latest.source_line_id = u.source_line_id
   AND latest.class_key = coalesce(u.class::text, '')
   AND latest.v = u.statement_version;

-- ── attribution (team / project / workload; the residual is shown, never hidden) ───────
CREATE TABLE IF NOT EXISTS register.workload (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  -- lint-schema: allow key the workload's stable slug, chosen by the customer — not a credential.
  key        text NOT NULL,
  display_name text NOT NULL,
  team       text,
  owner_user_id uuid REFERENCES auth."user"(id),
  created_at timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (tenant_id, key)
);

CREATE TABLE IF NOT EXISTS register.attribution_rule (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  seq        int NOT NULL,
  match      jsonb NOT NULL,                      -- {project_ref, model, account_ref, …}
  workload_id uuid REFERENCES register.workload(id) ON DELETE CASCADE,
  team       text,
  active     boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (tenant_id, seq)
);

-- ── reference prices (PRD 05 §2.6 columns; 20 §5) ─────────────────────────────────────
-- Global rows have tenant_id NULL (the posted list); a tenant's own committed rate is a
-- tenant row. The EXCLUDE is what stops two overlapping truths for the same key.
CREATE TABLE IF NOT EXISTS register.price_point (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid REFERENCES core.tenant(id) ON DELETE CASCADE,
  provider       register.provider_kind NOT NULL,
  model          text NOT NULL,
  class          register.billing_class NOT NULL,
  region         text NOT NULL DEFAULT 'global',
  speed_tier     text NOT NULL DEFAULT 'standard',
  residency_flag text NOT NULL DEFAULT 'none',
  unit           text NOT NULL,
  rate           numeric(20,10) NOT NULL,
  currency       char(3) NOT NULL DEFAULT 'USD',
  rate_basis     register.rate_basis NOT NULL DEFAULT 'list',
  source_uri     text,
  observed_at    timestamptz NOT NULL,
  effective_from timestamptz NOT NULL,
  effective_to   timestamptz,
  created_at     timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT price_point_validity CHECK (effective_to IS NULL OR effective_to > effective_from),
  -- Invariant: posted/list rates are never negative. (A transfer PRICE may be — that is a
  -- different table, in a different schema.)
  CONSTRAINT price_point_non_negative CHECK (rate >= 0),
  CONSTRAINT price_point_no_overlap EXCLUDE USING gist (
    coalesce(tenant_id, core.zero_uuid()) WITH =,
    provider WITH =, model WITH =, class WITH =, region WITH =,
    speed_tier WITH =, residency_flag WITH =, unit WITH =, rate_basis WITH =,
    tstzrange(effective_from, effective_to) WITH &&
  )
);
CREATE INDEX IF NOT EXISTS price_point_lookup ON register.price_point (provider, model, class, effective_from DESC);

-- The list rate per instrument, for the corridor's list-rate-equivalent comparator.
-- `rate_basis='derived'` marks an FX-converted row (20 §5).
CREATE TABLE IF NOT EXISTS register.instrument_list_rate (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instrument     market.instrument_kind NOT NULL,
  region         text NOT NULL DEFAULT 'global',
  data_class     text NOT NULL DEFAULT 'D2',
  unit           text NOT NULL,
  rate           numeric(20,10) NOT NULL,
  currency       char(3) NOT NULL DEFAULT 'USD',
  rate_basis     register.rate_basis NOT NULL DEFAULT 'list',
  source_uri     text,
  observed_at    timestamptz NOT NULL,
  effective_from timestamptz NOT NULL,
  effective_to   timestamptz,
  created_at     timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT instrument_list_rate_non_negative CHECK (rate >= 0),
  CONSTRAINT instrument_list_rate_validity CHECK (effective_to IS NULL OR effective_to > effective_from),
  CONSTRAINT instrument_list_rate_no_overlap EXCLUDE USING gist (
    instrument WITH =, region WITH =, data_class WITH =, unit WITH =, currency WITH =,
    tstzrange(effective_from, effective_to) WITH &&
  )
);

-- The static grade map (16 §6.1). A 2·2 hook kept alive in 2·1 so dtok has a grade.
CREATE TABLE IF NOT EXISTS register.model_grade_map (
  model_slug     text PRIMARY KEY,
  grade          text NOT NULL CHECK (grade IN ('G1', 'G2', 'G3', 'G4')),
  provider       register.provider_kind,
  source_uri     text,
  effective_from date NOT NULL
);

CREATE TABLE IF NOT EXISTS register.fx_rate (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  base      char(3) NOT NULL,
  quote     char(3) NOT NULL,
  rate_date date NOT NULL,
  -- lint-schema: allow rate an FX rate's currencies are the base/quote pair above, not a sibling column.
  rate      numeric(20,10) NOT NULL,
  source    text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (base, quote, rate_date),
  CONSTRAINT fx_rate_positive CHECK (rate > 0)
);

-- Late FKs to fx_rate.
DO $$ BEGIN
  ALTER TABLE register.commitment ADD CONSTRAINT commitment_fx_rate_fk FOREIGN KEY (fx_rate_id) REFERENCES register.fx_rate(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE register.usage_line ADD CONSTRAINT usage_line_fx_rate_fk FOREIGN KEY (fx_rate_id) REFERENCES register.fx_rate(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── the three computed numbers (PRD §2.3.3, §2.6) ─────────────────────────────────────
-- Forecasts are immutable rows because desk.deal.baseline_forecast_id must point at one
-- that cannot move under the deal (integrity.md §5 choice 16).
CREATE TABLE IF NOT EXISTS register.stranding_forecast (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  commitment_id     uuid NOT NULL REFERENCES register.commitment(id) ON DELETE CASCADE,
  as_of             date NOT NULL,
  horizon_days      int NOT NULL,
  observed_run_rate numeric(20,6),
  required_run_rate numeric(20,6),
  stranded_p10      numeric(20,6),
  stranded_p50      numeric(20,6),
  stranded_p90      numeric(20,6),
  currency          char(3) NOT NULL DEFAULT 'USD',
  p_strand          numeric(5,4),
  exhaustion_date_p50 date,
  lock_date         date,
  deferred_value    numeric(20,6),
  ambiguity_flag    boolean NOT NULL DEFAULT false,
  quality           register.forecast_quality NOT NULL,
  model_version     text NOT NULL DEFAULT 'strand-v0.1',
  params            jsonb NOT NULL DEFAULT '{}',
  seed              bigint,
  computed_at       timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (commitment_id, as_of, model_version),
  -- A stochastic model must name its seed; strand-v0 is deterministic and says so.
  CONSTRAINT forecast_seed_unless_v0 CHECK (model_version LIKE 'strand-v0%' OR seed IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS register.commitment_spread (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id              uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  commitment_id          uuid NOT NULL REFERENCES register.commitment(id) ON DELETE CASCADE,
  as_of                  date NOT NULL,
  realised_committed_rate numeric(20,10),
  same_mix_list_rate     numeric(20,10),
  cheapest_equivalent_rate numeric(20,10),
  cheapest_equivalent_provider text,
  obliged_units_remaining numeric(20,4),
  spread_total_usd       numeric(20,6),
  currency               char(3) NOT NULL DEFAULT 'USD',
  reference_basis_mix    jsonb NOT NULL DEFAULT '{}',
  posted_modelled_share  numeric(5,4),
  provision_relevant_usd numeric(20,6),
  termination_fee_usd    numeric(20,6),
  onerous_indicated      boolean NOT NULL DEFAULT false,
  onerous_reason         text,
  routing_signal         text NOT NULL DEFAULT 'none' CHECK (routing_signal IN ('desk', 'venue', 'none')),
  engine_version         text NOT NULL DEFAULT 'spread-v0.1',
  computed_at            timestamptz NOT NULL DEFAULT ops.now(),
  -- Invariant 18: a dollar ceiling we cannot compute is suppressed and the gap is named,
  -- never quietly defaulted to zero.
  dollar_headline_suppressed boolean GENERATED ALWAYS AS (coalesce(posted_modelled_share, 1) > 0.80) STORED,
  CONSTRAINT spread_provision_iff_fee CHECK ((provision_relevant_usd IS NULL) = (termination_fee_usd IS NULL)),
  UNIQUE (commitment_id, as_of, engine_version)
);

CREATE TABLE IF NOT EXISTS register.lease_assessment (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  commitment_id uuid NOT NULL REFERENCES register.commitment(id) ON DELETE CASCADE,
  as_of         date NOT NULL,
  verdict       register.lease_verdict NOT NULL,
  framework     register.lease_framework NOT NULL,
  precedent     text[] NOT NULL DEFAULT '{}',
  rationale     text NOT NULL,
  engine_version text NOT NULL DEFAULT 'lease-v0',
  reviewed_by   uuid REFERENCES auth."user"(id),
  reviewed_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT lease_reviewed_pair CHECK ((reviewed_by IS NULL) = (reviewed_at IS NULL))
);

-- Invariant 18: the 59(b)(iv) export reads reviewed rows only. The view IS the export.
CREATE OR REPLACE VIEW register.lease_assessment_reviewed AS
  SELECT * FROM register.lease_assessment WHERE reviewed_by IS NOT NULL;

-- ── reports (16 §7, §8) ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS register.report_run (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  kind             register.report_kind NOT NULL,
  report_lang      text NOT NULL DEFAULT 'en' CHECK (report_lang IN ('en', 'tr')),
  params           jsonb NOT NULL DEFAULT '{}',
  results          jsonb NOT NULL DEFAULT '{}',
  input_hash       char(64),
  recon_delta_pct  numeric(8,4),                  -- NULL or > 0.5 ⇒ no dollar headline
  document_id      uuid REFERENCES core.document(id),
  url_token_sha256 char(64),
  noindex          boolean NOT NULL DEFAULT true,
  generated_by     uuid REFERENCES auth."user"(id),
  generated_at     timestamptz NOT NULL DEFAULT ops.now(),
  expires_at       timestamptz NOT NULL,          -- generated + 14 days (16 §10.8)
  revoked_at       timestamptz,
  CONSTRAINT report_expiry_after_generation CHECK (expires_at > generated_at)
);
CREATE INDEX IF NOT EXISTS report_run_tenant_idx ON register.report_run (tenant_id, generated_at DESC);

CREATE TABLE IF NOT EXISTS register.report_access (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_run_id uuid NOT NULL REFERENCES register.report_run(id) ON DELETE CASCADE,
  at            timestamptz NOT NULL DEFAULT ops.now(),
  ip_hash       char(64),
  ua_hash       char(64),
  -- lint-schema: allow token_matched whether the report link's token hash matched; a boolean outcome, not a token.
  token_matched boolean NOT NULL
);

-- ── alerts (PRD §2.8) ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS register.alert_rule (
  alert_type       register.alert_type PRIMARY KEY,
  cooldown_hours   int NOT NULL,
  severity_default text NOT NULL,
  buckets          text[] NOT NULL DEFAULT '{}',
  cc_roles         text[] NOT NULL DEFAULT '{}',
  pages_internal   boolean NOT NULL DEFAULT false,
  note             text
);

CREATE TABLE IF NOT EXISTS register.alert (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  commitment_id       uuid REFERENCES register.commitment(id) ON DELETE CASCADE,
  provider_account_id uuid REFERENCES register.provider_account(id) ON DELETE CASCADE,
  alert_type          register.alert_type NOT NULL,
  bucket              text NOT NULL,
  severity            text NOT NULL DEFAULT 'info',
  payload             jsonb NOT NULL DEFAULT '{}',
  fired_at            timestamptz NOT NULL DEFAULT ops.now(),
  suppressed_reason   text CHECK (suppressed_reason IS NULL OR suppressed_reason IN ('open_desk_engagement', 'forecast_low_quality', 'cooldown')),
  acknowledged_at     timestamptz
);
-- Invariant 21: the dedupe key. `commitment_id` is coalesced because `ingest_stale` has none.
CREATE UNIQUE INDEX IF NOT EXISTS alert_dedupe
  ON register.alert (tenant_id, coalesce(commitment_id, core.zero_uuid()), alert_type, bucket);

CREATE TABLE IF NOT EXISTS register.alert_delivery (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alert_id     uuid NOT NULL REFERENCES register.alert(id) ON DELETE CASCADE,
  channel      register.alert_channel NOT NULL,
  recipient    text NOT NULL,
  queued_at    timestamptz NOT NULL DEFAULT ops.now(),
  delivered_at timestamptz,
  status       text NOT NULL DEFAULT 'queued',
  outbox_message_id uuid
);

CREATE TABLE IF NOT EXISTS register.weekly_digest (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  week_start    date NOT NULL,
  scheduled_for timestamptz NOT NULL,             -- Monday 08:00 tenant-local, computed in TS
  body          jsonb NOT NULL DEFAULT '{}',
  sent_at       timestamptz,
  UNIQUE (tenant_id, week_start)
);

-- ── provider-facing aggregates (19 §4 rung 1; k-anonymity is a constraint) ────────────
CREATE TABLE IF NOT EXISTS register.panel_aggregate (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider      register.provider_kind NOT NULL,
  instrument    market.instrument_kind,
  as_of         date NOT NULL,
  tenant_count  int NOT NULL,
  max_tenant_share numeric(5,4) NOT NULL,
  body          jsonb NOT NULL DEFAULT '{}',
  created_at    timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT panel_aggregate_k_anon CHECK (tenant_count >= 5 AND max_tenant_share <= 0.30),
  UNIQUE (provider, instrument, as_of)
);

CREATE TABLE IF NOT EXISTS register.renewal_observation (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider      register.provider_kind NOT NULL,
  cohort        text NOT NULL,
  as_of         date NOT NULL,
  -- lint-schema: allow treated_renewal_rate a renewal RATIO (share of the cohort that renewed), not money.
  treated_renewal_rate numeric(5,4),
  -- lint-schema: allow control_renewal_rate the control arm of the same ratio.
  control_renewal_rate numeric(5,4),
  delta_pp      numeric(8,4),
  n_treated     int NOT NULL,
  n_control     int NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (provider, cohort, as_of)
);
