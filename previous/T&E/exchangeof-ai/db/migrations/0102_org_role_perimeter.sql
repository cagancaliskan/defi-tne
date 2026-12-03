-- 0102 · the role catalogue and an organisation's type are not runtime data. Owner P2.
-- Corpus: ADR-09 / ADR-10 / ADR-11; 0100_membership_perimeter.sql (what this protects).
-- Wave 0 round 4, 24 Sep 2026 (verdict3-0 #5).
--
-- THE GAP. 0100 judges every seat and invitation against `core.org_role` joined to the
-- organisation's `core.tenant.org_type`. Both inputs were writable by the runtime:
--   · 0012_grants.sql:36-37 granted app_staff INSERT and UPDATE on core.org_role, and app_login
--     (the application's one connection) is a member of app_staff. One statement —
--     `INSERT INTO core.org_role VALUES ('customer', 'ops_admin', …)` — and 0100's trigger
--     accepted an `ops_admin` seat in a customer organisation, the index barrier crossed from
--     the inside with no rule broken.
--   · The same line granted app_staff UPDATE on core.tenant, every column, `org_type`
--     included. `UPDATE core.tenant SET org_type = 'provider'` re-typed an organisation without
--     re-judging a single one of its seats: 0100's trigger fires on the member and the
--     invitation, not on the tenant, and 0002's barrier trigger fires only on
--     INSERT or UPDATE OF organization_id, user_id.
--
-- WHO WRITES THESE TODAY (grepped 24 Sep 2026, every .ts/.tsx/.sql under app, lib, adapters,
-- scripts, db/seed, e2e):
--   · core.org_role: 0014 (the INSERT of the catalogue) and 0100 (the DELETE of auditor_ro),
--     both as app_migrator. No application code, seed or script writes it.
--   · core.tenant, as app_staff: createTenant() INSERTs the row with its type
--     (lib/actions/auth/create-tenant.ts); the profile forms UPDATE display name, registration,
--     jurisdiction, residency, address, domain and timezone (lib/actions/auth/organization.ts,
--     lib/actions/onboarding/profile.ts); /admin/orgs UPDATEs the admin_suspended_* columns
--     (lib/actions/admin/orgs.ts, 1001); compliance.apply_kyb_tier() UPDATEs kyb_tier. None
--     changes `org_type` or `id`. The seed and the test factories write as app_migrator.
--
-- WHAT THIS FILE DOES.
--   1. core.org_role is read-only to every runtime role: INSERT, UPDATE, DELETE, TRUNCATE,
--      REFERENCES and TRIGGER are revoked from app_staff, app_login, app_tenant, app_index,
--      app_regulator and app_auth. SELECT stays where 0012/0020 put it (reference data).
--   2. An organisation's `org_type` and `id` are fixed once its tenant row exists, for every
--      role but the migrator (which runs DDL and the seed and is never a runtime connection —
--      db/roles.sql; 0903 and 0905 make the same exception). A BEFORE UPDATE trigger, not
--      column grants: a column grant list is fixed at the moment it is written, and on a fresh
--      database this file runs before 1001 adds the admin_suspended_* columns, which app_staff
--      then updates through the table-wide grant 1001 relies on ("no new grant needed"). The
--      trigger holds in both orders. An UPDATE that names the column and keeps its value is not
--      a change and passes. INSERT is untouched: that is how a tenant gets its type.
--
-- 42501 (insufficient_privilege), for both halves: the runtime holds no right to write either
-- input, and app_tenant's attempt to re-type itself has answered 42501 since 0021.
--
-- FRESH vs LIVE. On a fresh database this runs after 0100 and before 02xx–12xx; on the project
-- database it runs last. Nothing after it grants on core.org_role or core.tenant (0012 is the
-- only `ON ALL TABLES IN SCHEMA core`), so both reach the same state. Every statement is
-- idempotent (REVOKE, CREATE OR REPLACE, DROP TRIGGER IF EXISTS).

-- ══ §1 · the catalogue is read-only at runtime ═══════════════════════════════════════════
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON core.org_role
  FROM app_staff, app_login, app_tenant, app_index, app_regulator, app_auth;

-- ══ §2 · an organisation's type and identity are fixed at creation ═══════════════════════
CREATE OR REPLACE FUNCTION core.tenant_identity_is_fixed() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;
  IF NEW.org_type IS DISTINCT FROM OLD.org_type THEN
    RAISE EXCEPTION 'tenant_type_fixed: organisation % is a % organisation and stays one — its seats were judged against that type (0100, ADR-09)', OLD.id, OLD.org_type
      USING ERRCODE = '42501';
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'tenant_id_fixed: organisation % keeps its id — it is auth.organization.id, the RLS boundary (ADR-11)', OLD.id
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$fn$;

COMMENT ON FUNCTION core.tenant_identity_is_fixed() IS
  '0102: core.tenant.org_type and id never change at runtime; the migrator alone may (DDL, seed). A re-typed organisation would keep seats judged against its old type.';

REVOKE EXECUTE ON FUNCTION core.tenant_identity_is_fixed() FROM PUBLIC;

DROP TRIGGER IF EXISTS tenant_identity_fixed ON core.tenant;
CREATE TRIGGER tenant_identity_fixed
  BEFORE UPDATE OF org_type, id ON core.tenant
  FOR EACH ROW EXECUTE FUNCTION core.tenant_identity_is_fixed();
