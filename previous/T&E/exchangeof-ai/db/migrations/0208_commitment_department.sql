-- 0208 · a commitment's department. Owner A-register (Round 3 · Stage 3, lane A; the register range).
-- Needs 0005 (register.commitment), 0107 (core.department).
-- Corpus: plan now-we-must-turn-abundant-lollipop.md Part 2 ("Departments": the department chip on
-- Commitments, Spend and Reports in the Departments experience).
--   §1  register.commitment_department — at most one department per commitment
--   §2  its integrity trigger — the commitment and the department are of the same company
--   §3  RLS and grants — class S (0023): no tenant write; staff writes by an owner, an admin or a
--       finops seat of the company, judged by the trigger
--
-- WHY A TABLE AND NOT A COLUMN. A column of register.commitment would be a term of the commitment
-- to 0205's verification backstop and to 0101's `register.commitment_term_authors` (every column
-- of a revision's before/after that is not on their short list is a term), so tagging a commitment
-- with a department would un-verify it and make the tagger its author. A department is a label
-- and a filter, never a term: it lives beside the commitment.
--
-- WHO WRITES. The commitment forms and the commitments list (lib/actions/register/* or
-- lib/actions/settings/departments.ts) through `asStaff(session.userId)`, as 0107's departments:
-- the app holds `register.commitment.write`; the trigger re-checks that the person of the session
-- holds an owner, admin or finops seat of the company — the holders of that verb
-- (tests/unit/lib/roles.test.ts holds the list to PERMS). No row is "No department". A row keeps
-- pointing at a department that is later archived (the record of where it was); the filter offers
-- live departments only.
--
-- FRESH vs LIVE. On a fresh database after 0207, on the project database after 1203; idempotent
-- (CREATE TABLE / INDEX IF NOT EXISTS, CREATE OR REPLACE, DROP … IF EXISTS then CREATE, REVOKE then
-- GRANT). New Drizzle mirror: register.commitment_department (lib/db/schema/register.ts). No
-- SECURITY DEFINER function.

-- ══ §1 · the label ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS register.commitment_department (
  commitment_id uuid PRIMARY KEY REFERENCES register.commitment(id) ON DELETE CASCADE,
  tenant_id     uuid NOT NULL REFERENCES core.tenant(id),
  department_id uuid NOT NULL REFERENCES core.department(id)
);
CREATE INDEX IF NOT EXISTS commitment_department_tenant_idx ON register.commitment_department (tenant_id, department_id);

COMMENT ON TABLE register.commitment_department IS
  '0208 (Round 3 plan Part 2): the department a commitment belongs to — a label and a filter, not a term (0205), so not a column of register.commitment. At most one; no row is "No department". Same company as the commitment and the department (trigger). Written by an owner, admin or finops seat (as app_staff with the person''s session). Kept when the department is archived.';

-- ══ §2 · integrity ═══════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION register.assert_commitment_department() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  migrator boolean := pg_has_role(current_user, 'app_migrator', 'MEMBER');
  company uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.tenant_id ELSE NEW.tenant_id END;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.commitment_id, NEW.tenant_id) IS DISTINCT FROM (OLD.commitment_id, OLD.tenant_id) THEN
    RAISE EXCEPTION 'commitment_department_immutable: change the department, not the commitment or the company (0208)' USING ERRCODE = '42501';
  END IF;

  IF TG_OP <> 'DELETE' THEN
    IF NOT EXISTS (SELECT 1 FROM register.commitment c WHERE c.id = NEW.commitment_id AND c.tenant_id = NEW.tenant_id) THEN
      RAISE EXCEPTION 'commitment_other_company: the commitment belongs to another company (0208)' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM core.department d WHERE d.id = NEW.department_id AND d.tenant_id = NEW.tenant_id) THEN
      RAISE EXCEPTION 'department_other_company: the department belongs to another company (0208)' USING ERRCODE = '42501';
    END IF;
    IF (TG_OP = 'INSERT' OR NEW.department_id IS DISTINCT FROM OLD.department_id)
       AND EXISTS (SELECT 1 FROM core.department d WHERE d.id = NEW.department_id AND d.archived_at IS NOT NULL) THEN
      RAISE EXCEPTION 'department_archived: nothing new is filed under an archived department (0208)' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NOT migrator AND NOT EXISTS (SELECT 1 FROM auth.member m
                                   WHERE m.organization_id = company AND m.user_id = core.current_user()
                                     AND m.role IN ('owner', 'admin', 'finops')) THEN
    RAISE EXCEPTION 'commitment_department_by_writer: only a person who enters the company''s commitments files them under a department (0208; register.commitment.write)'
      USING ERRCODE = '42501';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $fn$;

COMMENT ON FUNCTION register.assert_commitment_department() IS
  '0208: a commitment''s department is one of the same company (live when it is set), the commitment is the company''s, and the person of the session holds an owner, admin or finops seat there (the holders of register.commitment.write; the migrator is exempt from that check only). The commitment and the company of a row never move.';

REVOKE EXECUTE ON FUNCTION register.assert_commitment_department() FROM PUBLIC;

DROP TRIGGER IF EXISTS commitment_department_integrity ON register.commitment_department;
CREATE TRIGGER commitment_department_integrity
  BEFORE INSERT OR UPDATE OR DELETE ON register.commitment_department
  FOR EACH ROW EXECUTE FUNCTION register.assert_commitment_department();

-- ══ §3 · RLS and grants — class S (0023): no tenant write ════════════════════════════════
ALTER TABLE register.commitment_department ENABLE ROW LEVEL SECURITY;
ALTER TABLE register.commitment_department FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON register.commitment_department;
CREATE POLICY migrator_all ON register.commitment_department TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON register.commitment_department;
CREATE POLICY reg_r ON register.commitment_department FOR SELECT TO app_regulator USING (true);
DROP POLICY IF EXISTS staff_r ON register.commitment_department;
CREATE POLICY staff_r ON register.commitment_department FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_i ON register.commitment_department;
CREATE POLICY staff_i ON register.commitment_department FOR INSERT TO app_staff WITH CHECK (core.current_user() IS NOT NULL);
DROP POLICY IF EXISTS staff_u ON register.commitment_department;
CREATE POLICY staff_u ON register.commitment_department FOR UPDATE TO app_staff
  USING (true) WITH CHECK (core.current_user() IS NOT NULL);
DROP POLICY IF EXISTS staff_d ON register.commitment_department;
CREATE POLICY staff_d ON register.commitment_department FOR DELETE TO app_staff USING (core.current_user() IS NOT NULL);
-- Named `tenant_rw` for tests/db/grants-rls-coverage.test.ts; FOR SELECT only (class S).
DROP POLICY IF EXISTS tenant_rw ON register.commitment_department;
CREATE POLICY tenant_rw ON register.commitment_department FOR SELECT TO app_tenant USING (tenant_id = core.current_tenant());

REVOKE ALL ON register.commitment_department FROM PUBLIC, app_tenant, app_staff, app_index, app_regulator, app_auth;
GRANT SELECT ON register.commitment_department TO app_tenant, app_staff, app_regulator;
GRANT INSERT (commitment_id, tenant_id, department_id) ON register.commitment_department TO app_staff;
GRANT UPDATE (department_id) ON register.commitment_department TO app_staff;
GRANT DELETE ON register.commitment_department TO app_staff;
