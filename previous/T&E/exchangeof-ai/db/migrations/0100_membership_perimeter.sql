-- 0100 · the membership perimeter: one canonical role per seat, of its organisation's type. Owner P2.
-- reapply-after: 0014
-- Corpus: ADR-09 / ADR-10 / ADR-11; ADR-0003 #9; integrity §2.1–2.4; BUILD-SPEC §2.5 (R18).
--
-- THE GAP. Until this file a customer owner or admin could invite a seat as `ops_admin` or
-- `index_admin` (lib/actions/auth/invitation.ts validated against ALL_ROLES), and Better Auth's
-- own HTTP endpoints (/organization/update-member-role, /organization/invite-member) accepted any
-- configured role, or several comma-joined — a customer seat carrying staff or index verbs. The
-- TypeScript now refuses both (invitation.ts `role_not_in_org`; server.ts closes those paths over
-- HTTP); this file is the enforcement that cannot be bypassed, from psql and the seed included.
--
-- WHY `reapply-after: 0014`: §1 deletes the stray `auditor_ro` row 0014 seeds into core.org_role
-- (lib/auth/roles.ts defines no such role), and scripts/db-reset.ts re-runs 0014 on every reset.
-- Every statement here is idempotent; on a reset the tables are already truncated when it runs.
--
-- WHY SECURITY DEFINER (both functions below). A seat is written by three database roles:
-- app_staff (createTenant, a role change), app_migrator (the seed) and app_auth (Better Auth
-- accepting an invitation, creating one). app_auth holds SELECT on core.tenant (0012:64, "the
-- ADR-09 membership trigger reads it") but never USAGE on schema core, and ADR-10 keeps it that
-- way: app_auth is Better Auth's tables and nothing else. So the barrier trigger 0002 wrote as
-- an INVOKER function failed with 42501 for every seat app_auth inserted into an operating or
-- index organisation, and this file's own check would have failed for every seat app_auth
-- inserted anywhere. Both run as their owner (app_migrator, which reads core.* through its
-- `migrator_all` policies), with search_path pinned; EXECUTE is revoked from PUBLIC, and a trigger
-- does not need it to fire. tests/db/tenant-read-perimeter.test.ts `DEFINER_EXECUTE` names both.

-- ══ §1 · the catalogue ════════════════════════════════════════════════════════════════════
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM auth.member WHERE role = 'auditor_ro')
     OR EXISTS (SELECT 1 FROM auth.invitation WHERE role = 'auditor_ro' AND status = 'pending') THEN
    RAISE EXCEPTION '0100: a seat or a pending invitation holds auditor_ro, a role lib/auth/roles.ts does not define — investigate before migrating';
  END IF;
END $$;
DELETE FROM core.org_role WHERE org_type = 'customer' AND role = 'auditor_ro';

-- ══ §2 · refuse to apply over data that already breaks the rule ══════════════════════════
DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(format('member %s: %s in a %s organisation', m.id, m.role, coalesce(t.org_type::text, 'tenant-less')), '; ') INTO bad
    FROM auth.member m LEFT JOIN core.tenant t ON t.id = m.organization_id
   WHERE t.id IS NULL
      OR NOT EXISTS (SELECT 1 FROM core.org_role r WHERE r.org_type = t.org_type AND r.role = m.role);
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION '0100: seats whose role is not a role of their organisation''s type — investigate before migrating: %', bad;
  END IF;
  SELECT string_agg(format('invitation %s: %s in a %s organisation', i.id, coalesce(i.role, 'null'), coalesce(t.org_type::text, 'tenant-less')), '; ') INTO bad
    FROM auth.invitation i LEFT JOIN core.tenant t ON t.id = i.organization_id
   WHERE i.status = 'pending'
     AND (t.id IS NULL
          OR i.role IS NULL
          OR NOT EXISTS (SELECT 1 FROM core.org_role r WHERE r.org_type = t.org_type AND r.role = i.role));
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION '0100: pending invitations whose role is not a role of their organisation''s type — investigate before migrating: %', bad;
  END IF;
END $$;

