-- 0014 · materialised views, their tenant-scoped wrappers, and the schema-level rule seeds.
-- Owner P1. Corpus: integrity.md §1.10 (the seven views) · 20 §6 (fee schedule) ·
-- PRD §2.8 (alert cooldowns) · 06-v2 §1 (subscription tiers) · 16 §6 (methodology params) ·
-- ADR-09 (the role catalogue).
--
-- A materialised view cannot carry a policy, so each one is read through a wrapper view
-- that filters on core.current_tenant(); the matview itself is granted to app_staff and
-- app_regulator only. The nightly job refreshes them as app_migrator, which has the
-- `migrator_all` policy from 0013 and therefore sees the rows it is aggregating.

-- ── register ──────────────────────────────────────────────────────────────────────────
DROP MATERIALIZED VIEW IF EXISTS register.mv_committed_position CASCADE;
CREATE MATERIALIZED VIEW register.mv_committed_position AS
  SELECT c.tenant_id,
         c.kind,
         c.model_locked,
         CASE
           WHEN c.ends_on - ops.today() <= 30  THEN '30'
           WHEN c.ends_on - ops.today() <= 60  THEN '60'
           WHEN c.ends_on - ops.today() <= 90  THEN '90'
           WHEN c.ends_on - ops.today() <= 180 THEN '180'
           ELSE '365'
         END                                   AS bucket,
         c.currency,
         count(*)                              AS commitments,
         sum(c.amount)                         AS committed_amount,
         sum(c.amount_usd_ref)                 AS committed_amount_usd_ref,
         min(c.data_quality::text)             AS data_quality,
         round(100.0 * count(*) FILTER (WHERE c.data_quality = 'verified') / nullif(count(*), 0), 2) AS completeness_pct
    FROM register.commitment c
   WHERE NOT EXISTS (SELECT 1 FROM register.commitment ch WHERE ch.parent_commitment_id = c.id)
   GROUP BY 1, 2, 3, 4, 5;

DROP MATERIALIZED VIEW IF EXISTS register.mv_consumption_path CASCADE;
CREATE MATERIALIZED VIEW register.mv_consumption_path AS
  SELECT u.tenant_id,
         u.occurred_on,
         u.provider,
         u.currency,
         sum(u.cost)         AS cost,
         sum(u.cost_usd_ref) AS cost_usd_ref,
         sum(u.dtok)         AS dtok,
         min(u.data_quality::text) AS data_quality,
         round(100.0 * count(*) FILTER (WHERE u.class IS NOT NULL) / nullif(count(*), 0), 2) AS completeness_pct
    FROM register.usage_line_current u
   GROUP BY 1, 2, 3, 4;

DROP MATERIALIZED VIEW IF EXISTS register.mv_stranding CASCADE;
CREATE MATERIALIZED VIEW register.mv_stranding AS
  SELECT DISTINCT ON (f.commitment_id)
         f.tenant_id, f.commitment_id, f.as_of, f.stranded_p10, f.stranded_p50, f.stranded_p90,
         f.currency, f.p_strand, f.lock_date, f.exhaustion_date_p50, f.quality, f.model_version,
         f.quality::text AS data_quality,
         CASE WHEN f.quality = 'insufficient_history' THEN 0 ELSE 100 END::numeric(5,2) AS completeness_pct
    FROM register.stranding_forecast f
   ORDER BY f.commitment_id, f.as_of DESC, f.computed_at DESC;

DROP MATERIALIZED VIEW IF EXISTS register.mv_effective_price CASCADE;
CREATE MATERIALIZED VIEW register.mv_effective_price AS
  SELECT u.tenant_id,
         u.provider,
         coalesce(u.model, '(unattributed)') AS model,
         coalesce(u.team_ref, '(unattributed)') AS team,
         u.currency,
         sum(u.cost_usd_ref)                                        AS cost_usd_ref,
         sum(u.dtok)                                                AS dtok,
         CASE WHEN sum(u.dtok) > 0 THEN sum(u.cost_usd_ref) / (sum(u.dtok) / 1000000.0) END AS effective_rate_per_m_dtok,
         sum(u.quantity) FILTER (WHERE u.class = 'input_cache_read') AS cache_read_qty,
         sum(u.quantity) FILTER (WHERE u.class = 'output_reasoning') AS reasoning_qty,
         min(u.data_quality::text)                                   AS data_quality,
         round(100.0 * count(*) FILTER (WHERE u.dtok IS NOT NULL) / nullif(count(*), 0), 2) AS completeness_pct
    FROM register.usage_line_current u
   GROUP BY 1, 2, 3, 4, 5;

