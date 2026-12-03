-- 0207 · "Email me weekly": each person's own switch for the weekly summary mail. Owner SEC2-L3
-- (B1-S N-7; the register range). Needs 0004 (core.tenant), 0002 (auth."user").
-- Corpus: w3-register.md §4.7 and §5.2 (A3 W3-D10); BUILD-SPEC-W3-7 V28, V34 ("Weekly summary");
-- 05 §2.8 (the weekly digest).
--   §1  register.digest_preference — one row per person per organisation, written only by that
--       person (lib/actions/register/digest.ts setDigestPreferenceAction)
--   §2  RLS and grants — the person reads and writes their own row; staff read no row (the net's
--       `staff_r`); the regulator reads all
--   §3  register.digest_preferences_of(tenant) — the job's one read of an organisation's rows
--
-- WHY A ROW AND NOT A ROLE. The mail went to the register seats by role (lib/report/digest-plan.ts
-- DIGEST_ROLES). A person may want it without the role, or not want it with it. No row keeps the
-- role default; a row decides, both ways (the job: coalesce(subscribed, role ∈ DIGEST_ROLES)).
--
-- FRESH vs LIVE. Idempotent: CREATE TABLE IF NOT EXISTS, DROP POLICY IF EXISTS then CREATE, CREATE
-- OR REPLACE, REVOKE then GRANT. The tenant write perimeter (0023/0040, re-run after every
-- migration) leaves a table outside its list alone and turns no policy here into FOR ALL, because
-- none is. New definer catalogued in tests/db/definer-catalog.test.ts. One Drizzle mirror table.

-- ══ §1 · the switch ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS register.digest_preference (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES auth."user"(id) ON DELETE CASCADE,
  subscribed  boolean NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT digest_preference_one_per_person UNIQUE (tenant_id, user_id)
);

COMMENT ON TABLE register.digest_preference IS
  '0207 (B1-S N-7): whether the weekly summary mail comes to this person for this organisation. Written only by the person (RLS user_id = core.current_user()); no row keeps the role default. The digest job reads the organisation''s rows through register.digest_preferences_of().';

-- ══ §2 · RLS and grants ═══════════════════════════════════════════════════════════════════
ALTER TABLE register.digest_preference ENABLE ROW LEVEL SECURITY;
ALTER TABLE register.digest_preference FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON register.digest_preference;
CREATE POLICY migrator_all ON register.digest_preference TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON register.digest_preference;
CREATE POLICY reg_r ON register.digest_preference FOR SELECT TO app_regulator USING (true);
-- Named `tenant_rw` for tests/db/grants-rls-coverage.test.ts; FOR SELECT only — the person's own
-- row. The writes are tenant_i / tenant_u, the person's own row too.
DROP POLICY IF EXISTS tenant_rw ON register.digest_preference;
CREATE POLICY tenant_rw ON register.digest_preference FOR SELECT TO app_tenant
  USING (tenant_id = core.current_tenant() AND user_id = core.current_user());
DROP POLICY IF EXISTS tenant_i ON register.digest_preference;
CREATE POLICY tenant_i ON register.digest_preference FOR INSERT TO app_tenant
  WITH CHECK (tenant_id = core.current_tenant() AND user_id = core.current_user());
DROP POLICY IF EXISTS tenant_u ON register.digest_preference;
CREATE POLICY tenant_u ON register.digest_preference FOR UPDATE TO app_tenant
  USING (tenant_id = core.current_tenant() AND user_id = core.current_user())
  WITH CHECK (tenant_id = core.current_tenant() AND user_id = core.current_user());
-- Staff read no row (the net's name for "none"); the job reads through §3.
DROP POLICY IF EXISTS staff_r ON register.digest_preference;
CREATE POLICY staff_r ON register.digest_preference FOR SELECT TO app_staff USING (false);

REVOKE ALL ON register.digest_preference FROM PUBLIC, app_tenant, app_staff, app_compliance, app_index, app_regulator, app_auth;
GRANT SELECT ON register.digest_preference TO app_tenant, app_staff, app_regulator;
GRANT INSERT (tenant_id, user_id, subscribed) ON register.digest_preference TO app_tenant;
GRANT UPDATE (subscribed, updated_at) ON register.digest_preference TO app_tenant;

-- ══ §3 · the job's read ═══════════════════════════════════════════════════════════════════
-- The digest job runs per organisation as that organisation's session with no person
-- (lib/jobs/digest.ts `withSession({ tenantId, userId: null })` — the engine's own run, 0033),
-- which the own-row policy above answers with nothing. This is its one door: the organisation's
-- rows, to its own engine run only — a signed-in person's session, or another organisation's,
-- is refused by name.
CREATE OR REPLACE FUNCTION register.digest_preferences_of(p_tenant uuid)
RETURNS TABLE (user_id uuid, subscribed boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF core.current_tenant() IS DISTINCT FROM p_tenant OR core.current_user() IS NOT NULL THEN
    RAISE EXCEPTION 'digest_preferences_engine_only: the organisation''s own engine run reads its digest preferences (0207)'
      USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT d.user_id, d.subscribed FROM register.digest_preference d WHERE d.tenant_id = p_tenant;
END $fn$;

COMMENT ON FUNCTION register.digest_preferences_of(uuid) IS
  '0207 (B1-S N-7): every person''s weekly-summary switch in the organisation — to that organisation''s own engine run (tenant session, no person) and nobody else. EXECUTE app_tenant; the digest job (lib/jobs/digest.ts) joins it with the members.';

REVOKE ALL ON FUNCTION register.digest_preferences_of(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION register.digest_preferences_of(uuid) TO app_tenant;
