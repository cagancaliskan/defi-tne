-- 0709 · index history: the licensed columns, a suspended licensee, and the licence picker
-- — Layer 3/index. Owner SEC2-L7 (index range 07xx, assigned by SECURITY-R2 §4.1). 26 Sep 2026.
-- SECURITY-R2 SEC2-044 (CHX-04), SEC2-051 (CHX-05) and SEC2-035 (ADM-09 item 5). Builds on 0706
-- and 0707 (index.history_licensed(), index.history_visible(), index.v_series_history,
-- index.v_licensed_history) and on 0030 (app_index's column grant on core.tenant).
--
-- No 0014 object is touched, so no reapply line. Idempotent: CREATE OR REPLACE for the
-- function and the views, GRANT/REVOKE, COMMENT.
--
-- ── THE DEFECTS ─────────────────────────────────────────────────────────────────────────
--   SEC2-044. 0706 builds index.v_series_history as `SELECT h.*` over index.v_public_headline,
--     and 0707 opens every row of it to a person of a verified customer. So that session reads
--     every day's `basis_composition`, `attribution` and `flag_reason` — the per-day fields the
--     history licence sells (lib/index/api.ts toApiPoint). The second lock covered rows, not
--     columns. No reader selects them today (the chart readers name their columns,
--     tests/perimeter/charts-readers.test.ts), so this closes the next reader, not a live one.
--   SEC2-051. index.history_licensed() ignored core.tenant.admin_suspended_at, while
--     index.history_verified_customer() (0707) honours it: a suspended licensee's session still
--     read every day. No path today (a suspended organisation's seats are dropped at read).
--   SEC2-035. The licence picker (/index/licences, lib/queries/index/read.ts customerTenants)
--     listed every customer by display_name, and a personal account's display name is its
--     holder's legal name: the index side learned who the venue's individual customers are.
--
-- ── THE RULE ───────────────────────────────────────────────────────────────────────────
--   · index.v_series_history keeps its rows (0706/0707) and its columns, names them one by one,
--     and prints `basis_composition`, `attribution` and `flag_reason` only when the caller may
--     read the licensed fields — app_index, app_regulator, or an app_tenant session whose
--     organisation holds a history licence (index.history_licensed()) — or when the row is the
--     series' LATEST day, which the free headline has always carried. Everyone else, a verified
--     customer included, reads NULL in those three columns on every other day. The licensee
--     keeps them, so index.v_licensed_history (over this view) and the history API do too.
--   · index.history_licensed() is false for a suspended organisation.
--   · The index names a customer through index.v_licence_holder: a company by its display name,
--     a personal account by a short opaque ref (the last eight hex digits of its id) and never by
--     its holder's name. app_index gains no column of core.tenant: 0030's four stay four, and
--     account_kind stays refused to it (0048). The view answers the one question the picker has.

-- ── 1 · a licence, for the caller's own organisation, not while it is suspended ──────────
-- plpgsql, not sql, for the reason 0707 gives history_verified_customer(): the body names
-- core.tenant.admin_suspended_at, which a fresh database gains in 1001, after this file. A sql
-- body is checked when it is created; a plpgsql body when it runs.
CREATE OR REPLACE FUNCTION index.history_licensed()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE hit boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM index.licence l
     WHERE l.tenant_id = core.current_tenant() AND l.active
       AND l.kind IN ('terminal', 'feed', 'redistribution', 'settlement')
       AND (l.starts_on IS NULL OR l.starts_on <= ops.now()::date)
       AND (l.ends_on   IS NULL OR l.ends_on   >= ops.now()::date))
    AND NOT EXISTS (
    SELECT 1 FROM core.tenant t
     WHERE t.id = core.current_tenant() AND t.admin_suspended_at IS NOT NULL)
    INTO hit;
  RETURN coalesce(hit, false);
END
$fn$;
REVOKE ALL ON FUNCTION index.history_licensed() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION index.history_licensed() TO app_tenant, app_staff, app_index, app_regulator;
COMMENT ON FUNCTION index.history_licensed() IS
  'CHARTS-SPEC M-1 (0706); SECURITY-R2 SEC2-051 (0709): true when the caller''s organisation (core.current_tenant()) holds an active, in-date history licence and is not suspended — lib/queries/index/public.ts hasHistoryLicence, plus the suspension test history_verified_customer() makes. SECURITY DEFINER because app_staff holds no SELECT on index.licence; returns one boolean and no row.';

-- ── 2 · the view: the same rows, the licensed columns only to the licence ────────────────
-- CREATE OR REPLACE, not DROP + CREATE: the column list is 0706's, name for name, type for
-- type and in order, so index.v_licensed_history (0707), which is built over this view, stays
-- where it is with its grants. The licence is asked ONCE per statement (the `fields` CTE), as
-- the row predicate is (an InitPlan). The role test stays out here in the invoker, for the
-- reason 0706 gives: inside a DEFINER function `current_user` is the owner. `current_user =
-- 'app_tenant'` keeps a staff session that set a licensee's tenant id (withStaff({tenantId}))
-- from reading the licensed columns on the licensee's strength, as history_visible() does.
CREATE OR REPLACE VIEW index.v_series_history WITH (security_barrier = true) AS
  WITH latest_rev AS (
    SELECT DISTINCT ON (p.series_id, p.as_of) p.id, p.series_id, p.as_of, p.value, p.n_tx, p.flagged
      FROM index.series_point p
     WHERE p.published_at IS NOT NULL
     ORDER BY p.series_id, p.as_of, p.revision_no DESC
  ), observed AS (
    SELECT * FROM latest_rev WHERE value IS NOT NULL AND n_tx > 0
  ), free_days AS (
    SELECT o.series_id, max(o.as_of) AS latest, max(o.as_of) FILTER (WHERE NOT o.flagged) AS latest_unflagged
      FROM observed o
     GROUP BY o.series_id
  ), fields AS (
    SELECT current_user IN ('app_index', 'app_regulator')
        OR (current_user = 'app_tenant' AND index.history_licensed()) AS licensed
  )
  SELECT h.id,
         h.series_id,
         h.code,
         h.display_name,
         h.instrument,
         h.region,
         h.data_class,
         h.tenor_bucket,
         h.unit,
         h.series_state,
         h.suspended_at,
         h.delisted_at,
         h.as_of,
         h.revision_no,
         h.value,
         h.currency,
         h.n_tx,
         h.n_pairs,
         CASE WHEN w.licensed OR o.as_of = f.latest THEN h.basis_composition END AS basis_composition,
         h.flagged,
         CASE WHEN w.licensed OR o.as_of = f.latest THEN h.flag_reason END AS flag_reason,
         CASE WHEN w.licensed OR o.as_of = f.latest THEN h.attribution END AS attribution,
         h.methodology_version,
         h.published_at,
         h.revised_at,
         h.counterparty_count
    FROM index.v_public_headline h
    JOIN observed o ON o.id = h.id
    JOIN free_days f ON f.series_id = o.series_id
    CROSS JOIN fields w
   WHERE (SELECT index.history_visible())
      OR o.as_of = f.latest
      OR o.as_of = f.latest_unflagged;

COMMENT ON VIEW index.v_series_history IS
  'CHARTS-SPEC M-1 (0706, 0707); 05 §5 as amended 25 Sep 2026; SECURITY-R2 SEC2-044 (0709): published days, latest revision per day, observations only (value, n_tx > 0), with v_public_headline''s columns named one by one. The SCREEN door: every day for app_index, app_regulator, a licensed tenant and a person of a verified customer organisation (index.history_visible()); the latest day and the latest unflagged day of each series for everyone else, app_staff included (C10). basis_composition, attribution and flag_reason print only for app_index, app_regulator and a licensed tenant, or on the latest day; NULL otherwise. The history API reads index.v_licensed_history instead. No party field, no percentile, no input row.';

REVOKE ALL ON index.v_series_history FROM PUBLIC;
GRANT SELECT ON index.v_series_history TO app_tenant, app_staff, app_index, app_regulator;

-- ── 3 · the licence picker: a customer, never a personal account holder's name ──────────
-- Owner-run (NOT security_invoker, the market.v_slice_for_index shape): app_index reads the view
-- and nothing more of core.tenant than 0030's four columns. The owner's `migrator_all` policy
-- (0013) sees every row. Every customer organisation is a row, because the picker offers every
-- customer (/index/licences). A personal account's `name` is
-- NULL and its `personal_ref` is set; a company's the other way round. The ref is taken from the
-- id, which the picker already posts as the option's value, so it tells the index nothing new.
CREATE OR REPLACE VIEW index.v_licence_holder AS
  SELECT t.id,
         CASE WHEN t.account_kind = 'personal' THEN NULL ELSE t.display_name END AS name,
         CASE WHEN t.account_kind = 'personal' THEN right(t.id::text, 8) END AS personal_ref
    FROM core.tenant t
   WHERE t.org_type = 'customer';

COMMENT ON VIEW index.v_licence_holder IS
  'SECURITY-R2 SEC2-035 (0709): every customer organisation the index may grant a licence to — a company by its display name, a personal account by a short opaque ref (the last eight hex digits of its id) and never by its holder''s name. Owner-run over core.tenant. app_index and app_regulator only.';

REVOKE ALL ON index.v_licence_holder FROM PUBLIC, app_tenant, app_staff;
GRANT SELECT ON index.v_licence_holder TO app_index, app_regulator;
