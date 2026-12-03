-- 0205 · the second-person backstop, closed where round 2 found it open. Owner SEC2-L3 (the
-- register range). Needs 0101 (`register.commitment_term_authors()`), 0106
-- (`core.authority_confirmed()`), 0204 (the terms check this file tightens) and LP-6's
-- `app_compliance`.
-- reapply-after: 0204 — §2 and §4 replace 0204's `register.assert_verification_request()` and
-- `register.assert_second_person_verification()`, §3 its `register.observe_commitment()`; a
-- re-run of 0204 must be followed by this file (and this file by 0206, which extends §2 again).
-- Corpus: SECURITY-R2 SEC2-006 (the verifier half), SEC2-007, SEC2-022, SEC2-023, SEC2-024,
-- SEC2-027; DECISIONS-SPEC D8, J10; 16 §4.4 (a second human verifies); ADR-14 (a verified rate
-- is one observed_bilateral reference).
--   §1  SEC2-024: app_staff writes no commitment — the one staff writer is compliance's own
--       three-column verification grant (0204)
--   §2  SEC2-022/023: the request snapshots the party it is checked against, asking needs a
--       verified organisation, and a request returned for its party is not asked again unchanged
--   §3  SEC2-007: the instrument follows the provider — a function, a CHECK, and the one index
--       reference filed under the provider's instrument, never the column's
--   §4  16 §4.4 once more: the terms are frozen outside the organisation's own session; no term
--       moves in the statement that verifies; (b‴) a colleague verifier's authority has been
--       seen by compliance; an unauthored commitment is verified only by the terms check
--   §5  a change of the organisation's legal name supersedes its open terms checks
--
-- WHY EACH, IN ONE LINE (the long form is SECURITY-R2 §2):
--   · 0012 gave app_staff INSERT/UPDATE on register.commitment and 0013 `staff_w USING (true)`;
--     app_compliance inherits both, so 0204's three-column grant bound nothing: compliance could
--     re-price, re-home and verify in one statement (TCD-6/7, probes P2–P4). No staff path
--     writes the table (seeds are the migrator; jobs write the engine tables, not this one).
--   · (b′) reads the authors of the rows BEFORE this statement, so "edit a term and verify" in
--     one UPDATE never counted its own edit (P8).
--   · a colleague who holds `sign` is the second person — but a sign or officer seat given after
--     the organisation's T1 clear was never reviewed (0106), so a one-person company verified its
--     own terms through a second mailbox (TCD-3).
--   · `pnpm te commitment load` writes revision 0 with no person, so nobody authored it and
--     anyone, the person who supplied the file included, could verify it (G-7).
--   · the checker compared the request with the LIVE organisation name, which a T0 profile
--     renames at will; a request returned for its party was asked again unchanged and landed on
--     a checker who saw no history (TCD-4/5).
--   · nothing tied `instrument` to `provider`, and `observe_commitment` filed the reference under
--     the raw column (TCD-2).
--
-- FRESH vs LIVE. Idempotent: ADD COLUMN IF NOT EXISTS, DROP … IF EXISTS then CREATE, CREATE OR
-- REPLACE, REVOKE then GRANT. On a fresh database it runs after 0204 (and so after 0106); on the
-- project database after 1202. The CHECK of §3 is added NOT VALID and validated in the same
-- file when every row conforms — the seed does (db/seed/register.ts pairs azure_foundry with
-- azure_ptu and openai with openai_gc); a live row that does not is left for an operator and
-- named in a NOTICE, never rewritten here. A new definer is catalogued in
-- tests/db/definer-catalog.test.ts. Two columns-worth of Drizzle mirror change
-- (verification_request.party_name).

-- ══ §1 · no staff writer (SEC2-024) ═══════════════════════════════════════════════════════
-- 0204's GRANT UPDATE (data_quality, verified_by, verified_at) TO app_compliance is a direct
-- grant and survives this REVOKE; `staff_w` stays as the PERMISSIVE policy that grant rides on,
-- narrowed by 0204's RESTRICTIVE `compliance_verify`.
REVOKE INSERT, UPDATE ON register.commitment FROM app_staff;

