-- 0204 · the terms check: Exchange of AI verifies a commitment for a customer with no colleague
-- who can. Owner W2-L6 (the register range, DECISIONS-SPEC §2.10). Needs 0048, 0101 (the
-- second-person rule this file extends, and `register.commitment_term_authors()`), 0201 (the
-- observed_bilateral door this file factors) and LP-6's `app_compliance` (0907, db/roles.sql).
-- reapply-after: 0101 — §4 replaces 0101's `register.assert_second_person_verification()` with
-- its final body plus clause (b″); a re-run of 0101 must be followed by this file.
-- Corpus: DECISIONS-SPEC 25 Sep 2026 D8, J10, J24, J34, J36, §2.6; decisions/solo.md §3.2;
-- 16 §4.4 (a second human verifies); ADR-14 (a verified rate is one observed_bilateral
-- reference); founder answer 5 (desk and ops read nothing of it).
--   §1  register.verification_request — the customer's request, and the one decision on it
--   §2  its integrity trigger — who asks, who decides, what each decision needs
--   §3  RLS and grants — the tenant asks and withdraws; compliance alone reads and decides
--   §4  16 §4.4 extended: clause (b″) — outside the commitment's own tenant session, a
--       verification is a terms check by a compliance seat on an open request, or nothing
--   §5  the commitment side: compliance may stamp a verification, and write its revision,
--       only while a request is open; a term that moves supersedes the request
--   §6  the one index reference: 0201's body factored into register.observe_commitment(), and
--       register.record_observed_bilateral_assisted() for the compliance path
--
-- THE FLOW. A customer with no colleague who can verify (no active `sign` holder who authored
-- none of its terms — lib/queries/register/terms-check.ts) asks: one `open` row, at the
-- commitment's current version (lib/actions/register/terms-check.ts). A compliance person opens
-- it on /compliance/terms and, in ONE `app_compliance` transaction
-- (lib/actions/compliance/terms-check.ts): stamps the commitment verified, closes the request
-- `verified`, and files the one observed_bilateral reference — or returns it with one closed
-- reason. The customer may withdraw an open request; an edit of a term supersedes it.
--
-- WHY THE CHECKS ARE `current_user` (J10). LP-6 landed first, so compliance and head_compliance
-- run as `app_compliance` and a compliance check is `current_user = 'app_compliance'` in an
-- invoker trigger, plus a seat check (the person holds a compliance seat in the te_staff
-- organisation) — `core.caller_holds_staff_role()` is not created. A desk, ops or officer
-- session is app_staff and is refused by name, never answered with an empty set.
--
-- FRESH vs LIVE. Idempotent: CREATE … IF NOT EXISTS, CREATE OR REPLACE, DROP … IF EXISTS then
-- CREATE, REVOKE then GRANT. On a fresh database it runs after 0203; on the project database
-- after 1202 — it depends only on lower numbers.

-- ══ §1 · the request ═════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS register.verification_request (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  commitment_id      uuid NOT NULL REFERENCES register.commitment(id) ON DELETE CASCADE,
  -- The version the customer asked about. The check is of THESE terms: a later edit supersedes it.
  commitment_version int NOT NULL,
  requested_by       uuid NOT NULL REFERENCES auth."user"(id),
  requested_at       timestamptz NOT NULL DEFAULT ops.now(),
  state              text NOT NULL DEFAULT 'open',
  decided_by         uuid REFERENCES auth."user"(id),
  decided_at         timestamptz,
  return_reason      text,
  CONSTRAINT verification_request_state CHECK (state IN ('open', 'verified', 'returned', 'withdrawn', 'superseded')),
  CONSTRAINT verification_request_reason CHECK (return_reason IS NULL OR return_reason IN (
    'rate_mismatch', 'amount_mismatch', 'dates_mismatch', 'structure_mismatch', 'party_mismatch', 'order_form_unreadable', 'other')),
  -- One decision stamp, whole: a compliance decision names its person; the customer's withdrawal
  -- and a supersession are dated and name nobody (the audit row names who withdrew).
  CONSTRAINT verification_request_decision CHECK (
    (state = 'open' AND decided_by IS NULL AND decided_at IS NULL AND return_reason IS NULL)
    OR (state = 'verified' AND decided_by IS NOT NULL AND decided_at IS NOT NULL AND return_reason IS NULL)
    OR (state = 'returned' AND decided_by IS NOT NULL AND decided_at IS NOT NULL AND return_reason IS NOT NULL)
    OR (state IN ('withdrawn', 'superseded') AND decided_by IS NULL AND decided_at IS NOT NULL AND return_reason IS NULL))
);
-- At most one open request per commitment; history rows are unlimited.
CREATE UNIQUE INDEX IF NOT EXISTS verification_request_one_open ON register.verification_request (commitment_id) WHERE state = 'open';
CREATE INDEX IF NOT EXISTS verification_request_tenant_idx ON register.verification_request (tenant_id, commitment_id);
CREATE INDEX IF NOT EXISTS verification_request_open_idx ON register.verification_request (requested_at) WHERE state = 'open';

