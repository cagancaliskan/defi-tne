-- 0908 · know-your-customer for a person, and the duplicate-person flag. Owner W2-L7 (the
-- compliance range 09xx, DECISIONS-SPEC §2.10). Needs 0907 (the case perimeter, app_compliance)
-- and 0049 (core.personal_identity, which the duplicate flag reads).
-- Corpus: DECISIONS-SPEC D10 (KYC-light through the KYB adapter), J10 (compliance runs as
-- app_compliance; grants unconditional), J31 (no existence oracle — the one-person-one-account
-- rule is a flag on the T1 check that compliance cannot clear, never an applicant-facing
-- refusal), J32 (explicit consent before every video check); decisions/solo.md §3.5.
--
-- WHAT THIS FILE DOES.
--   §1  compliance.kyb_check gains
--         subject_kind          'entity' | 'person' (NOT NULL DEFAULT 'entity') — set from the
--                               account's kind on every insert (§3), whoever inserts;
--         id_document_kind      'national_id' | 'passport' | 'residence_permit' (a person's T1);
--         id_document_country   the issuing country;
--         identity_checked_at   when the vendor matched the document to the person;
--         liveness_consent_at   the explicit consent tick before the video check (J32), written by
--                               the onboarding door (lib/actions/onboarding/kyb.ts);
--         duplicate_identity    another account already holds this person (J31), set by §3 only.
--   §2  compliance.sanctions_screen.subject_type widens to 'person' (the holder of a personal
--       account, screened by name; the name is kept for a person, unlike an owner's).
--   §3  compliance.flag_duplicate_identity() — BEFORE INSERT, SECURITY DEFINER (the caller, an
--       app_staff onboarding session, cannot read core.personal_identity, and must not): the
--       check's subject_kind follows the account's kind, and a person's check is flagged
--       `duplicate_identity` when ANOTHER account's identity row has the same (tax_id_scheme,
--       tax_id) or the same person_hash. Nothing is refused and nothing is said to the
--       applicant: they read "In review", then the ordinary decline.
--   §4  compliance.refuse_duplicate_clear() — BEFORE UPDATE, SECURITY DEFINER: `status =
--       'cleared'` while `duplicate_identity` is refused (`duplicate_identity`, 42501), and
--       neither `duplicate_identity` nor `subject_kind` ever changes after insert, for anyone
--       (app_staff holds the table's UPDATE from 0012, so a column REVOKE could not hold it; a
--       fixture that wants a duplicate writes the two identities before the check).
--   §5  grants (J10, unconditional): app_staff SELECTs `subject_kind` (the guards and the
--       applicant's KYB page read it) and UPDATEs `liveness_consent_at` (the onboarding door);
--       the identity columns and the flag are readable through app_compliance's table grant
--       only (0907). app_tenant reads none of the new columns (0906's column grant predates them).
--
-- tests/db/definer-catalog.test.ts pins both functions; tests/db/person-kyc-perimeter.test.ts
-- holds the reads and the flag. FRESH vs LIVE: after 0907 in either order; every statement is
-- idempotent. The Drizzle mirror is lib/db/schema/compliance.ts.

-- ══ §1 · the columns ═════════════════════════════════════════════════════════════════════
ALTER TABLE compliance.kyb_check
  ADD COLUMN IF NOT EXISTS subject_kind text NOT NULL DEFAULT 'entity',
  ADD COLUMN IF NOT EXISTS id_document_kind text NULL,
  ADD COLUMN IF NOT EXISTS id_document_country char(2) NULL,
  ADD COLUMN IF NOT EXISTS identity_checked_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS liveness_consent_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS duplicate_identity boolean NOT NULL DEFAULT false;

ALTER TABLE compliance.kyb_check DROP CONSTRAINT IF EXISTS kyb_check_subject_kind_known;
ALTER TABLE compliance.kyb_check ADD CONSTRAINT kyb_check_subject_kind_known
  CHECK (subject_kind IN ('entity', 'person'));
ALTER TABLE compliance.kyb_check DROP CONSTRAINT IF EXISTS kyb_check_id_document_known;
ALTER TABLE compliance.kyb_check ADD CONSTRAINT kyb_check_id_document_known
  CHECK (id_document_kind IS NULL OR id_document_kind IN ('national_id', 'passport', 'residence_permit'));
ALTER TABLE compliance.kyb_check DROP CONSTRAINT IF EXISTS kyb_check_person_fields;
ALTER TABLE compliance.kyb_check ADD CONSTRAINT kyb_check_person_fields
  CHECK (subject_kind = 'person' OR (id_document_kind IS NULL AND id_document_country IS NULL AND NOT duplicate_identity));

COMMENT ON COLUMN compliance.kyb_check.subject_kind IS '0908 (D10): entity or person — follows the account''s kind on insert; immutable.';
COMMENT ON COLUMN compliance.kyb_check.liveness_consent_at IS '0908 (J32): the explicit consent tick before the video check.';
COMMENT ON COLUMN compliance.kyb_check.duplicate_identity IS '0908 (J31): another account already holds this person; the check cannot be cleared. Set on insert only; app_compliance reads it.';

-- ══ §2 · a person is a screen subject ════════════════════════════════════════════════════
DO $$
DECLARE
  c record;
BEGIN
  -- 0009 declared the list inline, so its constraint carries the default name; drop whatever
  -- CHECK on subject_type is there and add the one named here.
  FOR c IN
    SELECT con.conname
      FROM pg_constraint con
     WHERE con.conrelid = 'compliance.sanctions_screen'::regclass AND con.contype = 'c'
       AND pg_get_constraintdef(con.oid) LIKE '%subject_type%'
  LOOP
    EXECUTE format('ALTER TABLE compliance.sanctions_screen DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;
ALTER TABLE compliance.sanctions_screen ADD CONSTRAINT sanctions_screen_subject_type_known
  CHECK (subject_type IN ('org', 'ubo', 'director', 'bank', 'region', 'person'));

-- ══ §3 · the kind and the duplicate flag, on insert ══════════════════════════════════════
CREATE OR REPLACE FUNCTION compliance.flag_duplicate_identity() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  kind text;
  me core.personal_identity;
BEGIN
  SELECT t.account_kind::text INTO kind FROM core.tenant t WHERE t.id = NEW.tenant_id;
  NEW.subject_kind := CASE WHEN kind = 'personal' THEN 'person' ELSE 'entity' END;
  NEW.duplicate_identity := false;
  IF NEW.subject_kind <> 'person' THEN
    RETURN NEW;
  END IF;
  SELECT * INTO me FROM core.personal_identity p WHERE p.tenant_id = NEW.tenant_id;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;
  NEW.duplicate_identity := EXISTS (
    SELECT 1 FROM core.personal_identity o
     WHERE o.tenant_id <> NEW.tenant_id
       AND ((me.tax_id IS NOT NULL AND o.tax_id_scheme = me.tax_id_scheme AND o.tax_id = me.tax_id)
            OR (me.person_hash IS NOT NULL AND o.person_hash = me.person_hash))
  );
  RETURN NEW;
END
$fn$;

COMMENT ON FUNCTION compliance.flag_duplicate_identity() IS
  '0908 (J31): on insert, a KYB check''s subject_kind follows the account''s kind, and a person''s check is flagged duplicate_identity when another account holds the same tax identifier or person_hash. A trigger function; no runtime role executes it.';
REVOKE EXECUTE ON FUNCTION compliance.flag_duplicate_identity() FROM PUBLIC;

DROP TRIGGER IF EXISTS kyb_check_flag_duplicate_identity ON compliance.kyb_check;
CREATE TRIGGER kyb_check_flag_duplicate_identity
  BEFORE INSERT ON compliance.kyb_check
  FOR EACH ROW EXECUTE FUNCTION compliance.flag_duplicate_identity();

-- ══ §4 · a duplicate is never cleared ════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION compliance.refuse_duplicate_clear() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF NEW.duplicate_identity IS DISTINCT FROM OLD.duplicate_identity OR NEW.subject_kind IS DISTINCT FROM OLD.subject_kind THEN
    RAISE EXCEPTION 'kyb_check_subject_fixed: who a check is about, and whether it duplicates another account, is set when it opens (0908, J31)'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.status = 'cleared' AND OLD.status IS DISTINCT FROM 'cleared' AND NEW.duplicate_identity THEN
    RAISE EXCEPTION 'duplicate_identity: this person already has an account here; the check is declined, never cleared (0908, J31)'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$fn$;

COMMENT ON FUNCTION compliance.refuse_duplicate_clear() IS
  '0908 (J31): a check flagged duplicate_identity is never cleared; the flag and subject_kind never change after insert. A trigger function; no runtime role executes it.';
REVOKE EXECUTE ON FUNCTION compliance.refuse_duplicate_clear() FROM PUBLIC;

DROP TRIGGER IF EXISTS kyb_check_refuse_duplicate_clear ON compliance.kyb_check;
CREATE TRIGGER kyb_check_refuse_duplicate_clear
  BEFORE UPDATE ON compliance.kyb_check
  FOR EACH ROW EXECUTE FUNCTION compliance.refuse_duplicate_clear();

-- ══ §5 · grants (J10) ════════════════════════════════════════════════════════════════════
-- app_compliance reads the whole table (0907's table grant covers columns added later). The
-- staff-shaped paths read the kind only, and the onboarding door stamps the consent.
GRANT SELECT (subject_kind) ON compliance.kyb_check TO app_staff;
GRANT UPDATE (liveness_consent_at) ON compliance.kyb_check TO app_staff;