-- ══ §2 · the request: its party, its tier, and no re-ask unchanged (SEC2-022, SEC2-023) ═══
ALTER TABLE register.verification_request ADD COLUMN IF NOT EXISTS party_name text;

COMMENT ON COLUMN register.verification_request.party_name IS
  '0205 (SEC2-023): the organisation''s legal name when the request was asked — the party the Order Form must name. Written by the integrity trigger, never by the caller; a later rename supersedes the open request (§5) and the confirm refuses party_changed.';

CREATE OR REPLACE FUNCTION register.assert_verification_request() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  actor uuid := core.current_user();
  c_tenant uuid;
  c_quality text;
  c_version int;
  c_document uuid;
  t_name text;
  t_tier text;
BEGIN
  -- db/roles.sql: app_migrator is the seed, the test factories, DDL — and the definer of the
  -- supersessions (0204 §5, this file §5), which is how a request becomes `superseded`.
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.tenant_id IS DISTINCT FROM core.current_tenant() THEN
      RAISE EXCEPTION 'terms_check_own_tenant: a terms check is asked for the session''s own organisation (DECISIONS-SPEC D8)'
        USING ERRCODE = '42501';
    END IF;
    SELECT cm.tenant_id, cm.data_quality::text, cm.version, cm.source_document_id
      INTO c_tenant, c_quality, c_version, c_document
      FROM register.commitment cm WHERE cm.id = NEW.commitment_id;
    IF NOT FOUND OR c_tenant IS DISTINCT FROM NEW.tenant_id THEN
      RAISE EXCEPTION 'terms_check_own_commitment: the commitment is not this organisation''s (Invariant 14)'
        USING ERRCODE = '42501';
    END IF;
    IF actor IS NULL OR NEW.requested_by IS DISTINCT FROM actor THEN
      RAISE EXCEPTION 'terms_check_not_the_session: requested_by is the person whose session asks'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.state IS DISTINCT FROM 'open' OR NEW.decided_by IS NOT NULL OR NEW.decided_at IS NOT NULL OR NEW.return_reason IS NOT NULL THEN
      RAISE EXCEPTION 'terms_check_born_open: a request is written open; a decision is a later act'
        USING ERRCODE = '42501';
    END IF;
    -- SEC2-023: the organisation is verified (T1+) before we check its terms — its legal name
    -- is then one compliance has seen, not one a T0 profile typed a minute ago.
    SELECT t.display_name, t.kyb_tier::text INTO t_name, t_tier FROM core.tenant t WHERE t.id = NEW.tenant_id;
    IF t_tier IS NULL OR t_tier = 'T0' THEN
      RAISE EXCEPTION 'tier_required: a terms check is asked by a verified organisation (SEC2-023; DECISIONS-SPEC D8)' USING ERRCODE = '23514';
    END IF;
    IF c_quality = 'verified' THEN
      RAISE EXCEPTION 'already_verified: a verified commitment needs no terms check (16 §4.4)' USING ERRCODE = '23514';
    END IF;
    IF c_document IS NULL THEN
      RAISE EXCEPTION 'commitment_unevidenced: the terms are checked against the Order Form, which is not on file (16 §4.4)' USING ERRCODE = '23514';
    END IF;
    IF NEW.commitment_version IS DISTINCT FROM c_version THEN
      RAISE EXCEPTION 'terms_changed: a request names the commitment''s current version' USING ERRCODE = '23514';
    END IF;
    -- SEC2-022 (founder Q9 default): returned for its party, or for another reason, at THIS
    -- version and under THIS name — nothing we asked about has changed, so it is not asked
    -- again. A request asked before 0205 carries no snapshot and counts as the same party.
    IF EXISTS (
         SELECT 1 FROM register.verification_request r
          WHERE r.commitment_id = NEW.commitment_id AND r.state = 'returned'
            AND r.return_reason IN ('party_mismatch', 'other')
            AND r.commitment_version = c_version
            AND coalesce(r.party_name, t_name) IS NOT DISTINCT FROM t_name) THEN
      RAISE EXCEPTION 'terms_check_returned_unchanged: we returned these terms; change what we asked about, then ask again (SEC2-022)' USING ERRCODE = '23514';
    END IF;
    NEW.party_name := t_name;        -- SEC2-023: the snapshot, whatever the caller sent
    NEW.requested_at := ops.now();   -- ADR-17: the business clock, never the session's
    RETURN NEW;
  END IF;

  -- UPDATE: from `open`, once.
  IF OLD.state IS DISTINCT FROM 'open' THEN
    RAISE EXCEPTION 'request_not_open: a request is decided, withdrawn or superseded once' USING ERRCODE = '42501';
  END IF;
  IF (NEW.id, NEW.tenant_id, NEW.commitment_id, NEW.commitment_version, NEW.requested_by, NEW.requested_at, NEW.party_name)
     IS DISTINCT FROM (OLD.id, OLD.tenant_id, OLD.commitment_id, OLD.commitment_version, OLD.requested_by, OLD.requested_at, OLD.party_name) THEN
    RAISE EXCEPTION 'terms_check_immutable: only the decision of a request changes' USING ERRCODE = '42501';
  END IF;
  IF NEW.state = 'open' THEN
    RAISE EXCEPTION 'terms_check_update_decides: the only change to a request is its decision' USING ERRCODE = '42501';
  END IF;

  IF NEW.state = 'withdrawn' THEN
    -- The customer's own session, and nobody else's: compliance returns, it never withdraws.
    IF current_user <> 'app_tenant' OR core.current_tenant() IS DISTINCT FROM OLD.tenant_id THEN
      RAISE EXCEPTION 'terms_check_withdraw_own: a request is withdrawn from the organisation''s own session' USING ERRCODE = '42501';
    END IF;
    NEW.decided_by := NULL;
    NEW.return_reason := NULL;
    NEW.decided_at := ops.now();
    RETURN NEW;
  END IF;

  IF NEW.state = 'superseded' THEN
    RAISE EXCEPTION 'terms_check_superseded_by_edit: a request is superseded only when a term of its commitment, or its party, moves' USING ERRCODE = '42501';
  END IF;

  -- verified | returned: a compliance seat, as the compliance database role, naming itself.
  IF current_user <> 'app_compliance' THEN
    RAISE EXCEPTION 'terms_check_compliance_only: only a compliance seat decides a terms check (DECISIONS-SPEC D8; answer 5)' USING ERRCODE = '42501';
  END IF;
  IF actor IS NULL OR NOT EXISTS (
       SELECT 1 FROM auth.member m JOIN core.tenant t ON t.id = m.organization_id
        WHERE m.user_id = actor AND t.org_type = 'te_staff' AND m.role IN ('compliance', 'head_compliance')) THEN
    RAISE EXCEPTION 'terms_check_compliance_seat: the decider holds a compliance seat at Exchange of AI' USING ERRCODE = '42501';
  END IF;
  IF NEW.decided_by IS DISTINCT FROM actor THEN
    RAISE EXCEPTION 'terms_check_not_the_session: decided_by is the person whose session decides' USING ERRCODE = '42501';
  END IF;
  NEW.decided_at := ops.now();
  IF NEW.state = 'verified' AND NOT EXISTS (
       SELECT 1 FROM register.commitment cm
        WHERE cm.id = OLD.commitment_id AND cm.data_quality = 'verified'
          AND cm.verified_by = actor AND cm.verified_at = ops.now()) THEN
    RAISE EXCEPTION 'terms_check_verify_first: a request is closed verified only by the person who verified the commitment, in the same transaction' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $fn$;

