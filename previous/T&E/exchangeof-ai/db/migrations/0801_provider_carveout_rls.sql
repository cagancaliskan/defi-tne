-- 0801 · RLS on market.carve_out_proposal. Owner P5-G (wave-3 fixer G). A tightening.
-- Corpus: 19 §3 (Phase B — the provider's own standing carve-out) · 19 §5 (the consent
-- authority signs) · plan Invariant 14 (FORCE RLS; a tenant reads what is its own).
--
-- 0800 left this table without RLS on the footing of market.consent_authority ("provider-
-- level, authorised in TypeScript"), with SELECT/INSERT/UPDATE granted to app_tenant. That
-- made the TypeScript check the only wall: any customer or provider session could read
-- every provider's proposals and sign or rewrite another provider's row at the database.
-- Unlike consent_authority, a proposal HAS an owning tenant — `proposed_by_tenant_id` — so
-- it can carry a real policy:
--
--   app_tenant     its own proposals only, and only when the session's tenant is a provider
--                  organisation (a customer tenant naming itself is refused on write)
--   app_staff      read, and the desk's apply step (`applied_at`, lib/actions/desk/providers.ts)
--   app_regulator  read
--   app_migrator   everything (seed, fixtures)
--
-- Grants are unchanged (0800, 0017): no role gains a privilege here.

ALTER TABLE market.carve_out_proposal ENABLE ROW LEVEL SECURITY;
ALTER TABLE market.carve_out_proposal FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON market.carve_out_proposal;
CREATE POLICY migrator_all ON market.carve_out_proposal TO app_migrator USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS provider_rw ON market.carve_out_proposal;
CREATE POLICY provider_rw ON market.carve_out_proposal TO app_tenant
  USING (
    proposed_by_tenant_id = core.current_tenant()
    AND EXISTS (SELECT 1 FROM core.tenant t WHERE t.id = core.current_tenant() AND t.org_type = 'provider')
  )
  WITH CHECK (
    proposed_by_tenant_id = core.current_tenant()
    AND EXISTS (SELECT 1 FROM core.tenant t WHERE t.id = core.current_tenant() AND t.org_type = 'provider')
  );

DROP POLICY IF EXISTS staff_r ON market.carve_out_proposal;
CREATE POLICY staff_r ON market.carve_out_proposal FOR SELECT TO app_staff USING (true);

DROP POLICY IF EXISTS staff_w ON market.carve_out_proposal;
CREATE POLICY staff_w ON market.carve_out_proposal FOR UPDATE TO app_staff USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS reg_r ON market.carve_out_proposal;
CREATE POLICY reg_r ON market.carve_out_proposal FOR SELECT TO app_regulator USING (true);
