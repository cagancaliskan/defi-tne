-- 1006 · ops.landing_daily — the landing page's first-party counter (Round 3 · Stage 10, lane C;
-- landing plan §6, "Stage 3 minus the newsletter"; founder, 10 Oct 2026: plan approved as planned,
-- D3 weekly prices email NOT NOW). Owner: I-admin's 10xx range, beside ops.feature_flag (1000) and
-- the retention job's indexes (1002). Needs 0001 (schemas, ops.now()), 0011 (ops), 0004
-- (core.waitlist_entry, read by the view), 0017 (default read grants).
--   §1  ops.landing_daily — one row per UTC day and locale: views, and views that saw the band
--   §2  ops.landing_count(event, locale) — the ONE writer, SECURITY DEFINER, app_staff only
--   §3  RLS and grants — the migrator writes (through §2), staff and the regulator read
--   §4  ops.v_landing_daily — the reader: band reach and the day's sign-ups per landing view
--
-- WHAT IS COUNTED. `POST /api/v1/landing/beacon` (app/api/v1/landing/beacon/route.ts) receives
-- `{"event":"view"|"band","locale":"en"|"tr"}` from components/landing/beacon.tsx by
-- `navigator.sendBeacon` and calls §2 in a signed-out staff-shaped transaction
-- (`asStaff(null, …)`, the way core.lead and the rate-limit buckets are written). `view` adds one
-- to `views`; `band` (the published-prices band ≥ 50 % on screen, once per page view) adds one to
-- `band_seen`. Nothing else is written: NO per-event row, NO identifier, NO cookie, NO address,
-- NO user agent, NO referrer, NO time finer than the day. The handler's per-network throttle is
-- the existing ops.rate_limit_bucket (key `landing.beacon:<coarse /24 or /48>`), kept and pruned
-- by lib/jobs/retention.ts like every other bucket — this table never sees it.
--
-- RETENTION. These rows are aggregates: a day, a locale and two counts, about no person. They are
-- exempt from the retention-and-erasure policy (1002, lib/jobs/retention.ts) by that policy's own
-- scope — it prunes personal data and replayable keys, and there is nothing here to erase. Return
-- visits (a daily-salted hash of address and user agent) are NOT built: counsel first
-- (docs/debt-register.md #87).
--
-- THE DAY is UTC (`ops.now() AT TIME ZONE 'UTC'`), whatever the session's TimeZone says, so the
-- demo clock and the real date both count into the day the rest of the platform stamps.
--
-- FRESH vs LIVE. Idempotent: CREATE TABLE IF NOT EXISTS, CREATE OR REPLACE FUNCTION / VIEW,
-- DROP POLICY IF EXISTS then CREATE, REVOKE then GRANT. One SECURITY DEFINER function, appended to
-- tests/db/definer-catalog.test.ts and tests/db/tenant-read-perimeter.test.ts DEFINER_EXECUTE.
-- No enum, no job kind, no 0014 object, so no `reapply-after` line. One Drizzle mirror table
-- (lib/db/schema/ops.ts `opsLandingDaily`); the view is read through raw SQL.

-- ══ §1 · the counter ═════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS ops.landing_daily (
  day        date NOT NULL,
  locale     text NOT NULL CONSTRAINT landing_daily_locale CHECK (locale IN ('en', 'tr')),
  views      integer NOT NULL DEFAULT 0 CONSTRAINT landing_daily_views CHECK (views >= 0),
  band_seen  integer NOT NULL DEFAULT 0 CONSTRAINT landing_daily_band_seen CHECK (band_seen >= 0),
  PRIMARY KEY (day, locale)
);

COMMENT ON TABLE ops.landing_daily IS
  '1006 (Round 3 · Stage 10, landing plan §6): signed-out landing views and band sightings per UTC day and locale. Aggregates only — no per-event row, identifier, address or user agent. Written only by ops.landing_count() (SECURITY DEFINER, app_staff); read by staff and the regulator, and through ops.v_landing_daily. Exempt from retention: it holds no personal data.';
COMMENT ON COLUMN ops.landing_daily.band_seen IS
  '1006: page views in which the published-prices band was at least half on screen (IntersectionObserver, once per view).';

-- ══ §2 · the one writer ══════════════════════════════════════════════════════════════════
-- Owned by app_migrator (no BYPASSRLS): its `migrator_all` policy below admits the upsert. Every
-- name is qualified; search_path is pinned. An unknown event or locale is refused with 22023 — the
-- handler validates first, so a refusal here means a caller skipped it.
CREATE OR REPLACE FUNCTION ops.landing_count(p_event text, p_locale text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE
  d date := (ops.now() AT TIME ZONE 'UTC')::date;
BEGIN
  IF p_locale IS NULL OR p_locale NOT IN ('en', 'tr') THEN
    RAISE EXCEPTION 'ops.landing_count: unknown locale' USING ERRCODE = '22023';
  END IF;
  IF p_event = 'view' THEN
    INSERT INTO ops.landing_daily AS l (day, locale, views) VALUES (d, p_locale, 1)
    ON CONFLICT (day, locale) DO UPDATE SET views = l.views + 1;
  ELSIF p_event = 'band' THEN
    INSERT INTO ops.landing_daily AS l (day, locale, band_seen) VALUES (d, p_locale, 1)
    ON CONFLICT (day, locale) DO UPDATE SET band_seen = l.band_seen + 1;
  ELSE
    RAISE EXCEPTION 'ops.landing_count: unknown event' USING ERRCODE = '22023';
  END IF;
END
$fn$;

COMMENT ON FUNCTION ops.landing_count(text, text) IS
  '1006: the landing beacon''s one write — adds one to views (event view) or band_seen (event band) for today (UTC) and the locale. SECURITY DEFINER; EXECUTE app_staff only (the signed-out handler runs asStaff(null)).';

REVOKE ALL ON FUNCTION ops.landing_count(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops.landing_count(text, text) TO app_staff;

-- ══ §3 · RLS and grants ══════════════════════════════════════════════════════════════════
ALTER TABLE ops.landing_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.landing_daily FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON ops.landing_daily;
CREATE POLICY migrator_all ON ops.landing_daily TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON ops.landing_daily;
CREATE POLICY staff_r ON ops.landing_daily FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS reg_r ON ops.landing_daily;
CREATE POLICY reg_r ON ops.landing_daily FOR SELECT TO app_regulator USING (true);

-- Read-only for every runtime role: the only write is §2.
REVOKE ALL ON ops.landing_daily FROM PUBLIC, app_tenant, app_staff, app_index, app_regulator, app_auth;
GRANT SELECT ON ops.landing_daily TO app_staff, app_regulator;

-- ══ §4 · the reader ══════════════════════════════════════════════════════════════════════
-- One row per day and locale. `band_reach_pct` is band_seen ÷ views. `signups` is the day's new
-- applications (core.waitlist_entry.requested_at, UTC day — sign-up makes the account and the entry
-- together), the same number on both locale rows of a day because an application carries no
-- locale; `signups_per_view` divides it by the day's views across both locales. Every sign-up
-- counts, whichever page it came from: the ratio is an upper bound on the landing's conversion.
-- security_invoker: the reader's own rights on both tables apply (staff and the regulator).
-- Read it with `SELECT * FROM ops.v_landing_daily WHERE day > current_date - 28`.
CREATE OR REPLACE VIEW ops.v_landing_daily WITH (security_invoker = true) AS
  WITH signups AS (
    SELECT (w.requested_at AT TIME ZONE 'UTC')::date AS day, count(*)::integer AS n
      FROM core.waitlist_entry w
     GROUP BY 1
  ), day_views AS (
    SELECT l.day, sum(l.views)::integer AS n FROM ops.landing_daily l GROUP BY l.day
  )
  SELECT l.day,
         l.locale,
         l.views,
         l.band_seen,
         round(100.0 * l.band_seen / nullif(l.views, 0), 1) AS band_reach_pct,
         coalesce(s.n, 0) AS signups,
         round(coalesce(s.n, 0)::numeric / nullif(dv.n, 0), 4) AS signups_per_view
    FROM ops.landing_daily l
    JOIN day_views dv ON dv.day = l.day
    LEFT JOIN signups s ON s.day = l.day;

COMMENT ON VIEW ops.v_landing_daily IS
  '1006: the landing counter per UTC day and locale, with band reach (band_seen ÷ views, %) and the day''s sign-ups ÷ the day''s landing views (all locales; every sign-up counts, so an upper bound). security_invoker; staff and the regulator read it.';

REVOKE ALL ON ops.v_landing_daily FROM PUBLIC, app_tenant, app_staff, app_index, app_regulator, app_auth;
GRANT SELECT ON ops.v_landing_daily TO app_staff, app_regulator;