-- ── market ────────────────────────────────────────────────────────────────────────────
-- The five numbers the desk reads every week (20 §11).
DROP MATERIALIZED VIEW IF EXISTS market.mv_market_five CASCADE;
CREATE MATERIALIZED VIEW market.mv_market_five AS
  SELECT ops.today()                                                        AS as_of,
         count(*) FILTER (WHERE l.state = 'listed')                          AS listings_attested,
         count(s.id) FILTER (WHERE s.state = 'matched')                      AS slices_matched,
         count(s.id) FILTER (WHERE s.state = 'consented')                    AS slices_consented,
         count(s.id) FILTER (WHERE s.state IN ('executed', 'settled', 'printed')) AS slices_executed,
         count(s.id) FILTER (WHERE s.state = 'printed')                      AS slices_printed,
         'measured'::text                                                    AS data_quality,
         100.00::numeric(5,2)                                                AS completeness_pct
    FROM market.listing l
    LEFT JOIN market.slice s ON s.listing_id = l.id;

DROP MATERIALIZED VIEW IF EXISTS market.mv_weekly_dashboard CASCADE;
CREATE MATERIALIZED VIEW market.mv_weekly_dashboard AS
  SELECT date_trunc('week', s.executed_at)::date          AS week_start,
         r.provider,
         count(*)                                          AS slices_executed,
         sum(s.units * l.committed_rate)                   AS executed_face_value,
         l.committed_rate_currency                         AS currency,
         percentile_cont(0.5) WITHIN GROUP (ORDER BY cr.days_to_consent) AS median_days_to_consent,
         count(*) FILTER (WHERE s.printed_at IS NOT NULL)  AS prints,
         'measured'::text                                  AS data_quality,
         100.00::numeric(5,2)                              AS completeness_pct
    FROM market.slice s
    JOIN market.listing l ON l.id = s.listing_id
    JOIN market.instrument_rule r ON r.id = l.instrument_rule_id
    LEFT JOIN market.consent_request cr ON cr.slice_id = s.id
   WHERE s.executed_at IS NOT NULL
   GROUP BY 1, 2, 5;

-- ── desk ──────────────────────────────────────────────────────────────────────────────
DROP MATERIALIZED VIEW IF EXISTS desk.mv_pipeline CASCADE;
CREATE MATERIALIZED VIEW desk.mv_pipeline AS
  SELECT d.stage,
         d.play,
         count(*)                         AS deals,
         sum(d.baseline_stranded)         AS baseline_stranded,
         sum(d.realised_stranded)         AS realised_stranded,
         d.baseline_currency              AS currency,
         'measured'::text                 AS data_quality,
         round(100.0 * count(*) FILTER (WHERE d.baseline_forecast_id IS NOT NULL) / nullif(count(*), 0), 2) AS completeness_pct
    FROM desk.deal d
   GROUP BY 1, 2, 6;

-- ── the wrappers a tenant reads (the matview itself is never granted to app_tenant) ────
CREATE OR REPLACE VIEW register.v_committed_position AS
  SELECT * FROM register.mv_committed_position WHERE tenant_id = core.current_tenant();
CREATE OR REPLACE VIEW register.v_consumption_path AS
  SELECT * FROM register.mv_consumption_path WHERE tenant_id = core.current_tenant();
CREATE OR REPLACE VIEW register.v_stranding AS
  SELECT * FROM register.mv_stranding WHERE tenant_id = core.current_tenant();
CREATE OR REPLACE VIEW register.v_effective_price AS
  SELECT * FROM register.mv_effective_price WHERE tenant_id = core.current_tenant();

GRANT SELECT ON register.v_committed_position, register.v_consumption_path,
                register.v_stranding, register.v_effective_price TO app_tenant;
GRANT SELECT ON register.mv_committed_position, register.mv_consumption_path,
                register.mv_stranding, register.mv_effective_price,
                market.mv_market_five, market.mv_weekly_dashboard, desk.mv_pipeline
  TO app_staff, app_regulator;

CREATE OR REPLACE FUNCTION ops.refresh_all() RETURNS void AS $$
BEGIN
  REFRESH MATERIALIZED VIEW register.mv_committed_position;
  REFRESH MATERIALIZED VIEW register.mv_consumption_path;
  REFRESH MATERIALIZED VIEW register.mv_stranding;
  REFRESH MATERIALIZED VIEW register.mv_effective_price;
  REFRESH MATERIALIZED VIEW market.mv_market_five;
  REFRESH MATERIALIZED VIEW market.mv_weekly_dashboard;
  REFRESH MATERIALIZED VIEW desk.mv_pipeline;
END $$ LANGUAGE plpgsql;

COMMENT ON FUNCTION ops.refresh_all() IS 'Nightly job `nightly_refresh`, run as app_migrator (ADR-17).';

