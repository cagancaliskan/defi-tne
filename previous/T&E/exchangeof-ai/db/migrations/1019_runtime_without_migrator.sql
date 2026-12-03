-- 1019 · the runtime without the migrator (Round 4 · Part 3 · Stage A, lane L8; plan "PART 3", Platform: "migration 1007
-- definer `ops.refresh_all()` + retention functions so the runtime never needs the migrator"; ADR-0017 §3 decision 13 and its
-- migration table: the plan's 1007 is 1019 because Part 2 took 1007-1010 and L0 the job kinds 1011-1017). Owner I-admin
-- (10xx range).
--
-- reapply-after: 0014 — scripts/db-reset.ts re-runs 0014, which re-declares ops.refresh_all() (0045 and 0051 re-declare it
-- again after it), and a plain CREATE OR REPLACE FUNCTION turns a SECURITY DEFINER function back into an invoker one. This
-- file is re-run after them on every reset, and every statement in it is idempotent (ALTER, CREATE OR REPLACE, REVOKE,
-- GRANT).
--
-- WHY. Two nightly jobs connect as app_migrator today — `nightly_refresh` (lib/jobs/register.ts refreshMaterialisedViews:
-- REFRESH MATERIALIZED VIEW needs the matviews' owner) and `retention` (lib/jobs/retention.ts: no runtime role holds DELETE
-- on the seven stores, and none should). On the hosted platform DATABASE_MIGRATOR_URL is a CI secret only: the deployed
-- runtime holds app_login and app_auth and nothing else (connect-list row 1). So the two jobs reach the migrator's rights
-- through three SECURITY DEFINER doors, owned by app_migrator (no BYPASSRLS: its `migrator_all` policies, 0013), with a
-- pinned search_path and EXECUTE for app_staff only — the role every job runs as (withStaff, userId null):
--
--   §1  ops.refresh_all()            the body 0051 left, unchanged; now SECURITY DEFINER. The seed and the tests still call it
--                                    as the migrator, its owner.
--   §2  ops.retention_purge(jsonb)   the seven deletes of lib/jobs/retention.ts, one transaction, one count per store. The
--                                    CUTOFFS stay the job's (RETENTION is FOUNDER INPUT and lives in TypeScript), but no
--                                    cutoff may be younger than that store's FLOOR below — the founder's period as of
--                                    today — so a staff session cannot use this door to delete the recent past. Lengthening
--                                    a period is a TypeScript change; shortening one below its floor is a migration.
--                                    Refuses a signed-in person (a job has none) and any unknown or missing key.
--   §3  ops.migration_head()         the latest applied migration and the count, for app/api/health: the runtime cannot
--                                    read ops.schema_migration and should not.
--
-- No table, column, policy or enum: no Drizzle mirror and no grants-rls row. tests/db/definer-catalog.test.ts and
-- tests/db/tenant-read-perimeter.test.ts carry the three rows; tests/db/refresh-all-as-staff.test.ts proves them.

-- ══ §1 · ops.refresh_all() as a definer ═════════════════════════════════════════════════════════════════════════
ALTER FUNCTION ops.refresh_all() SECURITY DEFINER;
ALTER FUNCTION ops.refresh_all() SET search_path = pg_catalog, pg_temp;
REVOKE ALL ON FUNCTION ops.refresh_all() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops.refresh_all() TO app_staff;

COMMENT ON FUNCTION ops.refresh_all() IS
  'Nightly job `nightly_refresh` (lib/jobs/register.ts), run as app_staff through this SECURITY DEFINER door since 1019 (the runtime never needs the migrator); the seed calls it as its owner. Stamps ops.matview_refresh at ops.now() (0042, 0043); refreshes mv_weekly_activity_k in the same statement (0045). 1019 is re-applied after 0014 on every reset (`reapply-after`).';

-- ══ §2 · ops.retention_purge(jsonb) ═══════════════════════════════════════════════════════════════════════════════
-- p_cutoffs: {"at", "idempotencyKey", "rateLimitBucket", "rateLimitBucketDays", "outbox", "rejectedWaitlist", "lead",
-- "pendingPricesSubscriber", "webhookEvent"} — lib/jobs/retention.ts retentionCutoffs() plus the bucket period. Returns
-- {"idempotencyKey": n, …} with the same seven store names.
CREATE OR REPLACE FUNCTION ops.retention_purge(p_cutoffs jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE
  -- THE FLOORS: each store's period in days as the founder set it (lib/jobs/retention.ts RETENTION, 12 Oct 2026).
  c_floor constant jsonb := '{"idempotencyKey": 2, "rateLimitBucket": 1, "outbox": 90, "rejectedWaitlist": 180, "lead": 365, "pendingPricesSubscriber": 7, "webhookEvent": 90}';
  c_keys constant text[] := ARRAY['at', 'idempotencyKey', 'rateLimitBucket', 'rateLimitBucketDays', 'outbox', 'rejectedWaitlist', 'lead', 'pendingPricesSubscriber', 'webhookEvent'];
  v_now timestamptz := ops.now();
  v_key text;
  v_at timestamptz;
  v_cut timestamptz;
  v_bucket_days integer;
  v_out jsonb := '{}';
  v_n bigint;
BEGIN
  IF core.current_user() IS NOT NULL THEN
    RAISE EXCEPTION 'retention_purge_person: the retention door is a job''s, not a person''s' USING ERRCODE = '42501';
  END IF;
  IF p_cutoffs IS NULL OR jsonb_typeof(p_cutoffs) <> 'object' THEN
    RAISE EXCEPTION 'retention_purge_shape: the cutoffs are an object' USING ERRCODE = '22023';
  END IF;
  FOR v_key IN SELECT jsonb_object_keys(p_cutoffs) LOOP
    IF NOT v_key = ANY (c_keys) THEN
      RAISE EXCEPTION 'retention_purge_shape: unknown key %', v_key USING ERRCODE = '22023';
    END IF;
  END LOOP;
  FOREACH v_key IN ARRAY c_keys LOOP
    IF NOT p_cutoffs ? v_key THEN
      RAISE EXCEPTION 'retention_purge_shape: missing key %', v_key USING ERRCODE = '22023';
    END IF;
  END LOOP;

  v_at := (p_cutoffs ->> 'at')::timestamptz;
  v_bucket_days := (p_cutoffs ->> 'rateLimitBucketDays')::integer;
  IF v_bucket_days IS NULL OR v_bucket_days < (c_floor ->> 'rateLimitBucket')::integer THEN
    RAISE EXCEPTION 'retention_purge_floor: rateLimitBucketDays is below its floor' USING ERRCODE = '22023';
  END IF;
  -- No cutoff younger than its floor, measured on the business clock the job's own transaction carries.
  FOR v_key IN SELECT jsonb_object_keys(c_floor) LOOP
    v_cut := (p_cutoffs ->> v_key)::timestamptz;
    -- Whole days of 24 hours, as lib/jobs/retention.ts counts them (DAY_MS): a calendar day in a session time zone with
    -- daylight saving would move the floor by an hour.
    IF v_cut IS NULL OR v_cut > v_now - make_interval(hours => 24 * (c_floor ->> v_key)::integer) THEN
      RAISE EXCEPTION 'retention_purge_floor: % is younger than its floor of % days', v_key, c_floor ->> v_key USING ERRCODE = '22023';
    END IF;
  END LOOP;

  DELETE FROM ops.idempotency_key
   WHERE created_at < (p_cutoffs ->> 'idempotencyKey')::timestamptz AND expires_at < v_at;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_out := v_out || jsonb_build_object('idempotencyKey', v_n);

  -- A bucket goes only when it is a day old on BOTH clocks: some are stamped on the wall clock (lib/report/rate-bucket.ts).
  DELETE FROM ops.rate_limit_bucket
   WHERE refilled_at < (p_cutoffs ->> 'rateLimitBucket')::timestamptz AND refilled_at < now() - make_interval(days => v_bucket_days);
  GET DIAGNOSTICS v_n = ROW_COUNT; v_out := v_out || jsonb_build_object('rateLimitBucket', v_n);

  -- register.alert_delivery keeps its row and loses the pointer (1002: ON DELETE SET NULL).
  DELETE FROM ops.outbox_message WHERE queued_at < (p_cutoffs ->> 'outbox')::timestamptz;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_out := v_out || jsonb_build_object('outbox', v_n);

  DELETE FROM core.waitlist_entry
   WHERE rejected_at IS NOT NULL AND rejected_at < (p_cutoffs ->> 'rejectedWaitlist')::timestamptz;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_out := v_out || jsonb_build_object('rejectedWaitlist', v_n);

  DELETE FROM core.lead WHERE created_at < (p_cutoffs ->> 'lead')::timestamptz;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_out := v_out || jsonb_build_object('lead', v_n);

  DELETE FROM core.prices_subscriber
   WHERE status = 'pending' AND created_at < (p_cutoffs ->> 'pendingPricesSubscriber')::timestamptz;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_out := v_out || jsonb_build_object('pendingPricesSubscriber', v_n);

  -- ops.mail_suppression keeps its row and loses the pointer (1301: ON DELETE SET NULL).
  DELETE FROM ops.webhook_event WHERE received_at < (p_cutoffs ->> 'webhookEvent')::timestamptz;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_out := v_out || jsonb_build_object('webhookEvent', v_n);

  RETURN v_out;
END
$fn$;

COMMENT ON FUNCTION ops.retention_purge(jsonb) IS
  '1019: the nightly `retention` job''s deletes (lib/jobs/retention.ts), as the migrator, for app_staff. The cutoffs are the job''s; none may be younger than the store''s floor (the founder''s period on 12 Oct 2026). Refuses a signed-in person and an unknown or missing key. Returns a count per store. SECURITY DEFINER; EXECUTE app_staff only.';

REVOKE ALL ON FUNCTION ops.retention_purge(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops.retention_purge(jsonb) TO app_staff;

-- ══ §3 · ops.migration_head() ════════════════════════════════════════════════════════════════════════════════════
-- lib/db/migrate.ts creates ops.schema_migration before the first migration, so it exists here.
CREATE OR REPLACE FUNCTION ops.migration_head() RETURNS TABLE (o_head text, o_applied integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
  SELECT max(m.filename), count(*)::integer FROM ops.schema_migration m
$fn$;

COMMENT ON FUNCTION ops.migration_head() IS
  '1019: the latest applied migration by filename and how many are applied — app/api/health''s one read of ops.schema_migration, which no runtime role can SELECT. SECURITY DEFINER; EXECUTE app_staff only.';

REVOKE ALL ON FUNCTION ops.migration_head() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops.migration_head() TO app_staff;
