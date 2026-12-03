-- 0708 · index people minimisation — an analyst reads their own conflict declarations and
-- trading-prohibition records, not their colleagues'; and no index page reads anyone's email.
-- Owner F-index (index range 07xx). 25 Sep 2026.
--
-- Founder answer 5, 25 Sep 2026: "they should see less of each other's data. No unnecessary data
-- should be shown." DECISIONS-SPEC D5 and A-LP4 (J8: this is 0708; 0707 went to the charts
-- audience); decisions/least-privilege.md §2.4, §4.3 item 8, §5 LP-4.
--
-- Builds on 0008 (index.coi_register), 0013 (core.trading_prohibition_record is FORCE RLS), 0701
-- (index.v_person) and 0703 (app_index's index_r on the prohibition records). No 0014 object is
-- touched, so no `reapply-after` line. Idempotent: ENABLE/FORCE, DROP POLICY IF EXISTS then
-- CREATE, DROP VIEW IF EXISTS then CREATE, GRANT, COMMENT.
--
-- ── WHO IS NARROWED ─────────────────────────────────────────────────────────────────────
-- Only a session that NAMES the analyst: `core.current_role() = 'index_analyst'` (app.role, which
-- lib/db/withSession.ts sets from the seat; `asReader` passes the seat's role on every index page
-- read — tests/perimeter/index-reader-role.test.ts pins that). index_admin and both oversight
-- roles keep the whole register and review it (`index.coi.read_all`, lib/auth/roles.ts). A NULL
-- role — the index jobs, the write inside an action — keeps today's reach, because
-- `NULL IS DISTINCT FROM 'index_analyst'` is true. An analyst session with no app.user_id reads
-- nothing: `user_id = NULL` is not true. The regulator (app_regulator) reads every row (reg_r).
--
-- The application filters the same rows first (lib/queries/index/read.ts `coiRegister`,
-- `prohibitionRecords`, from the seat's `index.coi.read_all`); this file is the lock behind that
-- filter, so a page that forgot it would still show an analyst only their own rows.
--
-- ── WHAT THE ANALYST STILL READS ────────────────────────────────────────────────────────
-- Their own declarations and records, and every colleague's NAME through index.v_person: a name
-- is how the register, the barrier test and the entity record say who. An email is drawn on no
-- index page, so the view stops carrying it (§3).

-- ── 1 · the conflict register gets row-level security ───────────────────────────────────
-- It has no tenant_id, so 0013's loop never enabled RLS on it, and every app_index session read
-- every person's conflicts, analyst included. A policy names one command, so the reads and the
-- two writes are separate policies. There is no delete path (lib/actions/index/governance.ts
-- inserts only), so there is no delete policy: a DELETE by app_index matches no row.
ALTER TABLE index.coi_register ENABLE ROW LEVEL SECURITY;
ALTER TABLE index.coi_register FORCE ROW LEVEL SECURITY;

-- The seed and the migrator (0013's rule: an explicit policy, never BYPASSRLS).
DROP POLICY IF EXISTS migrator_all ON index.coi_register;
CREATE POLICY migrator_all ON index.coi_register TO app_migrator USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS index_r ON index.coi_register;
CREATE POLICY index_r ON index.coi_register FOR SELECT TO app_index
  USING (core.current_role() IS DISTINCT FROM 'index_analyst' OR user_id = core.current_user());

-- `addCoiAction` guards on `index.coi.write` (index_admin and both oversight roles; the analyst
-- holds none). Its `INSERT … RETURNING` also passes index_r, because the writer is not the analyst.
DROP POLICY IF EXISTS index_i ON index.coi_register;
CREATE POLICY index_i ON index.coi_register FOR INSERT TO app_index WITH CHECK (true);

DROP POLICY IF EXISTS index_u ON index.coi_register;
CREATE POLICY index_u ON index.coi_register FOR UPDATE TO app_index USING (true) WITH CHECK (true);

-- ADR-10: the regulator reads everything and writes nothing (0012 grants it SELECT only).
DROP POLICY IF EXISTS reg_r ON index.coi_register;
CREATE POLICY reg_r ON index.coi_register FOR SELECT TO app_regulator USING (true);

COMMENT ON POLICY index_r ON index.coi_register IS
  'Founder answer 5 (0708): an index_analyst session reads only its own declarations; every other app_index session (index_admin, oversight, a NULL-role job) reads the whole register.';

-- ── 2 · the prohibition records: an analyst reads their own ──────────────────────────────
-- RESTRICTIVE, so it narrows 0703's index_r (benchmark_admin seats only) rather than adding to
-- it, and only for app_index. The writer (app_staff's self_sign, 0104), the session hold
-- (lib/queries/auth/tenant.ts, as app_staff) and the regulator are untouched.
DROP POLICY IF EXISTS index_analyst_own ON core.trading_prohibition_record;
CREATE POLICY index_analyst_own ON core.trading_prohibition_record AS RESTRICTIVE FOR SELECT TO app_index
  USING (core.current_role() IS DISTINCT FROM 'index_analyst' OR user_id = core.current_user());

COMMENT ON POLICY index_analyst_own ON core.trading_prohibition_record IS
  'Founder answer 5 (0708): narrows index_r (0703) for an index_analyst session to its own records; index_admin, oversight and a NULL-role job keep every benchmark_admin seat''s records.';

-- ── 3 · the index side's people: names, not emails ──────────────────────────────────────
-- 0701's view selected `email`, which lib/queries/index/read.ts `people()` fetched and no page
-- drew. CREATE OR REPLACE cannot drop a column, so the view is dropped and recreated with the
-- same WHERE (the members of a benchmark_admin organisation, nothing else). Nothing depends on
-- it but queries. Owner-run with `security_barrier`, as before; auth."user" is still never
-- granted to app_index.
DROP VIEW IF EXISTS index.v_person;
CREATE VIEW index.v_person
WITH (security_barrier = true) AS
  SELECT u.id, u.name
    FROM auth."user" u
   WHERE EXISTS (
     SELECT 1
       FROM auth.member m
       JOIN core.tenant t ON t.id = m.organization_id
      WHERE m.user_id = u.id AND t.org_type = 'benchmark_admin'
   );

REVOKE ALL ON index.v_person FROM PUBLIC;
GRANT SELECT ON index.v_person TO app_index, app_regulator;

COMMENT ON VIEW index.v_person IS
  '04 §8.4 — the index administrator''s own staff, the only people app_index may name: id and name (0708, founder answer 5: no email — no index page draws one). auth."user" is never granted to app_index.';