-- ══════════════════════════════════════════════════════════════════════════════════════
-- Rule seeds — the rows that are part of the schema, not part of a scenario.
-- db/seed/reference.ts seeds the DATA (price points, instruments, FX); these are the RULES.
-- ══════════════════════════════════════════════════════════════════════════════════════

-- ── the role catalogue (ADR-09); lib/auth/roles.ts is the TypeScript mirror ───────────
INSERT INTO core.org_role (org_type, role, description) VALUES
  ('customer', 'owner',            'Creates the org, connects and revokes sources, signs the subscription'),
  ('customer', 'admin',            'Members, roles, settings'),
  ('customer', 'finops',           'Commitments, reports, alert preferences'),
  ('customer', 'finance',          'The CFO view; receives strand_risk_critical; reviews lease assessments'),
  ('customer', 'engineer',         'Cache and reasoning detail, invocation logging'),
  ('customer', 'viewer',           'Read-only'),
  ('customer', 'signing_officer',  'Signs provenance declarations, the finality acknowledgement, the baseline countersign'),
  ('customer', 'buyer_officer',    'Accepts quotes, funds a match, holds the payment method'),
  ('customer', 'auditor_ro',       'The customer''s own auditor, read-only'),
  ('provider', 'account_owner',    'The consent authority: signs the consent instrument or the refusal'),
  ('provider', 'provider_engineer','Confirms the three execution operations'),
  ('provider', 'provider_viewer',  'Read-only on consent requests addressed to this org'),
  ('te_staff', 'desk',             'Deals, desk transitions, matches, consent requests, waitlist approval'),
  ('te_staff', 'desk_lead',        'Desk, plus the broker-not-principal attestation'),
  ('te_staff', 'compliance',       'KYB, screens, sanction events, seller and settlement halts, screen reviews'),
  ('te_staff', 'head_compliance',  'Compliance, plus halting index publication'),
  ('te_staff', 'ops_admin',        'Instrument rules, fee schedule, the dev clock, audited impersonation'),
  ('te_staff', 'officer_ceo',      'Any halt scope (08 §11)'),
  ('te_staff', 'officer_cto',      'Any halt scope (08 §11)'),
  ('te_staff', 'officer_fin',      'Any halt scope; the settlement revenue owner'),
  ('benchmark_admin', 'index_admin',          'Print entry, publication, revision, holds'),
  ('benchmark_admin', 'index_analyst',        'Assessment and attribution, no publication'),
  ('benchmark_admin', 'oversight_member',     'Minuted decisions, methodology approval'),
  ('benchmark_admin', 'oversight_independent','Oversight, independent of the venue and the panel'),
  ('regulator_readonly', 'reader',            'SELECT across every schema; writes nothing')
ON CONFLICT DO NOTHING;

-- ── subscription tiers (06-v2 §1). The floor function in 0004 reads from this table's
--    numbers; they are kept here as data so the billing page is not a hard-coded list. ──
CREATE TABLE IF NOT EXISTS core.subscription_tier_spec (
  tier           core.subscription_tier PRIMARY KEY,
  floor_fee      numeric(20,6) NOT NULL,
  currency       char(3) NOT NULL DEFAULT 'USD',
  bps            int NOT NULL DEFAULT 0,
  sum_cap_usd    numeric(20,6),
  annual_min_usd numeric(20,6),
  connectors_cap int,
  refresh        text NOT NULL,
  note           text
);

INSERT INTO core.subscription_tier_spec (tier, floor_fee, bps, sum_cap_usd, annual_min_usd, connectors_cap, refresh, note) VALUES
  ('scan',       0,    0, NULL,      NULL,   1,    'once',   '30 days, one report'),
  ('team',       1500, 0, 750000,    NULL,   3,    'weekly', NULL),
  ('business',   3500, 12, 5000000,  NULL,   12,   'daily',  '12 bps above the cap'),
  ('enterprise', 8500, 8,  NULL,     150000, NULL, 'daily',  'floor 8,500/mo, 8 bps, 150,000/yr minimum')
ON CONFLICT (tier) DO NOTHING;

GRANT SELECT ON core.subscription_tier_spec TO app_tenant, app_staff, app_regulator;

