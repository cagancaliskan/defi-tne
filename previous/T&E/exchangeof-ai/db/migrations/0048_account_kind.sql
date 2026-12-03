-- 0048 · who an account is for, and how it was admitted. Owner W2 C0 (the P1 range, DECISIONS-SPEC
-- §2.10); schema only — the behaviour that writes these columns is W2-L7's (0049, the sign-up and
-- the approval), the grants that read them W2-L1's (0105).
-- Corpus: DECISIONS-SPEC D6 (account kind is a tenant attribute), D9 (three honest admission
-- bases), J11 (solo split by seam: the columns here, nothing else), J32 (consent before every
-- video check), J38 (a domain applicant may take the registry path).
--
-- WHAT THIS FILE DOES.
--   1. `core.account_kind` ('company', 'personal') — a new enum, declared in domain/enums.ts
--      beside the 0003 set (tests/db/enums.test.ts reads pg_enum back against it).
--   2. `core.tenant.account_kind`, NOT NULL DEFAULT 'company', with the CHECK that only a
--      customer organisation can be personal: a personal account is a customer everywhere the
--      organisation type decides (the database role, RLS, 0100/0102/0104, the area gates, the
--      menus, the charts rule), so it is not a new `org_type`. A one-person COMPANY is not a
--      kind: it is derived (one active member, lib/ui/audience.ts `isSolo`) and never stored.
--   3. The kind is fixed at creation: a BEFORE UPDATE OF account_kind trigger refuses any change
--      (`account_kind_fixed`, 42501) for every role but the migrator (DDL and the seed — the
--      exception 0102, 0903 and 0905 make). An UPDATE that names the column and keeps its value
--      is not a change and passes. INSERT is untouched: that is how an account gets its kind.
--   4. `core.tenant.admission_basis` — how the account was admitted (NULL on tenants created
--      before this file): `domain_proof` (the company proved its email domain, SEC-040),
--      `representative_check` (the registry names the applicant, plus identity and liveness),
--      `personal_email` (a person: a verified address, identity at T1), `invitation` (created
--      by our invitation, Q-F10), `seed`.
--   5. `core.waitlist_entry` gains the sign-up's kind and basis (the same list minus
--      `invitation` and `seed`, which are never applied for), the registry path's number, case
--      and liveness references and its result, the liveness consent stamp (J32), and the two
--      sign-up declarations ("I can act for this company", "business use, not consumer use").
--      NO declaration trigger: 0049 (W2-L7) adds it with the new sign-up, so the rows written
--      by today's sign-up stay valid until then.
--
-- WHO READS IT. app_tenant reads its own tenant row whole (0012 table grant; 0013 tenant_rw),
-- so the tenant reads its own `account_kind` and `admission_basis` with no new grant; app_staff
-- and app_regulator read every row (0012). app_index keeps 0030's four columns (id,
-- display_name, org_type, kyb_tier) and reads neither new column. app_staff already INSERTs and
-- UPDATEs core.tenant and core.waitlist_entry (0012, table-wide), which is how createTenant and
-- the sign-up will write them. Nothing is granted here.
--
-- FRESH vs LIVE. On a fresh database this runs after 0046 and before 0100; on the project
-- database it runs after 1202. It needs only 0004's core.tenant and core.waitlist_entry; no 0014
-- object is touched, so no `reapply-after` line. Every statement is idempotent (a guarded CREATE
-- TYPE, ADD COLUMN IF NOT EXISTS, DROP CONSTRAINT IF EXISTS before ADD, CREATE OR REPLACE,
-- DROP TRIGGER IF EXISTS). The Drizzle mirror is lib/db/schema/core.ts and enums.ts.

-- ══ §1 · the kind ════════════════════════════════════════════════════════════════════════
DO $$
BEGIN
  CREATE TYPE core.account_kind AS ENUM ('company', 'personal');
EXCEPTION WHEN duplicate_object THEN
  NULL;
END
$$;

