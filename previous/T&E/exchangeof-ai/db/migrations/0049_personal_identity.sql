-- 0049 · a person's identity, and the sign-up's declarations. Owner W2-L7 (the P1 range,
-- DECISIONS-SPEC §2.10). Needs 0048 (core.tenant.account_kind, the waitlist columns).
-- Corpus: DECISIONS-SPEC D9 (three honest admission bases), D10 (a person's identity is checked
-- through the KYB adapter), D11, J25 (the identity is written only through a DEFINER function;
-- only the tenant itself, app_compliance and the regulator read it), J29 (the own-account
-- statement is a declaration of fact, versioned), J30 (customer code reads the row only in the
-- tenant session; staff-shaped code asks a DEFINER for a boolean), J31 (no existence oracle:
-- plain indexes, never a unique one), J42 (one name change opens one check); decisions/solo.md
-- §3.4, §3.5.
--
-- WHAT THIS FILE DOES.
--   §1  core.personal_identity — one row per PERSONAL account: the person's legal name, date of
--       birth, nationality, country of residence, tax identifier, trading name, the keyed
--       identity hash (`person_hash`, HMAC hex — never a name) and the own-account statement's
--       stamp, version and document. PLAIN indexes on (tax_id_scheme, tax_id) and person_hash:
--       a duplicate person is a flag on their T1 check (0908), never a refusal an applicant can
--       read (J31 — a unique index answering "someone has this TCKN" to whoever types it is the
--       SEC-054 oracle again, on personal data).
--   §2  its integrity trigger: a row only for a personal account; after T0 a change to the date
--       of birth, nationality or tax identifier opens ONE pending compliance.kyb_check
--       (`event_trigger = 'identity_change'`) unless one is already pending — the legal name is
--       NOT watched here: it reaches 0044 through core.tenant.display_name (`legal_name_change`),
--       so one rename opens one check (J42). No migrator exemption: the one writer is the DEFINER
--       below, which runs as the migrator, and a fixture that edits a verified person's identity
--       should meet the rule too.
--   §3  the writers (J25), SECURITY DEFINER, search_path pinned, EXECUTE app_staff only (the
--       onboarding actions run staff-shaped, `asStaff(session.userId)`):
--         core.save_personal_identity(…)   the profile: the session's person must be an OWNER of
--                                          the tenant, and the tenant personal; upsert
--         core.declare_own_account(…)      the own-account statement's stamp, version and
--                                          document (J29) — a second door because the profile's
--                                          signature carries no version; same owner rule
--   §4  the readers that answer a boolean (J30), SECURITY DEFINER, EXECUTE app_staff, app_tenant:
--         core.personal_details_complete(t)   every field "Your details" asks is there
--         core.personal_identity_complete(t)  …and the own-account statement is signed at the
--                                             CURRENT version (T1 is complete)
--       A tenant session asks only about itself (another tenant's id answers false).
--   §5  RLS, forced: migrator_all; tenant_r (the tenant reads its own row); compliance_r
--       (app_compliance reads); reg_r. NO app_staff SELECT (0017's default grant is revoked):
--       the desk, ops and the officers read no person's identity (answer 5). No write grant to
--       any runtime role.
--   §6  core.assert_waitlist_declarations() — BEFORE INSERT on core.waitlist_entry: a personal
--       entry carries `business_use_declared_at`, a company entry `acts_for_company_declared_at`,
--       a `representative_check` entry its `registration_number`. The migrator (seed, fixtures)
--       is exempt, and rows filed before this file are untouched (an INSERT trigger).
--
-- THE STATEMENT'S VERSION. `personal_identity_complete` compares `own_account_version` with the
-- version in force, written below as a literal — `v1` — which is OWN_ACCOUNT_VERSION in
-- components/auth/acknowledgement-versions.ts (tests/unit/lib/own-account-version.test.ts reads
-- this file and pins the two). A reworded statement is a new migration that bumps both; every
-- person is then asked again before T1 counts as complete (J29).
--
-- FRESH vs LIVE. On a fresh database this runs after 0048 and before 0100; on the project
-- database after 0105 and 1202. It needs 0004 (core.tenant, core.document, core.waitlist_entry),
-- 0009 (compliance.kyb_check), 0048, and db/roles.sql (app_compliance, applied before the
-- numbered migrations). Every statement is idempotent. The Drizzle mirror is
-- lib/db/schema/core.ts `corePersonalIdentity`.

-- ══ §1 · the table ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS core.personal_identity (
  tenant_id                uuid PRIMARY KEY REFERENCES core.tenant(id) ON DELETE CASCADE,
  legal_name               text NOT NULL,
  date_of_birth            date,
  nationality              char(2),
  residence                char(2) NOT NULL,
  tax_id_scheme            text,
  tax_id                   text,
  trading_name             text,
  person_hash               text,
  own_account_declared_at  timestamptz,
  own_account_version      text,
  own_account_document_id  uuid REFERENCES core.document(id) ON DELETE RESTRICT,
  created_at               timestamptz NOT NULL DEFAULT ops.now(),
  updated_at               timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT personal_identity_tax_scheme_known
    CHECK (tax_id_scheme IS NULL OR tax_id_scheme IN ('tr_tckn', 'tr_vkn', 'tr_ykn', 'eu_vat', 'national_tax_id')),
  CONSTRAINT personal_identity_tax_pair CHECK ((tax_id_scheme IS NULL) = (tax_id IS NULL)),
  CONSTRAINT personal_identity_statement_whole
    CHECK ((own_account_declared_at IS NULL) = (own_account_version IS NULL)),
  CONSTRAINT personal_identity_person_hash_hex CHECK (person_hash IS NULL OR person_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT personal_identity_countries
    CHECK (residence ~ '^[A-Z]{2}$' AND (nationality IS NULL OR nationality ~ '^[A-Z]{2}$'))
);

-- J31: plain, never unique. The duplicate rule is compliance.kyb_check.duplicate_identity (0908).
CREATE INDEX IF NOT EXISTS personal_identity_tax_idx ON core.personal_identity (tax_id_scheme, tax_id);
CREATE INDEX IF NOT EXISTS personal_identity_person_hash_idx ON core.personal_identity (person_hash);

COMMENT ON TABLE core.personal_identity IS
  '0049 (D10, J25): a personal account''s person. Written only by core.save_personal_identity / core.declare_own_account; read by the tenant itself, app_compliance and the regulator. No app_staff SELECT.';
COMMENT ON COLUMN core.personal_identity.person_hash IS
  '0049: HMAC-SHA256(UBO_NAME_KEY, canonical name ‖ date of birth ‖ nationality), hex. Never a name. Indexed, never unique (J31).';
COMMENT ON COLUMN core.personal_identity.own_account_version IS
  '0049 (J29): the version of the own-account statement signed; T1 is complete only at the version in force (personal_identity_complete).';

-- ══ §2 · integrity and re-verification ═══════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION core.assert_personal_identity() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  kind text;
  tier text;
BEGIN
  SELECT t.account_kind::text, t.kyb_tier::text INTO kind, tier FROM core.tenant t WHERE t.id = NEW.tenant_id;
  IF kind IS DISTINCT FROM 'personal' THEN
    RAISE EXCEPTION 'personal_identity_personal_only: only a personal account has a person''s identity row (0049, D10)'
      USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
      RAISE EXCEPTION 'personal_identity_immutable: a person''s identity row belongs to one account' USING ERRCODE = '42501';
    END IF;
    NEW.created_at := OLD.created_at;
    NEW.updated_at := ops.now();
    -- J42: the date of birth, nationality and tax identifier are watched here; the legal name
    -- reaches 0044 through core.tenant.display_name.
    IF tier IS DISTINCT FROM 'T0'
       AND (NEW.date_of_birth IS DISTINCT FROM OLD.date_of_birth
            OR NEW.nationality IS DISTINCT FROM OLD.nationality
            OR NEW.tax_id_scheme IS DISTINCT FROM OLD.tax_id_scheme
            OR NEW.tax_id IS DISTINCT FROM OLD.tax_id) THEN
      INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, event_trigger)
      SELECT NEW.tenant_id, tier::core.kyb_tier, 'pending', 'identity_change'
       WHERE NOT EXISTS (
         SELECT 1 FROM compliance.kyb_check k
          WHERE k.tenant_id = NEW.tenant_id AND k.event_trigger = 'identity_change' AND k.status = 'pending'
       );
    END IF;
  END IF;
  RETURN NEW;
END
$fn$;

COMMENT ON FUNCTION core.assert_personal_identity() IS
  '0049: a personal_identity row exists only for a personal account; above T0 a change of date of birth, nationality or tax identifier opens one pending identity_change check (J42).';
REVOKE EXECUTE ON FUNCTION core.assert_personal_identity() FROM PUBLIC;

DROP TRIGGER IF EXISTS personal_identity_assert ON core.personal_identity;
CREATE TRIGGER personal_identity_assert
  BEFORE INSERT OR UPDATE ON core.personal_identity
  FOR EACH ROW EXECUTE FUNCTION core.assert_personal_identity();

-- ══ §3 · the writers (J25) ═══════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION core.personal_identity_writer_check(p_tenant uuid) RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF core.current_user() IS NULL OR NOT EXISTS (
       SELECT 1 FROM auth.member m
        WHERE m.organization_id = p_tenant AND m.user_id = core.current_user() AND m.role = 'owner') THEN
    RAISE EXCEPTION 'personal_identity_owner_only: a person''s identity is written by the account''s owner, in their own session (0049, J25)'
      USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM core.tenant t WHERE t.id = p_tenant AND t.account_kind = 'personal') THEN
    RAISE EXCEPTION 'personal_identity_personal_only: only a personal account has a person''s identity row (0049, D10)'
      USING ERRCODE = '42501';
  END IF;
END
$fn$;

COMMENT ON FUNCTION core.personal_identity_writer_check(uuid) IS
  '0049: the owner-and-personal rule both identity writers share. Internal; no runtime role executes it.';
REVOKE EXECUTE ON FUNCTION core.personal_identity_writer_check(uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION core.save_personal_identity(
  p_tenant uuid,
  p_legal_name text,
  p_dob date,
  p_nationality char(2),
  p_residence char(2),
  p_tax_scheme text,
  p_tax_id text,
  p_trading_name text,
  p_person_hash text,
  p_own_account_document_id uuid
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  PERFORM core.personal_identity_writer_check(p_tenant);
  INSERT INTO core.personal_identity AS p
    (tenant_id, legal_name, date_of_birth, nationality, residence, tax_id_scheme, tax_id, trading_name, person_hash, own_account_document_id)
  VALUES
    (p_tenant, p_legal_name, p_dob, upper(p_nationality), upper(p_residence), p_tax_scheme, p_tax_id,
     nullif(btrim(p_trading_name), ''), p_person_hash, p_own_account_document_id)
  ON CONFLICT (tenant_id) DO UPDATE SET
    legal_name = EXCLUDED.legal_name,
    date_of_birth = EXCLUDED.date_of_birth,
    nationality = EXCLUDED.nationality,
    residence = EXCLUDED.residence,
    tax_id_scheme = EXCLUDED.tax_id_scheme,
    tax_id = EXCLUDED.tax_id,
    trading_name = EXCLUDED.trading_name,
    person_hash = EXCLUDED.person_hash,
    own_account_document_id = coalesce(EXCLUDED.own_account_document_id, p.own_account_document_id);
END
$fn$;

COMMENT ON FUNCTION core.save_personal_identity(uuid, text, date, char, char, text, text, text, text, uuid) IS
  '0049 (J25): the one writer of a person''s identity. The session''s person is an owner of the tenant and the tenant is personal; upsert. EXECUTE app_staff (the onboarding door).';
REVOKE EXECUTE ON FUNCTION core.save_personal_identity(uuid, text, date, char, char, text, text, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.save_personal_identity(uuid, text, date, char, char, text, text, text, text, uuid) TO app_staff;

CREATE OR REPLACE FUNCTION core.declare_own_account(p_tenant uuid, p_version text, p_document_id uuid) RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  stamped timestamptz;
BEGIN
  PERFORM core.personal_identity_writer_check(p_tenant);
  IF p_version IS NULL OR btrim(p_version) = '' THEN
    RAISE EXCEPTION 'own_account_version_required: the statement is signed at a named version (J29)' USING ERRCODE = '22023';
  END IF;
  UPDATE core.personal_identity
     SET own_account_declared_at = ops.now(),
         own_account_version = p_version,
         own_account_document_id = p_document_id
   WHERE tenant_id = p_tenant
  RETURNING own_account_declared_at INTO stamped;
  IF stamped IS NULL THEN
    RAISE EXCEPTION 'personal_details_first: the statement follows the person''s details (0049)' USING ERRCODE = '22023';
  END IF;
  RETURN stamped;
END
$fn$;

COMMENT ON FUNCTION core.declare_own_account(uuid, text, uuid) IS
  '0049 (J29): stamps the own-account statement — when, which version, which document — on the person''s row. Owner of a personal tenant only. EXECUTE app_staff.';
REVOKE EXECUTE ON FUNCTION core.declare_own_account(uuid, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.declare_own_account(uuid, text, uuid) TO app_staff;

-- ══ §4 · the boolean readers (J30) ═══════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION core.personal_details_complete(p_tenant uuid) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
  SELECT coalesce((
    SELECT p.legal_name IS NOT NULL AND btrim(p.legal_name) <> ''
       AND p.date_of_birth IS NOT NULL
       AND p.nationality IS NOT NULL
       AND p.residence IS NOT NULL
       AND p.tax_id IS NOT NULL
       AND nullif(btrim(t.registered_address ->> 'line1'), '') IS NOT NULL
      FROM core.personal_identity p
      JOIN core.tenant t ON t.id = p.tenant_id
     WHERE p.tenant_id = p_tenant
       AND (core.current_tenant() IS NULL OR core.current_tenant() = p_tenant)
  ), false)
$fn$;

COMMENT ON FUNCTION core.personal_details_complete(uuid) IS
  '0049 (J30): true when every field "Your details" asks is on file. A tenant session asks only about itself. EXECUTE app_staff, app_tenant.';
REVOKE EXECUTE ON FUNCTION core.personal_details_complete(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.personal_details_complete(uuid) TO app_staff, app_tenant;

CREATE OR REPLACE FUNCTION core.personal_identity_complete(p_tenant uuid) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
  -- 'v1' is OWN_ACCOUNT_VERSION (components/auth/acknowledgement-versions.ts), pinned by
  -- tests/unit/lib/own-account-version.test.ts.
  SELECT core.personal_details_complete(p_tenant) AND coalesce((
    SELECT p.own_account_declared_at IS NOT NULL AND p.own_account_version = 'v1'
      FROM core.personal_identity p
     WHERE p.tenant_id = p_tenant
  ), false)
$fn$;

COMMENT ON FUNCTION core.personal_identity_complete(uuid) IS
  '0049 (J29, J30): every T1 field is on file and the own-account statement is signed at the version in force. A tenant session asks only about itself. EXECUTE app_staff, app_tenant.';
REVOKE EXECUTE ON FUNCTION core.personal_identity_complete(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.personal_identity_complete(uuid) TO app_staff, app_tenant;

-- ══ §5 · who reads it ════════════════════════════════════════════════════════════════════
ALTER TABLE core.personal_identity ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.personal_identity FORCE ROW LEVEL SECURITY;

-- 0017's default privileges hand every new core table to app_staff and app_regulator. The
-- regulator keeps it; app_staff does not — a desk, ops or officer session gets 42501, loud.
REVOKE ALL ON core.personal_identity FROM app_staff, app_tenant, app_index;
GRANT SELECT ON core.personal_identity TO app_tenant, app_compliance, app_regulator;

DROP POLICY IF EXISTS migrator_all ON core.personal_identity;
CREATE POLICY migrator_all ON core.personal_identity TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS tenant_r ON core.personal_identity;
CREATE POLICY tenant_r ON core.personal_identity FOR SELECT TO app_tenant USING (tenant_id = core.current_tenant());
DROP POLICY IF EXISTS compliance_r ON core.personal_identity;
CREATE POLICY compliance_r ON core.personal_identity FOR SELECT TO app_compliance USING (true);
DROP POLICY IF EXISTS reg_r ON core.personal_identity;
CREATE POLICY reg_r ON core.personal_identity FOR SELECT TO app_regulator USING (true);

-- ══ §6 · the sign-up's declarations ══════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION core.assert_waitlist_declarations() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;
  IF NEW.account_kind = 'personal' THEN
    IF NEW.business_use_declared_at IS NULL THEN
      RAISE EXCEPTION 'waitlist_declaration_missing: a personal application declares business use, not consumer use (0049, Q-C1)' USING ERRCODE = '23514';
    END IF;
    IF NEW.admission_basis IS DISTINCT FROM 'personal_email' THEN
      RAISE EXCEPTION 'waitlist_basis_mismatch: a personal application is admitted on its confirmed email (0049, D9)' USING ERRCODE = '23514';
    END IF;
  ELSE
    IF NEW.acts_for_company_declared_at IS NULL THEN
      RAISE EXCEPTION 'waitlist_declaration_missing: a company application declares that the applicant can act for it (0049, D7)' USING ERRCODE = '23514';
    END IF;
    IF NEW.admission_basis = 'personal_email' THEN
      RAISE EXCEPTION 'waitlist_basis_mismatch: a company is admitted on its domain or its registry (0049, D9)' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.admission_basis = 'representative_check' AND nullif(btrim(NEW.registration_number), '') IS NULL THEN
    RAISE EXCEPTION 'waitlist_declaration_missing: the registry path names the company''s registration number (0049, D9)' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$fn$;

COMMENT ON FUNCTION core.assert_waitlist_declarations() IS
  '0049: a new application carries its declaration (business use for a person, "I can act for this company" for a company) and, on the registry path, its registration number. Migrator exempt; rows filed before 0049 untouched.';
REVOKE EXECUTE ON FUNCTION core.assert_waitlist_declarations() FROM PUBLIC;

DROP TRIGGER IF EXISTS waitlist_declarations ON core.waitlist_entry;
CREATE TRIGGER waitlist_declarations
  BEFORE INSERT ON core.waitlist_entry
  FOR EACH ROW EXECUTE FUNCTION core.assert_waitlist_declarations();