COMMENT ON TABLE register.verification_request IS
  '0204 (DECISIONS-SPEC D8): a customer with no colleague who can verify a commitment asks Exchange of AI to compare its terms with the Order Form. Decided once, by a compliance seat (verified | returned), or withdrawn by the customer, or superseded by an edit. Read by the customer and compliance only.';

-- ══ §2 · integrity ═══════════════════════════════════════════════════════════════════════
-- SQLSTATEs: 42501 for "not yours to do" (a perimeter refusal); 23514 for "not in a state that
-- allows it" (the action refuses each of these first, with its own code).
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
BEGIN
  -- db/roles.sql: app_migrator is the seed, the test factories, DDL — and the definer of §5's
  -- supersession, which is how a request becomes `superseded`.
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
    IF c_quality = 'verified' THEN
      RAISE EXCEPTION 'already_verified: a verified commitment needs no terms check (16 §4.4)' USING ERRCODE = '23514';
    END IF;
    IF c_document IS NULL THEN
      RAISE EXCEPTION 'commitment_unevidenced: the terms are checked against the Order Form, which is not on file (16 §4.4)' USING ERRCODE = '23514';
    END IF;
    IF NEW.commitment_version IS DISTINCT FROM c_version THEN
      RAISE EXCEPTION 'terms_changed: a request names the commitment''s current version' USING ERRCODE = '23514';
    END IF;
    NEW.requested_at := ops.now();   -- ADR-17: the business clock, never the session's
    RETURN NEW;
  END IF;

  -- UPDATE: from `open`, once.
  IF OLD.state IS DISTINCT FROM 'open' THEN
    RAISE EXCEPTION 'request_not_open: a request is decided, withdrawn or superseded once' USING ERRCODE = '42501';
  END IF;
  IF (NEW.id, NEW.tenant_id, NEW.commitment_id, NEW.commitment_version, NEW.requested_by, NEW.requested_at)
     IS DISTINCT FROM (OLD.id, OLD.tenant_id, OLD.commitment_id, OLD.commitment_version, OLD.requested_by, OLD.requested_at) THEN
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
    RAISE EXCEPTION 'terms_check_superseded_by_edit: a request is superseded only when a term of its commitment moves' USING ERRCODE = '42501';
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
  '0204: a request is asked by the session''s own member for its own unverified, evidenced commitment at its current version; decided once — verified or returned by a compliance seat as app_compliance (verified only after it verified the commitment in this transaction), withdrawn from the organisation''s own session, superseded only by §5''s trigger.';

REVOKE EXECUTE ON FUNCTION register.assert_verification_request() FROM PUBLIC;

DROP TRIGGER IF EXISTS verification_request_integrity ON register.verification_request;
CREATE TRIGGER verification_request_integrity
  BEFORE INSERT OR UPDATE ON register.verification_request
  FOR EACH ROW EXECUTE FUNCTION register.assert_verification_request();

-- ══ §3 · RLS and grants ══════════════════════════════════════════════════════════════════
-- Forced. The customer reads its own requests, asks, and withdraws; compliance alone reads every
-- request and decides one; the desk, ops and the officers read NOTHING (founder answer 5) —
-- `staff_r` is the net's name (tests/db/grants-rls-coverage.test.ts) for "no row". Not
-- append-only: a request carries one decision stamp.
ALTER TABLE register.verification_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE register.verification_request FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON register.verification_request;
CREATE POLICY migrator_all ON register.verification_request TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON register.verification_request;
CREATE POLICY reg_r ON register.verification_request FOR SELECT TO app_regulator USING (true);
-- Named `tenant_rw` for the coverage net; it is FOR SELECT only — the writes are tenant_i/tenant_u.
DROP POLICY IF EXISTS tenant_rw ON register.verification_request;
CREATE POLICY tenant_rw ON register.verification_request FOR SELECT TO app_tenant USING (tenant_id = core.current_tenant());
DROP POLICY IF EXISTS tenant_i ON register.verification_request;
CREATE POLICY tenant_i ON register.verification_request FOR INSERT TO app_tenant
  WITH CHECK (tenant_id = core.current_tenant() AND requested_by = core.current_user() AND state = 'open');
