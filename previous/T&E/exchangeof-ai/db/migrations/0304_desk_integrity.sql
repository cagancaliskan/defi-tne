-- 0304 · desk integrity: two people behind a consent authority and a recovery, a signed
-- baseline that cannot move, one invoice per recovered amount, and an author on every
-- reference rate. Owner SEC-L4 (the desk's 03xx range; 0300/0301/0303 are P5-B's).
-- Corpus: SECURITY-R1 SEC-006 (one desk person completes a transfer alone), SEC-009 (desk fee
-- invoicing duplicates; a signed baseline is rewritable), SEC-033 (reference rates have no
-- author); 19 §5 (a channel we did not establish independently is not a channel); 05 §3 rules
-- 1–3 and Invariant 19 (the frozen baseline, evidenced recoveries, the fee); ADR-10.
--
-- WHAT THIS FILE DOES.
--   §1 market.consent_authority gains `created_by` and `verified_by`. At runtime an authority is
--      REGISTERED UNVERIFIED by the person in the session, and VERIFIED later, once, by a
--      different person, against the channel evidence document. Before this file
--      lib/actions/desk/authorities.ts stamped `verified_at = ops.now()` when the same person
--      ticked "channel established independently" — one desk seat put a name on the register
--      that the consent trigger (0007 `assert_authority_on_register`) then accepted as the
--      provider's own. Once verified, the authority's identity is frozen: it can be
--      deactivated, never re-pointed or re-activated.
--   §2 desk.deal: the forecast (and the commitment) a deal is measured on belong to the deal's
--      organisation, for every role. At runtime a deal is born unsigned and unrealised; once
--      `baseline_signed_at` is set the baseline, the fee terms and the organisation never move
--      again; `realised_stranded` is written once. Before this file a second "generate
--      baseline" with a larger forecast overwrote `baseline_stranded` under the customer's
--      signature (fee 120 000 → 420 000 in the lens's probe).
--   §3 desk.fee_invoice: UNIQUE (deal_id, recovered). An invoice bills what is new since the
--      last one (lib/actions/desk/deals.ts); the same recovered amount is never invoiced twice,
--      whatever idempotency key a second click carries. And (fix round) the fee stays in the
--      baseline's currency while the bill carries `invoiced_amount`/`invoiced_currency`,
--      converted at a named dated rate when the invoiced party's currency differs.
--   §4 desk.recovery_event: the recorder is the session's person. desk.recovery_confirmation
--      (new, insert-only): a recovery counts toward the fee only once a SECOND person confirms
--      it — one row per event, never the recorder.
--   §5 register.price_point / instrument_list_rate / fx_rate gain `entered_by`, stamped from the
--      session at runtime and never rewritten.
--
-- WHO IS BOUND. Every runtime rule exempts app_migrator, which runs DDL and the seed and is
-- never a runtime connection (db/roles.sql; 0903 and 0905 make the same exception): the seed
-- writes historical exhibits — authorities verified before this file, a deal signed a month
-- ago. Two rules hold for every role because nothing legitimate breaks them: a deal's forecast
-- and commitment are its own organisation's, and a recovery is never confirmed by its recorder.
--
-- The function bodies read only schema-qualified objects and run with a pinned search_path.
-- Every statement is idempotent (ADD COLUMN IF NOT EXISTS, CREATE OR REPLACE, DROP TRIGGER IF
-- EXISTS, constraints added only when missing, GRANT/REVOKE). No 0014 object is touched, so no
-- `reapply-after` line.

-- ══ §1 · the consent authority register: two people ══════════════════════════════════════
ALTER TABLE market.consent_authority ADD COLUMN IF NOT EXISTS created_by  uuid REFERENCES auth."user"(id);
ALTER TABLE market.consent_authority ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES auth."user"(id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'consent_authority_second_person' AND conrelid = 'market.consent_authority'::regclass) THEN
    ALTER TABLE market.consent_authority
      ADD CONSTRAINT consent_authority_second_person CHECK (verified_by IS NULL OR created_by IS NULL OR verified_by <> created_by);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION market.consent_authority_two_people() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  me uuid;
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;
  me := core.current_user();

  IF TG_OP = 'INSERT' THEN
    IF me IS NULL THEN
      RAISE EXCEPTION 'authority_creator_unknown: a consent authority is registered by a named person (19 §5)'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.verified_at IS NOT NULL OR NEW.verified_by IS NOT NULL THEN
      RAISE EXCEPTION 'authority_born_verified: a consent authority is registered unverified; a second person confirms it against the channel evidence (19 §5)'
        USING ERRCODE = '42501';
    END IF;
    NEW.created_by := me;
    RETURN NEW;
  END IF;

  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'authority_creator_fixed: who registered a consent authority is never rewritten (19 §5)'
      USING ERRCODE = '42501';
  END IF;

  -- Fix round (verifier 3 #8, SEC-037): an erasure takes the person's name and address off an
  -- authority it also takes off the register — exactly those two columns, to the fixed erased
  -- shape lib/actions/admin/erasure.ts writes, verified or not, and nothing else. It re-points
  -- nothing and verifies nothing.
  IF NOT NEW.active
     AND NEW.person_name = 'Former member'
     AND NEW.email LIKE 'erased+%@invalid'
     AND (NEW.provider, NEW.instrument, NEW.provider_tenant_id, NEW.role,
          NEW.channel_established_independently, NEW.channel_evidence_document_id, NEW.verified_at,
          NEW.verified_by, NEW.provider_user_id, NEW.created_at)
         IS NOT DISTINCT FROM
         (OLD.provider, OLD.instrument, OLD.provider_tenant_id, OLD.role,
          OLD.channel_established_independently, OLD.channel_evidence_document_id, OLD.verified_at,
          OLD.verified_by, OLD.provider_user_id, OLD.created_at) THEN
    RETURN NEW;
  END IF;

  -- Verified: the name, the channel and the proof are what the second person checked. The
  -- authority can be taken off the register; it is never re-pointed or put back on unchecked.
  IF OLD.verified_at IS NOT NULL THEN
    IF (NEW.provider, NEW.instrument, NEW.provider_tenant_id, NEW.person_name, NEW.role, NEW.email,
        NEW.channel_established_independently, NEW.channel_evidence_document_id, NEW.verified_at,
        NEW.verified_by, NEW.provider_user_id, NEW.created_at)
       IS DISTINCT FROM
       (OLD.provider, OLD.instrument, OLD.provider_tenant_id, OLD.person_name, OLD.role, OLD.email,
        OLD.channel_established_independently, OLD.channel_evidence_document_id, OLD.verified_at,
        OLD.verified_by, OLD.provider_user_id, OLD.created_at) THEN
      RAISE EXCEPTION 'authority_verified_frozen: a verified consent authority is not edited; register the new person and have them verified (19 §5)'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.active AND NOT OLD.active THEN
      RAISE EXCEPTION 'authority_reactivation: a consent authority taken off the register is registered and verified again, not switched back on (19 §5)'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- Still unverified and staying so: the CREATOR may correct the entry (fix round, verifier 2
  -- #8b: "the creator may correct" was not enforced — any staff member could edit it). Anyone
  -- else may only take it off the register.
  IF NEW.verified_at IS NULL AND NEW.verified_by IS NULL THEN
    IF OLD.created_by IS NOT NULL AND me IS NOT DISTINCT FROM OLD.created_by THEN
      RETURN NEW;
    END IF;
    IF NOT NEW.active
       AND (NEW.provider, NEW.instrument, NEW.provider_tenant_id, NEW.person_name, NEW.role, NEW.email,
            NEW.channel_established_independently, NEW.channel_evidence_document_id, NEW.provider_user_id, NEW.created_at)
           IS NOT DISTINCT FROM
           (OLD.provider, OLD.instrument, OLD.provider_tenant_id, OLD.person_name, OLD.role, OLD.email,
            OLD.channel_established_independently, OLD.channel_evidence_document_id, OLD.provider_user_id, OLD.created_at) THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'authority_creator_corrects: only the person who registered an unverified consent authority corrects it (19 §5)'
      USING ERRCODE = '42501';
  END IF;

  -- The verification itself: the session's person, not the creator, with the evidence — and
  -- the entry exactly as the creator left it (fix round, verifier 2 #8a: the verifying UPDATE
  -- could re-point the name, the address or the provider user in the same statement, so one
  -- person swapped an accomplice into another's unverified entry and verified it alone). The
  -- channel flag and its evidence document are what the verifier supplies; nothing else moves.
  IF (NEW.provider, NEW.instrument, NEW.provider_tenant_id, NEW.person_name, NEW.role, NEW.email,
      NEW.provider_user_id, NEW.created_at)
     IS DISTINCT FROM
     (OLD.provider, OLD.instrument, OLD.provider_tenant_id, OLD.person_name, OLD.role, OLD.email,
      OLD.provider_user_id, OLD.created_at) THEN
    RAISE EXCEPTION 'authority_second_person: a consent authority is verified as its creator registered it; a changed entry is registered again (19 §5)'
      USING ERRCODE = '42501';
  END IF;
  IF me IS NULL OR NEW.verified_by IS DISTINCT FROM me THEN
    RAISE EXCEPTION 'authority_verifier_is_the_session: a consent authority is verified in the name of the person doing it (19 §5)'
      USING ERRCODE = '42501';
  END IF;
  IF OLD.created_by IS NULL OR OLD.created_by = me THEN
    RAISE EXCEPTION 'authority_second_person: the person who registered a consent authority does not verify it (19 §5)'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.channel_evidence_document_id IS NULL THEN
    RAISE EXCEPTION 'authority_evidence_required: a consent authority is verified against the document that shows the channel was established independently (19 §5)'
      USING ERRCODE = '42501';
  END IF;
  IF NOT NEW.channel_established_independently THEN
    RAISE EXCEPTION 'authority_channel_not_independent: a channel we did not establish independently is not a channel (19 §5)'
      USING ERRCODE = '42501';
  END IF;
  NEW.verified_at := ops.now();
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS consent_authority_two_people ON market.consent_authority;
CREATE TRIGGER consent_authority_two_people
  BEFORE INSERT OR UPDATE ON market.consent_authority
  FOR EACH ROW EXECUTE FUNCTION market.consent_authority_two_people();

-- ══ §2 · the deal: its own forecast, a signed baseline that stays signed ═════════════════
-- Fix round (verifier 2 #11): the customer's signing officer the baseline envelope names as its
-- countersigner, written when the document is generated. `baseline_signed_by` is that person —
-- it used to be whichever desk user clicked "freeze" — and the trigger below holds it.
ALTER TABLE desk.deal ADD COLUMN IF NOT EXISTS baseline_countersigner uuid REFERENCES auth."user"(id);

CREATE OR REPLACE FUNCTION desk.deal_baseline_integrity() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  owner_tenant uuid;
BEGIN
  -- Every role: what a deal is measured on is the deal's own organisation's. A foreign
  -- forecast would freeze another customer's stranding under this customer's signature.
  IF NEW.baseline_forecast_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.baseline_forecast_id IS DISTINCT FROM OLD.baseline_forecast_id OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id) THEN
    SELECT f.tenant_id INTO owner_tenant FROM register.stranding_forecast f WHERE f.id = NEW.baseline_forecast_id;
    IF owner_tenant IS DISTINCT FROM NEW.tenant_id THEN
      RAISE EXCEPTION 'baseline_forecast_foreign: a deal''s baseline is frozen from its own organisation''s forecast (05 §3 rule 1)'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.commitment_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.commitment_id IS DISTINCT FROM OLD.commitment_id OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id) THEN
    SELECT c.tenant_id INTO owner_tenant FROM register.commitment c WHERE c.id = NEW.commitment_id;
    IF owner_tenant IS DISTINCT FROM NEW.tenant_id THEN
      RAISE EXCEPTION 'deal_commitment_foreign: a deal is on its own organisation''s commitment (05 §3)'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.baseline_signed_at IS NOT NULL OR NEW.baseline_signed_by IS NOT NULL OR NEW.realised_stranded IS NOT NULL THEN
      RAISE EXCEPTION 'deal_born_signed: a deal is opened unsigned; the customer countersigns its baseline afterwards (05 §3 rule 1)'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- The signature is the countersigner's (fix round, verifier 2 #11): the moment the baseline
  -- is signed, `baseline_signed_by` is the signing officer the envelope named, never the desk.
  IF OLD.baseline_signed_at IS NULL AND NEW.baseline_signed_at IS NOT NULL
     AND NEW.baseline_countersigner IS NOT NULL
     AND NEW.baseline_signed_by IS DISTINCT FROM NEW.baseline_countersigner THEN
    RAISE EXCEPTION 'baseline_signer_mismatch: a baseline is signed by the customer''s countersigner named on its envelope (05 §3 rule 1)'
      USING ERRCODE = '42501';
  END IF;

  -- Signed: the baseline, the fee terms and the organisation are what the customer signed.
  IF OLD.baseline_signed_at IS NOT NULL
     AND (NEW.tenant_id, NEW.commitment_id, NEW.baseline_forecast_id, NEW.baseline_document_id, NEW.baseline_stranded,
          NEW.baseline_currency, NEW.baseline_signed_at, NEW.baseline_signed_by, NEW.baseline_envelope_id,
          NEW.baseline_countersigner, NEW.fee_rate, NEW.fee_floor, NEW.fee_cap)
         IS DISTINCT FROM
         (OLD.tenant_id, OLD.commitment_id, OLD.baseline_forecast_id, OLD.baseline_document_id, OLD.baseline_stranded,
          OLD.baseline_currency, OLD.baseline_signed_at, OLD.baseline_signed_by, OLD.baseline_envelope_id,
          OLD.baseline_countersigner, OLD.fee_rate, OLD.fee_floor, OLD.fee_cap) THEN
    RAISE EXCEPTION 'baseline_frozen: the baseline is countersigned; it and the fee terms no longer change (05 §3 rule 1)'
      USING ERRCODE = '42501';
  END IF;

  -- Realised once, by the job, at expiry, with the baseline's model (05 §3 rule 2).
  IF OLD.realised_stranded IS NOT NULL
     AND (NEW.realised_stranded, NEW.realised_model_version, NEW.measured_at)
         IS DISTINCT FROM (OLD.realised_stranded, OLD.realised_model_version, OLD.measured_at) THEN
    RAISE EXCEPTION 'realised_frozen: realised stranding is measured once, at expiry (05 §3 rule 2)'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS deal_baseline_integrity ON desk.deal;
CREATE TRIGGER deal_baseline_integrity
  BEFORE INSERT OR UPDATE ON desk.deal
  FOR EACH ROW EXECUTE FUNCTION desk.deal_baseline_integrity();

-- ══ §3 · one invoice per recovered amount ════════════════════════════════════════════════
-- A database that already holds a duplicate stops here, by name, rather than keeping one of
-- two issued invoices silently: an issued invoice is append-only (0012) and a person decides
-- which one stands. `pnpm db:reset` rebuilds a preview database without them.
DO $$
DECLARE
  dup text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fee_invoice_once_per_recovered' AND conrelid = 'desk.fee_invoice'::regclass) THEN
    SELECT string_agg(DISTINCT f.deal_id::text, ', ') INTO dup
      FROM (SELECT deal_id FROM desk.fee_invoice GROUP BY deal_id, recovered HAVING count(*) > 1) f;
    IF dup IS NOT NULL THEN
      RAISE EXCEPTION 'fee_invoice_duplicates: deals % carry two invoices for the same recovered amount; decide which stands before this migration (SECURITY-R1 SEC-009)', dup;
    END IF;
    ALTER TABLE desk.fee_invoice ADD CONSTRAINT fee_invoice_once_per_recovered UNIQUE (deal_id, recovered);
  END IF;
END $$;

-- §3b (fix round, verifier 2 #4) · the fee in the baseline's currency, the bill in the party's.
-- `fee`, `recovered` and `currency` are the baseline's (the recompute and the UNIQUE above stay
-- in it); `invoiced_amount` / `invoiced_currency` are what the processor billed, converted at
-- the dated rate `fx_rate_id` names whenever the two currencies differ. Rows written before this
-- file carry no invoiced pair and pass.
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS invoiced_amount   numeric(20,6);
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS invoiced_currency char(3);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fee_invoice_invoiced_pair' AND conrelid = 'desk.fee_invoice'::regclass) THEN
    ALTER TABLE desk.fee_invoice
      ADD CONSTRAINT fee_invoice_invoiced_pair CHECK ((invoiced_amount IS NULL) = (invoiced_currency IS NULL));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fee_invoice_conversion_named' AND conrelid = 'desk.fee_invoice'::regclass) THEN
    ALTER TABLE desk.fee_invoice
      ADD CONSTRAINT fee_invoice_conversion_named CHECK (invoiced_currency IS NULL OR invoiced_currency = currency OR fx_rate_id IS NOT NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fee_invoice_same_currency_same_amount' AND conrelid = 'desk.fee_invoice'::regclass) THEN
    ALTER TABLE desk.fee_invoice
      ADD CONSTRAINT fee_invoice_same_currency_same_amount CHECK (invoiced_currency IS NULL OR invoiced_currency <> currency OR invoiced_amount = fee);
  END IF;
END $$;

-- ══ §4 · a recovery counts once a second person confirms it ══════════════════════════════
CREATE OR REPLACE FUNCTION desk.recovery_recorded_by_session() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  me uuid;
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;
  me := core.current_user();
  IF me IS NULL THEN
    RAISE EXCEPTION 'recovery_recorder_unknown: a recovery event is recorded by a named person (05 §3 rule 3)'
      USING ERRCODE = '42501';
  END IF;
  NEW.recorded_by := me;
  NEW.recorded_at := ops.now();
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS recovery_recorded_by_session ON desk.recovery_event;
CREATE TRIGGER recovery_recorded_by_session
  BEFORE INSERT ON desk.recovery_event
  FOR EACH ROW EXECUTE FUNCTION desk.recovery_recorded_by_session();

CREATE TABLE IF NOT EXISTS desk.recovery_confirmation (
  recovery_event_id uuid PRIMARY KEY REFERENCES desk.recovery_event(id) ON DELETE CASCADE,
  confirmed_by      uuid NOT NULL REFERENCES auth."user"(id),
  confirmed_at      timestamptz NOT NULL DEFAULT ops.now()
);

CREATE OR REPLACE FUNCTION desk.recovery_confirmed_by_second_person() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  recorder uuid;
BEGIN
  IF NOT pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    NEW.confirmed_by := core.current_user();
    NEW.confirmed_at := ops.now();
    IF NEW.confirmed_by IS NULL THEN
      RAISE EXCEPTION 'recovery_confirmer_unknown: a recovery is confirmed by a named person (05 §3 rule 3)'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  SELECT e.recorded_by INTO recorder FROM desk.recovery_event e WHERE e.id = NEW.recovery_event_id;
  IF recorder IS NULL OR recorder = NEW.confirmed_by THEN
    RAISE EXCEPTION 'recovery_second_person: the person who recorded a recovery does not confirm it (05 §3 rule 3)'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS recovery_confirmed_by_second_person ON desk.recovery_confirmation;
CREATE TRIGGER recovery_confirmed_by_second_person
  BEFORE INSERT ON desk.recovery_confirmation
  FOR EACH ROW EXECUTE FUNCTION desk.recovery_confirmed_by_second_person();

-- Insert-only for the desk; read by staff and the regulator (0017's default privileges give
-- the reads on a fresh database; stated here so this file says the table's width on its own).
REVOKE ALL ON desk.recovery_confirmation FROM PUBLIC, app_tenant, app_index;
GRANT SELECT, INSERT ON desk.recovery_confirmation TO app_staff;
REVOKE UPDATE, DELETE, TRUNCATE ON desk.recovery_confirmation FROM app_staff;
GRANT SELECT ON desk.recovery_confirmation TO app_regulator;

-- ══ §5 · every reference rate has an author ══════════════════════════════════════════════
ALTER TABLE register.price_point          ADD COLUMN IF NOT EXISTS entered_by uuid REFERENCES auth."user"(id);
ALTER TABLE register.instrument_list_rate ADD COLUMN IF NOT EXISTS entered_by uuid REFERENCES auth."user"(id);
ALTER TABLE register.fx_rate              ADD COLUMN IF NOT EXISTS entered_by uuid REFERENCES auth."user"(id);

CREATE OR REPLACE FUNCTION register.reference_entered_by() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  me uuid;
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.entered_by IS DISTINCT FROM OLD.entered_by THEN
      RAISE EXCEPTION 'reference_author_fixed: who entered a reference rate is never rewritten (SECURITY-R1 SEC-033)'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;
  me := core.current_user();
  IF me IS NULL THEN
    RAISE EXCEPTION 'reference_author_unknown: a reference rate is entered by a named person (SECURITY-R1 SEC-033)'
      USING ERRCODE = '42501';
  END IF;
  NEW.entered_by := me;
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS price_point_entered_by ON register.price_point;
CREATE TRIGGER price_point_entered_by
  BEFORE INSERT OR UPDATE ON register.price_point
  FOR EACH ROW EXECUTE FUNCTION register.reference_entered_by();
DROP TRIGGER IF EXISTS instrument_list_rate_entered_by ON register.instrument_list_rate;
CREATE TRIGGER instrument_list_rate_entered_by
  BEFORE INSERT OR UPDATE ON register.instrument_list_rate
  FOR EACH ROW EXECUTE FUNCTION register.reference_entered_by();
DROP TRIGGER IF EXISTS fx_rate_entered_by ON register.fx_rate;
CREATE TRIGGER fx_rate_entered_by
  BEFORE INSERT OR UPDATE ON register.fx_rate
  FOR EACH ROW EXECUTE FUNCTION register.reference_entered_by();
