-- 0206 · "Not entered yet" is stored: a commitment's terms may be entered one at a time, and
-- nothing is verified, checked, reviewed or listed while any is pending. Owner SEC2-L3 (B1-S N-1;
-- the register range). Needs 0205 (§2 extends its `register.assert_verification_request()`).
-- reapply-after: 0205 — §3 replaces 0205's `register.assert_verification_request()` with its
-- final body plus one clause; a re-run of 0205 must be followed by this file.
-- Corpus: plan F5 (every term is entered or marked before verification); w3-register.md §5.1
-- (A3 W3-D1: a stored list, never inferred from a defaulted column — a `false` nobody chose
-- cannot say a person chose it); BUILD-SPEC-W3-7 V5 (the list is 18 keys, derived from
-- `VERIFIABLE_TERMS`); SECURITY-R2 §4.5.
--   §1  register.commitment.terms_pending — the terms not entered yet; the CHECK is
--       domain/register/terms.ts `PENDING_TERMS`, key for key (tests/db/commitment-terms-pending
--       holds the two equal)
--   §2  register.assert_terms_complete() — a commitment with a pending term is not verified,
--       by anyone (the colleague's session and compliance's terms check alike)
--   §3  a terms check is not asked while a term is pending
--
-- THE TENANT WRITES IT. 0023 classes register.commitment T (the whole row, `tenant_i`/`tenant_u`),
-- so the new column is inside the tenant's grant with no statement here; the revision trigger
-- (0005) records it like any other column, and a change of it is a change of the terms (0204/0205
-- `terms_moved` compare every column but the verification stamp).
--
-- FRESH vs LIVE. Idempotent: ADD COLUMN IF NOT EXISTS, DROP CONSTRAINT IF EXISTS then ADD, CREATE
-- OR REPLACE, DROP TRIGGER IF EXISTS then CREATE. Existing rows keep '{}': every seeded and loaded
-- commitment was entered in full. One Drizzle mirror column (`termsPending`).

-- ══ §1 · the column and its closed list ═══════════════════════════════════════════════════
ALTER TABLE register.commitment ADD COLUMN IF NOT EXISTS terms_pending text[] NOT NULL DEFAULT '{}'::text[];

ALTER TABLE register.commitment DROP CONSTRAINT IF EXISTS commitment_terms_pending_known;
ALTER TABLE register.commitment ADD CONSTRAINT commitment_terms_pending_known CHECK (terms_pending <@ ARRAY[
  'committed_rate', 'min_draw_per_period', 'overage_rate_basis', 'termination_fee',
  'rollover', 'true_up_right', 'early_cancel_terms', 'model_locked', 'exchangeable', 'final_exchange_used',
  'exchange_policy_cliff', 'economic_structure', 'dedicated_hardware',
  'region', 'data_class', 'scope_changeable', 'portable', 'promotional'
]::text[]);

COMMENT ON COLUMN register.commitment.terms_pending IS
  '0206 (plan F5; B1-S N-1): the terms of this commitment not entered yet — "Not entered yet", as opposed to the Order Form not saying (a clause marked unknown). A first save writes every key of domain/register/terms.ts PENDING_TERMS; each one-term save removes its key; pnpm te commitment load enters the whole record and writes none. Verified, a terms check, an accounting review and a listing all wait for it to be empty.';

-- ══ §2 · nothing verified with a term pending ═════════════════════════════════════════════
-- BEFORE INSERT OR UPDATE OF the two columns: the colleague's verify (app_tenant) and
-- compliance's terms check (app_compliance) both write `data_quality`. The migrator (the seed,
-- the test factories, DDL) is exempt, as in every 16 §4.4 trigger. 23514: a state that does not
-- allow it — the actions refuse it first, by the same code.
CREATE OR REPLACE FUNCTION register.assert_terms_complete() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;
  IF NEW.data_quality = 'verified' AND cardinality(NEW.terms_pending) > 0 THEN
    RAISE EXCEPTION 'terms_not_entered: every term is entered, or marked as not in the Order Form, before a commitment is verified (plan F5; 16 §4.4)'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $fn$;

COMMENT ON FUNCTION register.assert_terms_complete() IS
  '0206 (plan F5): a commitment with a term not entered yet (terms_pending) is not verified — by a colleague or by the terms check. The migrator is exempt.';

REVOKE EXECUTE ON FUNCTION register.assert_terms_complete() FROM PUBLIC;

DROP TRIGGER IF EXISTS commitment_terms_complete ON register.commitment;
CREATE TRIGGER commitment_terms_complete
  BEFORE INSERT OR UPDATE OF data_quality, terms_pending ON register.commitment
  FOR EACH ROW EXECUTE FUNCTION register.assert_terms_complete();

-- ══ §3 · no terms check while a term is pending ═══════════════════════════════════════════
-- 0205's body, and one clause after `already_verified`: the checker compares EVERY term with
-- the Order Form, so every term is there to compare.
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
  c_pending int;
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
    SELECT cm.tenant_id, cm.data_quality::text, cm.version, cm.source_document_id, cardinality(cm.terms_pending)
      INTO c_tenant, c_quality, c_version, c_document, c_pending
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
    -- 0206 (plan F5): every term is there for the checker to compare.
    IF c_pending > 0 THEN
      RAISE EXCEPTION 'terms_not_entered: every term is entered, or marked as not in the Order Form, before we check them (plan F5)' USING ERRCODE = '23514';
    END IF;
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
  '0204, 0205, 0206: a request is asked by the session''s own member, of a T1+ organisation, for its own unverified, fully entered (0206 terms_pending empty), evidenced commitment at its current version — not again unchanged after a return for its party or another reason (SEC2-022) — and snapshots the party (SEC2-023); decided once — verified or returned by a compliance seat as app_compliance (verified only after it verified the commitment in this transaction), withdrawn from the organisation''s own session, superseded only by the definer triggers.';

REVOKE EXECUTE ON FUNCTION register.assert_verification_request() FROM PUBLIC;

DROP TRIGGER IF EXISTS verification_request_integrity ON register.verification_request;
CREATE TRIGGER verification_request_integrity
  BEFORE INSERT OR UPDATE ON register.verification_request
  FOR EACH ROW EXECUTE FUNCTION register.assert_verification_request();
