-- 0609 · a standing carve-out stands as consent. Owner E-transfers (Round 4 · Part 2, lane
-- L-TRANSFERS; the 06xx range). Corpus: 19 §3 (Phase B — the standing carve-out, the evidence pack
-- as the consent record), 19 §5 (the consent authority register; verbal comfort is not consent),
-- 20 §3 (consent_requested → consented), SECURITY-R1 SEC-006 (two people behind a consent) and
-- SEC-031 (the carve-out's signature binds its terms, 0803); the plan's "Designs" for Part 2.
-- Needs 0007 (market.consent_instrument, market.refuse, market.instrument_rule.consent_status),
-- 0604 (consent_instrument.recorded_by and the second-person trigger this file redefines) and,
-- at RUN time only, 0800/0803 (market.carve_out_proposal and its terms_sha256).
--
-- WHAT THIS FILE DOES.
--   §1 market.consent_instrument gains `basis` ('per_transaction' | 'standing_carve_out') and
--      `carve_out_proposal_id`, set exactly when the basis is the carve-out (CHECK). A carve-out
--      consent is never `per_transaction`.
--   §2 market.carve_out_gap(slice, proposal) — why a carve-out does NOT cover a slice, as one code,
--      or NULL when it does — and market.carve_out_covers(slice, proposal), the definer the
--      trigger asks: true only when the proposal is SIGNED and APPLIED, marked
--      `evidence_pack_as_consent_record`, the provider matches, the instrument matches or the
--      proposal names none, the slice's instrument rule reads `consent_status = 'standing'`, the
--      signer is still an active, verified consent authority of the provider, and this quarter's
--      total under the carve-out plus this slice stays within `cap_per_quarter` in the cap's own
--      currency (a currency mismatch is not covered; a carve-out with no cap is not covered —
--      orchestrator decision, pending the founder's line: the safer side asks per transaction).
--   §3 the 0604 trigger, redefined: a carve-out basis requires coverage (`carve_out_not_covering`,
--      the carve-out serialised by an advisory lock so two slices cannot both fit under one cap),
--      the instrument names the signer's own place on the register, and `recorded_by` is the
--      person who SIGNED the carve-out — never the session's user. The recorder ≠ sender rule
--      holds for both bases; a per-transaction consent is stamped from the session exactly as
--      before. The execution's second-person rule (0604) is unchanged: whoever is the consenter,
--      that person does not also confirm the execution.
--
-- NO FOREIGN KEY on carve_out_proposal_id. On a fresh database this file runs before 0800 creates
-- market.carve_out_proposal (filename order), so a REFERENCES clause cannot be written here. The
-- reference is held instead by the trigger (§3: a carve-out basis names a proposal that exists and
-- covers the slice, at the moment of the insert), by the grants (market.consent_instrument is
-- append-only, 0012; no runtime role may DELETE a carve_out_proposal, 0800/0803) — orchestrator
-- decision, pending the founder's line. The function bodies are plpgsql, so they are not resolved
-- against 0800 until they first run.
--
-- DEFINER. §2's covers() reads the carve-out, the slice, its rule and the consents already recorded
-- under the carve-out; it is SECURITY DEFINER, owner app_migrator, search_path pinned, EXECUTE
-- app_staff only (every consent instrument is the broker's write, 0023). carve_out_gap() is an
-- INVOKER helper (app_staff reads all of it as the broker), so lib/actions/transfers/core/consent.ts
-- can name the reason in its audit row.
--
-- FRESH vs LIVE. On a fresh database this runs after 0608 and before 0701; on the project database
-- after 1203. Every statement is idempotent (ADD COLUMN IF NOT EXISTS, constraints added in a DO
-- block that ignores duplicate_object, CREATE OR REPLACE, DROP TRIGGER IF EXISTS then CREATE,
-- REVOKE then GRANT). Existing rows keep basis 'per_transaction' (the default) and a NULL
-- proposal, which both CHECKs admit. The Drizzle mirror (lib/db/schema/market.ts
-- marketConsentInstrument.basis / carveOutProposalId) was written by C0a in W0. One new SECURITY
-- DEFINER function: its rows in tests/db/definer-catalog.test.ts and
-- tests/db/tenant-read-perimeter.test.ts DEFINER_EXECUTE are the catalogue's append-only lines (J28).

-- ══ §1 · the basis of a consent ════════════════════════════════════════════════════════════
ALTER TABLE market.consent_instrument ADD COLUMN IF NOT EXISTS basis text NOT NULL DEFAULT 'per_transaction';
ALTER TABLE market.consent_instrument ADD COLUMN IF NOT EXISTS carve_out_proposal_id uuid;

DO $$ BEGIN
  ALTER TABLE market.consent_instrument ADD CONSTRAINT consent_instrument_basis_known
    CHECK (basis IN ('per_transaction', 'standing_carve_out'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE market.consent_instrument ADD CONSTRAINT consent_instrument_basis_agrees
    CHECK ((basis = 'standing_carve_out') = (carve_out_proposal_id IS NOT NULL)
           AND (basis <> 'standing_carve_out' OR NOT per_transaction));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS consent_instrument_carve_out_idx
  ON market.consent_instrument (carve_out_proposal_id, received_at) WHERE carve_out_proposal_id IS NOT NULL;

COMMENT ON COLUMN market.consent_instrument.basis IS
  '0609: per_transaction (the authority answered this slice''s letter) | standing_carve_out (a signed, applied standing carve-out covers the slice; market.carve_out_covers).';
COMMENT ON COLUMN market.consent_instrument.carve_out_proposal_id IS
  '0609: the market.carve_out_proposal that covers this slice; set exactly when basis = standing_carve_out. No FK (see 0609''s header); the insert trigger checks it.';

-- ══ §2 · does the carve-out cover this slice? ══════════════════════════════════════════════
CREATE OR REPLACE FUNCTION market.carve_out_gap(p_slice uuid, p_proposal uuid) RETURNS text
LANGUAGE plpgsql
STABLE
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  p record;
  s record;
  q_start timestamptz;
  q_end timestamptz;
  used numeric;
BEGIN
  SELECT cp.provider::text AS provider, cp.instrument::text AS instrument, cp.signed_at, cp.signed_by_user_id,
         cp.signed_document_id, cp.applied_at, cp.evidence_pack_as_consent_record AS consent_record,
         cp.cap_per_quarter AS cap, btrim(cp.cap_currency) AS cap_currency
    INTO p
    FROM market.carve_out_proposal cp
   WHERE cp.id = p_proposal;
  IF NOT FOUND THEN RETURN 'proposal_unknown'; END IF;

  SELECT r.provider::text AS provider, r.instrument::text AS instrument, r.consent_status::text AS consent_status,
         btrim(l.settlement_currency) AS currency, m.price_per_unit, sl.units
    INTO s
    FROM market.slice sl
    JOIN market.listing l ON l.id = sl.listing_id
    JOIN market.instrument_rule r ON r.id = l.instrument_rule_id
    LEFT JOIN market.match m ON m.slice_id = sl.id
   WHERE sl.id = p_slice;
  IF NOT FOUND THEN RETURN 'slice_unknown'; END IF;

  IF p.signed_at IS NULL OR p.signed_document_id IS NULL OR p.signed_by_user_id IS NULL THEN RETURN 'not_signed'; END IF;
  IF p.applied_at IS NULL THEN RETURN 'not_applied'; END IF;
  IF NOT p.consent_record THEN RETURN 'not_a_consent_record'; END IF;
  IF p.provider IS DISTINCT FROM s.provider THEN RETURN 'provider_mismatch'; END IF;
  IF p.instrument IS NOT NULL AND p.instrument IS DISTINCT FROM s.instrument THEN RETURN 'instrument_mismatch'; END IF;
  IF s.consent_status IS DISTINCT FROM 'standing' THEN RETURN 'rule_not_standing'; END IF;
  -- 19 §5: the person whose signature stands is still on the register, active and verified.
  IF NOT EXISTS (
    SELECT 1 FROM market.consent_authority a
     WHERE a.provider::text = p.provider AND a.provider_user_id = p.signed_by_user_id
       AND a.active AND a.verified_at IS NOT NULL
       AND (a.instrument IS NULL OR a.instrument::text = s.instrument)
  ) THEN RETURN 'signer_off_register'; END IF;
  IF p.cap IS NULL THEN RETURN 'no_cap'; END IF;
  IF p.cap_currency IS DISTINCT FROM s.currency THEN RETURN 'currency_mismatch'; END IF;
  IF s.price_per_unit IS NULL THEN RETURN 'no_price'; END IF;

  -- This calendar quarter (UTC, by the business clock), every consent already recorded under the
  -- carve-out, this slice excluded; a slice's amount is |price per unit × units|.
  q_start := date_trunc('quarter', ops.now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  q_end := (date_trunc('quarter', ops.now() AT TIME ZONE 'UTC') + interval '3 months') AT TIME ZONE 'UTC';
  SELECT coalesce(sum(abs(m2.price_per_unit * s2.units)), 0)
    INTO used
    FROM market.consent_instrument ci
    JOIN market.slice s2 ON s2.id = ci.slice_id
    JOIN market.listing l2 ON l2.id = s2.listing_id
    JOIN market.match m2 ON m2.slice_id = s2.id
   WHERE ci.carve_out_proposal_id = p_proposal
     AND ci.basis = 'standing_carve_out'
     AND ci.received_at >= q_start AND ci.received_at < q_end
     AND ci.slice_id <> p_slice
     AND btrim(l2.settlement_currency) = p.cap_currency;
  IF used + abs(s.price_per_unit * s.units) > p.cap THEN RETURN 'cap_exceeded'; END IF;
  RETURN NULL;
END
$fn$;

COMMENT ON FUNCTION market.carve_out_gap(uuid, uuid) IS
  '0609: why a standing carve-out does not cover a slice (one code), or NULL when it does. INVOKER; app_staff reads it as the broker. market.carve_out_covers is the definer the trigger asks.';

REVOKE EXECUTE ON FUNCTION market.carve_out_gap(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION market.carve_out_gap(uuid, uuid) TO app_staff;

CREATE OR REPLACE FUNCTION market.carve_out_covers(p_slice uuid, p_proposal uuid) RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  RETURN market.carve_out_gap(p_slice, p_proposal) IS NULL;
END
$fn$;

COMMENT ON FUNCTION market.carve_out_covers(uuid, uuid) IS
  '0609 (19 §3): true only when a signed, applied, consent-record standing carve-out of the slice''s provider and instrument, on a standing instrument rule, signed by an authority still on the register, has room under its quarterly cap in its own currency. SECURITY DEFINER; EXECUTE app_staff only.';

REVOKE EXECUTE ON FUNCTION market.carve_out_covers(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION market.carve_out_covers(uuid, uuid) TO app_staff;

-- ══ §3 · the 0604 trigger, redefined ═══════════════════════════════════════════════════════
-- 0604's function, with the carve-out branch (marked 0609). The per-transaction branch is 0604's
-- byte for byte.
CREATE OR REPLACE FUNCTION market.consent_instrument_second_person() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  sender uuid;
  signer uuid;
  named uuid;
  gap text;
BEGIN
  IF NEW.basis = 'standing_carve_out' THEN
    -- 0609: a carve-out consent stands only where the carve-out covers the slice. One slice at a
    -- time per carve-out, so two consents cannot both fit under the same quarterly cap.
    IF NEW.carve_out_proposal_id IS NULL THEN
      PERFORM market.refuse('carve_out_not_covering', 'a carve-out consent names its carve-out (19 §3)');
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('market.carve_out:' || NEW.carve_out_proposal_id::text, 0));
    IF NOT market.carve_out_covers(NEW.slice_id, NEW.carve_out_proposal_id) THEN
      gap := market.carve_out_gap(NEW.slice_id, NEW.carve_out_proposal_id);
      PERFORM market.refuse('carve_out_not_covering', 'the standing carve-out does not cover this transfer: ' || coalesce(gap, 'unknown') || ' (19 §3)');
    END IF;
    SELECT cp.signed_by_user_id INTO signer FROM market.carve_out_proposal cp WHERE cp.id = NEW.carve_out_proposal_id;
    -- 19 §5: the instrument names the signer's own place on the register.
    SELECT a.provider_user_id INTO named FROM market.consent_authority a WHERE a.id = NEW.signed_by_authority_id;
    IF named IS DISTINCT FROM signer THEN
      PERFORM market.refuse('authority_not_on_register', 'a carve-out consent names the authority who signed the carve-out (19 §5)');
    END IF;
    -- The consent is the signer's, recorded by the carve-out — never the session's user.
    NEW.recorded_by := signer;
    NEW.per_transaction := false;
  ELSIF NOT pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    NEW.recorded_by := core.current_user();
    IF NEW.recorded_by IS NULL THEN
      PERFORM market.refuse('second_person_required', 'a consent is recorded by a named person (19 §5)');
    END IF;
  END IF;
  -- Fix round (verifier 2 #9): the request is THIS slice's — an instrument naming another
  -- slice's request (sent by somebody else) passed the sender check before.
  SELECT cr.sent_by INTO sender FROM market.consent_request cr
   WHERE cr.id = NEW.consent_request_id AND cr.slice_id = NEW.slice_id;
  IF NOT FOUND AND NOT pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    PERFORM market.refuse('document_mismatch', 'a consent names the consent request of its own slice (19 §5)');
  END IF;
  IF NEW.recorded_by IS NOT NULL AND sender IS NOT NULL AND NEW.recorded_by = sender THEN
    PERFORM market.refuse('second_person_required', 'the person who sent the consent request does not also record the consent (19 §5)');
  END IF;
  -- Fix round (verifier 2 #7): a desk seat never records the consent of a request whose sender
  -- is unknown — "not the sender" cannot be checked against nobody.
  IF sender IS NULL AND NOT pg_has_role(current_user, 'app_migrator', 'MEMBER')
     AND core.current_role() IN ('desk', 'desk_lead') THEN
    PERFORM market.refuse('second_person_required', 'a consent request with no recorded sender is not answered by the desk (19 §5)');
  END IF;
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS consent_instrument_second_person ON market.consent_instrument;
CREATE TRIGGER consent_instrument_second_person
  BEFORE INSERT ON market.consent_instrument
  FOR EACH ROW EXECUTE FUNCTION market.consent_instrument_second_person();