COMMENT ON FUNCTION register.assert_verification_request() IS
  '0204, 0205: a request is asked by the session''s own member, of a T1+ organisation, for its own unverified, evidenced commitment at its current version — not again unchanged after a return for its party or another reason (SEC2-022) — and snapshots the party (SEC2-023); decided once — verified or returned by a compliance seat as app_compliance (verified only after it verified the commitment in this transaction), withdrawn from the organisation''s own session, superseded only by the definer triggers.';

REVOKE EXECUTE ON FUNCTION register.assert_verification_request() FROM PUBLIC;

DROP TRIGGER IF EXISTS verification_request_integrity ON register.verification_request;
CREATE TRIGGER verification_request_integrity
  BEFORE INSERT OR UPDATE ON register.verification_request
  FOR EACH ROW EXECUTE FUNCTION register.assert_verification_request();

-- ══ §3 · the instrument follows the provider (SEC2-007) ═══════════════════════════════════
-- The one mapping, as SQL: lib/actions/market-seller/rules.ts INSTRUMENT_FOR_PROVIDER, line for
-- line (tests/db/assisted-verification.test.ts holds the two equal for every provider). A
-- provider without an instrument answers NULL, and its commitment carries none.
CREATE OR REPLACE FUNCTION register.instrument_for_provider(p register.provider_kind)
RETURNS market.instrument_kind
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog, pg_temp
AS $fn$
  SELECT CASE p::text
           WHEN 'azure_foundry' THEN 'azure_ptu'::market.instrument_kind
           WHEN 'openai'        THEN 'openai_gc'::market.instrument_kind
           WHEN 'google_vertex' THEN 'vertex_gsu'::market.instrument_kind
           WHEN 'aws_bedrock'   THEN 'bedrock_pt'::market.instrument_kind
           WHEN 'anthropic'     THEN 'anthropic_pt'::market.instrument_kind
           WHEN 'together'      THEN 'neocloud_top'::market.instrument_kind
           ELSE NULL
         END