DROP POLICY IF EXISTS tenant_u ON register.verification_request;
CREATE POLICY tenant_u ON register.verification_request FOR UPDATE TO app_tenant
  USING (tenant_id = core.current_tenant() AND state = 'open')
  WITH CHECK (tenant_id = core.current_tenant() AND state = 'withdrawn');
DROP POLICY IF EXISTS staff_r ON register.verification_request;
CREATE POLICY staff_r ON register.verification_request FOR SELECT TO app_staff USING (false);
DROP POLICY IF EXISTS compliance_r ON register.verification_request;
CREATE POLICY compliance_r ON register.verification_request FOR SELECT TO app_compliance USING (true);
DROP POLICY IF EXISTS compliance_u ON register.verification_request;
CREATE POLICY compliance_u ON register.verification_request FOR UPDATE TO app_compliance
  USING (state = 'open') WITH CHECK (state IN ('verified', 'returned'));

REVOKE ALL ON register.verification_request FROM PUBLIC, app_tenant, app_staff, app_compliance, app_index, app_regulator, app_auth;
-- app_staff holds SELECT (the default privilege every register table carries, 0017) and reads no
-- row through it; app_compliance reads through `compliance_r`.
GRANT SELECT ON register.verification_request TO app_tenant, app_staff, app_regulator;
GRANT INSERT (tenant_id, commitment_id, commitment_version, requested_by) ON register.verification_request TO app_tenant;
GRANT UPDATE (state, decided_at) ON register.verification_request TO app_tenant;
GRANT UPDATE (state, decided_by, decided_at, return_reason) ON register.verification_request TO app_compliance;

-- ══ §4 · 16 §4.4 extended: clause (b″) ═══════════════════════════════════════════════════
-- 0101's final body, and (b″) after (b′). A verification written OUTSIDE the commitment's own
-- tenant session — a staff session through `staff_w` (0013), a script — is Exchange of AI's terms
-- check or nothing: the database role is app_compliance, the person holds a compliance seat, and
-- an OPEN request names the commitment at the version being verified. The author is still
-- refused by (b′), whoever they are.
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

  -- (c) a change to a verified record re-opens it (16 §4.4). Without this, a record verified by
  -- a second human can be re-priced by the first and re-filed with
  -- register.record_observed_bilateral(), which is idempotent per VERSION, not per row.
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

  -- (b) the verifier is the session, and the session is not the last saver.
  IF actor IS NULL THEN
    RAISE EXCEPTION 'verification_no_actor: verification needs a signed-in verifier (16 §4.4)'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.verified_by IS DISTINCT FROM actor THEN
    RAISE EXCEPTION 'verification_not_the_session: verified_by must be the person whose session verifies (16 §4.4)'
      USING ERRCODE = '42501';
  END IF;
  -- ADR-17 / Invariant 17: verified_at is the platform clock — it becomes observed_at and
  -- effective_from on the index.market_reference 0201 writes.
  IF NEW.verified_at IS DISTINCT FROM ops.now() THEN
    RAISE EXCEPTION 'verification_clock: verified_at is stamped by the business clock, not by the session (ADR-17)'
      USING ERRCODE = '42501';
  END IF;

  -- (b′) F1, 24 Sep 2026: the verifier authored NO term of this record — not only "is not the last
  -- saver". Until F1 no role held both register.commitment.write and .verify, so "last saver"
  -- was enough; an owner holding the `sign` grant holds both, and could otherwise enter the
  -- terms, let a colleague save once, and verify their own figures. Verification-only
  -- revisions (data_quality / verified_* / version / updated_at) are not authorship.
  IF EXISTS (SELECT 1 FROM register.commitment_term_authors(OLD.id) a(user_id) WHERE a.user_id = NEW.verified_by) THEN
    RAISE EXCEPTION 'verifier_must_differ: the person who verifies may not have entered or changed any term of it (16 §4.4; ADR-0003 #9 amended 24 Sep 2026)'
      USING ERRCODE = '42501';
  END IF;

  -- (b″) 0204, 25 Sep 2026 (DECISIONS-SPEC D8): a verifier who holds no seat in the commitment's
  -- organisation — any session that is not that organisation's own tenant session — verifies
  -- only as Exchange of AI's terms check: app_compliance, a compliance seat, an open request at
  -- the version being verified. Everything else a staff role could reach through `staff_w` is
  -- refused here.
  IF NOT (current_user = 'app_tenant' AND core.current_tenant() IS NOT DISTINCT FROM NEW.tenant_id) THEN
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
  '16 §4.4 / ADR-14: data_quality = ''verified'' needs a second human — verified_by is the session, authored no term of it (register.commitment_term_authors, 0101), and a change to a verified record re-opens it; (b″, 0204) outside the organisation''s own tenant session only a compliance terms check on an open request verifies. The backstop under verifyCommitmentAction and confirmTermsAction.';

