-- 0803 · the standing carve-out signature binds its terms — Layer 1/market. Owner SEC-L5
-- (provider range 08xx, assigned by SECURITY-R1 §4). 24 Sep 2026. SECURITY-R1 SEC-031.
--
-- No 0014 object is touched, so no `reapply-after` line. Idempotent (ADD COLUMN IF NOT
-- EXISTS, CREATE OR REPLACE, DROP TRIGGER IF EXISTS, REVOKE/GRANT).
--
-- THE DEFECT. A standing carve-out, once the desk applies it, lets every future slice of the
-- class skip per-transaction consent (19 §3). But:
--   · any `account_owner` of the provider signed, and the proposer could sign their own
--     proposal — the action only checked that SOME verified authority existed in the tenant;
--   · the signature document was `{kind, proposal_id, at}`: it named no terms, so what was
--     signed could not be shown to be what was applied;
--   · app_staff held UPDATE on every column (0800, 0801 staff_w), so class, cap and
--     instrument could be rewritten after the provider signed.
--
-- THE FIX.
--   1. `terms_sha256`: the sha256 of the proposal's canonical terms, computed HERE by
--      `market.carve_out_terms_sha256()` from the row itself and stamped by the trigger at the
--      moment of signing — no caller supplies it (and no caller holds a column privilege on
--      it: a BEFORE trigger writes NEW, which no column grant governs). The signing action
--      (lib/actions/provider/carve-outs.ts) reads the same two functions and puts the terms
--      and the hash into the signed document, so the document, the row and the hash agree.
--   2. The trigger, on every UPDATE:
--        · the terms never change (they are what is signed);
--        · a signing names a signer who is NOT the proposer and, in a session that carries a
--          user (every application path), IS that session's user — nobody signs for someone
--          else — with a signature document of the proposal's own tenant, kind
--          `carve_out_signature`;
--        · once signed, only `applied_at` / `applied_by_user_id` may move (the desk's apply),
--          and only once.
--      Whether the signer is an active, verified consent authority of the provider is decided
--      by the action against `market.consent_authority.provider_user_id`, a column app_tenant
--      may not read (0020) — a SECURITY DEFINER check here would need an entry in
--      tests/db/tenant-read-perimeter.test.ts DEFINER_EXECUTE, so it stays in TypeScript,
--      read as app_staff, beside the database's checks rather than instead of them.
--   3. app_staff keeps SELECT and an UPDATE on `applied_at`, `applied_by_user_id` only.
--      (INSERT/DELETE: no staff path writes a proposal; 0801 admits none anyway.)
--
-- Rows signed before this migration keep a NULL `terms_sha256`; the trigger freezes them like
-- any signed row.

ALTER TABLE market.carve_out_proposal ADD COLUMN IF NOT EXISTS terms_sha256 char(64);
DO $$ BEGIN
  ALTER TABLE market.carve_out_proposal ADD CONSTRAINT carve_out_proposal_terms_sha256_hex
    CHECK (terms_sha256 IS NULL OR terms_sha256 ~ '^[0-9a-f]{64}$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMENT ON COLUMN market.carve_out_proposal.terms_sha256 IS
  'SECURITY-R1 SEC-031: sha256 (hex) of market.carve_out_terms(row) at signing — stamped by the carve_out_proposal_signature trigger, never by a caller.';

-- The canonical terms: exactly the columns that define what a standing carve-out permits, as
-- text (numeric and enum spelling as Postgres prints them), in one jsonb object whose text
-- form is deterministic. NOT the note (a comment), NOT the signature or apply stamps.
CREATE OR REPLACE FUNCTION market.carve_out_terms(p market.carve_out_proposal) RETURNS jsonb AS $$
  SELECT jsonb_build_object(
    'proposal_id', p.id::text,
    'provider', p.provider::text,
    'instrument', p.instrument::text,
    'class', p.class,
    'cap_per_quarter', p.cap_per_quarter::text,
    'cap_currency', p.cap_currency::text,
    'evidence_pack_as_consent_record', p.evidence_pack_as_consent_record,
    'proposed_by_tenant_id', p.proposed_by_tenant_id::text,
    'proposed_by_user_id', p.proposed_by_user_id::text,
    'proposed_at', to_char(p.proposed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  )
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION market.carve_out_terms_sha256(p market.carve_out_proposal) RETURNS text AS $$
  SELECT encode(sha256(convert_to(market.carve_out_terms(p)::text, 'UTF8')), 'hex')
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION market.assert_carve_out_signature() RETURNS trigger AS $$
BEGIN
  IF NEW.provider IS DISTINCT FROM OLD.provider
     OR NEW.instrument IS DISTINCT FROM OLD.instrument
     OR NEW.class IS DISTINCT FROM OLD.class
     OR NEW.cap_per_quarter IS DISTINCT FROM OLD.cap_per_quarter
     OR NEW.cap_currency IS DISTINCT FROM OLD.cap_currency
     OR NEW.evidence_pack_as_consent_record IS DISTINCT FROM OLD.evidence_pack_as_consent_record
     OR NEW.proposed_by_tenant_id IS DISTINCT FROM OLD.proposed_by_tenant_id
     OR NEW.proposed_by_user_id IS DISTINCT FROM OLD.proposed_by_user_id
     OR NEW.proposed_at IS DISTINCT FROM OLD.proposed_at
     OR NEW.proposal_document_id IS DISTINCT FROM OLD.proposal_document_id THEN
    RAISE EXCEPTION 'carve_out_terms_frozen: the terms of a carve-out proposal never change (19 §3; SEC-031)' USING ERRCODE = '23514';
  END IF;

  IF OLD.signed_at IS NOT NULL THEN
    IF NEW.signed_at IS DISTINCT FROM OLD.signed_at
       OR NEW.signed_by_user_id IS DISTINCT FROM OLD.signed_by_user_id
       OR NEW.signed_document_id IS DISTINCT FROM OLD.signed_document_id
       OR NEW.terms_sha256 IS DISTINCT FROM OLD.terms_sha256
       OR NEW.note IS DISTINCT FROM OLD.note
       OR (OLD.applied_at IS NOT NULL
           AND (NEW.applied_at IS DISTINCT FROM OLD.applied_at OR NEW.applied_by_user_id IS DISTINCT FROM OLD.applied_by_user_id)) THEN
      RAISE EXCEPTION 'carve_out_signed_frozen: a signed carve-out changes only by being applied, once (19 §3; SEC-031)' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.signed_at IS NOT NULL THEN
    IF NEW.signed_by_user_id IS NULL THEN
      RAISE EXCEPTION 'carve_out_signer_missing: a signature names its signer (19 §5; SEC-031)' USING ERRCODE = '23514';
    END IF;
    IF core.current_user() IS NOT NULL AND NEW.signed_by_user_id IS DISTINCT FROM core.current_user() THEN
      RAISE EXCEPTION 'carve_out_signer_not_session: a signature names the person whose session signs it (19 §5; SEC-031)' USING ERRCODE = '23514';
    END IF;
    IF NEW.signed_by_user_id IS NOT DISTINCT FROM NEW.proposed_by_user_id THEN
      RAISE EXCEPTION 'carve_out_signer_is_proposer: a second consent authority signs, never the proposer (19 §5; SEC-031)' USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM core.document d
       WHERE d.id = NEW.signed_document_id
         AND d.kind = 'carve_out_signature'
         AND d.tenant_id IS NOT DISTINCT FROM NEW.proposed_by_tenant_id
    ) THEN
      RAISE EXCEPTION 'carve_out_signature_document: the signature is a carve_out_signature document of the proposing provider (SEC-031)' USING ERRCODE = '23514';
    END IF;
    NEW.terms_sha256 := market.carve_out_terms_sha256(NEW);
  ELSIF NEW.terms_sha256 IS DISTINCT FROM OLD.terms_sha256 THEN
    RAISE EXCEPTION 'carve_out_terms_sha256_stamped: the terms hash is stamped at signing, by the database (SEC-031)' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS carve_out_proposal_signature ON market.carve_out_proposal;
CREATE TRIGGER carve_out_proposal_signature
  BEFORE UPDATE ON market.carve_out_proposal
  FOR EACH ROW EXECUTE FUNCTION market.assert_carve_out_signature();

-- Staff: read, and the desk's apply step (lib/actions/desk/providers.ts applyCarveOutAction).
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON market.carve_out_proposal FROM app_staff;
GRANT UPDATE (applied_at, applied_by_user_id) ON market.carve_out_proposal TO app_staff;