$fn$;

COMMENT ON FUNCTION register.instrument_for_provider(register.provider_kind) IS
  '0205 (SEC2-007; 20 §2): the capacity instrument a provider''s commitment is — lib/actions/market-seller/rules.ts instrumentFor(), in SQL. The CHECK below and register.observe_commitment() read it.';

REVOKE EXECUTE ON FUNCTION register.instrument_for_provider(register.provider_kind) FROM PUBLIC;
-- Every role that writes or verifies a commitment evaluates the CHECK, so each needs EXECUTE.
GRANT EXECUTE ON FUNCTION register.instrument_for_provider(register.provider_kind) TO app_tenant, app_staff, app_regulator;

ALTER TABLE register.commitment DROP CONSTRAINT IF EXISTS commitment_instrument_of_provider;
ALTER TABLE register.commitment ADD CONSTRAINT commitment_instrument_of_provider
  CHECK (instrument IS NULL OR instrument = register.instrument_for_provider(provider)) NOT VALID;

DO $validate$
DECLARE
  bad int;
BEGIN
  SELECT count(*) INTO bad
    FROM register.commitment c
   WHERE c.instrument IS NOT NULL AND c.instrument IS DISTINCT FROM register.instrument_for_provider(c.provider);
  IF bad = 0 THEN
    ALTER TABLE register.commitment VALIDATE CONSTRAINT commitment_instrument_of_provider;
  ELSE
    RAISE NOTICE '0205: % commitment(s) carry an instrument that is not their provider''s; commitment_instrument_of_provider stays NOT VALID (new rows are checked) until an operator corrects them', bad;
  END IF;
END
$validate$;

-- The one index reference, filed under the PROVIDER's instrument (0204's body otherwise).
CREATE OR REPLACE FUNCTION register.observe_commitment(c register.commitment)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  existing uuid;
  ref_id   uuid;
  inst     market.instrument_kind := register.instrument_for_provider(c.provider);
