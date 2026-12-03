-- 0045 · weekly activity: the house k on the COUNT, no complementary total, no open-week value
-- — Layer 0/market + ops. Owner SEC-L5 (range 00xx, assigned by SECURITY-R1 §4). 24 Sep 2026.
-- SECURITY-R1 SEC-021; CHARTS-SPEC §0.1 F-4.
--
-- reapply-after: 0014 — 0014 re-creates mv_weekly_dashboard with DROP … CASCADE and re-declares
-- ops.refresh_all() with seven refreshes; 0042 then re-declares market.v_weekly_activity over
-- that matview (CREATE OR REPLACE, the same three columns this file keeps, so it succeeds) and
-- 0043 drops mv_weekly_value CASCADE and re-creates market.v_weekly_value its own way.
-- scripts/db-reset.ts re-runs 0014 and then every file carrying this marker in filename order,
-- so this file lands after 0042 and 0043 and its definitions are the ones that stand. Every
-- statement is idempotent (DROP … IF EXISTS then CREATE; CREATE OR REPLACE; GRANT/REVOKE).
--
-- ── THE DEFECT (scratch/flows/weekly-diff.mjs) ──────────────────────────────────────────
--   1. COMPLEMENTARY DISCLOSURE (F-4). 0042 prints the week × provider count with currency
--      summed away and no k; 0043 withholds a failing currency row but prints the passing
--      one's count. total − passing = the withheld currency's count: a week with one TRY
--      seller names that seller's trades.
--   2. NO k ON THE COUNT. A week with one seller prints that seller's weekly volume to every
--      market seat, NDA or not.
--   3. NIGHTLY DIFFERENCING OF THE OPEN WEEK. The matviews refresh nightly; the current week's
--      value moves by exactly one slice's units × committed rate from one night to the next —
--      the NDA-gated number, one trade at a time.
--
-- ── THE RULE (the house k: 0020:311-318, ≥ 5 distinct sellers AND no seller above 30 %) ──
--   · market.v_weekly_activity — the week × provider count prints only when (a) the week's
--     executed slices come from ≥ 5 distinct sellers and no seller holds more than 30 % of the
--     slices, AND (b) every currency row of that week × provider clears its own k in
--     market.mv_weekly_value. Otherwise NULL. (b) is what closes F-4: a total is never printed
--     beside a withheld part, so there is nothing to subtract.
--   · market.v_weekly_value — unchanged columns and the same k per currency row; the value is
--     additionally NULL for the OPEN week (the current ISO week at the business clock), and a
--     published value is rounded to three significant figures. The count of a passing row
--     stays (count only for the open week).
--   The column sets of both views are exactly what 0042/0043 declared, so every reader
--   (lib/queries/market-buyer/instruments.ts weeklyActivity, lib/queries/market/activity.ts
--   weeklyValueIn) keeps its shape; what changes is which cells are NULL.
--
-- ── Why a second staff-only matview ────────────────────────────────────────────────────
-- The count's k is over DISTINCT SELLERS per week × provider, across currencies — a grain
-- neither mv_weekly_dashboard (no seller) nor mv_weekly_value (per currency) carries. It is
-- refreshed in the same statement as mv_weekly_value, so the two agree by construction and
-- the existing `market.v_weekly_activity` stamp covers it (no new ops.matview_refresh row: the
-- tenant path looks a stamp up by the relation it reads, and it never reads this one).

-- ── 1 · market.mv_weekly_activity_k — STAFF_ONLY ────────────────────────────────────────
DROP MATERIALIZED VIEW IF EXISTS market.mv_weekly_activity_k CASCADE;
CREATE MATERIALIZED VIEW market.mv_weekly_activity_k AS
  WITH per_seller AS (
    SELECT date_trunc('week', s.executed_at)::date AS week_start,
           r.provider,
           l.tenant_id                             AS seller,
           count(*)                                AS slices
      FROM market.slice s
      JOIN market.listing l ON l.id = s.listing_id
      JOIN market.instrument_rule r ON r.id = l.instrument_rule_id
     WHERE s.executed_at IS NOT NULL
     GROUP BY 1, 2, 3
  )
  SELECT week_start,
         provider,
         sum(slices)::int                          AS slices_executed,
         count(*)::int                             AS seller_count,
         max(slices)::numeric / sum(slices)        AS max_seller_share
    FROM per_seller
   GROUP BY 1, 2;

COMMENT ON MATERIALIZED VIEW market.mv_weekly_activity_k IS
  'SECURITY-R1 SEC-021: executed slices per week × provider with the count''s k diagnostics (distinct sellers, largest seller''s share of the slices). Staff-only; tenants read market.v_weekly_activity.';

REVOKE ALL ON market.mv_weekly_activity_k FROM PUBLIC, app_tenant, app_index;
GRANT SELECT ON market.mv_weekly_activity_k TO app_staff, app_regulator;

