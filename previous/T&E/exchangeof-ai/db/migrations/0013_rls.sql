-- 0013 · row-level security. Owner P1.
-- Corpus: integrity.md §1.14 (the policy template), §2.2 (session → role) · plan Invariant
-- 14 · ADR-10.
--
-- Three rules, and the whole file is their mechanical application:
--   ENABLE + FORCE on every table that carries a tenant_id. FORCE matters: without it the
--     table OWNER (app_migrator, which runs the seed and the nightly refresh) would see
--     everything, and a policy the owner can walk around is a suggestion.
--   The GUC fails closed. `core.current_tenant()` reads app.tenant_id with the missing_ok
--     form, so on a connection that never went through withSession it is NULL, and
--     `tenant_id = NULL` is NULL, which is not true. No session, no rows.
--   Two-tenant market rows admit either side (`party_rw`), because a buyer must be able to
--     read the slice it bought without being able to read the seller's other slices.
--
-- app_migrator gets an explicit permissive policy rather than an exemption: it is NOT
-- BYPASSRLS (Invariant 14 is tested against pg_roles), so the seed and REFRESH MATERIALIZED
-- VIEW need a policy to see rows at all. That policy is granted to nothing that serves a
-- request — app_migrator is never a runtime connection.

DO $$
DECLARE
  t record;
  two_sided boolean;
  staff_writes boolean;
  tenant_using text;
  tenant_check text;
BEGIN
  FOR t IN
    SELECT c.relname AS table_name, n.nspname AS schema_name
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE c.relkind = 'r'
       AND n.nspname IN ('core', 'register', 'desk', 'market', 'compliance', 'ledger', 'index', 'ops')
       AND EXISTS (
         SELECT 1 FROM pg_attribute a
          WHERE a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped
       )
     ORDER BY n.nspname, c.relname
  LOOP
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', t.schema_name, t.table_name);
    EXECUTE format('ALTER TABLE %I.%I FORCE ROW LEVEL SECURITY', t.schema_name, t.table_name);

    SELECT EXISTS (
      SELECT 1 FROM pg_attribute a
       JOIN pg_class c2 ON c2.oid = a.attrelid
       JOIN pg_namespace n2 ON n2.oid = c2.relnamespace
      WHERE n2.nspname = t.schema_name AND c2.relname = t.table_name
        AND a.attname = 'buyer_tenant_id' AND NOT a.attisdropped
    ) INTO two_sided;

    staff_writes := t.schema_name IN ('desk', 'market', 'compliance', 'ops');

    -- Tables whose tenant_id is nullable BY DESIGN carry platform-wide rows that everyone
    -- may read: the posted price list, the methodology PDF, a platform audit event.
    IF (t.schema_name = 'core' AND t.table_name = 'document')
       OR (t.schema_name = 'register' AND t.table_name = 'price_point') THEN
      tenant_using := '(tenant_id = core.current_tenant() OR tenant_id IS NULL)';
      tenant_check := '(tenant_id = core.current_tenant())';
    ELSIF two_sided THEN
      tenant_using := '(tenant_id = core.current_tenant() OR buyer_tenant_id = core.current_tenant())';
      tenant_check := '(tenant_id = core.current_tenant() OR buyer_tenant_id = core.current_tenant())';
    ELSE
      tenant_using := '(tenant_id = core.current_tenant())';
      tenant_check := '(tenant_id = core.current_tenant())';
    END IF;

    EXECUTE format('DROP POLICY IF EXISTS migrator_all ON %I.%I', t.schema_name, t.table_name);
    EXECUTE format('CREATE POLICY migrator_all ON %I.%I TO app_migrator USING (true) WITH CHECK (true)',
                   t.schema_name, t.table_name);

    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I',
                   CASE WHEN two_sided THEN 'party_rw' ELSE 'tenant_rw' END, t.schema_name, t.table_name);
    EXECUTE format('CREATE POLICY %I ON %I.%I TO app_tenant USING %s WITH CHECK %s',
                   CASE WHEN two_sided THEN 'party_rw' ELSE 'tenant_rw' END,
                   t.schema_name, t.table_name, tenant_using, tenant_check);

    EXECUTE format('DROP POLICY IF EXISTS staff_r ON %I.%I', t.schema_name, t.table_name);
    EXECUTE format('CREATE POLICY staff_r ON %I.%I FOR SELECT TO app_staff USING (true)', t.schema_name, t.table_name);

    IF staff_writes THEN
      EXECUTE format('DROP POLICY IF EXISTS staff_w ON %I.%I', t.schema_name, t.table_name);
      EXECUTE format('CREATE POLICY staff_w ON %I.%I TO app_staff USING (true) WITH CHECK (true)',
                     t.schema_name, t.table_name);
    END IF;

    EXECUTE format('DROP POLICY IF EXISTS reg_r ON %I.%I', t.schema_name, t.table_name);
    EXECUTE format('CREATE POLICY reg_r ON %I.%I FOR SELECT TO app_regulator USING (true)', t.schema_name, t.table_name);
  END LOOP;
END $$;

-- ── staff writes on the two core tables they own (waitlist approval, tenant profile) ──
DROP POLICY IF EXISTS staff_w ON core.tenant;
CREATE POLICY staff_w ON core.tenant TO app_staff USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_w ON core.subscription;
CREATE POLICY staff_w ON core.subscription TO app_staff USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_w ON core.document;
CREATE POLICY staff_w ON core.document TO app_staff USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_w ON register.commitment;
CREATE POLICY staff_w ON register.commitment TO app_staff USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_w ON register.alert;
CREATE POLICY staff_w ON register.alert TO app_staff USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_w ON register.price_point;
CREATE POLICY staff_w ON register.price_point TO app_staff USING (true) WITH CHECK (true);