DROP TRIGGER IF EXISTS assert_second_person_verification ON register.commitment;
CREATE TRIGGER assert_second_person_verification
  BEFORE INSERT OR UPDATE ON register.commitment
  FOR EACH ROW EXECUTE FUNCTION register.assert_second_person_verification();

-- ══ §5 · the commitment side ═════════════════════════════════════════════════════════════
-- app_staff already holds UPDATE on register.commitment (0012) with `staff_w` USING (true)
-- (0013); (b″) decides who may VERIFY. This narrows compliance further: app_compliance updates a
-- commitment only while an open request names it (RESTRICTIVE, so it binds on top of staff_w).
GRANT UPDATE (data_quality, verified_by, verified_at) ON register.commitment TO app_compliance;
DROP POLICY IF EXISTS compliance_verify ON register.commitment;
CREATE POLICY compliance_verify ON register.commitment AS RESTRICTIVE FOR UPDATE TO app_compliance
  USING (EXISTS (SELECT 1 FROM register.verification_request r
                  WHERE r.commitment_id = commitment.id AND r.state = 'open' AND r.commitment_version = commitment.version))
  WITH CHECK (EXISTS (SELECT 1 FROM register.verification_request r
                       WHERE r.commitment_id = commitment.id AND r.state = 'open'));

-- The verification UPDATE snapshots the row (0005 register.snapshot_commitment, an invoker
-- trigger): a compliance session writes that one revision, as itself, for the version the open
-- request names — and no other revision.
GRANT INSERT ON register.commitment_revision TO app_compliance;
DROP POLICY IF EXISTS compliance_i ON register.commitment_revision;
CREATE POLICY compliance_i ON register.commitment_revision FOR INSERT TO app_compliance
  WITH CHECK (changed_by = core.current_user()
              AND EXISTS (SELECT 1 FROM register.verification_request r
                           WHERE r.commitment_id = commitment_revision.commitment_id AND r.state = 'open'
                             AND r.commitment_version = commitment_revision.version));

-- A term that moves supersedes the open request in the same statement: the check was of the old
-- terms ("Its terms changed while we were checking. Ask again."). A colleague who verifies the
-- commitment in the organisation's own session supersedes it too — there is nothing left to
-- check. DEFINER: the customer's session may not write `superseded` itself (§2), and
-- app_compliance's own verification never moves a term, so it never supersedes its request.
CREATE OR REPLACE FUNCTION register.supersede_verification_requests() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  terms_moved boolean;
BEGIN
  terms_moved := EXISTS (
    SELECT 1
      FROM jsonb_each(to_jsonb(OLD)) o
      FULL JOIN jsonb_each(to_jsonb(NEW)) n ON n.key = o.key
     WHERE coalesce(o.key, n.key) NOT IN ('data_quality', 'verified_by', 'verified_at', 'version', 'updated_at')
       AND o.value IS DISTINCT FROM n.value
  );
  IF terms_moved
     OR (OLD.data_quality IS DISTINCT FROM 'verified' AND NEW.data_quality = 'verified'
         AND core.current_tenant() IS NOT DISTINCT FROM NEW.tenant_id) THEN
    UPDATE register.verification_request
       SET state = 'superseded', decided_at = ops.now()
     WHERE commitment_id = NEW.id AND state = 'open';
  END IF;
  RETURN NULL;
END $fn$;

COMMENT ON FUNCTION register.supersede_verification_requests() IS
  '0204: a term of the commitment moved, or a colleague verified it in the organisation''s own session — its open terms check is superseded. A trigger function only; called by no role.';

REVOKE EXECUTE ON FUNCTION register.supersede_verification_requests() FROM PUBLIC;

DROP TRIGGER IF EXISTS commitment_supersedes_terms_check ON register.commitment;
CREATE TRIGGER commitment_supersedes_terms_check
  AFTER UPDATE ON register.commitment
  FOR EACH ROW EXECUTE FUNCTION register.supersede_verification_requests();

-- ══ §6 · the one index reference ═════════════════════════════════════════════════════════
-- 0201's insert, factored out so the tenant door and the compliance door file the SAME row:
-- one observed_bilateral reference per verified commitment version, `contributor_tenant_id` the
-- customer. Internal: no runtime role executes it; the two DEFINER doors below call it as their
-- owner.
CREATE OR REPLACE FUNCTION register.observe_commitment(c register.commitment)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  existing uuid;
  ref_id   uuid;
