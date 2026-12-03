-- 0043 · market weekly VALUE for the customer workspace — Layer 0/market + ops. Owner P1
-- (range 00xx). 23 Sep 2026, plan v4.2 §9.3 (money values on the activity chart).
--
-- reapply-after: 0014 — 0014 re-declares ops.refresh_all() with seven refreshes and no stamp,
-- and 0042 (also marked) re-declares it with the stamp but without the refresh below.
-- scripts/db-reset.ts re-runs 0014 and then every marked migration in filename order, so this
-- file lands LAST and its ops.refresh_all() — every refresh 0042 has, plus this one — is the
-- one that stands. Nothing here depends on an object 0014 drops (the matview reads the base
-- tables of 0007), so a re-run of 0014 does not cascade into it; it is DROP-and-CREATE anyway
-- so a re-run always leaves the definition this file states. Idempotent end to end.
--
-- ── Why a matview and not a view over the base tables ──────────────────────────────────
-- The chart reads this beside market.v_weekly_activity (0042), which is matview-backed and
-- stamped by ops.refresh_all(). A live view would disagree with it between two refreshes (a
-- week showing three slices in one and four in the other), and its ops.matview_refresh stamp
-- would be a claim about nothing. Refreshed in the SAME statement as mv_weekly_dashboard, the
-- two agree by construction and one stamp time covers both.
--
-- ── The k-rule (the house k: 0020:311-318, register.panel_aggregate provider_r) ─────────
--   tenant_count >= 5 AND max_tenant_share <= 0.30
-- here, per week × provider × currency: the executed slices come from ≥ 5 distinct sellers
-- (market.listing.tenant_id) AND no one seller's face value exceeds 30 % of the row's face
-- value. The share is compared exactly (panel_aggregate stores it rounded to numeric(5,4),
-- which would let 0.30004 pass; unrounded is the stricter reading of the same rule). A row
-- whose total is not positive has no defined share and is withheld.
--
-- ── Currency ────────────────────────────────────────────────────────────────────────────
-- Face value is Σ units × committed_rate, so it is denominated in the listing's
-- committed_rate_currency — the grain 0014 uses for mv_weekly_dashboard. On every listing the
-- house writes (the wizard, the factories, the seed) it equals settlement_currency; where the
-- two could ever differ, labelling a USD sum as TRY would be a false money figure, so the
-- rate currency is the only honest label for this number.

-- ── 1 · market.mv_weekly_value — STAFF_ONLY ─────────────────────────────────────────────
-- Carries the unwithheld face value and the two k diagnostics. app_tenant holds nothing on it
-- (tests/db/tenant-read-perimeter.test.ts, STAFF_ONLY); 0017's default privileges give
-- app_staff and app_regulator SELECT, stated again below. Never a per-seller row, never a rate.
DROP MATERIALIZED VIEW IF EXISTS market.mv_weekly_value CASCADE;
CREATE MATERIALIZED VIEW market.mv_weekly_value AS
  WITH per_seller AS (
    SELECT date_trunc('week', s.executed_at)::date AS week_start,
           r.provider,
           l.committed_rate_currency::text         AS currency,
           l.tenant_id                             AS seller,
           count(*)                                AS slices,
           sum(s.units * l.committed_rate)         AS face_value
      FROM market.slice s
      JOIN market.listing l ON l.id = s.listing_id
      JOIN market.instrument_rule r ON r.id = l.instrument_rule_id
     WHERE s.executed_at IS NOT NULL
     GROUP BY 1, 2, 3, 4
  )
  SELECT week_start,
         provider,
         currency,
         sum(slices)::int                                                 AS slices_executed,
         sum(face_value)                                                  AS face_value,
         count(*)::int                                                    AS seller_count,
         CASE WHEN sum(face_value) > 0 THEN max(face_value) / sum(face_value) END AS max_seller_share
    FROM per_seller
   GROUP BY 1, 2, 3;

COMMENT ON MATERIALIZED VIEW market.mv_weekly_value IS
  'Plan v4.2 §9.3: executed slices and face value per week × provider × currency, with the k diagnostics (distinct sellers, largest seller share). Staff-only; tenants read market.v_weekly_value.';

REVOKE ALL ON market.mv_weekly_value FROM PUBLIC, app_tenant, app_index;
GRANT SELECT ON market.mv_weekly_value TO app_staff, app_regulator;

-- ── 2 · market.v_weekly_value — REFERENCE for app_tenant ────────────────────────────────
-- Owner-run (NOT security_invoker), the 0042 shape: app_tenant reads the view and nothing
-- behind it. The k-rule lives here, beside the grant that exposes its result. The count is
-- always shown (plan §9.3); the value only inside the bound, else NULL and `withheld`. The
-- diagnostics do not cross: seller_count and max_seller_share stay in the matview. No party,
-- no rate, no tenant_id.
CREATE OR REPLACE VIEW market.v_weekly_value AS
  SELECT week_start,
         provider,
         currency,
         -- The COUNT is withheld with the value (23 Sep 2026, the integration review). Per
         -- currency, a thin book names its seller from the count alone — a week with one TRY
         -- slice is the one TR seller — which is exactly why 0042 sums currency away. The
         -- per-provider weekly count stays readable in market.v_weekly_activity.
         CASE WHEN seller_count >= 5 AND max_seller_share <= 0.30 THEN slices_executed END AS slices_executed,
         CASE WHEN seller_count >= 5 AND max_seller_share <= 0.30 THEN face_value END AS face_value,
         NOT coalesce(seller_count >= 5 AND max_seller_share <= 0.30, false)          AS withheld
    FROM market.mv_weekly_value;

COMMENT ON VIEW market.v_weekly_value IS
  'Plan v4.2 §9.3: executed slices and face value per week × provider × currency, both only where ≥ 5 distinct sellers and no seller above 30 % (the house k, 0020); otherwise both NULL and withheld (a per-currency count alone can name a thin book''s seller). Owner-run over the staff-only matview. REFERENCE for app_tenant.';

REVOKE ALL ON market.v_weekly_value FROM PUBLIC, app_index;
GRANT SELECT ON market.v_weekly_value TO app_tenant, app_staff, app_regulator;

-- ── 3 · ops.refresh_all() — 0042's seven refreshes and stamp, plus mv_weekly_value ──────
-- Same statement, same transaction, same ops.now(): the new matview and the one 0042's view
-- reads are materialised together. The stamp names the matview and the view a tenant reads
-- (the tenant path looks its stamp up by the name of the relation it reads, so no code under
-- lib/queries/market* names a staff-only matview — tests/perimeter/market-weekly-grant.test.ts).
CREATE OR REPLACE FUNCTION ops.refresh_all() RETURNS void AS $$
BEGIN
  REFRESH MATERIALIZED VIEW register.mv_committed_position;
  REFRESH MATERIALIZED VIEW register.mv_consumption_path;
  REFRESH MATERIALIZED VIEW register.mv_stranding;
  REFRESH MATERIALIZED VIEW register.mv_effective_price;
  REFRESH MATERIALIZED VIEW market.mv_market_five;
  REFRESH MATERIALIZED VIEW market.mv_weekly_dashboard;
  REFRESH MATERIALIZED VIEW market.mv_weekly_value;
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

COMMENT ON FUNCTION ops.refresh_all() IS 'Nightly job `nightly_refresh`, run as app_migrator (ADR-17). Stamps ops.matview_refresh at ops.now() (0042, 0043).';