BEGIN
  IF c.data_quality <> 'verified' THEN
    RAISE EXCEPTION 'observed_bilateral_unverified: only a verified commitment is an observed rate (16 §4.4)' USING ERRCODE = '23514';
  END IF;
  IF c.committed_rate IS NULL OR inst IS NULL THEN
    -- Nothing to observe: a commitment without an attested rate, or of a provider with no
    -- capacity instrument, is still a verified commitment; it contributes no reference.
    RETURN NULL;
  END IF;

  SELECT market_reference_id INTO existing
    FROM register.commitment_reference
   WHERE commitment_id = c.id AND commitment_version = c.version;
  IF existing IS NOT NULL THEN
    RETURN existing;
  END IF;

  INSERT INTO index.market_reference (
    instrument, grade, region, data_class, tenor_start, tenor_end, basis, unit, rate, currency,
    n_inputs, methodology_version, effective_from, effective_to, observed_at, desk_principal,
    contributor_tenant_id, is_print
  ) VALUES (
    inst, NULL, coalesce(c.region, 'global'), coalesce(c.data_class, 'D2'),
    c.starts_on::timestamptz, c.ends_on::timestamptz, 'observed_bilateral',
    c.committed_rate_unit, c.committed_rate, c.committed_rate_currency,
    1, 'ref-v0', coalesce(c.verified_at, ops.now()), NULL, coalesce(c.verified_at, ops.now()), false,
    c.tenant_id, false
  )
  RETURNING id INTO ref_id;

  INSERT INTO register.commitment_reference (tenant_id, commitment_id, commitment_version, market_reference_id)
  VALUES (c.tenant_id, c.id, c.version, ref_id);

  RETURN ref_id;
END $fn$;

COMMENT ON FUNCTION register.observe_commitment(register.commitment) IS
  '0204, 0205: 0201''s observed_bilateral insert, shared by register.record_observed_bilateral (the customer''s door) and register.record_observed_bilateral_assisted (compliance''s); the instrument is the provider''s (register.instrument_for_provider, SEC2-007), never the column. Idempotent per commitment version. Internal: EXECUTE for no runtime role.';

REVOKE ALL ON FUNCTION register.observe_commitment(register.commitment) FROM PUBLIC;

-- ══ §4 · 16 §4.4, closed (SEC2-024, SEC2-006, SEC2-027) ═════════════════════════════════
-- 0204's body with four clauses added, in the order a verification meets them:
--   frozen   a term moves only in the organisation's own session (SEC2-024; the migrator is
--            exempt above everything, as before)
--   with_edit  no term moves in the statement that first stamps `verified` (SEC2-024, P8):
--            (b′) reads the authors before this statement, so its own edit would not count
--   needs_compliance  in the organisation's own session, a commitment whose creation names
--            nobody (revision 0 with no person — `pnpm te commitment load`) is verified only by
--            Exchange of AI's terms check (SEC2-027)
--   (b‴)     in the organisation's own session, the verifier's authority has been seen by
--            compliance: `core.authority_confirmed` (0106; SEC2-006). False at T0 too, so nobody
--            verifies for an unverified organisation (founder Q3 default).
CREATE OR REPLACE FUNCTION register.assert_second_person_verification() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  actor      uuid := core.current_user();
  terms_moved boolean;