BEGIN
  IF c.data_quality <> 'verified' THEN
    RAISE EXCEPTION 'observed_bilateral_unverified: only a verified commitment is an observed rate (16 §4.4)' USING ERRCODE = '23514';
  END IF;
  IF c.committed_rate IS NULL OR c.instrument IS NULL THEN
    -- Nothing to observe: a commitment without an attested rate or an instrument is still a
    -- verified commitment, it simply contributes no reference. Not an error.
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
    c.instrument, NULL, coalesce(c.region, 'global'), coalesce(c.data_class, 'D2'),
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
  '0204: 0201''s observed_bilateral insert, shared by register.record_observed_bilateral (the customer''s door) and register.record_observed_bilateral_assisted (compliance''s). Idempotent per commitment version. Internal: EXECUTE for no runtime role.';

REVOKE ALL ON FUNCTION register.observe_commitment(register.commitment) FROM PUBLIC;

-- The customer's door, unchanged in behaviour: its body's insert now lives above.
CREATE OR REPLACE FUNCTION register.record_observed_bilateral(p_commitment_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  c        register.commitment;
  tenant   uuid := core.current_tenant();
BEGIN
  IF tenant IS NULL THEN
    RAISE EXCEPTION 'observed_bilateral_no_tenant: a session tenant is required (ADR-10)' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO c FROM register.commitment WHERE id = p_commitment_id AND tenant_id = tenant;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'observed_bilateral_not_found: commitment % is not visible to this tenant', p_commitment_id USING ERRCODE = '42501';
  END IF;
  IF c.data_quality <> 'verified' THEN
    RAISE EXCEPTION 'observed_bilateral_unverified: only a verified commitment is an observed rate (16 §4.4)' USING ERRCODE = '23514';
  END IF;

  RETURN register.observe_commitment(c);
END $$;

COMMENT ON FUNCTION register.record_observed_bilateral(uuid) IS
  'ADR-14 / 16 §4.4: a verified commitment''s attested rate becomes one observed_bilateral market_reference. The one door from a customer session into index.*; own tenant only. Its insert is register.observe_commitment (0204).';

REVOKE ALL ON FUNCTION register.record_observed_bilateral(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION register.record_observed_bilateral(uuid) TO app_tenant;

-- Compliance's door. A staff session has no tenant, so it names the REQUEST: the request is
-- `verified` by the calling person at this business instant, that person holds a compliance
-- seat, and the commitment is verified by them — then the same one reference the tenant path
-- writes, `contributor_tenant_id` the customer. EXECUTE to app_staff (app_compliance inherits);
-- a desk session that calls it meets the first check, because only app_compliance can close a
-- request `verified` (§2).
CREATE OR REPLACE FUNCTION register.record_observed_bilateral_assisted(p_request uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  actor uuid := core.current_user();
  r     register.verification_request;
  c     register.commitment;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'observed_bilateral_no_actor: a signed-in compliance person is required (DECISIONS-SPEC D8)' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO r FROM register.verification_request WHERE id = p_request;
  IF NOT FOUND OR r.state <> 'verified' OR r.decided_by IS DISTINCT FROM actor OR r.decided_at IS DISTINCT FROM ops.now() THEN
    RAISE EXCEPTION 'observed_bilateral_assisted_unverified: the request was not verified by this person in this transaction (DECISIONS-SPEC D8)' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
       SELECT 1 FROM auth.member m JOIN core.tenant t ON t.id = m.organization_id
        WHERE m.user_id = actor AND t.org_type = 'te_staff' AND m.role IN ('compliance', 'head_compliance')) THEN
    RAISE EXCEPTION 'observed_bilateral_assisted_seat: the terms check is a compliance seat''s (DECISIONS-SPEC D8)' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO c FROM register.commitment WHERE id = r.commitment_id;
  IF NOT FOUND OR c.data_quality <> 'verified' OR c.verified_by IS DISTINCT FROM actor THEN
    RAISE EXCEPTION 'observed_bilateral_unverified: only a verified commitment is an observed rate (16 §4.4)' USING ERRCODE = '23514';
  END IF;
  RETURN register.observe_commitment(c);
END $fn$;

COMMENT ON FUNCTION register.record_observed_bilateral_assisted(uuid) IS
  '0204 (DECISIONS-SPEC D8): compliance''s door to the one observed_bilateral reference of a commitment it verified by a terms check — the request verified by the caller at this instant, from a compliance seat. EXECUTE app_staff (app_compliance inherits).';

REVOKE ALL ON FUNCTION register.record_observed_bilateral_assisted(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION register.record_observed_bilateral_assisted(uuid) TO app_staff;
