-- 0050 · admission and identity, security round 2. Owner SEC2-L1 (the P1 range). 26 Sep 2026.
-- Needs 0048 (the waitlist's registry-path columns), 0049 (core.personal_identity and its trigger),
-- 0011 (ops.internal_alert) and 0009 (compliance.kyb_check).
-- Corpus: SECURITY-R2 SEC2-001 (the registry path proves a person, not a typed name), SEC2-009
-- (one person, one account: the re-verification check reads the NEW identity), SEC2-010 (company
-- dedupe: a registration collision reaches compliance, never the applicant); DECISIONS-SPEC D9,
-- J31 (no existence oracle), J41 (the authority tick).
--
-- WHAT THIS FILE DOES.
--   §1  core.waitlist_entry gains, for the registry path (SEC2-001):
--         representative_identity_matched_at  when the KYB vendor matched the applicant's ID
--                                             document (date of birth, document kind and
--                                             issuing country) to the officer the registry names;
--         registry_legal_name                 the company's name as the registry holds it — the
--                                             tenant's name on this path, never the typed one.
--       Written by the applicant's registry check (lib/actions/auth/representative.ts), which runs
--       as app_staff; app_tenant holds nothing on the table (0020 (c)). L2's J41 predicate reads
--       `representative_identity_matched_at`, not `representative_verified_at`.
--   §2  core.personal_identity gains `identity_version` (int, from 1): +1 whenever a field the
--       identity check ran against changes — legal name, date of birth, nationality, residence,
--       tax identifier, the person key. 0909 stamps it on every person check at insert and refuses
--       to clear a check whose person has moved on since (`identity_changed_since_submission`).
--       A counter and not `updated_at > created_at`: the business clock can be frozen
--       (ops.clock_override), and two stamps taken under one frozen instant compare equal.
--   §3  0049's re-verification insert moves from BEFORE UPDATE to AFTER UPDATE (SEC2-009). A
--       BEFORE trigger inserted the `identity_change` check while the row still held the OLD
--       identity, so 0908's duplicate flag — which reads core.personal_identity at insert — compared
--       the person as they were, not as they are now: a tax identifier moved onto somebody else's
--       opened a check that never saw the collision. The BEFORE trigger keeps the integrity rules
--       and the counter; the new AFTER trigger opens the check, reading the committed row.
--   §4  core.registration_key(text) — a registration number as the lock and the comparison hold
--       it (separators out, upper case): the same rule as `registrationKey` in
--       lib/actions/auth/waitlist.ts.
--   §5  core.note_registration_collision(tenant) — SECURITY DEFINER (SEC2-010): after a company's
--       profile names its registration number, does another customer organisation in the same
--       country hold the same number? If so, one compliance-only alert
--       (`ops.internal_alert`, title `registration_collision`, on SEC2-014's channel) and the other
--       organisation's id back to the caller, for the staff chain. The applicant's save answers
--       the same either way (J31): the caller names its OWN organisation (it must hold a seat in
--       it), and nothing the applicant reads depends on the answer.
--
-- NOT HERE (SEC2-010's optional backstop). A UNIQUE index on the normalised (jurisdiction,
-- registration number) is not added: the company profile and /settings/org write the number in
-- the applicant's own session, so a unique violation there would answer "somebody already holds
-- this number" to whoever typed it — the J31 oracle, as a 23505. The collision is compliance's to
-- meet (§5 and the approval's `registration_already_tenant`); a debt row records the choice.
--
-- FRESH vs LIVE. On a fresh database this runs after 0049 and before 0100; on the project database
-- after 1202 (and before 0909, which reads §2's column). Every statement is idempotent. The Drizzle
-- mirror is lib/db/schema/core.ts (coreWaitlistEntry, corePersonalIdentity).

-- ══ §1 · the registry path's identity ════════════════════════════════════════════════════
ALTER TABLE core.waitlist_entry
  ADD COLUMN IF NOT EXISTS representative_identity_matched_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS registry_legal_name text NULL;

ALTER TABLE core.waitlist_entry DROP CONSTRAINT IF EXISTS waitlist_registry_legal_name_clean;
ALTER TABLE core.waitlist_entry ADD CONSTRAINT waitlist_registry_legal_name_clean
  CHECK (registry_legal_name IS NULL OR (btrim(registry_legal_name) <> '' AND registry_legal_name !~ '[[:cntrl:]]'));

COMMENT ON COLUMN core.waitlist_entry.representative_identity_matched_at IS
  '0050 (SEC2-001): when the KYB vendor matched the applicant''s ID document to the officer the registry names. L2''s J41 predicate reads this column.';
COMMENT ON COLUMN core.waitlist_entry.registry_legal_name IS
  '0050 (SEC2-001): the company''s legal name as the registry holds it; on the registry path the tenant takes this name, not the typed one.';

-- ══ §2 · the person's identity version ═══════════════════════════════════════════════════
ALTER TABLE core.personal_identity
  ADD COLUMN IF NOT EXISTS identity_version int NOT NULL DEFAULT 1;

ALTER TABLE core.personal_identity DROP CONSTRAINT IF EXISTS personal_identity_version_positive;
ALTER TABLE core.personal_identity ADD CONSTRAINT personal_identity_version_positive CHECK (identity_version >= 1);

COMMENT ON COLUMN core.personal_identity.identity_version IS
  '0050 (SEC2-009): +1 on every change of legal name, date of birth, nationality, residence, tax identifier or person key. 0909 stamps it on each person check at insert and refuses a clear once it has moved.';

-- ══ §3 · the integrity trigger, and the re-verification AFTER the row is written ══════════
CREATE OR REPLACE FUNCTION core.assert_personal_identity() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  kind text;
BEGIN
  SELECT t.account_kind::text INTO kind FROM core.tenant t WHERE t.id = NEW.tenant_id;
  IF kind IS DISTINCT FROM 'personal' THEN
    RAISE EXCEPTION 'personal_identity_personal_only: only a personal account has a person''s identity row (0049, D10)'
      USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.identity_version := 1;
    RETURN NEW;
  END IF;
  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
    RAISE EXCEPTION 'personal_identity_immutable: a person''s identity row belongs to one account' USING ERRCODE = '42501';
  END IF;
  NEW.created_at := OLD.created_at;
  NEW.updated_at := ops.now();
  -- SEC2-009: the version moves with what the check ran against, and with nothing else — a
  -- trading name or the own-account statement is not the person.
  IF NEW.legal_name IS DISTINCT FROM OLD.legal_name
     OR NEW.date_of_birth IS DISTINCT FROM OLD.date_of_birth
     OR NEW.nationality IS DISTINCT FROM OLD.nationality
     OR NEW.residence IS DISTINCT FROM OLD.residence
     OR NEW.tax_id_scheme IS DISTINCT FROM OLD.tax_id_scheme
     OR NEW.tax_id IS DISTINCT FROM OLD.tax_id
     OR NEW.person_hash IS DISTINCT FROM OLD.person_hash THEN
    NEW.identity_version := OLD.identity_version + 1;
  ELSE
    NEW.identity_version := OLD.identity_version;
  END IF;
  RETURN NEW;
END
$fn$;

COMMENT ON FUNCTION core.assert_personal_identity() IS
  '0049, 0050: a personal_identity row exists only for a personal account and stays with it; identity_version moves with the identity (SEC2-009). The re-verification check is opened AFTER the update (core.personal_identity_rekyb).';
REVOKE EXECUTE ON FUNCTION core.assert_personal_identity() FROM PUBLIC;

DROP TRIGGER IF EXISTS personal_identity_assert ON core.personal_identity;
CREATE TRIGGER personal_identity_assert
  BEFORE INSERT OR UPDATE ON core.personal_identity
  FOR EACH ROW EXECUTE FUNCTION core.assert_personal_identity();

CREATE OR REPLACE FUNCTION core.personal_identity_rekyb() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  tier text;
BEGIN
  SELECT t.kyb_tier::text INTO tier FROM core.tenant t WHERE t.id = NEW.tenant_id;
  -- J42 (0049, unchanged): the date of birth, nationality and tax identifier are watched here;
  -- the legal name reaches 0044 through core.tenant.display_name. Nothing was verified at T0.
  IF tier IS DISTINCT FROM 'T0'
     AND (NEW.date_of_birth IS DISTINCT FROM OLD.date_of_birth
          OR NEW.nationality IS DISTINCT FROM OLD.nationality
          OR NEW.tax_id_scheme IS DISTINCT FROM OLD.tax_id_scheme
          OR NEW.tax_id IS DISTINCT FROM OLD.tax_id) THEN
    -- AFTER the row is written (SEC2-009): 0908's flag, run by this insert, reads the NEW person.
    INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, event_trigger)
    SELECT NEW.tenant_id, tier::core.kyb_tier, 'pending', 'identity_change'
     WHERE NOT EXISTS (
       SELECT 1 FROM compliance.kyb_check k
        WHERE k.tenant_id = NEW.tenant_id AND k.event_trigger = 'identity_change' AND k.status = 'pending'
     );
  END IF;
  RETURN NULL;
END
$fn$;

COMMENT ON FUNCTION core.personal_identity_rekyb() IS
  '0050 (SEC2-009; was inside 0049''s BEFORE trigger): above T0 a change of date of birth, nationality or tax identifier opens one pending identity_change check, AFTER the row is written, so the duplicate flag compares the new identity (J42).';
REVOKE EXECUTE ON FUNCTION core.personal_identity_rekyb() FROM PUBLIC;

DROP TRIGGER IF EXISTS personal_identity_rekyb ON core.personal_identity;
CREATE TRIGGER personal_identity_rekyb
  AFTER UPDATE ON core.personal_identity
  FOR EACH ROW EXECUTE FUNCTION core.personal_identity_rekyb();

-- ══ §4 · a registration number, as it is compared ════════════════════════════════════════
CREATE OR REPLACE FUNCTION core.registration_key(p_number text) RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $fn$
  SELECT upper(regexp_replace(coalesce(p_number, ''), '[[:space:]./-]+', '', 'g'))
$fn$;

COMMENT ON FUNCTION core.registration_key(text) IS
  '0050 (SEC2-010): a registration number as the approval lock and every comparison hold it — spaces, dots, slashes and hyphens out, upper case (registrationKey in lib/actions/auth/waitlist.ts).';
REVOKE EXECUTE ON FUNCTION core.registration_key(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.registration_key(text) TO app_staff;

-- ══ §5 · a registration collision, told to compliance only ═══════════════════════════════
CREATE OR REPLACE FUNCTION core.note_registration_collision(p_tenant uuid) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  me record;
  mine text;
  other uuid;
BEGIN
  -- The caller asks about its own organisation only: a seat in it, in its own session.
  IF core.current_user() IS NULL OR NOT EXISTS (
       SELECT 1 FROM auth.member m WHERE m.organization_id = p_tenant AND m.user_id = core.current_user()) THEN
    RAISE EXCEPTION 'registration_collision_own_only: an organisation''s registration is compared by its own members (0050, SEC2-010)'
      USING ERRCODE = '42501';
  END IF;
  SELECT t.id, t.org_type::text AS org_type, upper(btrim(t.jurisdiction)) AS jurisdiction, t.registration_number
    INTO me FROM core.tenant t WHERE t.id = p_tenant;
  IF NOT FOUND OR me.org_type <> 'customer' THEN
    RETURN NULL;
  END IF;
  mine := core.registration_key(me.registration_number);
  IF mine = '' THEN
    RETURN NULL;
  END IF;
  SELECT t.id INTO other
    FROM core.tenant t
   WHERE t.id <> p_tenant AND t.org_type = 'customer'
     AND upper(btrim(t.jurisdiction)) = me.jurisdiction
     AND core.registration_key(t.registration_number) = mine
   ORDER BY t.created_at, t.id
   LIMIT 1;
  IF other IS NULL THEN
    RETURN NULL;
  END IF;
  -- One open alert per organisation; the pager names the organisation that filed, never the
  -- number, and compliance reads the other side on the staff chain.
  INSERT INTO ops.internal_alert (severity, title, body, subject_ref)
  SELECT 2, 'registration_collision',
         'A company profile names a registration number another customer organisation in the same country already holds. Compliance reviews it; the applicant is not told.',
         'tenant:' || p_tenant::text
   WHERE NOT EXISTS (
     SELECT 1 FROM ops.internal_alert a
      WHERE a.title = 'registration_collision' AND a.subject_ref = 'tenant:' || p_tenant::text AND a.acknowledged_at IS NULL
   );
  RETURN other;
END
$fn$;

COMMENT ON FUNCTION core.note_registration_collision(uuid) IS
  '0050 (SEC2-010, J31): after a company profile save, one compliance-only registration_collision alert when another customer organisation in the same country holds the same normalised registration number; returns that organisation for the staff chain. The caller holds a seat in p_tenant. EXECUTE app_staff.';
REVOKE EXECUTE ON FUNCTION core.note_registration_collision(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.note_registration_collision(uuid) TO app_staff;