-- ══ §2 · core.tenant ═════════════════════════════════════════════════════════════════════
ALTER TABLE core.tenant
  ADD COLUMN IF NOT EXISTS account_kind core.account_kind NOT NULL DEFAULT 'company',
  ADD COLUMN IF NOT EXISTS admission_basis text NULL;

ALTER TABLE core.tenant DROP CONSTRAINT IF EXISTS tenant_personal_is_customer;
ALTER TABLE core.tenant ADD CONSTRAINT tenant_personal_is_customer
  CHECK (org_type = 'customer' OR account_kind = 'company');

ALTER TABLE core.tenant DROP CONSTRAINT IF EXISTS tenant_admission_basis_known;
ALTER TABLE core.tenant ADD CONSTRAINT tenant_admission_basis_known
  CHECK (admission_basis IS NULL OR admission_basis IN ('domain_proof', 'representative_check', 'personal_email', 'invitation', 'seed'));

COMMENT ON COLUMN core.tenant.account_kind IS
  '0048 (DECISIONS-SPEC D6): company or personal; only a customer may be personal; fixed at creation (account_kind_fixed). A one-person company is derived, never stored.';
COMMENT ON COLUMN core.tenant.admission_basis IS
  '0048 (D9): domain_proof, representative_check, personal_email, invitation or seed; NULL on tenants created before 0048.';

-- ══ §3 · the kind is fixed at creation ═══════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION core.tenant_account_kind_is_fixed() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;
  IF NEW.account_kind IS DISTINCT FROM OLD.account_kind THEN
    RAISE EXCEPTION 'account_kind_fixed: account % is a % account and stays one — a personal account has one seat and signs personal texts; a company has colleagues (0048, D6)', OLD.id, OLD.account_kind
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$fn$;

COMMENT ON FUNCTION core.tenant_account_kind_is_fixed() IS
  '0048: core.tenant.account_kind never changes at runtime; the migrator alone may (DDL, seed).';

REVOKE EXECUTE ON FUNCTION core.tenant_account_kind_is_fixed() FROM PUBLIC;

DROP TRIGGER IF EXISTS tenant_account_kind_fixed ON core.tenant;
CREATE TRIGGER tenant_account_kind_fixed
  BEFORE UPDATE OF account_kind ON core.tenant
  FOR EACH ROW EXECUTE FUNCTION core.tenant_account_kind_is_fixed();

-- ══ §4 · core.waitlist_entry ═════════════════════════════════════════════════════════════
ALTER TABLE core.waitlist_entry
  ADD COLUMN IF NOT EXISTS account_kind core.account_kind NOT NULL DEFAULT 'company',
  ADD COLUMN IF NOT EXISTS admission_basis text NOT NULL DEFAULT 'domain_proof',
  ADD COLUMN IF NOT EXISTS registration_number text NULL,
  ADD COLUMN IF NOT EXISTS representative_case_ref text NULL,
  ADD COLUMN IF NOT EXISTS representative_liveness_ref text NULL,
  ADD COLUMN IF NOT EXISTS representative_verified_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS representative_liveness_consent_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS acts_for_company_declared_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS business_use_declared_at timestamptz NULL;

ALTER TABLE core.waitlist_entry DROP CONSTRAINT IF EXISTS waitlist_admission_basis_known;
ALTER TABLE core.waitlist_entry ADD CONSTRAINT waitlist_admission_basis_known
  CHECK (admission_basis IN ('domain_proof', 'representative_check', 'personal_email'));

COMMENT ON COLUMN core.waitlist_entry.account_kind IS '0048 (D6): the kind the applicant chose at sign-up.';
COMMENT ON COLUMN core.waitlist_entry.admission_basis IS '0048 (D9, J38): domain_proof, representative_check or personal_email.';
COMMENT ON COLUMN core.waitlist_entry.representative_liveness_consent_at IS '0048 (J32): the explicit consent tick before the registry path''s video check.';
