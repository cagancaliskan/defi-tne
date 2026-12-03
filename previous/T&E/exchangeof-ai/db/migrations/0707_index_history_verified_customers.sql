-- 0707 · index history for verified customers — who may read published days, stated in the
-- database (founder answer 1, 25 Sep 2026: "every verified customer should be able to see them";
-- decisions/charts-audience.md §4.1, DECISIONS-SPEC D1, J2, J8). Owner F-index (index range 07xx).
-- 25 Sep 2026. Builds on 0706 (index.history_licensed(), index.history_visible(),
-- index.v_series_history) and redoes none of it: 0706 was already applied to the project
-- database, so this is its own file rather than a fold (A-CA1).
--
-- No 0014 object is touched, so no `reapply-after` line. Idempotent: CREATE OR REPLACE for the
-- functions, DROP VIEW IF EXISTS then CREATE for the new view, GRANT/REVOKE, COMMENT.
--
-- ── THE RULE (0706's, widened) ─────────────────────────────────────────────────────────
-- Two doors to published days outside the barrier, one per audience:
--   · `index.v_series_history` — the SCREEN. Every published day to app_index, app_regulator, a
--     licensed tenant (0706), and now a PERSON of a VERIFIED CUSTOMER organisation: a customer
--     organisation at KYB T1 or higher ("identity checked", the Buy bar), not suspended — the
--     same test as domain/identity/kyb.ts `isVerifiedCustomer`. Everyone else keeps the latest
--     day and the latest unflagged day of each series. The view itself does not change: it asks
--     `index.history_visible()` once per statement (an InitPlan), and that function is widened.
--   · `index.v_licensed_history` (new) — the API. The licence alone, for app_tenant only: the
--     history API (`/history`, dated `/{date}`) is machine access, which the licence still sells
--     (Q-F7). Opening the screen to verified customers must not open the machine feed to them —
--     so the API reads this view, and the licence stays a lock in the database (F-2), not only an
--     application check. lib/queries/index/public.ts `history` and `pointOn` read it; the chart
--     readers (lib/queries/charts/**) never do (tests/perimeter/charts-readers.test.ts).
--
-- ── WHY THE VERIFIED TEST IS A SECURITY DEFINER FUNCTION ────────────────────────────────
-- For the reason 0706 gives `history_licensed()`: every function in a query is permission-checked
-- when the query starts, whether or not its branch is taken, and the answer must never depend on
-- the caller's RLS window on core.tenant (app_staff's reach, a future narrowing of tenant_r).
-- `index.history_verified_customer()` answers one boolean about the CALLER's own organisation
-- (`core.current_tenant()`, NULL for staff, index, regulator and the signed-out reader) and
-- returns no row. The tier it reads is compliance's: only `compliance.apply_kyb_tier` writes
-- `core.tenant.kyb_tier`, and a tenant cannot write its own row (0021 §1).
--
-- ── WHAT STAYS IN THE INVOKER ───────────────────────────────────────────────────────────
-- The ROLE test (inside a DEFINER function `current_user` is the owner), and the PERSON test:
-- a tenant-scoped read that carries no `app.user_id` — a job, `asTenantId` — does not open
-- history on the verified path. app_staff never, even when a staff read sets app.tenant_id to a
-- customer's id (`withStaff({tenantId})`): C10, and the founder's answer 5.
--
-- ── WHAT THE DATABASE CANNOT SEE ────────────────────────────────────────────────────────
-- A held session (SEC-011/015) and an impersonation. Both narrow the audience in the application
-- (lib/charts/entitlement.ts `acting` and `held`; lib/index/api.ts `licenceSeatOf`) and never
-- widen it. If a future route read the wrong view, the damage is bounded: history would reach
-- verified customers only, never the public, staff or a provider.

-- ── 1b · a verified customer, for the caller's own organisation ─────────────────────────
-- plpgsql, not sql, for the reason 0604 gives its suspension reads: the body names
-- `core.tenant.admin_suspended_at`, which a fresh database gains in 1001, after this file. A sql
-- body is checked when it is created; a plpgsql body when it runs, and nothing runs it before
-- every migration has been applied.
CREATE OR REPLACE FUNCTION index.history_verified_customer()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE hit boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM core.tenant t
     WHERE t.id = core.current_tenant()
       AND t.org_type = 'customer'
       AND t.kyb_tier >= 'T1'::core.kyb_tier
       AND t.admin_suspended_at IS NULL)
    INTO hit;
  RETURN coalesce(hit, false);
END
$fn$;
REVOKE ALL ON FUNCTION index.history_verified_customer() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION index.history_verified_customer() TO app_tenant, app_staff, app_index, app_regulator;
COMMENT ON FUNCTION index.history_verified_customer() IS
  'Founder answer 1, 25 Sep 2026 (0707): true when the caller''s organisation (core.current_tenant()) is a customer organisation at KYB T1 or higher and not suspended — domain/identity/kyb.ts isVerifiedCustomer. SECURITY DEFINER so the answer never depends on the caller''s RLS window on core.tenant; returns one boolean and no row.';

-- ── 2 · who may read every published day (widened) ──────────────────────────────────────
CREATE OR REPLACE FUNCTION index.history_visible()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT current_user IN ('app_index', 'app_regulator')
      OR (current_user = 'app_tenant'
          AND (index.history_licensed()
               OR (core.current_user() IS NOT NULL AND index.history_verified_customer())))
$$;
COMMENT ON FUNCTION index.history_visible() IS
  'CHARTS-SPEC M-1 (0706), widened by 0707 (founder answer 1): the row predicate of index.v_series_history — app_index, app_regulator, an app_tenant session whose organisation holds a history licence, or an app_tenant session carrying a person (app.user_id) whose organisation is a verified customer (index.history_verified_customer()). Every other session (app_staff included, C10) is not.';

COMMENT ON VIEW index.v_series_history IS
  'CHARTS-SPEC M-1 (0706, 0707); 05 §5 as amended 25 Sep 2026: published days, latest revision per day, observations only (value, n_tx > 0), with v_public_headline''s columns. The SCREEN door: every day for app_index, app_regulator, a licensed tenant and a person of a verified customer organisation (index.history_visible()); the latest day and the latest unflagged day of each series for everyone else, app_staff included (C10). The history API reads index.v_licensed_history instead. No party field, no percentile, no input row.';

-- ── 5 · the licensed door, for machine access (the API) ──────────────────────────────────
-- Owner-run like v_series_history, over it, with `security_barrier` so a caller's predicate is
-- never evaluated on a row the licence withholds. The licence is asked ONCE per statement.
-- app_tenant alone may read it (the API routes open only tenant sessions): 0017's default
-- privileges would hand a new relation in `index` to app_regulator, so every other runtime role
-- is revoked by name — the regulator and the index read their own doors.
DROP VIEW IF EXISTS index.v_licensed_history;
CREATE VIEW index.v_licensed_history WITH (security_barrier = true) AS
  SELECT h.* FROM index.v_series_history h
   WHERE (SELECT index.history_licensed());

COMMENT ON VIEW index.v_licensed_history IS
  'Founder answer 1 / Q-F7, 25 Sep 2026 (0707): the history API''s door — every published day of index.v_series_history, only to an app_tenant session whose organisation holds an active, in-date history licence (index.history_licensed()); nothing to anyone else. A verified customer''s screen access does not open it. Read by lib/queries/index/public.ts history and pointOn; never by the chart readers.';

REVOKE ALL ON index.v_licensed_history FROM PUBLIC;
REVOKE ALL ON index.v_licensed_history FROM app_staff, app_index, app_regulator;
GRANT SELECT ON index.v_licensed_history TO app_tenant;