-- ── 2 · market.v_weekly_value — REFERENCE for app_tenant (0043's columns, exactly) ──────
-- Owner-run, NOT security_invoker (the 0042/0043 shape): app_tenant reads the view and
-- nothing behind it. DROP + CREATE, never CREATE OR REPLACE: 0043 re-runs on db:reset and
-- this definition must replace whatever it left, whatever that was.
DROP VIEW IF EXISTS market.v_weekly_value;
CREATE VIEW market.v_weekly_value AS
  WITH open_week AS (
    -- The Monday of the current ISO week at the business clock — the window arithmetic
    -- lib/queries/market/activity.ts already uses, so the reader and the view agree.
    SELECT ops.today() - (extract(isodow FROM ops.today())::int - 1) AS monday
  )
  SELECT v.week_start,
         v.provider,
         v.currency,
         CASE WHEN v.seller_count >= 5 AND v.max_seller_share <= 0.30 THEN v.slices_executed END AS slices_executed,
         -- Three significant figures: a published weekly value is a magnitude, not a ledger
         -- line, and a rounded value cannot be differenced back into one trade. The open week
         -- publishes no value at all (count only) — its value is final only once it closes.
         CASE WHEN v.seller_count >= 5 AND v.max_seller_share <= 0.30 AND v.week_start < o.monday
              THEN round(v.face_value, 2 - floor(log(v.face_value))::int) END AS face_value,
         NOT coalesce(v.seller_count >= 5 AND v.max_seller_share <= 0.30, false) AS withheld
    FROM market.mv_weekly_value v
    CROSS JOIN open_week o;

COMMENT ON VIEW market.v_weekly_value IS
  'Plan v4.2 §9.3; SECURITY-R1 SEC-021: executed slices and face value per week × provider × currency, both only where ≥ 5 distinct sellers and no seller above 30 % (the house k), else NULL and withheld; the value is also NULL for the open (current) week and is rounded to three significant figures. Owner-run over the staff-only matview. REFERENCE for app_tenant.';

REVOKE ALL ON market.v_weekly_value FROM PUBLIC, app_index;
GRANT SELECT ON market.v_weekly_value TO app_tenant, app_staff, app_regulator;

-- ── 3 · market.v_weekly_activity — REFERENCE for app_tenant (0042's columns, exactly) ───
DROP VIEW IF EXISTS market.v_weekly_activity;
CREATE VIEW market.v_weekly_activity AS
  SELECT a.week_start,
         a.provider,
         CASE WHEN a.seller_count >= 5 AND a.max_seller_share <= 0.30
               AND NOT EXISTS (
                     SELECT 1 FROM market.mv_weekly_value v
                      WHERE v.week_start = a.week_start AND v.provider = a.provider
                        AND NOT coalesce(v.seller_count >= 5 AND v.max_seller_share <= 0.30, false))
              THEN a.slices_executed END AS slices_executed
    FROM market.mv_weekly_activity_k a;

COMMENT ON VIEW market.v_weekly_activity IS
  'Plan v4.1 §4.1; SECURITY-R1 SEC-021 / F-4: executed slices per week per provider — the count only where the week''s slices come from ≥ 5 distinct sellers, none above 30 %, AND every currency row of the week clears its own k (a total is never printed beside a withheld part); otherwise NULL. Owner-run over staff-only matviews. REFERENCE for app_tenant.';

REVOKE ALL ON market.v_weekly_activity FROM PUBLIC, app_index;
GRANT SELECT ON market.v_weekly_activity TO app_tenant, app_staff, app_regulator;

-- ── 4 · ops.refresh_all() — 0043's refreshes and stamps, plus mv_weekly_activity_k ──────
-- Same statement, same transaction, same ops.now(): the three weekly matviews are
-- materialised together. The stamp list is 0043's, unchanged (see the header).
CREATE OR REPLACE FUNCTION ops.refresh_all() RETURNS void AS $$
BEGIN
  REFRESH MATERIALIZED VIEW register.mv_committed_position;
  REFRESH MATERIALIZED VIEW register.mv_consumption_path;
  REFRESH MATERIALIZED VIEW register.mv_stranding;
  REFRESH MATERIALIZED VIEW register.mv_effective_price;
  REFRESH MATERIALIZED VIEW market.mv_market_five;
  REFRESH MATERIALIZED VIEW market.mv_weekly_dashboard;
  REFRESH MATERIALIZED VIEW market.mv_weekly_value;
  REFRESH MATERIALIZED VIEW market.mv_weekly_activity_k;
  REFRESH MATERIALIZED VIEW desk.mv_pipeline;

  INSERT INTO ops.matview_refresh (relation, refreshed_at)
  SELECT unnest(ARRAY[
           'register.mv_committed_position',
           'register.mv_consumption_path',
           'register.mv_stranding',
           'register.mv_effective_price',
           'market.mv_market_five',
           'market.mv_weekly_dashboard',
           'market.mv_weekly_value',
           'desk.mv_pipeline',
           'market.v_weekly_activity',
           'market.v_weekly_value'
         ]), ops.now()
  ON CONFLICT (relation) DO UPDATE SET refreshed_at = EXCLUDED.refreshed_at;
END $$ LANGUAGE plpgsql;

COMMENT ON FUNCTION ops.refresh_all() IS 'Nightly job `nightly_refresh`, run as app_migrator (ADR-17). Stamps ops.matview_refresh at ops.now() (0042, 0043); refreshes mv_weekly_activity_k in the same statement (0045).';
