-- 0030 · two barrier windows the wave-3 security catalogue left open. Owner P1 (wave-4
-- shared-files fixer). Corpus: plan ADR-10 (`index.*` is app_index's and app_regulator's
-- only; app_index default-deny except the windows it needs) · Invariant 12 (index barrier) ·
-- Invariant 14 (FORCE RLS; staff_r / reg_r) · 0021 (the same two windows, closed for
-- app_tenant and for app_index's document reach).
--
-- Both are REMOVALS of reach. Nothing is granted that was not held before.
--
-- 1. core.tenant, app_index — 0012 granted `SELECT ON core.tenant` ("org names for the
--    contributor register") and 0013 gave `index_r USING (true)`, so the index administrator
--    read every organisation's registered address, registration number, jurisdiction, tax
--    residency, corporate domain, primary timezone and suspension state. The index reads
--    exactly four columns (lib/queries/index/read.ts oversightMembers / contributors /
--    licences / customerTenants; lib/jobs/index.ts contributor attestations and the
--    benchmark_admin chain list): id, display_name, org_type, kyb_tier. The table grant
--    becomes a column grant on those four. `REVOKE SELECT ON TABLE` also removes any column
--    grant, so the pair is idempotent; columns added to core.tenant later are not visible to
--    app_index unless a migration grants them by name. No SECURITY INVOKER function or row
--    policy reads core.tenant on an app_index path (checked against pg_proc / pg_policies:
--    the seven functions that read it are auth/listing/slice/KYB/payout triggers and the
--    0023 perimeter, none on a relation app_index writes).
--
-- 2. core.document, app_staff — 0013's `staff_r USING (true)` (and `staff_w`, FOR ALL, which
--    is also a SELECT policy) let every te_staff seat read the rows of the index's own
--    documents: oversight minutes, barrier-test findings, methodology proposals, the entity
--    record and the cessation policy (storeIndexDocument writes them with tenant_id NULL and
--    kind `index.*`). ADR-10's barrier runs both ways: nothing of the desk crosses to the
--    index, and the index's deliberations do not cross to the desk. No staff path reads or
--    writes an `index.*` document (the index writes its own as app_index; the seed writes as
--    app_migrator). Closed with a RESTRICTIVE policy, mirroring 0021's
--    `tenant_no_index_documents`, so a later migration that recreates `staff_r` / `staff_w`
--    by name cannot reopen it. app_regulator keeps `reg_r` (ADR-10: the regulator reads
--    index.*).

-- ── 1 · app_index reads four columns of core.tenant ──────────────────────────────────
REVOKE SELECT ON core.tenant FROM app_index;
GRANT SELECT (id, display_name, org_type, kyb_tier) ON core.tenant TO app_index;

-- ── 2 · staff never read the index's own documents ───────────────────────────────────
DROP POLICY IF EXISTS staff_no_index_documents ON core.document;
CREATE POLICY staff_no_index_documents ON core.document AS RESTRICTIVE FOR SELECT TO app_staff
  USING (kind NOT LIKE 'index.%');

COMMENT ON POLICY staff_no_index_documents ON core.document IS
  '0030: ADR-10 — a te_staff seat never reads the index''s own documents (minutes, barrier-test findings, methodology proposals, entity record, cessation policy). Restrictive, ANDed with staff_r / staff_w.';