-- ── fee schedule (20 §6; the rates are a [FOUNDER INPUT], tagged EST) ─────────────────
INSERT INTO market.fee_schedule (code, price_mode, market_form, seller_rate, buyer_rate, buyer_requires_guarantee, provider_share_cap, flat_amount_usd, engine, provenance_tag, note, effective_from) VALUES
  ('assignment_desk',    'desk',   'assignment', 0.10, 0.00, false, NULL, NULL, 'face_value',   'EST', '10% of face value from the seller; nothing from the buyer (20 §6)', '2026-01-01T00:00:00Z'),
  ('assignment_rfq',     'rfq',    'assignment', 0.08, 0.00, false, NULL, NULL, 'face_value',   'EST', '8/0 once an instrument reaches the RFQ thresholds', '2026-01-01T00:00:00Z'),
  ('assignment_posted',  'posted', 'assignment', 0.08, 0.02, true,  NULL, NULL, 'face_value',   'EST', '8/2 — the buyer fee exists only where the buyer guarantee does', '2026-01-01T00:00:00Z'),
  ('provider_share_cap', NULL,     'assignment', NULL, NULL, false, 0.50, NULL, 'face_value',   'EST', 'A provider revenue share never exceeds half the seller fee, and only at native depth (19 §4 rung 5)', '2026-01-01T00:00:00Z'),
  ('withdrawn_after_match', NULL,  'assignment', NULL, NULL, false, NULL, 500,  'face_value',   'EST', 'The buyer''s documented costs when a seller withdraws after a match — 20 §3 says "a flat fee" and does not say how much (ADR-18)', '2026-01-01T00:00:00Z'),
  ('standardised_posted','posted', 'standardised', 0.08, 0.02, true, NULL, NULL, 'notional_take','EST', '2·2 hook: the engine throws NotImplemented in v0', '2026-01-01T00:00:00Z'),
  ('standardised_rfq',   'rfq',    'standardised', 0.08, 0.00, false, NULL, NULL, 'notional_take','EST', '2·2 hook', '2026-01-01T00:00:00Z')
ON CONFLICT DO NOTHING;

-- ── alert cooldowns (PRD §2.8; integrity.md §3.12) ────────────────────────────────────
INSERT INTO register.alert_rule (alert_type, cooldown_hours, severity_default, buckets, cc_roles, pages_internal, note) VALUES
  ('strand_risk_opened',   336, 'warning',  ARRAY['opened'],                                          '{}',          false, '14 days'),
  ('strand_risk_critical', 168, 'critical', ARRAY['critical'],                                        ARRAY['finance'], false, '7 days; CCs the finance role'),
  ('strand_lock_imminent', 8760,'critical', ARRAY['lock'],                                            '{}',          false, 'Once, then it lives in the weekly digest'),
  ('commitment_expiring',  24,  'info',     ARRAY['T-90','T-60','T-30','T-14','T-7','cliff-90','cliff-30','cliff-7'], '{}', false, 'One per milestone; the Azure policy cliff is a bucket, not a ninth type (integrity.md §5 choice 7)'),
  ('run_rate_break',       72,  'warning',  ARRAY['break'],                                           '{}',          false, '3 days'),
  ('price_change_detected',0,   'info',     ARRAY['event'],                                           '{}',          false, 'Once per price event'),
  ('ingest_stale',         24,  'warning',  ARRAY['stale'],                                           '{}',          true,  'Also pages ops.internal_alert'),
  ('substitution_signal',  168, 'info',     ARRAY['signal'],                                          '{}',          false, '7 days')
ON CONFLICT (alert_type) DO NOTHING;

-- ── methodology v0 (16 §6; 20 §5) ─────────────────────────────────────────────────────
-- Every parameter the index arithmetic uses, signed as one object. The outlier band is the
-- only [EST] in here and it can move only through an oversight decision (ADR-16).
INSERT INTO index.methodology (version, params, effective_from, consultation_days) VALUES
  ('ref-v0', jsonb_build_object(
      'dtok', jsonb_build_object(
        'base_weight', jsonb_build_object(
          'input_uncached', 1.00, 'input_cache_write_5m', 1.25, 'input_cache_write_1h', 2.00,
          'input_cache_read', 0.10, 'output_visible', 1.00, 'output_reasoning', 1.00,
          'embedding_input', 0.05, 'image_input', 0, 'audio_second', 0,
          'tool_call_metered', 0, 'container_hour', 0),
        'r_out', jsonb_build_object('G1', 5.0, 'G2', 5.0, 'G3', 4.0, 'G4', 3.0),
        'rho', 4.0,
        'batch_multiplier', 0.50,
        'long_context_multiplier', 2.00),
      'thresholds', jsonb_build_object('n_tx', 5, 'n_pairs', 3, 'max_pair_share', 0.40, 'max_contributor_share', 0.30),
      'outlier_band', 0.30,
      'outlier_band_provenance', 'EST',
      'revision_hours', 48,
      'consultation_days', 60,
      'version_note', 'ref-v0 — seeded by migration 0014; changes require an accepted oversight decision (ADR-16)'
    ), '2026-01-01T00:00:00Z', 60)
ON CONFLICT (version) DO NOTHING;
