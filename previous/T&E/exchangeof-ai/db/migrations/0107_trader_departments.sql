-- 0107 · the Trader (one seat that sells and buys) and departments. Owner P2 (Round 3 · Stage 3, lane A).
-- reapply-after: 0014
-- Needs 0004 (core.tenant, core.org_role), 0048 (core.tenant.account_kind), 0100 (the membership
-- perimeter), 0101/0105 (core.member_grant, core.v_member_authority) and 0106 (the officer rule
-- and the authority review).
-- Corpus: plan now-we-must-turn-abundant-lollipop.md Part 2 ("Roles", "Departments"); founder
-- decisions 9 Oct 2026 (role names Owner, Admin, Seller, Buyer, Trader, Finance, FinOps, Engineer,
-- Viewer; four experiences — Departments when one live department exists); ADR-0003 #9 amended;
-- SECURITY-R2 SEC2-002, SEC2-006.
--   §1  core.org_role — the customer role `trader`
--   §2  auth.assert_officer_by_owner() — a trader seat is an owner's to offer, make and change
--   §3  core.open_authority_review() — a new trader after T1 is reviewed
--   §4  core.v_member_authority — a trader holds BOTH legs: `sign` and `buy`
--   §5  core.department — a company's departments: a label and a filter, never a permission
--   §6  core.member_department — at most one department per person per company
--   §7  RLS and grants for both — class S (0023): no tenant write; staff writes by an owner or
--       an admin of the company, judged by the triggers
--
-- THE TRADER. `trader` carries exactly the union of `signing_officer` and `buyer_officer`
-- (lib/auth/roles.ts `PERMS.trader` is derived from those two, never retyped). On screen it is the
-- Trader / "Tüccar" (messages/*/admin.json `roleName.trader`); the slug never shows. It is an
-- acting seat like the two it unites, so everything 0106 says of an officer says of it: only an
-- owner appoints one (§2; lib/actions/auth/guard.ts `OFFICER_ROLES`), a new one after T1 opens an
-- authority review (§3), and the one SQL answer to "who can sign / buy" lists it on both sides
-- (§4). Two-step sign-in is required of it (lib/auth/roles.ts `TWO_STEP_REQUIRED_ROLES`).
--
-- DEPARTMENTS. A department is a name a company gives a group of its people and its commitments
-- ("Üretim", "Ticaret"). It decides nothing: no permission is scoped by it. It drives the
-- experience (lib/ui/audience.ts `experienceOf`: Departments when ≥ 1 live department exists), the
-- People page's grouping and the department chip filter on Commitments, Spend and Reports.
-- Archiving one unassigns its people (§6, the AFTER trigger) and keeps its name for the record; a
-- department is never deleted, and an archived one is never revived — make a new one, the name is
-- free again (the unique index is over live rows only). A commitment's department is
-- register.commitment_department (0208), not a column of register.commitment (0205 would treat a
-- new column as a term).
--
-- WHO WRITES. Settings › People (lib/actions/settings/departments.ts, lib/actions/auth/members.ts)
-- through `asStaff(session.userId)` — app_staff with `app.user_id` = the person acting, the 0101
-- pattern for an owner's decisions about the company's people (core.member_grant). The app holds
-- `settings.members.write` (owner, admin); below it the triggers re-check that the person holds an
-- owner or admin seat of the company (`department_by_owner_or_admin`, 42501). No tenant write
-- (class S of 0023): tests/db/tenant-write-perimeter.test.ts needs no new decision row. The seed
-- and the test factories write as app_migrator, exempt from the person check only.
--
-- FRESH vs LIVE. On a fresh database this runs after 0106 and before 0201; on the project database
-- after 1203. `reapply-after: 0014` because §1 is a row of core.org_role, which scripts/db-reset.ts
-- truncates and brings back by re-running 0014 — so this file is re-run after it, or a reset
-- database would refuse every trader seat (0100 `role_not_in_org`). Every statement is idempotent
-- (ON CONFLICT DO NOTHING, CREATE OR REPLACE, CREATE TABLE / INDEX IF NOT EXISTS, DROP … IF EXISTS
-- then CREATE, REVOKE then GRANT). New Drizzle mirrors: core.department, core.member_department
-- (lib/db/schema/core.ts). No SECURITY DEFINER function is added (the two replaced in §2/§3 are
-- 0106's): the department triggers run as their invoker — app_staff reads auth.member, core.tenant
-- and core.department — so tests/db/tenant-read-perimeter.test.ts `DEFINER_EXECUTE` is unchanged.

-- ══ §1 · the role ════════════════════════════════════════════════════════════════════════
INSERT INTO core.org_role (org_type, role, description) VALUES
  ('customer', 'trader', 'Sells and buys for the company: every verb of signing_officer and of buyer_officer')
ON CONFLICT DO NOTHING;

-- ══ §2 · a trader is an owner's to appoint (0106 §1, SEC2-002) ═══════════════════════════
-- 0106's body with `trader` in the officer list; nothing else changes.
CREATE OR REPLACE FUNCTION auth.assert_officer_by_owner() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  officers constant text[] := ARRAY['signing_officer', 'buyer_officer', 'trader'];
  actor uuid;
BEGIN
  IF pg_has_role(session_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'invitation' THEN
    IF NOT coalesce(NEW.role = ANY (officers), false) THEN
      RETURN NEW;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM auth.member m
                    WHERE m.organization_id = NEW.organization_id AND m.user_id = NEW.inviter_id AND m.role = 'owner') THEN
      RAISE EXCEPTION 'officer_by_owner_only: only an owner invites someone who sells or buys for the company (SEC2-002; ADR-0003 #9)'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- auth.member
  IF TG_OP = 'INSERT' THEN
    IF NOT coalesce(NEW.role = ANY (officers), false) THEN
      RETURN NEW;
    END IF;
    IF NOT EXISTS (
      SELECT 1
        FROM auth.invitation i
        JOIN auth."user" u ON u.id = NEW.user_id
       WHERE i.organization_id = NEW.organization_id
         AND lower(i.email) = lower(u.email)
         AND i.role = NEW.role
         AND i.status IN ('pending', 'accepted')
         AND EXISTS (SELECT 1 FROM auth.member o
                      WHERE o.organization_id = i.organization_id AND o.user_id = i.inviter_id AND o.role = 'owner')) THEN
      RAISE EXCEPTION 'officer_by_owner_only: a seat that sells or buys for the company comes only from an owner''s invitation (SEC2-002; ADR-0003 #9)'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE OF role, organization_id
  IF NOT coalesce(NEW.role = ANY (officers), false) AND NOT coalesce(OLD.role = ANY (officers), false) THEN
    RETURN NEW;
  END IF;
  IF NEW.role IS NOT DISTINCT FROM OLD.role AND NEW.organization_id = OLD.organization_id THEN
    RETURN NEW;
  END IF;
  actor := core.current_user();
  IF actor IS NULL
     OR (coalesce(OLD.role = ANY (officers), false) AND NOT EXISTS (SELECT 1 FROM auth.member o
                                                    WHERE o.organization_id = OLD.organization_id AND o.user_id = actor AND o.role = 'owner'))
     OR (coalesce(NEW.role = ANY (officers), false) AND NOT EXISTS (SELECT 1 FROM auth.member o
                                                    WHERE o.organization_id = NEW.organization_id AND o.user_id = actor AND o.role = 'owner')) THEN
    RAISE EXCEPTION 'officer_by_owner_only: only an owner appoints, changes or removes someone who sells or buys for the company (SEC2-002; ADR-0003 #9)'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $fn$;

COMMENT ON FUNCTION auth.assert_officer_by_owner() IS
  '0106, 0107 (SEC2-002): an acting seat (signing_officer, buyer_officer, trader — the sign / buy grant, or both) is invited by an owner, becomes a seat only from an owner''s invitation, and is changed to or from only by an owner''s session. The migrator (session_user) is exempt. SECURITY DEFINER because app_auth writes seats and invitations and holds no USAGE on schema core; callable by no role, a trigger fires without EXECUTE.';

REVOKE EXECUTE ON FUNCTION auth.assert_officer_by_owner() FROM PUBLIC;
-- The triggers (0106 invitation_officer_by_owner, member_officer_by_owner) call this function by
-- name and are unchanged.

-- ══ §3 · a new trader after T1 is reviewed (0106 §2, SEC2-006) ═══════════════════════════
-- 0106's body with `trader` among the seats that open the review; nothing else changes.
CREATE OR REPLACE FUNCTION core.open_authority_review() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  tenant  uuid;
  person  uuid;
  ot      text;
  kind    text;
  tier    core.kyb_tier;
  pending uuid;
BEGIN
  IF pg_has_role(session_user, 'app_migrator', 'MEMBER') THEN
    RETURN NULL;
  END IF;

  IF TG_TABLE_NAME = 'member_grant' THEN
    IF NEW.basis IS DISTINCT FROM 'owner' THEN
      RETURN NULL;
    END IF;
    tenant := NEW.tenant_id;
    person := NEW.user_id;
  ELSE
    IF NOT coalesce(NEW.role IN ('signing_officer', 'buyer_officer', 'trader'), false) THEN
      RETURN NULL;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.role IS NOT DISTINCT FROM OLD.role AND NEW.organization_id = OLD.organization_id THEN
      RETURN NULL;
    END IF;
    tenant := NEW.organization_id;
    person := NEW.user_id;
  END IF;

  SELECT t.org_type::text, t.account_kind::text, t.kyb_tier INTO ot, kind, tier FROM core.tenant t WHERE t.id = tenant;
  IF ot IS DISTINCT FROM 'customer' OR kind IS DISTINCT FROM 'company' OR tier IS NULL OR tier = 'T0' THEN
    RETURN NULL;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('authority_change:' || tenant::text, 0));
  SELECT k.id INTO pending
    FROM compliance.kyb_check k
   WHERE k.tenant_id = tenant AND k.event_trigger = 'authority_change' AND k.status = 'pending'
   ORDER BY k.created_at, k.id
   LIMIT 1;

  IF pending IS NULL THEN
    INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, event_trigger, collected)
    VALUES (tenant, tier, 'pending', 'authority_change', jsonb_build_object('authority_users', jsonb_build_array(person::text)));
  ELSE
    UPDATE compliance.kyb_check k
       SET collected = jsonb_set(k.collected, '{authority_users}',
                                 coalesce(k.collected -> 'authority_users', '[]'::jsonb) || to_jsonb(person::text))
     WHERE k.id = pending
       AND NOT (coalesce(k.collected -> 'authority_users', '[]'::jsonb) ? person::text);
  END IF;
  RETURN NULL;
END $fn$;

COMMENT ON FUNCTION core.open_authority_review() IS
  '0106, 0107 (SEC2-006): in a customer company at T1+, an owner-given grant or a new acting seat (signing_officer, buyer_officer, trader) opens one pending compliance.kyb_check (event_trigger authority_change, at the tier held) naming the person in collected.authority_users, or adds the person to the pending one. The migrator (session_user) is exempt. Callable by no role.';

REVOKE EXECUTE ON FUNCTION core.open_authority_review() FROM PUBLIC;

-- ══ §4 · who can sign / buy: the trader on both sides ═════════════════════════════════════
-- 0105's view, with `trader` beside each officer role. Same columns, same order, same grants.
CREATE OR REPLACE VIEW core.v_member_authority WITH (security_invoker = true) AS
  SELECT m.organization_id AS tenant_id, m.user_id, 'sign'::text AS authority, 'role'::text AS via,
         NULL::uuid AS grant_id, m.created_at AS since, NULL::text AS basis
    FROM auth.member m JOIN core.tenant t ON t.id = m.organization_id AND t.org_type = 'customer'
   WHERE m.role IN ('signing_officer', 'trader')
  UNION ALL
  SELECT m.organization_id, m.user_id, 'buy', 'role', NULL, m.created_at, NULL
    FROM auth.member m JOIN core.tenant t ON t.id = m.organization_id AND t.org_type = 'customer'
   WHERE m.role IN ('buyer_officer', 'trader')
  UNION ALL
  SELECT g.tenant_id, g.user_id, g.authority, 'grant', g.id, g.granted_at, g.basis
    FROM core.member_grant g
    JOIN auth.member m ON m.organization_id = g.tenant_id AND m.user_id = g.user_id AND m.role = 'owner'
    JOIN core.tenant t ON t.id = g.tenant_id AND t.org_type = 'customer'
   WHERE g.revoked_at IS NULL;

COMMENT ON VIEW core.v_member_authority IS
  '0101, 0105, 0107: every person who can sign / buy for a customer organisation — the seller seat (signing_officer: sign), the buyer seat (buyer_officer: buy), the trader seat (trader: both rows), each with basis NULL, or an owner''s live grant (basis owner | sole_member). The one SQL answer for the baseline countersigner, the settled-price signers, the Market "who acts" line, the person-level self-match check and the KYB file''s grant holders (J41).';

REVOKE ALL ON core.v_member_authority FROM PUBLIC, app_tenant, app_index, app_auth;
GRANT SELECT ON core.v_member_authority TO app_staff, app_regulator;

-- ══ §5 · departments ═════════════════════════════════════════════════════════════════════
-- `name` is what people read ("Üretim"): trimmed, 1–80 characters. Unique per company among
-- LIVE departments, case-insensitively — an archived name is free again.
CREATE TABLE IF NOT EXISTS core.department (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES core.tenant(id),
  name        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT ops.now(),
  archived_at timestamptz,
  CONSTRAINT department_name_shape CHECK (name = btrim(name) AND char_length(name) BETWEEN 1 AND 80)
);
CREATE UNIQUE INDEX IF NOT EXISTS department_live_name ON core.department (tenant_id, lower(name)) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS department_tenant_idx ON core.department (tenant_id);

COMMENT ON TABLE core.department IS
  '0107 (Round 3 plan Part 2): a customer company''s department — a label and a filter, never a permission. Created, renamed and archived by an owner or an admin (Settings › People, as app_staff with the person''s session; the trigger checks the seat). Archiving unassigns its people (core.member_department) and is final; never deleted. ≥ 1 live row makes the company''s experience Departments (lib/ui/audience.ts).';

-- Integrity, for every writer but the migrator's person check:
--   INSERT  a customer COMPANY (a personal account has one person and no departments); born
--           live; created_at is the business clock;
--   UPDATE  id, tenant_id and created_at never move; an archived row never changes again;
--           archived_at is stamped with the business clock;
--   DELETE  never (archive instead) — but by the migrator (the seed's TRUNCATE is not a DELETE);
--   and the person of the session holds an owner or admin seat of the company.
CREATE OR REPLACE FUNCTION core.assert_department() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  migrator boolean := pg_has_role(current_user, 'app_migrator', 'MEMBER');
  ot text;
  kind text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF migrator THEN
      RETURN OLD;
    END IF;
    RAISE EXCEPTION 'department_never_deleted: a department is archived, never deleted (0107)' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT t.org_type::text, t.account_kind::text INTO ot, kind FROM core.tenant t WHERE t.id = NEW.tenant_id;
    IF ot IS DISTINCT FROM 'customer' OR kind IS DISTINCT FROM 'company' THEN
      RAISE EXCEPTION 'department_company_only: departments exist only in a customer company (0107)' USING ERRCODE = '42501';
    END IF;
    IF NEW.archived_at IS NOT NULL THEN
      RAISE EXCEPTION 'department_born_archived: a department is created live; archiving is a later act (0107)' USING ERRCODE = '42501';
    END IF;
    IF NOT migrator THEN
      NEW.created_at := ops.now();
    END IF;
  ELSE
    IF (NEW.id, NEW.tenant_id, NEW.created_at) IS DISTINCT FROM (OLD.id, OLD.tenant_id, OLD.created_at) THEN
      RAISE EXCEPTION 'department_immutable: a department keeps its id, its company and its creation time (0107)' USING ERRCODE = '42501';
    END IF;
    IF OLD.archived_at IS NOT NULL AND NOT migrator THEN
      RAISE EXCEPTION 'department_archived: an archived department does not change; create a new one (0107)' USING ERRCODE = '42501';
    END IF;
    IF NEW.archived_at IS NOT NULL AND OLD.archived_at IS NULL AND NOT migrator THEN
      NEW.archived_at := ops.now();   -- ADR-17: the business clock, never the session's
    END IF;
  END IF;

  IF NOT migrator AND NOT EXISTS (SELECT 1 FROM auth.member m
                                   WHERE m.organization_id = NEW.tenant_id AND m.user_id = core.current_user()
                                     AND m.role IN ('owner', 'admin')) THEN
    RAISE EXCEPTION 'department_by_owner_or_admin: only an owner or an admin of the company changes its departments (0107; settings.members.write)'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $fn$;

COMMENT ON FUNCTION core.assert_department() IS
  '0107: a department is created live in a customer company, never moves company, is archived once (business clock) and never deleted; the person of the session holds an owner or admin seat of the company (the holders of settings.members.write — tests/unit/lib/roles.test.ts holds the list to PERMS). The migrator is exempt from the person check.';

REVOKE EXECUTE ON FUNCTION core.assert_department() FROM PUBLIC;

DROP TRIGGER IF EXISTS department_integrity ON core.department;
CREATE TRIGGER department_integrity
  BEFORE INSERT OR UPDATE OR DELETE ON core.department
  FOR EACH ROW EXECUTE FUNCTION core.assert_department();

-- ══ §6 · a person's department ═══════════════════════════════════════════════════════════
-- One row per person per company, or none ("No department"). Changing a person's department is
-- an UPDATE of department_id; "No department" is a DELETE of the row.
CREATE TABLE IF NOT EXISTS core.member_department (
  tenant_id     uuid NOT NULL REFERENCES core.tenant(id),
  user_id       uuid NOT NULL REFERENCES auth."user"(id) ON DELETE CASCADE,
  department_id uuid NOT NULL REFERENCES core.department(id),
  PRIMARY KEY (tenant_id, user_id)
);
CREATE INDEX IF NOT EXISTS member_department_department_idx ON core.member_department (department_id);

COMMENT ON TABLE core.member_department IS
  '0107: the department a person belongs to in a company — at most one; no row is "No department". The department is a live one of the same company and the person holds a seat there (trigger). Written by an owner or an admin (as app_staff with the person''s session); archiving the department deletes its rows. A row whose person later leaves the company stays until the next write — read it joined with auth.member.';

CREATE OR REPLACE FUNCTION core.assert_member_department() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  migrator boolean := pg_has_role(current_user, 'app_migrator', 'MEMBER');
  company uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.tenant_id ELSE NEW.tenant_id END;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.tenant_id, NEW.user_id) IS DISTINCT FROM (OLD.tenant_id, OLD.user_id) THEN
    RAISE EXCEPTION 'member_department_immutable: change the department, not the person or the company (0107)' USING ERRCODE = '42501';
  END IF;

  IF TG_OP <> 'DELETE' THEN
    IF NOT EXISTS (SELECT 1 FROM core.department d WHERE d.id = NEW.department_id AND d.tenant_id = NEW.tenant_id) THEN
      RAISE EXCEPTION 'department_other_company: the department belongs to another company (0107)' USING ERRCODE = '42501';
    END IF;
    IF EXISTS (SELECT 1 FROM core.department d WHERE d.id = NEW.department_id AND d.archived_at IS NOT NULL) THEN
      RAISE EXCEPTION 'department_archived: nobody joins an archived department (0107)' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM auth.member m WHERE m.organization_id = NEW.tenant_id AND m.user_id = NEW.user_id) THEN
      RAISE EXCEPTION 'department_not_a_member: only a person of the company joins one of its departments (0107)' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NOT migrator AND NOT EXISTS (SELECT 1 FROM auth.member m
                                   WHERE m.organization_id = company AND m.user_id = core.current_user()
                                     AND m.role IN ('owner', 'admin')) THEN
    RAISE EXCEPTION 'department_by_owner_or_admin: only an owner or an admin of the company places people in its departments (0107; settings.members.write)'
      USING ERRCODE = '42501';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $fn$;

COMMENT ON FUNCTION core.assert_member_department() IS
  '0107: a person''s department is a live department of the same company, the person holds a seat there, and the person of the session holds an owner or admin seat of the company (the migrator is exempt from that last check only). The person and the company of a row never move.';

REVOKE EXECUTE ON FUNCTION core.assert_member_department() FROM PUBLIC;

DROP TRIGGER IF EXISTS member_department_integrity ON core.member_department;
CREATE TRIGGER member_department_integrity
  BEFORE INSERT OR UPDATE OR DELETE ON core.member_department
  FOR EACH ROW EXECUTE FUNCTION core.assert_member_department();

-- Archiving a department unassigns its people, in the archiving transaction, as the person who
-- archives it (who passes the check above). Invoker: app_staff holds DELETE below.
CREATE OR REPLACE FUNCTION core.unassign_archived_department() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF NEW.archived_at IS NOT NULL AND OLD.archived_at IS NULL THEN
    DELETE FROM core.member_department md WHERE md.department_id = NEW.id;
  END IF;
  RETURN NULL;
END $fn$;

COMMENT ON FUNCTION core.unassign_archived_department() IS
  '0107: archiving a department deletes its core.member_department rows — its people are in "No department" from then on. Commitments keep their department (register.commitment_department, 0208) for the record.';

REVOKE EXECUTE ON FUNCTION core.unassign_archived_department() FROM PUBLIC;

DROP TRIGGER IF EXISTS department_archive_unassigns ON core.department;
CREATE TRIGGER department_archive_unassigns
  AFTER UPDATE OF archived_at ON core.department
  FOR EACH ROW EXECUTE FUNCTION core.unassign_archived_department();

-- ══ §7 · RLS and grants — class S (0023): no tenant write; staff writes, judged by §5/§6 ═════
ALTER TABLE core.department ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.department FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON core.department;
CREATE POLICY migrator_all ON core.department TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON core.department;
CREATE POLICY reg_r ON core.department FOR SELECT TO app_regulator USING (true);
DROP POLICY IF EXISTS staff_r ON core.department;
CREATE POLICY staff_r ON core.department FOR SELECT TO app_staff USING (true);
-- A person's session writes (asStaff(session.userId)); the trigger decides whether that person may.
DROP POLICY IF EXISTS staff_i ON core.department;
CREATE POLICY staff_i ON core.department FOR INSERT TO app_staff WITH CHECK (core.current_user() IS NOT NULL);
DROP POLICY IF EXISTS staff_u ON core.department;
CREATE POLICY staff_u ON core.department FOR UPDATE TO app_staff
  USING (archived_at IS NULL) WITH CHECK (core.current_user() IS NOT NULL);
-- Named `tenant_rw` for tests/db/grants-rls-coverage.test.ts; FOR SELECT only (class S).
DROP POLICY IF EXISTS tenant_rw ON core.department;
CREATE POLICY tenant_rw ON core.department FOR SELECT TO app_tenant USING (tenant_id = core.current_tenant());

REVOKE ALL ON core.department FROM PUBLIC, app_tenant, app_staff, app_index, app_regulator, app_auth;
GRANT SELECT ON core.department TO app_tenant, app_staff, app_regulator;
GRANT INSERT (tenant_id, name) ON core.department TO app_staff;
GRANT UPDATE (name, archived_at) ON core.department TO app_staff;

ALTER TABLE core.member_department ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.member_department FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON core.member_department;
CREATE POLICY migrator_all ON core.member_department TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON core.member_department;
CREATE POLICY reg_r ON core.member_department FOR SELECT TO app_regulator USING (true);
DROP POLICY IF EXISTS staff_r ON core.member_department;
CREATE POLICY staff_r ON core.member_department FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_i ON core.member_department;
CREATE POLICY staff_i ON core.member_department FOR INSERT TO app_staff WITH CHECK (core.current_user() IS NOT NULL);
DROP POLICY IF EXISTS staff_u ON core.member_department;
CREATE POLICY staff_u ON core.member_department FOR UPDATE TO app_staff
  USING (true) WITH CHECK (core.current_user() IS NOT NULL);
DROP POLICY IF EXISTS staff_d ON core.member_department;
CREATE POLICY staff_d ON core.member_department FOR DELETE TO app_staff USING (core.current_user() IS NOT NULL);
DROP POLICY IF EXISTS tenant_rw ON core.member_department;
CREATE POLICY tenant_rw ON core.member_department FOR SELECT TO app_tenant USING (tenant_id = core.current_tenant());

REVOKE ALL ON core.member_department FROM PUBLIC, app_tenant, app_staff, app_index, app_regulator, app_auth;
GRANT SELECT ON core.member_department TO app_tenant, app_staff, app_regulator;
GRANT INSERT (tenant_id, user_id, department_id) ON core.member_department TO app_staff;
GRANT UPDATE (department_id) ON core.member_department TO app_staff;
GRANT DELETE ON core.member_department TO app_staff;