-- core.tenant is the one table a tenant reads about itself by identity, not by tenant_id.
DROP POLICY IF EXISTS tenant_rw ON core.tenant;
CREATE POLICY tenant_rw ON core.tenant TO app_tenant
  USING (id = core.current_tenant()) WITH CHECK (id = core.current_tenant());

-- ── provider_r · a provider org reads only what is addressed to it (ADR-10) ───────────
-- Provider orgs map to app_tenant too, so these are permissive policies OR-ed with
-- tenant_rw: a provider sees the consent requests sent to ITS authority and nothing else
-- about the seller's book.
DROP POLICY IF EXISTS provider_r ON market.consent_request;
CREATE POLICY provider_r ON market.consent_request FOR SELECT TO app_tenant
  USING (EXISTS (
    SELECT 1 FROM market.consent_authority a
     WHERE a.id = consent_request.authority_id AND a.provider_tenant_id = core.current_tenant()
  ));

DROP POLICY IF EXISTS provider_w ON market.consent_request;
CREATE POLICY provider_w ON market.consent_request FOR UPDATE TO app_tenant
  USING (EXISTS (
    SELECT 1 FROM market.consent_authority a
     WHERE a.id = consent_request.authority_id AND a.provider_tenant_id = core.current_tenant()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM market.consent_authority a
     WHERE a.id = consent_request.authority_id AND a.provider_tenant_id = core.current_tenant()
  ));

DROP POLICY IF EXISTS provider_r ON market.consent_instrument;
CREATE POLICY provider_r ON market.consent_instrument FOR SELECT TO app_tenant
  USING (EXISTS (
    SELECT 1 FROM market.consent_authority a
     WHERE a.id = consent_instrument.signed_by_authority_id AND a.provider_tenant_id = core.current_tenant()
  ));

DROP POLICY IF EXISTS provider_i ON market.consent_instrument;
CREATE POLICY provider_i ON market.consent_instrument FOR INSERT TO app_tenant
  WITH CHECK (EXISTS (
    SELECT 1 FROM market.consent_authority a
     WHERE a.id = consent_instrument.signed_by_authority_id AND a.provider_tenant_id = core.current_tenant()
  ));

DROP POLICY IF EXISTS provider_r ON market.execution_confirmation;
CREATE POLICY provider_r ON market.execution_confirmation FOR SELECT TO app_tenant
  USING (EXISTS (
    SELECT 1 FROM market.consent_authority a
     WHERE a.id = execution_confirmation.confirmed_by_authority_id AND a.provider_tenant_id = core.current_tenant()
  ));

DROP POLICY IF EXISTS provider_i ON market.execution_confirmation;
CREATE POLICY provider_i ON market.execution_confirmation FOR INSERT TO app_tenant
  WITH CHECK (EXISTS (
    SELECT 1 FROM market.consent_authority a
     WHERE a.id = execution_confirmation.confirmed_by_authority_id AND a.provider_tenant_id = core.current_tenant()
  ));

-- A provider sees the slice a consent request of its own points at — nothing more.
DROP POLICY IF EXISTS provider_r ON market.slice;
CREATE POLICY provider_r ON market.slice FOR SELECT TO app_tenant
  USING (EXISTS (
    SELECT 1 FROM market.consent_request cr
      JOIN market.consent_authority a ON a.id = cr.authority_id
     WHERE cr.slice_id = slice.id AND a.provider_tenant_id = core.current_tenant()
  ));

-- ── index_r · the barrier, again, this time as a policy (ADR-10) ──────────────────────
-- index.contributor and index.licence carry a tenant_id, so the loop above has already
-- given them tenant/staff/regulator policies. app_index needs its own, because it is the
-- schema's owner in spirit and has no policy otherwise.
DROP POLICY IF EXISTS index_all ON index.contributor;
CREATE POLICY index_all ON index.contributor TO app_index USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS index_all ON index.licence;
CREATE POLICY index_all ON index.licence TO app_index USING (true) WITH CHECK (true);

-- A contributor reads its own row (it signed the code of conduct); staff and tenants get
-- nothing else out of `index` — the grants in 0012 already stop them at the schema.
-- Staff must NOT see the contributor register at all (it names who prints).
DROP POLICY IF EXISTS staff_r ON index.contributor;
DROP POLICY IF EXISTS staff_r ON index.licence;

-- ── ops.audit_event · a tenant reads its own chain, and appends to it ─────────────────
-- The loop gave it tenant_rw already; platform-chain rows (tenant_id NULL) stay invisible
-- to tenants, which is the intent: the customer-visible audit view is the customer's chain.

-- ── core.tenant keys on `id`, not `tenant_id`, so the loop above skipped it ────────────
-- It still needs the full policy set: a tenant reads itself, staff read and write all,
-- the regulator reads all, and app_migrator (which is not BYPASSRLS) needs its own.
ALTER TABLE core.tenant ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.tenant FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS migrator_all ON core.tenant;
CREATE POLICY migrator_all ON core.tenant TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON core.tenant;
CREATE POLICY staff_r ON core.tenant FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS reg_r ON core.tenant;
CREATE POLICY reg_r ON core.tenant FOR SELECT TO app_regulator USING (true);
-- The index administrator needs org names for the contributor register (0012 granted the
-- SELECT); the policy is what makes the grant reachable.
DROP POLICY IF EXISTS index_r ON core.tenant;
CREATE POLICY index_r ON core.tenant FOR SELECT TO app_index USING (true);
-- Better Auth's own role reads it for the ADR-09 membership trigger.
DROP POLICY IF EXISTS auth_r ON core.tenant;
CREATE POLICY auth_r ON core.tenant FOR SELECT TO app_auth USING (true);