-- ══ §3 · a role belongs to its organisation's type ═══════════════════════════════════════
-- A CONSTRAINT trigger, deferred to COMMIT, so createTenant() may write the seat before or after
-- core.tenant in one transaction. Deferred also means the event's NEW may be stale by the time it
-- fires (a seat inserted and then given another role in the same transaction queues two events),
-- so the function judges the row AS IT IS AT COMMIT, re-read by id; a row deleted since is fine.
-- One canonical slug: Better Auth stores several roles comma-joined ("owner,signing_officer"),
-- and no such string is a row of core.org_role, so a multi-role seat is refused here as well.
-- 23514 (check_violation), not 42501: lib/queries/auth/sql's `isNotGranted` reads 42501 as a
-- missing GRANT, and this is a broken rule, not a missing grant.
CREATE OR REPLACE FUNCTION auth.assert_role_fits_org() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  org  uuid;
  slug text;
  ot   text;
BEGIN
  IF TG_TABLE_NAME = 'member' THEN
    SELECT m.organization_id, m.role INTO org, slug FROM auth.member m WHERE m.id = NEW.id;
  ELSE
    SELECT i.organization_id, i.role INTO org, slug FROM auth.invitation i WHERE i.id = NEW.id;
  END IF;
  IF NOT FOUND THEN
    RETURN NULL;  -- deleted later in the same transaction: nothing is left to judge
  END IF;

  SELECT t.org_type::text INTO ot FROM core.tenant t WHERE t.id = org;
  IF ot IS NULL THEN
    RAISE EXCEPTION 'role_no_tenant: organisation % has no core.tenant row, so no role fits it (ADR-11)', org
      USING ERRCODE = '23503';
  END IF;
  IF slug IS NULL OR NOT EXISTS (SELECT 1 FROM core.org_role r WHERE r.org_type::text = ot AND r.role = slug) THEN
    RAISE EXCEPTION 'role_not_in_org: % is not a role of a % organisation (ADR-09; ADR-0003 #9)', coalesce(slug, 'null'), ot
      USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END $fn$;

REVOKE EXECUTE ON FUNCTION auth.assert_role_fits_org() FROM PUBLIC;

COMMENT ON FUNCTION auth.assert_role_fits_org() IS
  '0100: a seat or an invitation carries exactly one role of its organisation''s type (core.org_role), judged at COMMIT on the row as it then is. SECURITY DEFINER because app_auth, which writes seats and invitations, holds no USAGE on schema core (ADR-10).';

DROP TRIGGER IF EXISTS member_role_fits_org ON auth.member;
CREATE CONSTRAINT TRIGGER member_role_fits_org
  AFTER INSERT OR UPDATE OF role, organization_id ON auth.member
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION auth.assert_role_fits_org();

DROP TRIGGER IF EXISTS invitation_role_fits_org ON auth.invitation;
CREATE CONSTRAINT TRIGGER invitation_role_fits_org
  AFTER INSERT OR UPDATE OF role, organization_id ON auth.invitation
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION auth.assert_role_fits_org();

-- ══ §4 · the barrier trigger, readable by the role that accepts invitations ═════════════
-- 0002's body, unchanged, now SECURITY DEFINER with a pinned search_path (see the header): the
-- same rule, which app_auth could not evaluate at all before this file.
CREATE OR REPLACE FUNCTION auth.assert_barrier_membership() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  new_type text;
  clash    text;
BEGIN
  SELECT t.org_type::text INTO new_type FROM core.tenant t WHERE t.id = NEW.organization_id;
  IF new_type IS NULL OR new_type NOT IN ('te_staff', 'benchmark_admin') THEN
    RETURN NEW;
  END IF;
  SELECT t.org_type::text INTO clash
    FROM auth.member m
    JOIN core.tenant t ON t.id = m.organization_id
   WHERE m.user_id = NEW.user_id
     AND m.id IS DISTINCT FROM NEW.id
     AND t.org_type::text IN ('te_staff', 'benchmark_admin')
     AND t.org_type::text <> new_type
   LIMIT 1;
  IF clash IS NOT NULL THEN
    RAISE EXCEPTION 'barrier_membership: a user may not be a member of both the % and % organizations (ADR-09, GOV3)', clash, new_type
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $fn$;

REVOKE EXECUTE ON FUNCTION auth.assert_barrier_membership() FROM PUBLIC;