BEGIN
  -- db/roles.sql: app_migrator "runs the seed; NEVER a runtime connection". The seed, the test
  -- factories and DDL write verified records directly and are not sessions with a second human.
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- (a) verification is a second ACT: nothing is born verified.
    IF NEW.data_quality = 'verified' THEN
      RAISE EXCEPTION 'verification_not_at_intake: a commitment cannot be inserted already verified — a second human verifies a saved record (16 §4.4)'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- Everything but the verification stamp itself is a TERM of the record.
  terms_moved := EXISTS (
    SELECT 1
      FROM jsonb_each(to_jsonb(OLD)) o
      FULL JOIN jsonb_each(to_jsonb(NEW)) n ON n.key = o.key
     WHERE coalesce(o.key, n.key) NOT IN ('data_quality', 'verified_by', 'verified_at', 'version', 'updated_at')
       AND o.value IS DISTINCT FROM n.value
  );

  -- SEC2-024: the terms are the organisation's to write. Outside its own session — a compliance
  -- session, a staff role that still held a table-wide grant, a script — no term moves.
  IF terms_moved AND current_user <> 'app_tenant' THEN
    RAISE EXCEPTION 'verification_terms_frozen: outside the organisation''s own session no term of a commitment moves (16 §4.4; SEC2-024)'
      USING ERRCODE = '42501';
  END IF;

  -- (c) a change to a verified record re-opens it (16 §4.4).
  IF OLD.data_quality = 'verified' AND NEW.data_quality = 'verified' AND terms_moved THEN
    RAISE EXCEPTION 'verification_reopens: a change to a verified commitment returns data_quality to unverified until a second human confirms again (16 §4.4)'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.data_quality <> 'verified' THEN
    RETURN NEW;
  END IF;

  -- An already-verified row whose stamp is untouched: nothing to judge.
  IF OLD.data_quality = 'verified'
     AND NEW.verified_by IS NOT DISTINCT FROM OLD.verified_by
     AND NEW.verified_at IS NOT DISTINCT FROM OLD.verified_at THEN
    RETURN NEW;
  END IF;

  -- SEC2-024 (P8): what is verified is the record as it stood; a term that moves in the same
  -- statement was never seen by the verifier, and (b′) below cannot see its author yet.
  IF terms_moved THEN
    RAISE EXCEPTION 'verification_with_edit: a commitment is verified as saved — no term moves in the statement that verifies it (16 §4.4; SEC2-024)'
      USING ERRCODE = '42501';
  END IF;

  -- (b) the verifier is the session, and the session is not the last saver.
  IF actor IS NULL THEN
    RAISE EXCEPTION 'verification_no_actor: verification needs a signed-in verifier (16 §4.4)'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.verified_by IS DISTINCT FROM actor THEN
    RAISE EXCEPTION 'verification_not_the_session: verified_by must be the person whose session verifies (16 §4.4)'
      USING ERRCODE = '42501';
  END IF;
  -- ADR-17 / Invariant 17: verified_at is the platform clock.
  IF NEW.verified_at IS DISTINCT FROM ops.now() THEN
    RAISE EXCEPTION 'verification_clock: verified_at is stamped by the business clock, not by the session (ADR-17)'
      USING ERRCODE = '42501';
  END IF;

  -- (b′) F1, 24 Sep 2026: the verifier authored NO term of this record.
  IF EXISTS (SELECT 1 FROM register.commitment_term_authors(OLD.id) a(user_id) WHERE a.user_id = NEW.verified_by) THEN
    RAISE EXCEPTION 'verifier_must_differ: the person who verifies may not have entered or changed any term of it (16 §4.4; ADR-0003 #9 amended 24 Sep 2026)'
      USING ERRCODE = '42501';
  END IF;

  IF current_user = 'app_tenant' AND core.current_tenant() IS NOT DISTINCT FROM NEW.tenant_id THEN
    -- SEC2-027: a commitment nobody here is recorded as entering has no first person, so no
    -- colleague is a second one. Exchange of AI's terms check verifies it, or nobody does.
    IF NOT EXISTS (
         SELECT 1 FROM register.commitment_revision r
          WHERE r.commitment_id = OLD.id AND r.version = 0 AND r.changed_by IS NOT NULL) THEN
      RAISE EXCEPTION 'verification_needs_compliance: nobody here is recorded as entering these terms; only the terms check verifies them (16 §4.4; SEC2-027)'
        USING ERRCODE = '42501';
    END IF;
    -- (b‴) SEC2-006: the colleague's authority to act for the organisation has been seen by
    -- compliance — at the T1 clear, or in the authority_change review a later seat opened.
    IF NOT core.authority_confirmed(NEW.tenant_id, actor) THEN
      RAISE EXCEPTION 'verifier_unconfirmed: the verifier''s authority to act for the organisation is still being checked (16 §4.4; SEC2-006)'
        USING ERRCODE = '42501';
    END IF;
  ELSE
    -- (b″) 0204 (DECISIONS-SPEC D8): outside the organisation's own tenant session a commitment
    -- is verified only as Exchange of AI's terms check.
    IF current_user <> 'app_compliance' THEN
      RAISE EXCEPTION 'verification_terms_check_only: outside the customer''s own session a commitment is verified only by a compliance terms check (DECISIONS-SPEC D8)'
        USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (
         SELECT 1 FROM auth.member m JOIN core.tenant t ON t.id = m.organization_id
          WHERE m.user_id = actor AND t.org_type = 'te_staff' AND m.role IN ('compliance', 'head_compliance')) THEN
      RAISE EXCEPTION 'verification_compliance_seat: the terms check is a compliance seat''s (DECISIONS-SPEC D8)'
        USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (
         SELECT 1 FROM register.verification_request r
          WHERE r.commitment_id = OLD.id AND r.state = 'open' AND r.commitment_version = OLD.version) THEN
      RAISE EXCEPTION 'verification_no_open_request: the customer asked for no terms check at this version (DECISIONS-SPEC D8)'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END $fn$;

