-- 0052 · the staff audit barrier — the operating side stops reading the index administrator's
-- audit chain. Owner P1 (00xx range; Round 4 · Part 2 lane L-ADMIN-SEC, debt register #46).
-- Corpus: SECURITY-R1 SEC-018 (the R2 remainder) · least-privilege LP-6b · ADR-05 (the chain) ·
-- ADR-10 (the barrier) · GOV3.
--   §1  ops.is_index_chain(uuid) — is this chain an index administrator's? SECURITY DEFINER
--   §2  app_index's own window on ops.audit_event and ops.audit_chain_head: its chains only
--   §3  staff_no_index_chain — RESTRICTIVE, on both tables: no te_staff seat reads, writes or
--       moves the head of an index administrator's chain
--
-- THE DEFECT. Every audit row was an `app_staff` INSERT (lib/queries/auth/audit.ts `insertAudit`
-- ran `asStaff`), the index administrator's included, so 0020's `staff_r USING (true)` on
-- ops.audit_event had to stay: a SELECT restriction would have broken every index audit write.
-- Every te_staff seat — the desk that brokers the trades the index prices — could therefore read
-- what the index administrator did, when, and on which series (/admin/audit lists every chain).
-- ADR-10's barrier runs both ways; 0705 closed the pager (ops.internal_alert) and 0030 the
-- documents, and this closes the chain.
--
-- THE FIX, IN ONE FILE (LP-6b: the writer moves and the barrier lands together, or one of them
-- breaks the other):
--   · the index administrator's rows are written AS app_index (`writeIndexAudit` → `withIndex`;
--     `writeAudit` itself routes a row for an index chain there, so no other caller can forget);
--   · app_index gets its own row policies — it held INSERT/SELECT grants on ops.audit_event since
--     0012 but no policy, so those grants reached zero rows;
--   · a RESTRICTIVE policy takes the index chains out of every staff policy on both tables. It is
--     FOR ALL, so it narrows SELECT (the rows, the counts, the head) and every write: staff can
--     neither read an index row nor move an index head (a staff UPDATE of the head would break
--     the chain without leaving a row). RESTRICTIVE, so a later migration that recreates
--     `staff_r` / `staff_w` by name cannot reopen it (0030's reasoning). app_compliance is a
--     member of app_staff (db/roles.sql), so it is barred too.
--   · app_regulator keeps `reg_r USING (true)` on both tables: ADR-10 — the regulator reads the
--     index side. Tenants never read a chain but their own (0020 tenant_rw), unchanged.
--
-- WHO VERIFIES THE INDEX CHAINS NOW. `audit_verify` (lib/jobs/audit.ts, every chain; lib/jobs/
-- index.ts, the administrator's own) reads an index chain as app_index, its head first; the
-- hourly anchor and ship add the index heads read the same way. /admin/audit lists no index
-- chain (lib/queries/admin/audit.ts `listChains` filters on §1 as well as the policy).
--
-- WHY A DEFINER. The question "is this chain an index administrator's?" is a row of core.tenant;
-- the answer must not depend on the caller's window onto it (app_index reads four columns of it,
-- 0030; a later perimeter may narrow staff's). Owned by app_migrator (no BYPASSRLS; migrator_all
-- on core.tenant), search_path pinned, EXECUTE app_staff and app_index only — the two roles whose
-- policies call it. NULL (the platform chain's rows) answers false: the platform chain stays the
-- operating side's.
--
-- FRESH vs LIVE. On a fresh database this runs after 0051 and before 0100; on the project database
-- after 1203. It reads only 0004 (core.tenant), 0011 (the two tables), 0012/0015 (their grants) and
-- 0020 (`index_chain`, replaced here) objects; no later file drops or recreates a policy named
-- here (0023/0031/0040/0913 rewrite app_tenant policies only). Idempotent: CREATE OR REPLACE,
-- DROP POLICY IF EXISTS then CREATE, REVOKE then GRANT.
--
-- Two lists outside this file name the definer (append-only, J28): tests/db/definer-catalog.test.ts
-- (`ops.is_index_chain(uuid)`, EXECUTE app_index + app_staff) and tests/db/tenant-read-perimeter.
-- test.ts DEFINER_EXECUTE (`{ tenant: false, index: true }`).

-- ══ §1 · is this chain an index administrator's? ══════════════════════════════════════════
CREATE OR REPLACE FUNCTION ops.is_index_chain(p_chain uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
  SELECT p_chain IS NOT NULL
     AND EXISTS (SELECT 1 FROM core.tenant t WHERE t.id = p_chain AND t.org_type = 'benchmark_admin')
$fn$;

COMMENT ON FUNCTION ops.is_index_chain(uuid) IS
  '0052 (debt #46, SEC-018): true when the chain (a tenant id) belongs to an index administrator (org_type benchmark_admin); false for NULL (the platform chain) and every other organisation. The row predicate of app_index''s window and of staff_no_index_chain. SECURITY DEFINER; EXECUTE app_staff and app_index.';

REVOKE EXECUTE ON FUNCTION ops.is_index_chain(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops.is_index_chain(uuid) TO app_staff, app_index;

-- ══ §2 · app_index's own chains ═══════════════════════════════════════════════════════════
-- Its rows are written by `writeIndexAudit` (withIndex) and verified by audit_verify as app_index.
-- `RETURNING id` and ops.link_audit_event (SECURITY INVOKER: it locks, inserts and moves the head
-- as the writer) need the SELECT and the head window too. No UPDATE or DELETE: 0012 revoked both
-- from every runtime role (append-only by grant, Invariant 15).
DROP POLICY IF EXISTS index_r ON ops.audit_event;
CREATE POLICY index_r ON ops.audit_event FOR SELECT TO app_index
  USING (ops.is_index_chain(tenant_id));
DROP POLICY IF EXISTS index_i ON ops.audit_event;
CREATE POLICY index_i ON ops.audit_event FOR INSERT TO app_index
  WITH CHECK (ops.is_index_chain(tenant_id));

-- 0020 gave app_index the PLATFORM chain's head, for writes it never had a row policy to make;
-- that window only let it move the platform head without a row. It now holds its own heads only.
DROP POLICY IF EXISTS index_chain ON ops.audit_chain_head;
CREATE POLICY index_chain ON ops.audit_chain_head TO app_index
  USING (ops.is_index_chain(chain_key))
  WITH CHECK (ops.is_index_chain(chain_key));

-- ══ §3 · the operating side does not read, write or move an index chain ═══════════════════
DROP POLICY IF EXISTS staff_no_index_chain ON ops.audit_event;
CREATE POLICY staff_no_index_chain ON ops.audit_event AS RESTRICTIVE FOR ALL TO app_staff
  USING (NOT ops.is_index_chain(tenant_id))
  WITH CHECK (NOT ops.is_index_chain(tenant_id));

COMMENT ON POLICY staff_no_index_chain ON ops.audit_event IS
  '0052 (debt #46, SEC-018): a te_staff seat (app_compliance included) neither reads nor writes a row of an index administrator''s audit chain. Restrictive, ANDed with staff_r / staff_w. The regulator keeps reg_r.';

DROP POLICY IF EXISTS staff_no_index_chain ON ops.audit_chain_head;
CREATE POLICY staff_no_index_chain ON ops.audit_chain_head AS RESTRICTIVE FOR ALL TO app_staff
  USING (NOT ops.is_index_chain(chain_key))
  WITH CHECK (NOT ops.is_index_chain(chain_key));

COMMENT ON POLICY staff_no_index_chain ON ops.audit_chain_head IS
  '0052 (debt #46, SEC-018): a te_staff seat neither reads nor moves the head of an index administrator''s audit chain. Restrictive, ANDed with staff_r / staff_w. The regulator keeps reg_r.';
