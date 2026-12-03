-- 0209 · the terms check asks for the two sell terms only. Owner Round 3 · Stage 5, lane D (the
-- register range). Needs 0206 (`terms_pending`, the two functions this file narrows), 0205 (the
-- request guard's body, carried here unchanged but for one clause) and 0204 (the terms check).
-- reapply-after: 0206 — §1 replaces 0206's `register.assert_terms_complete()` and §2 its
-- `register.assert_verification_request()`; a re-run of 0206 (or of 0205/0204, which 0206
-- already follows) must be followed by this file.
-- Corpus: founder 9 Oct 2026 ("every paperwork step goes"; plan now-we-must-turn-abundant-lollipop
-- Part 3a/3d, Round 3 Stage 5 lane D); domain/register/terms.ts `SELL_TERMS`; 16 §4.4 (a second
-- human verifies — kept); DECISIONS-SPEC D8 (the terms check).
--   §1  register.assert_terms_complete() — the terms check verifies a commitment once its two
--       sell terms are entered; a colleague's verification still waits for every term
--   §2  register.assert_verification_request() — a terms check is asked once the two sell terms
--       are entered; the Order Form is still required for it (the one place it is)
--
-- WHY. Since 9 Oct 2026 nothing has to be verified before it is sold: an unverified commitment's
-- committed rate is checked automatically against the list rate, and when that check refuses
-- (`committed_rate_out_of_range`) the remedy is "Ask us to check". 0206 refused that ask — and
-- refused compliance's `verified` — while ANY of the eighteen terms was still "Not entered yet",
-- so a seller with the seven basics and the two sell terms had to enter sixteen more terms before
-- anyone could look at the one rate in question. That is the paperwork the founder removed.
--
-- WHAT `verified` MEANS ON THIS PATH. A compliance seat compared the committed rate and the model
-- lock — the two terms a transfer reads — and the party, with the Order Form, and found them
-- right; the other terms may still be "Not entered yet" and are shown as such. A later edit of
-- any term still re-opens the record (0205 `verification_reopens`), and entering a pending term
-- is an edit. The colleague path (a second person of the organisation, in its own session) is
-- unchanged: it verifies the whole record, so it still waits for every term (its action,
-- `verifyRefusalOf`, refuses the same first).
--
-- THE LIST. `SELL_TERMS` is two keys, written here as a literal (`committed_rate`, `model_locked`);
-- tests/db/terms-check-sell-terms.test.ts holds the literal equal to domain/register/terms.ts.
--
-- THE ORDER FORM stays required for the ask — compliance needs something to check the rate
-- against — and nowhere else (the commitment form, selling and the listing guard 0402 do not ask
-- for it). The database keeps its code `commitment_unevidenced`; the action answers the customer
-- `order_form_required` ("To check the rate we need the contract. Upload it and ask again.").
--
-- FRESH vs LIVE. Idempotent: CREATE OR REPLACE for both functions, DROP TRIGGER IF EXISTS then
-- CREATE. No table, column or grant changes, so no Drizzle mirror change; no SECURITY DEFINER
-- function (both stay invoker triggers with a pinned search_path, as 0206 left them).

-- ══ §1 · verified: the sell terms for the terms check, every term for a colleague ══════════
-- BEFORE INSERT OR UPDATE OF data_quality, terms_pending (0206's trigger, unchanged). Only the
-- statement that MAKES the record verified is judged: a record already verified cannot change
-- its pending list without re-opening (0205 `verification_reopens`), so judging every later
-- statement would only refuse a no-op on a record our check verified with details still pending.
CREATE OR REPLACE FUNCTION register.assert_terms_complete() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;
  IF NEW.data_quality = 'verified' AND (TG_OP = 'INSERT' OR OLD.data_quality IS DISTINCT FROM 'verified') THEN
    -- 0209: the two terms a transfer reads are entered before anyone verifies anything.
    IF NEW.terms_pending && ARRAY['committed_rate', 'model_locked']::text[] THEN
      RAISE EXCEPTION 'terms_not_entered: the committed rate and the model lock are entered before a commitment is verified (plan 3a; 16 §4.4)'
        USING ERRCODE = '23514';
    END IF;
    -- The colleague path verifies the whole record: every term, as 0206 asked. The terms check
    -- (app_compliance, on an open request — 0204 (b″)) compares the sell terms only.
    IF current_user <> 'app_compliance' AND cardinality(NEW.terms_pending) > 0 THEN
      RAISE EXCEPTION 'terms_not_entered: every term is entered, or marked as not in the Order Form, before a colleague verifies a commitment (plan F5; 16 §4.4)'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $fn$;

COMMENT ON FUNCTION register.assert_terms_complete() IS
  '0206, 0209: a commitment becomes verified only with its two sell terms (committed_rate, model_locked) entered — by anyone — and, verified by a colleague in its own session, with every term entered (terms_pending empty). Compliance''s terms check (app_compliance) verifies with other terms still pending. Judged on the statement that makes it verified; the migrator is exempt.';

REVOKE EXECUTE ON FUNCTION register.assert_terms_complete() FROM PUBLIC;

DROP TRIGGER IF EXISTS commitment_terms_complete ON register.commitment;
CREATE TRIGGER commitment_terms_complete
  BEFORE INSERT OR UPDATE OF data_quality, terms_pending ON register.commitment
  FOR EACH ROW EXECUTE FUNCTION register.assert_terms_complete();

-- ══ §2 · the ask: the sell terms entered, the Order Form on file ═══════════════════════════
-- 0206's body, with its pending clause narrowed to the two sell terms. Everything else — the
-- own-tenant and own-commitment checks, the session's person, born open, the tier (SEC2-023),
-- already verified, the Order Form, the current version, no re-ask unchanged (SEC2-022), the
-- party snapshot, and the whole UPDATE half — is 0205/0206's, byte for byte in meaning.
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
  c_sell_pending boolean;
  t_name text;
  t_tier text;
BEGIN
  -- db/roles.sql: app_migrator is the seed, the test factories, DDL — and the definer of the
  -- supersessions (0204 §5, 0205 §5), which is how a request becomes `superseded`.
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.tenant_id IS DISTINCT FROM core.current_tenant() THEN
      RAISE EXCEPTION 'terms_check_own_tenant: a terms check is asked for the session''s own organisation (DECISIONS-SPEC D8)'
        USING ERRCODE = '42501';
    END IF;
    SELECT cm.tenant_id, cm.data_quality::text, cm.version, cm.source_document_id,
           cm.terms_pending && ARRAY['committed_rate', 'model_locked']::text[]
      INTO c_tenant, c_quality, c_version, c_document, c_sell_pending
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
    -- SEC2-023 (0205): asked by a verified organisation.
    SELECT t.display_name, t.kyb_tier::text INTO t_name, t_tier FROM core.tenant t WHERE t.id = NEW.tenant_id;
    IF t_tier IS NULL OR t_tier = 'T0' THEN
      RAISE EXCEPTION 'tier_required: a terms check is asked by a verified organisation (SEC2-023; DECISIONS-SPEC D8)' USING ERRCODE = '23514';
    END IF;
    IF c_quality = 'verified' THEN
      RAISE EXCEPTION 'already_verified: a verified commitment needs no terms check (16 §4.4)' USING ERRCODE = '23514';
    END IF;
    -- 0209 (plan 3a; was 0206's every term): the two terms the checker compares are entered.
    IF c_sell_pending THEN
      RAISE EXCEPTION 'terms_not_entered: the committed rate and the model lock are entered before we check them (plan 3a)' USING ERRCODE = '23514';
    END IF;
    -- The one place the Order Form is required: the rate is checked against it.
    IF c_document IS NULL THEN
      RAISE EXCEPTION 'commitment_unevidenced: the terms are checked against the Order Form, which is not on file (16 §4.4)' USING ERRCODE = '23514';
    END IF;
    IF NEW.commitment_version IS DISTINCT FROM c_version THEN
      RAISE EXCEPTION 'terms_changed: a request names the commitment''s current version' USING ERRCODE = '23514';
    END IF;
    -- SEC2-022 (0205): not asked again unchanged after a return for its party or another reason.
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
  '0204, 0205, 0206, 0209: a request is asked by the session''s own member, of a T1+ organisation, for its own unverified, evidenced commitment whose two sell terms are entered (0209: committed_rate, model_locked out of terms_pending; other terms may still be pending), at its current version — not again unchanged after a return for its party or another reason (SEC2-022) — and snapshots the party (SEC2-023); decided once — verified or returned by a compliance seat as app_compliance (verified only after it verified the commitment in this transaction), withdrawn from the organisation''s own session, superseded only by the definer triggers.';

REVOKE EXECUTE ON FUNCTION register.assert_verification_request() FROM PUBLIC;

DROP TRIGGER IF EXISTS verification_request_integrity ON register.verification_request;
CREATE TRIGGER verification_request_integrity
  BEFORE INSERT OR UPDATE ON register.verification_request
  FOR EACH ROW EXECUTE FUNCTION register.assert_verification_request();
