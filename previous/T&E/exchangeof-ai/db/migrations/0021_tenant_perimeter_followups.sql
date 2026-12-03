-- 0021 · the tenant read perimeter, second pass. Owner P1 (wave-3 security fixer).
-- Corpus: plan Invariant 14 (FORCE RLS; app_index default-deny except views) · ADR-09/10
-- (the barrier is a GRANT; `index.*` is app_index's and app_regulator's only; app_index
-- sees the market through the evidence pack and two views, and nothing of the desk) ·
-- 04 §8.2 rank 1b (the administrator holds the evidence behind a print) · 0020 (the
-- classification this file re-ran against pg_catalog — every decision in 0020 held).
--
-- Three things the re-run found that 0020 did not cover, each a REMOVAL of reach:
--
-- 1. core.tenant — a customer or provider session could UPDATE its own row (0012's schema-
--    wide write grant; 0013's tenant_rw is FOR ALL). Proven on a fresh database:
--      SET ROLE app_tenant; UPDATE core.tenant SET org_type = 'regulator_readonly' … → UPDATE 1
--      SET ROLE app_tenant; UPDATE core.tenant SET kyb_tier = 'T3' …                 → UPDATE 1
--    lib/queries/auth/tenant.ts reads org_type to choose the session's database role, so the
--    first line is "read everything"; the second self-clears KYB (08 §2.1). DELETE would
--    cascade the organisation's own records away. No application path writes core.tenant as
--    app_tenant: createTenant, the org profile and onboarding profile all run as app_staff
--    (lib/actions/auth/create-tenant.ts, lib/actions/auth/organization.ts,
--    lib/actions/onboarding/profile.ts), and Better Auth runs as app_auth. The SELECT
--    (a tenant reads itself) stays.
--
-- 2. core.document — two windows wider than the barrier:
--    · app_index held `index_r USING (true)` (0702): the administrator read every
--      organisation's document rows — desk baselines and recovery evidence, KYB and
--      provenance declarations, order forms, distress attestations — whose kind, tenant and
--      uploader alone say who is engaging the desk (ADR-10: nothing of the desk crosses).
--      What the index reads (lib/queries/index/read.ts, lib/queries/index/write.ts) is its
--      own `index.*` documents; 04 §8.2 adds the documents of an evidence pack.
--    · app_tenant's tenant_rw admits `tenant_id IS NULL` for platform documents (0013), and
--      the index stores its minutes, barrier-test findings, methodology proposals, entity
--      record and cessation policy with tenant_id NULL (storeIndexDocument). Every customer
--      could read those rows, and lib/queries/market-seller/documents.ts#documentView opens
--      any readable document by id and fetches its bytes.
--    Both are closed with RESTRICTIVE policies, not by replacing 0702's permissive one: on a
--    fresh database this file runs BEFORE 0702, which drops and recreates `index_r` by
--    name — a replacement here would be undone there, a restrictive policy of another name
--    is ANDed with whatever 0702 creates, in either order.
--
-- 3. The three views 0020 switched to security_invoker kept app_tenant's INSERT/UPDATE/
--    DELETE (0012's schema-wide grant reached views). A tenant view is a read window; as the
--    invoker a write through it could do no more than the base table allows, but the
--    privilege has no reader and a later CREATE OR REPLACE without the option would make it
--    a write as the owner.
--
-- Nothing here adds a privilege for app_tenant or app_regulator. The one EXECUTE granted
-- (market.is_evidence_document to app_index) is the predicate of the narrowed policy.
-- Idempotent: REVOKE, CREATE OR REPLACE FUNCTION, DROP POLICY IF EXISTS before CREATE.
-- tests/db/tenant-read-perimeter.test.ts pins every line.

-- ── 1 · core.tenant: a tenant reads itself and writes nothing ──────────────────────────
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON core.tenant FROM app_tenant;

-- ── 2 · core.document ─────────────────────────────────────────────────────────────────
-- Is this document part of an evidence pack (04 §8.2 rank 1b)? SECURITY DEFINER because the
-- consent instrument and the execution confirmation are not app_index's to read (0012): the
-- function answers one boolean about one document id and returns nothing of either row.
CREATE OR REPLACE FUNCTION market.is_evidence_document(p_document_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM market.evidence_pack p
     WHERE p_document_id IN (p.seller_schedule_document_id, p.buyer_schedule_document_id, p.settled_price_document_id)
  ) OR EXISTS (
    SELECT 1 FROM market.evidence_pack p
      JOIN market.consent_instrument ci ON ci.id = p.consent_instrument_id
     WHERE ci.document_id = p_document_id
  ) OR EXISTS (
    SELECT 1 FROM market.evidence_pack p
      JOIN market.execution_confirmation ec ON ec.id = p.execution_confirmation_id
     WHERE ec.document_id = p_document_id
  )
$$;
REVOKE ALL ON FUNCTION market.is_evidence_document(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION market.is_evidence_document(uuid) TO app_index;
COMMENT ON FUNCTION market.is_evidence_document(uuid) IS
  '0021: true when the document is one of an evidence pack''s items (schedules, settled price, consent instrument, execution confirmation). The predicate of core.document index_scope.';

-- The index administrator: its own documents and the evidence behind a print.
DROP POLICY IF EXISTS index_scope ON core.document;
CREATE POLICY index_scope ON core.document AS RESTRICTIVE FOR SELECT TO app_index
  USING (kind LIKE 'index.%' OR market.is_evidence_document(id));

-- A tenant: never the index's own documents, unless one is addressed to that tenant.
DROP POLICY IF EXISTS tenant_no_index_documents ON core.document;
CREATE POLICY tenant_no_index_documents ON core.document AS RESTRICTIVE FOR SELECT TO app_tenant
  USING (kind NOT LIKE 'index.%' OR tenant_id = core.current_tenant());

-- ── 3 · tenant views are read windows ─────────────────────────────────────────────────
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON
  register.usage_line_current, register.lease_assessment_reviewed, market.quote_revealed
FROM app_tenant;
