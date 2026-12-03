-- 1000 · admin feature flags — Layer 0/ops. Owner P5-I (admin).
-- Corpus: P5I-admin-dashboards.md build item 1 ("/admin/flags (feature flags table: mfa,
-- market_mode_3, csv_only, demo_clock, demo_switch)"); ADR-17 (demo_clock/demo_switch are
-- the same two switches lib/auth/demo.ts and adapters/mock/clock.ts already gate on
-- MOCK_CLOCK / NODE_ENV — this table is the operator-visible record of intent, not a
-- second source of truth: the env vars still gate at runtime, this table is what the
-- founder sees and can note against in a walkthrough).
--
-- Global — a flag is a platform switch, not a tenant's — same footing as
-- market.instrument_rule and desk.provider_record: no tenant_id, no RLS, a plain GRANT.
-- Read is granted to every runtime role (a flag like `csv_only` gates behaviour any area
-- might need to check); write is staff-only (`ops_admin` via the `admin.flags` permission).

CREATE TABLE IF NOT EXISTS ops.feature_flag (
  -- lint-schema: allow key a flag NAME ('mfa', 'csv_only', …), never a credential
  key         text PRIMARY KEY,
  enabled     boolean NOT NULL DEFAULT false,
  note        text,
  updated_by  uuid REFERENCES auth."user"(id),
  updated_at  timestamptz NOT NULL DEFAULT ops.now()
);

COMMENT ON TABLE ops.feature_flag IS
  'P5I-admin-dashboards.md: the operator-visible flag table for /admin/flags. Seeded keys: mfa, market_mode_3, csv_only, demo_clock, demo_switch. A flag here is advisory/visible-intent for demo_clock and demo_switch (the actual gate is MOCK_CLOCK / NODE_ENV, which a database row cannot change) and load-bearing for mfa/market_mode_3/csv_only once a consuming package reads it — none does yet in this wave (see P5-I''s report).';

GRANT SELECT ON ops.feature_flag TO app_tenant, app_staff, app_index, app_regulator;
GRANT INSERT, UPDATE ON ops.feature_flag TO app_staff;
