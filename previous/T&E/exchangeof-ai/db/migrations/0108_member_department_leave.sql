-- 0108 · a person who leaves a company leaves its department too. Owner P2 (Round 3 · Stage 4, lane D).
-- reapply-after: 0014
-- Needs 0107 (core.member_department and its trigger core.assert_member_department()).
-- Corpus: plan now-we-must-turn-abundant-lollipop.md Part 2 ("Departments"); Round 3 · Stage 4
-- lane D (the Stage 3 leftover: "a person who leaves must not keep a department row").
--   §1  core.assert_member_department() — a person may delete their OWN row
--   §2  the table comment — the row goes with the seat
--
-- WHY. `removeMemberAction` (lib/actions/auth/members.ts) deletes the person's
-- core.member_department row in the transaction that ends the seat, as the owner or admin who
-- removes them — 0107's trigger lets that through. `leaveOrganizationAction` is the person ending
-- their OWN seat, and most people who leave hold neither seat: 0107's
-- `department_by_owner_or_admin` refused them, so the row stayed behind (the reads join
-- auth.member, so it was invisible, but a re-invited person came back already "in" it). From
-- here a DELETE of the row whose person IS the session's person (`OLD.user_id =
-- core.current_user()`) passes the person check; an INSERT or UPDATE still needs an owner or an
-- admin of the company, and every other check of 0107 is unchanged. Taking oneself out of a
-- department is harmless — a department is a label and a filter, never a permission (0107).
--
-- WHY A NEW FILE. 0107 is recorded in long-lived databases (the demo database applied it on
-- 9 Oct 2026), and lib/db/migrate.ts refuses a changed applied migration. `reapply-after: 0014`
-- because 0107 carries that line: scripts/db-reset.ts re-runs 0107 after 0014, which would put
-- 0107's body of the function back, so this file is re-run after it (filename order). Every
-- statement is idempotent (CREATE OR REPLACE, COMMENT, REVOKE). No table, column, grant or
-- policy changes — RLS `staff_d` (0107 §7) already lets any session with a person delete, and
-- the trigger is what judges whose row it is. No SECURITY DEFINER: the function stays an
-- invoker function, so tests/db/tenant-read-perimeter.test.ts `DEFINER_EXECUTE` is unchanged.

-- ══ §1 · the trigger: a person's own row may go ══════════════════════════════════════════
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

  -- 0108: a person takes THEMSELVES out (leaving the company, lib/actions/auth/members.ts
  -- leaveOrganizationAction). Only a DELETE, and only of the row that is theirs.
  IF TG_OP = 'DELETE' AND OLD.user_id = core.current_user() THEN
    RETURN OLD;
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
  '0107/0108: a person''s department is a live department of the same company, the person holds a seat there, and the person of the session holds an owner or admin seat of the company (the migrator is exempt from that last check only) — except that a person may DELETE their own row (0108: leaving the company). The person and the company of a row never move.';

REVOKE EXECUTE ON FUNCTION core.assert_member_department() FROM PUBLIC;

-- ══ §2 · the table comment ═══════════════════════════════════════════════════════════════
COMMENT ON TABLE core.member_department IS
  '0107: the department a person belongs to in a company — at most one; no row is "No department". The department is a live one of the same company and the person holds a seat there (trigger). Written by an owner or an admin (as app_staff with the person''s session); archiving the department deletes its rows. 0108: the row goes with the seat — removeMemberAction (the owner or admin) and leaveOrganizationAction (the person themselves) delete it in the transaction that ends the seat; the reads still join auth.member.';
