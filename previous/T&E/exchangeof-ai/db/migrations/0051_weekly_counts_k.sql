-- 0051 · weekly counts: no per-currency count, and no count for the open week
-- — Layer 0/market. Owner SEC2-L7 (range 00xx, assigned by SECURITY-R2 §4.1). 26 Sep 2026.
-- SECURITY-R2 SEC2-042 (CHX-02) and SEC2-043 (CHX-03). Builds on 0045 and redoes neither matview.
--
-- reapply-after: 0014 — 0043 drops market.mv_weekly_value CASCADE and 0045 drops
-- market.mv_weekly_activity_k CASCADE, and each re-creates both views its own way. When
-- scripts/db-reset.ts re-runs 0014 and then every file carrying this marker in filename order,
-- this file lands after 0042, 0043 and 0045, so its definitions are the ones that stand. Every
-- statement is idempotent (DROP VIEW IF EXISTS then CREATE; GRANT/REVOKE; COMMENT).
--
-- ── THE DEFECTS ─────────────────────────────────────────────────────────────────────────
--   SEC2-042. 0045 judges the two counts by different shares. The week × provider total in
--     market.v_weekly_activity uses the largest seller's share of the SLICES. The per-currency
--     count in market.v_weekly_value uses the largest seller's share of the VALUE. So one
--     seller can hold 71 % of a week's slices at 23 % of its value: the total is withheld and
--     the per-currency count prints it anyway (and with two currencies the per-currency counts
--     add up to the withheld total). No page renders that column: the Market sheet takes its
--     count from market.v_weekly_activity.
--   SEC2-043. The open (current) week's count is published and refreshed every night. Tonight's
--     count minus last night's is one business day's executed transfers for a provider, and on a
--     day only one seller traded that is one seller's daily count. 0045 already withholds the
--     open week's VALUE for the same reason.
--
-- ── THE RULE ───────────────────────────────────────────────────────────────────────────
--   · market.v_weekly_value has no count column. It keeps week, provider, currency, the value
--     (0045's k per currency row, NULL for the open week, three significant figures) and the
--     withheld flag. The one weekly count a tenant reads is market.v_weekly_activity's.
--   · market.v_weekly_activity prints no count for the open week: NULL, as for a week that
--     fails the k, so the chart keeps its place and draws a gap. The count appears once the
--     week has closed, under the same k as every other week.
--   The open week is the current ISO week at the business clock, the Monday arithmetic 0045
--   and lib/queries/market/activity.ts already share.
--
-- Nothing else moves: the matviews, their refresh (ops.refresh_all(), 0045) and its stamps
-- are unchanged, and so are the grants (REFERENCE for app_tenant, closed to app_index).

-- ── 1 · market.v_weekly_value — the value per currency, without a count ─────────────────
-- DROP + CREATE: a column goes, which CREATE OR REPLACE cannot do. Nothing depends on this
-- view (no DROP … CASCADE: if something did, this file should fail rather than take it too).
DROP VIEW IF EXISTS market.v_weekly_value;
CREATE VIEW market.v_weekly_value AS
  WITH open_week AS (
    SELECT ops.today() - (extract(isodow FROM ops.today())::int - 1) AS monday
  )
  SELECT v.week_start,
         v.provider,
         v.currency,
         CASE WHEN v.seller_count >= 5 AND v.max_seller_share <= 0.30 AND v.week_start < o.monday
              THEN round(v.face_value, 2 - floor(log(v.face_value))::int) END AS face_value,
         NOT coalesce(v.seller_count >= 5 AND v.max_seller_share <= 0.30, false) AS withheld
    FROM market.mv_weekly_value v
    CROSS JOIN open_week o;

COMMENT ON VIEW market.v_weekly_value IS
  'Plan v4.2 §9.3; SECURITY-R1 SEC-021; SECURITY-R2 SEC2-042 (0051): face value per week × provider × currency, only where ≥ 5 distinct sellers and no seller above 30 % of the value (the house k), else NULL and withheld; also NULL for the open (current) week; rounded to three significant figures. No count: the weekly count is market.v_weekly_activity''s alone. Owner-run over the staff-only matview. REFERENCE for app_tenant.';

REVOKE ALL ON market.v_weekly_value FROM PUBLIC, app_index;
GRANT SELECT ON market.v_weekly_value TO app_tenant, app_staff, app_regulator;

-- ── 2 · market.v_weekly_activity — the count, never for the open week ───────────────────
-- 0045's columns and k, plus the open-week clause. DROP + CREATE for the reason 0045 gives.
DROP VIEW IF EXISTS market.v_weekly_activity;
CREATE VIEW market.v_weekly_activity AS
  WITH open_week AS (
    SELECT ops.today() - (extract(isodow FROM ops.today())::int - 1) AS monday
  )
  SELECT a.week_start,
         a.provider,
         CASE WHEN a.week_start < o.monday
               AND a.seller_count >= 5 AND a.max_seller_share <= 0.30
               AND NOT EXISTS (
                     SELECT 1 FROM market.mv_weekly_value v
                      WHERE v.week_start = a.week_start AND v.provider = a.provider
                        AND NOT coalesce(v.seller_count >= 5 AND v.max_seller_share <= 0.30, false))
              THEN a.slices_executed END AS slices_executed
    FROM market.mv_weekly_activity_k a
    CROSS JOIN open_week o;

COMMENT ON VIEW market.v_weekly_activity IS
  'Plan v4.1 §4.1; SECURITY-R1 SEC-021 / F-4; SECURITY-R2 SEC2-043 (0051): executed slices per week per provider — the count only for a CLOSED week whose slices come from ≥ 5 distinct sellers, none above 30 %, AND whose every currency row clears its own k; otherwise NULL (the open week always). Owner-run over staff-only matviews. REFERENCE for app_tenant.';

REVOKE ALL ON market.v_weekly_activity FROM PUBLIC, app_index;
GRANT SELECT ON market.v_weekly_activity TO app_tenant, app_staff, app_regulator;
