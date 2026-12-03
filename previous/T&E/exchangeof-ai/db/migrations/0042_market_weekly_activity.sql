-- 0042 · market weekly activity for the customer workspace — Layer 0/market + ops. Owner P1
-- (range 00xx). 22 Sep 2026, plan v4.1 §4.1 (the Market workspace's activity chart, §1.1).
--
-- reapply-after: 0014 — 0014 re-creates mv_weekly_dashboard with DROP … CASCADE (which drops
-- the view below) and re-declares ops.refresh_all() without the stamp. scripts/db-reset.ts
-- re-runs 0014 on every reset, so it re-runs every migration carrying this marker right after.
-- Everything here is therefore idempotent (CREATE OR REPLACE, IF NOT EXISTS, GRANT).
--
-- ── 1 · market.v_weekly_activity ─────────────────────────────────────────────────────────
-- Owner-run over the STAFF_ONLY matview `market.mv_weekly_dashboard` — the 0014:123-133
-- shape (`register.v_*` over `register.mv_*`): the view is NOT security_invoker, because
-- app_tenant holds no grant on the matview and must not gain one (the matview carries face
-- value and currency; tests/db/tenant-read-perimeter.test.ts keeps it STAFF_ONLY). The view
-- runs as its owner (app_migrator) and exposes exactly three columns.
--
-- Perimeter class: REFERENCE. No party, no rate, no tenant_id, no currency — counts only.
--
-- Why counts only. Face value = Σ units × committed_rate, and a divisible listing carves
-- several slices from one rate, so a weekly face value next to its count reveals the rate a
-- seller committed at; "five slices" alone hides nothing (it is the same count every board
-- row already implies). Currency is part of the matview's grain (0014: GROUP BY 1, 2, 5),
-- and a thin TRY book names the one TR seller in it. The house k is sellers ≥ 5 ∧ share ≤
-- 30% (0020:311-318); a later migration adding count(DISTINCT l.tenant_id) and the max
-- seller share to the matview is the only honest route to showing face value, and it is not
-- in this plan. Summing over currency here (GROUP BY week, provider) is what drops it.
CREATE OR REPLACE VIEW market.v_weekly_activity AS
  SELECT week_start, provider, sum(slices_executed)::int AS slices_executed
    FROM market.mv_weekly_dashboard
   GROUP BY 1, 2;

COMMENT ON VIEW market.v_weekly_activity IS
  'Plan v4.1 §4.1: executed slices per week per provider — counts only, owner-run over the staff-only matview (no face value, no currency, no party). REFERENCE for app_tenant.';

GRANT SELECT ON market.v_weekly_activity TO app_tenant, app_staff, app_regulator;

-- ── 2 · ops.matview_refresh — the honest observedAt for matview-backed figures ──────────
-- A stamp written by the refresh itself, in the same transaction as the REFRESH, so the
-- chart's caption says when the numbers were materialised and nothing else. Why a table and
-- not a SECURITY DEFINER reader over ops.job_run: such a function would need its own
-- DEFINER_EXECUTE row (tests/db/tenant-read-perimeter.test.ts pins every SECURITY DEFINER
-- function and who may call it), and it would read the seed's synthetic epoch−1 'done' run
-- (db/seed/admin.ts:58-68, one per job kind, `{ seeded: true }`) as if a refresh had
-- happened then — while the seed's real refresh (db/seed/register.ts → registerRefresh →
-- ops.refresh_all) writes no job_run row at all. The stamp cannot disagree with the refresh.
--
-- No tenant_id, so no RLS (the 1000 ops.feature_flag footing: a platform row, a plain
-- GRANT). Read by every runtime role that reads a matview or its wrapper; written only by
-- ops.refresh_all(), which runs as app_migrator (the owner). REFERENCE for app_tenant.
CREATE TABLE IF NOT EXISTS ops.matview_refresh (
  relation     text PRIMARY KEY,
  refreshed_at timestamptz NOT NULL
);

COMMENT ON TABLE ops.matview_refresh IS
  'Plan v4.1 §4.1: when ops.refresh_all() last materialised each relation (ops.now() at the refresh). Empty until the first refresh after 0042 — the page renders "not yet refreshed", never a fabricated date.';

GRANT SELECT ON ops.matview_refresh TO app_tenant, app_staff, app_regulator;

-- ── 3 · ops.refresh_all() — the seven refreshes of 0014:139-148, unchanged, plus the stamp
-- Migrations run inside sql.begin() (lib/db/migrate.ts), and the nightly job calls this in
-- one statement, so no CONCURRENTLY. The stamp names every matview it refreshed and, in
-- addition, `market.v_weekly_activity`: a view over a matview is exactly as fresh as the
-- matview, and the tenant read path looks its stamp up by the name of the relation it
-- actually reads — so no code under lib/queries/market-* ever names the staff-only matview
-- (tests/perimeter/market-weekly-grant.test.ts).
CREATE OR REPLACE FUNCTION ops.refresh_all() RETURNS void AS $$
BEGIN
  REFRESH MATERIALIZED VIEW register.mv_committed_position;
  REFRESH MATERIALIZED VIEW register.mv_consumption_path;
  REFRESH MATERIALIZED VIEW register.mv_stranding;
  REFRESH MATERIALIZED VIEW register.mv_effective_price;
  REFRESH MATERIALIZED VIEW market.mv_market_five;
  REFRESH MATERIALIZED VIEW market.mv_weekly_dashboard;
  REFRESH MATERIALIZED VIEW desk.mv_pipeline;

  INSERT INTO ops.matview_refresh (relation, refreshed_at)
  SELECT unnest(ARRAY[
           'register.mv_committed_position',
           'register.mv_consumption_path',
           'register.mv_stranding',
           'register.mv_effective_price',
           'market.mv_market_five',
           'market.mv_weekly_dashboard',
           'desk.mv_pipeline',
           'market.v_weekly_activity'
         ]), ops.now()
  ON CONFLICT (relation) DO UPDATE SET refreshed_at = EXCLUDED.refreshed_at;
END $$ LANGUAGE plpgsql;

COMMENT ON FUNCTION ops.refresh_all() IS 'Nightly job `nightly_refresh`, run as app_migrator (ADR-17). Stamps ops.matview_refresh at ops.now() (0042).';
