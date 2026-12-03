-- 0909 · a person's check is cleared against the person as they are now. Owner SEC2-L1 (the
-- compliance range 09xx). 26 Sep 2026. Needs 0908 (the flag and the clear guard it replaces) and
-- 0050 (core.personal_identity.identity_version).
-- Corpus: SECURITY-R2 SEC2-009 (J31 was bypassed by editing the identity after submission),
-- SEC2-033 (the video check never called the Liveness adapter); DECISIONS-SPEC D10, J31, J32.
--
-- WHAT THIS FILE DOES.
--   §1  compliance.kyb_check gains
--         identity_version    the person's core.personal_identity.identity_version when the check
--                             opened (a person's check only), set by §2 on insert; fixed after;
--         video_liveness_ref  the Liveness adapter's session for the video check, bound to the
--                             check (lib/actions/onboarding/kyb.ts `runLivenessAction`).
--       Existing person checks take the version on file now (a check opened before this file has
--       no history to compare with). Neither column is granted to app_staff for reading (0907: a
--       later column is not); app_staff writes `video_liveness_ref` through 0012's table UPDATE;
--       app_compliance reads both through 0907's table grant.
--   §2  compliance.flag_duplicate_identity() — 0908's, plus the version stamp.
--   §3  compliance.refuse_duplicate_clear() — 0908's two rules (the flag and the kind never change;
--       a flagged check is never cleared), the version joins the fixed columns, and on any clear
--       of a person check:
--         · the collision is RECOMPUTED from the current identity rows (`duplicate_identity`): an
--           account whose identity row was on file BEFORE this person's holds the same tax
--           identifier or person key. The insert-time flag (0908) was frozen, so a person who
--           submitted with variant details and re-saved their real ones was cleared (P1). "Before"
--           mirrors the flag: the later of two accounts is the duplicate, so copying somebody's
--           identity never blocks theirs;
--         · the identity has not moved since the check opened (`identity_changed_since_submission`)
--           — compliance cleared what it saw, and must not clear a person it never saw.
--       Both refusals are compliance's (J31): the applicant reads "In review", then the ordinary
--       decline.
--
-- tests/db/definer-catalog.test.ts pins both functions (unchanged shape, 0908's rows);
-- tests/db/person-kyc-perimeter.test.ts holds P1, P2 and the version. FRESH vs LIVE: after 0908
-- and 0050 in either database; every statement is idempotent. The Drizzle mirror is
-- lib/db/schema/compliance.ts.

-- ══ §1 · the columns, and the version of the checks already open ═════════════════════════
ALTER TABLE compliance.kyb_check
  ADD COLUMN IF NOT EXISTS identity_version int NULL,
  ADD COLUMN IF NOT EXISTS video_liveness_ref text NULL;

ALTER TABLE compliance.kyb_check DROP CONSTRAINT IF EXISTS kyb_check_identity_version_person;
ALTER TABLE compliance.kyb_check ADD CONSTRAINT kyb_check_identity_version_person
  CHECK (identity_version IS NULL OR subject_kind = 'person');

COMMENT ON COLUMN compliance.kyb_check.identity_version IS
  '0909 (SEC2-009): the person''s identity_version when the check opened; a clear is refused once the identity has moved (identity_changed_since_submission). Set on insert only.';
COMMENT ON COLUMN compliance.kyb_check.video_liveness_ref IS
  '0909 (SEC2-033): the Liveness adapter''s session for this check''s video check, bound to the check.';

-- Before §3 replaces the guard (0908's allows this write): the checks already on file take the
-- version the person holds now.
UPDATE compliance.kyb_check k
   SET identity_version = p.identity_version
  FROM core.personal_identity p
 WHERE p.tenant_id = k.tenant_id AND k.subject_kind = 'person' AND k.identity_version IS NULL;

-- ══ §2 · the kind, the duplicate flag and the version, on insert ═════════════════════════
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
  NEW.identity_version := NULL;
  IF NEW.subject_kind <> 'person' THEN
    RETURN NEW;
  END IF;
  SELECT * INTO me FROM core.personal_identity p WHERE p.tenant_id = NEW.tenant_id;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;
  NEW.identity_version := me.identity_version;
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
  '0908, 0909 (J31, SEC2-009): on insert, a KYB check''s subject_kind follows the account''s kind; a person''s check is flagged duplicate_identity when another account holds the same tax identifier or person_hash, and stamped with the person''s identity_version. A trigger function; no runtime role executes it.';
REVOKE EXECUTE ON FUNCTION compliance.flag_duplicate_identity() FROM PUBLIC;

DROP TRIGGER IF EXISTS kyb_check_flag_duplicate_identity ON compliance.kyb_check;
CREATE TRIGGER kyb_check_flag_duplicate_identity
  BEFORE INSERT ON compliance.kyb_check
  FOR EACH ROW EXECUTE FUNCTION compliance.flag_duplicate_identity();

-- ══ §3 · a person's check is cleared against the person as they are now ═════════════════
CREATE OR REPLACE FUNCTION compliance.refuse_duplicate_clear() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  me core.personal_identity;
BEGIN
  IF NEW.duplicate_identity IS DISTINCT FROM OLD.duplicate_identity
     OR NEW.subject_kind IS DISTINCT FROM OLD.subject_kind
     OR NEW.identity_version IS DISTINCT FROM OLD.identity_version THEN
    RAISE EXCEPTION 'kyb_check_subject_fixed: who a check is about, whether it duplicates another account and which version of the person it saw are set when it opens (0908, 0909, J31)'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.status IS DISTINCT FROM 'cleared' OR OLD.status IS NOT DISTINCT FROM 'cleared' THEN
    RETURN NEW;
  END IF;
  IF NEW.duplicate_identity THEN
    RAISE EXCEPTION 'duplicate_identity: this person already has an account here; the check is declined, never cleared (0908, J31)'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.subject_kind <> 'person' THEN
    RETURN NEW;
  END IF;
  SELECT * INTO me FROM core.personal_identity p WHERE p.tenant_id = NEW.tenant_id;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;
  -- P1: the collision, from the identity rows as they are now. The earlier account holds it.
  IF EXISTS (
    SELECT 1 FROM core.personal_identity o
     WHERE o.tenant_id <> NEW.tenant_id
       AND ((me.tax_id IS NOT NULL AND o.tax_id_scheme = me.tax_id_scheme AND o.tax_id = me.tax_id)
            OR (me.person_hash IS NOT NULL AND o.person_hash = me.person_hash))
       AND (o.created_at < me.created_at OR (o.created_at = me.created_at AND o.tenant_id < me.tenant_id))
  ) THEN
    RAISE EXCEPTION 'duplicate_identity: this person already has an account here; the check is declined, never cleared (0909, J31)'
      USING ERRCODE = '42501';
  END IF;
  -- The person compliance is clearing is the person the check saw.
  IF NEW.identity_version IS NOT NULL AND me.identity_version IS DISTINCT FROM NEW.identity_version THEN
    RAISE EXCEPTION 'identity_changed_since_submission: the person''s details changed after the check opened; it is declined and asked again, never cleared (0909, SEC2-009)'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$fn$;

COMMENT ON FUNCTION compliance.refuse_duplicate_clear() IS
  '0908, 0909 (J31, SEC2-009): the flag, the kind and the identity version never change after insert; a person''s check is never cleared while flagged, while an earlier account holds the same identity now, or once the person''s identity has moved since it opened. A trigger function; no runtime role executes it.';
REVOKE EXECUTE ON FUNCTION compliance.refuse_duplicate_clear() FROM PUBLIC;

DROP TRIGGER IF EXISTS kyb_check_refuse_duplicate_clear ON compliance.kyb_check;
CREATE TRIGGER kyb_check_refuse_duplicate_clear
  BEFORE UPDATE ON compliance.kyb_check
  FOR EACH ROW EXECUTE FUNCTION compliance.refuse_duplicate_clear();
