-- 0044 · an organisation's identity cannot be rewritten after KYB without KYB seeing it.
-- Owner SEC-L2 (the P1 range, as SECURITY-R1 §4 assigns it).
-- Corpus: SECURITY-R1 SEC-004 (identity rewritable after KYB), SEC-030 (residency edits),
-- SEC-040 (a domain proof belongs to the domain it proved); 08 §2.1 T2 ("event-driven on UBO
-- change, payout change, jurisdiction change"); 20 §7 (residency decides the book).
--
-- THE GAP. `core.tenant` had no trigger and no history. A T2 owner could rename the company,
-- move its country and residency, rewrite its registration and address, and swap its domain
-- (lib/actions/onboarding/profile.ts, any tier) with no `compliance.kyb_check`, while TM4
-- compared payout holders with the LIVE row and the book was fixed from the live residency:
-- rename to a third party's name, add that third party's account as the payout destination
-- (TM4 passes, the first destination needs no second person), rename back. Only
-- lib/actions/auth/organization.ts opened a check, by hand, for two of the six fields.
--
-- WHAT THIS FILE DOES. A BEFORE UPDATE trigger on core.tenant, for every role but the
-- migrator (DDL and the seed; the same exception as 0102, 0903 and 0905):
--   · when the tier on file (OLD.kyb_tier) is above T0 and an identity field changes, it
--     inserts one pending `compliance.kyb_check` per event, at the tier held, unless one for
--     that event is already pending for the organisation:
--        display_name                      → legal_name_change
--        registration_number               → registration_change
--        jurisdiction, tax_residency       → jurisdiction_change
--        registered_address (line1, line2, city, postalCode, country only — taxId and
--          reportingFramework ride in the same jsonb and are not identity) → address_change
--        corporate_domain                  → domain_change
--   · a corporate_domain change nulls `domain_dns_proof_at`, AT EVERY TIER: a proof is for the
--     domain it proved, and a T0 organisation shows it as proven too (/compliance/kyb).
-- Comparison forms (trimmed, empty = absent, countries upper-cased, domains lower-cased) are
-- the ones domain/identity/tenant-identity.ts uses to say what happened; the two are pinned by
-- tests/unit/domain/identity/tenant-identity.test.ts and tests/db/tenant-identity-rekyb.test.ts.
--
-- WHO IT FIRES FOR. Only app_staff and the migrator can UPDATE core.tenant (0021 took it from
-- app_tenant; app_index and app_regulator read). The trigger runs as the invoker, and app_staff
-- already inserts compliance.kyb_check (0012; lib/actions/auth/organization.ts did so by hand).
-- `UPDATE OF` the six columns: compliance.apply_kyb_tier() writing kyb_tier and /admin/orgs
-- writing admin_suspended_* never reach it. The row lock an UPDATE takes before a BEFORE ROW
-- trigger runs serialises two edits of one organisation, so "unless one is already pending"
-- holds without a second lock.
--
-- Not SECURITY DEFINER: nothing it does is beyond its invoker. The function's search_path is
-- pinned all the same, and EXECUTE is revoked from PUBLIC (a trigger function is never called
-- directly).
--
-- FRESH vs LIVE. On a fresh database this runs after 0043 and before 0100; on the project
-- database it runs after 1201. It reads only 0004's core.tenant and 0009's compliance.kyb_check,
-- both there in either order; no 0014 object is touched, so no `reapply-after` line. Every
-- statement is idempotent (CREATE OR REPLACE, DROP TRIGGER IF EXISTS, REVOKE). No column is
-- added, so there is no Drizzle mirror to change.

CREATE OR REPLACE FUNCTION core.tenant_identity_rekyb() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  events text[] := ARRAY[]::text[];
  ev     text;
  old_addr jsonb;
  new_addr jsonb;
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;

  -- A proof is for the domain it proved, at every tier.
  IF nullif(lower(btrim(NEW.corporate_domain)), '') IS DISTINCT FROM nullif(lower(btrim(OLD.corporate_domain)), '') THEN
    NEW.domain_dns_proof_at := NULL;
    events := events || 'domain_change'::text;
  END IF;

  -- Nothing was verified at T0, so nothing re-opens.
  IF OLD.kyb_tier = 'T0' THEN
    RETURN NEW;
  END IF;

  IF NEW.display_name IS DISTINCT FROM OLD.display_name THEN
    events := events || 'legal_name_change'::text;
  END IF;
  IF nullif(btrim(NEW.registration_number), '') IS DISTINCT FROM nullif(btrim(OLD.registration_number), '') THEN
    events := events || 'registration_change'::text;
  END IF;
  IF upper(btrim(NEW.jurisdiction)) IS DISTINCT FROM upper(btrim(OLD.jurisdiction))
     OR upper(btrim(NEW.tax_residency)) IS DISTINCT FROM upper(btrim(OLD.tax_residency)) THEN
    events := events || 'jurisdiction_change'::text;
  END IF;

  -- The identity half of the address. A legacy row stored as a jsonb STRING (db/seed/tenants.ts
  -- repairs those) compares as itself.
  old_addr := CASE WHEN jsonb_typeof(OLD.registered_address) = 'object' THEN jsonb_build_object(
      'line1', nullif(btrim(OLD.registered_address ->> 'line1'), ''),
      'line2', nullif(btrim(OLD.registered_address ->> 'line2'), ''),
      'city', nullif(btrim(OLD.registered_address ->> 'city'), ''),
      'postalCode', nullif(btrim(OLD.registered_address ->> 'postalCode'), ''),
      'country', nullif(upper(btrim(OLD.registered_address ->> 'country')), ''))
    ELSE OLD.registered_address END;
  new_addr := CASE WHEN jsonb_typeof(NEW.registered_address) = 'object' THEN jsonb_build_object(
      'line1', nullif(btrim(NEW.registered_address ->> 'line1'), ''),
      'line2', nullif(btrim(NEW.registered_address ->> 'line2'), ''),
      'city', nullif(btrim(NEW.registered_address ->> 'city'), ''),
      'postalCode', nullif(btrim(NEW.registered_address ->> 'postalCode'), ''),
      'country', nullif(upper(btrim(NEW.registered_address ->> 'country')), ''))
    ELSE NEW.registered_address END;
  IF new_addr IS DISTINCT FROM old_addr THEN
    events := events || 'address_change'::text;
  END IF;

  FOREACH ev IN ARRAY events LOOP
    INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, event_trigger)
    SELECT NEW.id, OLD.kyb_tier, 'pending', ev
     WHERE NOT EXISTS (
       SELECT 1 FROM compliance.kyb_check k
        WHERE k.tenant_id = NEW.id AND k.event_trigger = ev AND k.status = 'pending'
     );
  END LOOP;

  RETURN NEW;
END
$fn$;

COMMENT ON FUNCTION core.tenant_identity_rekyb() IS
  '0044 (SEC-004): above T0, a change to the legal name, registration, jurisdiction or residency, registered address or corporate domain opens one pending compliance.kyb_check per event at the tier held; a domain change voids domain_dns_proof_at at every tier. The migrator is exempt.';

REVOKE EXECUTE ON FUNCTION core.tenant_identity_rekyb() FROM PUBLIC;

DROP TRIGGER IF EXISTS tenant_identity_rekyb ON core.tenant;
CREATE TRIGGER tenant_identity_rekyb
  BEFORE UPDATE OF display_name, registration_number, jurisdiction, tax_residency, registered_address, corporate_domain
  ON core.tenant
  FOR EACH ROW EXECUTE FUNCTION core.tenant_identity_rekyb();