COMMENT ON FUNCTION register.assert_second_person_verification() IS
  '16 §4.4 / ADR-14: data_quality = ''verified'' needs a second human — verified_by is the session, authored no term of it (0101), and a change to a verified record re-opens it. 0205: no term moves outside the organisation''s own session or in the verifying statement (SEC2-024); in its own session the commitment names its first person (SEC2-027) and the verifier''s authority is confirmed (b‴, SEC2-006); (b″, 0204) outside it only a compliance terms check on an open request verifies. The backstop under verifyCommitmentAction and confirmTermsAction.';

DROP TRIGGER IF EXISTS assert_second_person_verification ON register.commitment;
CREATE TRIGGER assert_second_person_verification
  BEFORE INSERT OR UPDATE ON register.commitment
  FOR EACH ROW EXECUTE FUNCTION register.assert_second_person_verification();

-- ══ §5 · a new legal name supersedes the open checks (SEC2-023) ═══════════════════════════
-- The checker compares the Order Form with the name the request was asked under. A rename
-- (0044's `legal_name_change` at T1+, or any rename) makes that comparison stale, so the open
-- request ends — "Ask again." DEFINER: the rename is written by app_staff (the profile and
-- organisation actions), which reads no request row and may not write `superseded` (0204 §2).
CREATE OR REPLACE FUNCTION register.supersede_terms_checks_on_rename() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF NEW.display_name IS DISTINCT FROM OLD.display_name THEN
    UPDATE register.verification_request
       SET state = 'superseded', decided_at = ops.now()
     WHERE tenant_id = NEW.id AND state = 'open';
  END IF;
  RETURN NULL;
END $fn$;

COMMENT ON FUNCTION register.supersede_terms_checks_on_rename() IS
  '0205 (SEC2-023): the organisation''s legal name moved — its open terms checks, asked under the old name, are superseded. A trigger function only; called by no role.';

REVOKE EXECUTE ON FUNCTION register.supersede_terms_checks_on_rename() FROM PUBLIC;

DROP TRIGGER IF EXISTS tenant_rename_supersedes_terms_check ON core.tenant;
CREATE TRIGGER tenant_rename_supersedes_terms_check
  AFTER UPDATE OF display_name ON core.tenant
  FOR EACH ROW EXECUTE FUNCTION register.supersede_terms_checks_on_rename();
