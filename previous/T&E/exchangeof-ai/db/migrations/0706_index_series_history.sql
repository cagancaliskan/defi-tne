-- 0706 · index series history — the licence, stated in the database (CHARTS-SPEC §2.4 M-1, §0.1
-- F-2). Owner F-index (index range 07xx). 25 Sep 2026. Builds on 0702 (v_public_headline) and
-- 0705 (published_series_point left app_tenant and app_staff); redoes neither.
--
-- No 0014 object is touched, so no `reapply-after` line. Idempotent: CREATE OR REPLACE for the
-- functions, DROP VIEW IF EXISTS then CREATE for the view, GRANT/REVOKE.
--
-- ── THE DEFECT (F-2) ────────────────────────────────────────────────────────────────────
-- History is a licensed feed (05 §5) and the licence was enforced only in application code:
-- `index.v_public_headline` (0702) hands EVERY published day to any app_tenant session — the
-- signed-out reader (`asPublicReader`, a NULL tenant) included — and to every app_staff session.
-- One `select … from index.v_public_headline` outside `lib/queries/index/public.ts`, or one
-- reader that forgot the licence check, was the whole back-catalogue.
--
-- ── THE RULE ───────────────────────────────────────────────────────────────────────────
-- `index.v_series_history` is the one door to published days outside the barrier. It has
-- v_public_headline's columns (the licensed API still returns the rank mix and attribution; the
-- chart readers never select them) and one row per (series, day): the LATEST published revision,
-- kept only when it is an observation (value present, n_tx > 0 — the chart's A5 predicate).
-- Who gets which rows:
--   · app_index, app_regulator, and an app_tenant session whose organisation holds an active,
--     in-date history licence (terminal, feed, redistribution, settlement — exactly
--     lib/queries/index/public.ts `hasHistoryLicence`): every published day.
--   · every other session — the signed-out reader, an unlicensed tenant, and every app_staff
--     session (CHARTS-SPEC C10: the desk knows the prints it brokered, so daily values are the
--     most conflicted party's to difference) — the latest day of each series and its latest
--     UNFLAGGED day (the seller's corridor comparator, ADR-02). One or two rows per series.
-- Then `v_public_headline` leaves app_tenant and app_staff: nothing outside the barrier reads
-- published days around the new view. app_index and app_regulator keep it.
--
-- ── WHY THE LICENCE READ IS A SECURITY DEFINER FUNCTION ─────────────────────────────────
-- A function called from a view runs as the CALLER, and every function in a query is
-- permission-checked when the query starts, whether or not its branch is taken. app_staff holds
-- no SELECT on index.licence (0013 dropped its policy; the barrier), so an invoker function
-- reading it would refuse every staff read of the view with 42501. `index.history_licensed()`
-- answers one boolean about the CALLER's own organisation (`core.current_tenant()`, NULL for
-- staff, index, regulator and the signed-out reader) and returns nothing of any licence row; it
-- runs as its owner (app_migrator, whose `migrator_all` policy lets it see the rows), with the
-- search path pinned. Every runtime role may call it (the view needs it for each of them); PUBLIC
-- may not (tests/db/tenant-read-perimeter.test.ts DEFINER_EXECUTE).
--
-- The ROLE test stays outside it, in the invoker `index.history_visible()`: inside a SECURITY
-- DEFINER function `current_user` is the owner, so the caller's role can only be read out here.

-- ── 1 · the licence, for the caller's own organisation ─────────────────────────────────
CREATE OR REPLACE FUNCTION index.history_licensed()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM index.licence l
     WHERE l.tenant_id = core.current_tenant() AND l.active
       AND l.kind IN ('terminal', 'feed', 'redistribution', 'settlement')
       AND (l.starts_on IS NULL OR l.starts_on <= ops.now()::date)
       AND (l.ends_on   IS NULL OR l.ends_on   >= ops.now()::date))
$$;
REVOKE ALL ON FUNCTION index.history_licensed() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION index.history_licensed() TO app_tenant, app_staff, app_index, app_regulator;
COMMENT ON FUNCTION index.history_licensed() IS
  'CHARTS-SPEC M-1 (0706): true when the caller''s organisation (core.current_tenant()) holds an active, in-date history licence — the same test as lib/queries/index/public.ts hasHistoryLicence. SECURITY DEFINER because app_staff holds no SELECT on index.licence; returns one boolean and no row.';

-- ── 2 · who may read every published day ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION index.history_visible()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT current_user IN ('app_index', 'app_regulator')
      OR (current_user = 'app_tenant' AND index.history_licensed())
$$;
COMMENT ON FUNCTION index.history_visible() IS
  'CHARTS-SPEC M-1 (0706): the row predicate of index.v_series_history — app_index, app_regulator, or an app_tenant session whose organisation holds a history licence. Every other session (app_staff included, C10) is not.';

-- ── 3 · the view ──────────────────────────────────────────────────────────────────────
-- Owner-run (NOT security_invoker, the 0702 shape): the caller reads the view and nothing behind
-- it. `security_barrier`, so a caller's own predicate cannot be evaluated on a row the view's
-- predicate would have withheld. The licence is asked ONCE per statement (an InitPlan), not per
-- row.
DROP VIEW IF EXISTS index.v_series_history;
CREATE VIEW index.v_series_history WITH (security_barrier = true) AS
  WITH latest_rev AS (
    -- The latest PUBLISHED revision of each (series, day) — the same choice v_public_headline's
    -- readers make with `order by as_of, revision_no desc`.
    SELECT DISTINCT ON (p.series_id, p.as_of) p.id, p.series_id, p.as_of, p.value, p.n_tx, p.flagged
      FROM index.series_point p
     WHERE p.published_at IS NOT NULL
     ORDER BY p.series_id, p.as_of, p.revision_no DESC
  ), observed AS (
    -- An observation (A5): a value and at least one transaction. A published row with n = 0
    -- is not an observation, so it is neither a free day nor a licensed one.
    SELECT * FROM latest_rev WHERE value IS NOT NULL AND n_tx > 0
  ), free_days AS (
    SELECT o.series_id, max(o.as_of) AS latest, max(o.as_of) FILTER (WHERE NOT o.flagged) AS latest_unflagged
      FROM observed o
     GROUP BY o.series_id
  )
  SELECT h.*
    FROM index.v_public_headline h
    JOIN observed o ON o.id = h.id
    JOIN free_days f ON f.series_id = o.series_id
   WHERE (SELECT index.history_visible())
      OR o.as_of = f.latest
      OR o.as_of = f.latest_unflagged;

COMMENT ON VIEW index.v_series_history IS
  'CHARTS-SPEC M-1 (0706); 05 §5: published days, latest revision per day, observations only (value, n_tx > 0), with v_public_headline''s columns. Every day for app_index, app_regulator and a licensed tenant (index.history_visible()); the latest day and the latest unflagged day of each series for everyone else, app_staff included (C10). No party field, no percentile, no input row.';

REVOKE ALL ON index.v_series_history FROM PUBLIC;
GRANT SELECT ON index.v_series_history TO app_tenant, app_staff, app_index, app_regulator;

-- ── 4 · no every-day read around the view (F-2) ───────────────────────────────────────
REVOKE ALL ON index.v_public_headline FROM app_tenant, app_staff;
