-- 0604 · transfers integrity: a suspended party does not trade, two people behind a consent and
-- an execution, the destination actually paid is the one checked, a halt means what its scope
-- says, one currency under every fee, one match per quote, a completed evidence pack that
-- cannot move, and the print door narrowed. Owner SEC-L3 (E-transfers' 06xx range).
-- Corpus: SECURITY-R1 SEC-001 (suspension stops nothing), SEC-006 (one desk person completes a
-- transfer alone), SEC-007 (a new payout destination is paid at once), SEC-008 (a sanctions
-- halt is venue-wide), SEC-010 (the fee base ignores the rate's currency), SEC-020 (the consent
-- letter names the buyer to the seller), SEC-027 (one quote accepted twice), SEC-028 (a buyer
-- holds a seller's units for free), SEC-056 (market.print's search_path and its staff grant),
-- SEC-063 (a completed evidence pack stays editable), SEC-067 (min_lot); 19 §5; 20 §3, §5,
-- §6, §7, §9; 08 §3.4, §6, §11; ADR-01, ADR-03, ADR-04.
--
-- WHAT THIS FILE DOES.
--   §1 market.party_trading_blocked(t) — an admin-suspended organisation, an unlifted
--      `suspended`/`delisted` sanction step, a sanctions HIT nobody has disposed of, or an
--      unrestored `seller` halt naming it (the per-organisation block a disposition opens).
--      market.seller_is_suspended(t) also answers true for an admin-suspended organisation
--      (it read the sanction ladder only, so /admin's "Suspend" stopped nothing).
--   §2 market.assert_slice_capacity() (the `slice_capacity` trigger, 0007's) refuses a NEW
--      slice when either party is blocked (`party_suspended`) and a slice smaller than the
--      listing's `min_lot` unless it takes the whole remainder (`below_min_lot`). And the
--      `slice_units_available` trigger fires on `state` too, so an exit gives its units back
--      (it never did: see the note in §2).
--   §3 market.match: one match per quote (UNIQUE (quote_id) WHERE quote_id IS NOT NULL).
--   §4 who sent, who recorded: `consent_request.sent_by`, `consent_instrument.recorded_by`,
--      `execution_confirmation.recorded_by`, stamped by the database from `app.user_id` at
--      runtime (never from the statement). The person who sent the consent request never
--      records the consent; the person who recorded the consent never records the execution
--      (`second_person_required`).
--   §5 market.settlement.payee_account_id: the destination a payout went to, stamped at
--      payout. market.assert_payout_allowed() (the `settlement_payout_allowed` trigger, 0007's)
--      now also refuses a payout to a destination inside its own 24-hour hold or while the
--      payee's re-verification is open (`payout_held`), and reads a halt by its scope: a
--      `settlement_run` halt WITH a scope_ref covers that organisation's payouts only (null
--      keeps "every payout"); a `seller` halt covers payouts to that organisation. And a payee
--      that may not trade (§1's predicate) is not paid (`party_suspended`).
--   §6 market.fee_assessment.base_fx_rate_id and a trigger: the fee base is in the listing's
--      settlement currency, and a listing whose committed rate is in another currency carries
--      the dated FX row it was converted with (`currency_mismatch` / `fx_rate_missing`).
--   §7 core.document: a tenant never reads a `consent_letter` (it names the other party);
--      the provider reads it through its own view (0802), which this does not touch.
--   §8 market.evidence_pack.manifest (the bytes `pack_sha256` covers) and a freeze: once
--      `completed_at` is set the pack is neither rewritten nor deleted (`evidence_pack_frozen`)
--      — except the one re-seal after the index returns it (market.return_evidence_pack, the
--      old seal kept in market.evidence_pack_seal; fix round).
--   §9 market.guard_slice(): `g_slice_expired` also passes when the buyer's funding window has
--      closed (a consented slice left `funding_pending` two business days) — the units go
--      back to the listing, nothing was collected, no fee is due. The matrix is unchanged: the
--      exit is 20 §3's own `consent_requested → expired`.
--   §10 market.print(): search_path ends in pg_temp; app_staff loses EXECUTE (no staff path
--      calls it — the print is the index administrator's, through withIndex).
--
-- WHO IS BOUND. The runtime stamps and the recorder rules exempt app_migrator, which runs DDL
-- and the seed and is never a runtime connection (db/roles.sql; 0903, 0905 and 0304 make the
-- same exception). The comparisons themselves hold for every role whenever both people are
-- known. The payout, capacity, fee-currency, pack-freeze and letter rules hold for runtime
-- roles; the seed writes historical exhibits through the same operations.
--
-- The function bodies read only schema-qualified objects; the new ones run with a pinned
-- search_path. None is SECURITY DEFINER but market.return_evidence_pack (§8, fix round). Every statement is idempotent (ADD COLUMN IF NOT
-- EXISTS, CREATE OR REPLACE, CREATE INDEX IF NOT EXISTS, DROP … IF EXISTS before CREATE,
-- ALTER FUNCTION … SET, REVOKE). No 0014 object is touched, so no `reapply-after` line.

-- ══ §1 · a blocked party ══════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION market.party_trading_blocked(p_tenant uuid) RETURNS boolean
LANGUAGE plpgsql
STABLE
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE hit boolean;
BEGIN
  SELECT EXISTS (SELECT 1 FROM core.tenant t WHERE t.id = p_tenant AND t.admin_suspended_at IS NOT NULL)
      OR EXISTS (SELECT 1 FROM compliance.sanction_event e
                  WHERE e.tenant_id = p_tenant AND e.lifted_at IS NULL AND e.step IN ('suspended', 'delisted'))
      OR EXISTS (SELECT 1 FROM compliance.sanctions_screen s
                  WHERE s.tenant_id = p_tenant AND s.result = 'hit' AND s.disposition IS NULL)
      -- A disposed hit that compliance upheld opens a `seller` halt naming the organisation
      -- (lib/actions/compliance/sanctions.ts, SEC-008): until it is restored the organisation
      -- does not trade either, or the block would lift the moment the hit was disposed.
      OR EXISTS (SELECT 1 FROM ops.halt h
                  WHERE h.restored_at IS NULL AND h.scope = 'seller' AND h.scope_ref = p_tenant::text)
    INTO hit;
  RETURN coalesce(hit, false);
END
$fn$;

COMMENT ON FUNCTION market.party_trading_blocked(uuid) IS
  '0604 (SEC-001, SEC-008): true when the organisation may not trade — admin-suspended, on an unlifted suspended/delisted sanction step, holding an undisposed sanctions hit, or named by an unrestored seller halt. Read by createMatch, slice_capacity, createRfq, submitQuote and fundOnConsent, always in a staff-shaped session: it reads only the non-sensitive columns (sanction_event.tenant_id/step/lifted_at; sanctions_screen.tenant_id/result/disposition; ops.halt).';

-- 0007's function, plus the admin suspension. plpgsql, not sql, for the reason 0007 gives.
CREATE OR REPLACE FUNCTION market.seller_is_suspended(p_tenant uuid) RETURNS boolean AS $$
DECLARE hit boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM compliance.sanction_event e
     WHERE e.tenant_id = p_tenant AND e.lifted_at IS NULL
       AND e.step IN ('suspended', 'delisted')
  ) OR EXISTS (
    SELECT 1 FROM core.tenant t WHERE t.id = p_tenant AND t.admin_suspended_at IS NOT NULL
  ) INTO hit;
  RETURN hit;
END $$ LANGUAGE plpgsql STABLE;

-- ══ §2 · the slice cap, Mode 1, a blocked party, the minimum lot ═══════════════════════════
-- 0007's function, byte for byte, except the two blocks marked 0604.
CREATE OR REPLACE FUNCTION market.assert_slice_capacity() RETURNS trigger AS $$
DECLARE l market.listing; reserved numeric(20,6); remaining numeric(20,6); ot core.org_type; n int;
BEGIN
  SELECT * INTO l FROM market.listing WHERE id = NEW.listing_id FOR UPDATE;

  SELECT org_type INTO ot FROM core.tenant WHERE id = NEW.buyer_tenant_id;
  IF ot IS DISTINCT FROM 'customer' THEN
    PERFORM market.refuse('party_not_customer', 'only a customer org can be a buyer (Invariant 10)');
  END IF;
  IF NEW.buyer_tenant_id = l.tenant_id THEN
    PERFORM market.refuse('self_match', 'a seller may not buy its own slice');
  END IF;

  -- 0604 (SEC-001): a suspended or sanctioned organisation does not trade, on either side.
  IF TG_OP = 'INSERT' AND (market.party_trading_blocked(l.tenant_id) OR market.party_trading_blocked(NEW.buyer_tenant_id)) THEN
    PERFORM market.refuse('party_suspended', 'trading is paused for one of the parties (08 §3.4; 08 §11)');
  END IF;

  -- Mode 1: exactly one slice per listing (ADR-01).
  IF NOT l.divisible THEN
    SELECT count(*) INTO n FROM market.slice s WHERE s.listing_id = l.id AND s.id <> NEW.id AND s.released_at IS NULL;
    IF n >= 1 THEN
      PERFORM market.refuse('mode_one_slice_only', 'an indivisible listing carries exactly one slice (ADR-01)');
    END IF;
  END IF;

  SELECT coalesce(sum(units), 0) INTO reserved
    FROM market.slice s WHERE s.listing_id = l.id AND s.id <> NEW.id AND s.released_at IS NULL;
  IF reserved + NEW.units > l.units THEN
    PERFORM market.refuse('over_reserved', 'reserved units would exceed the listing (08 §2.3 listing cap)');
  END IF;

  -- 0604 (SEC-067): at least the minimum lot, unless the slice takes everything that is left.
  IF l.min_lot IS NOT NULL AND NEW.units < l.min_lot AND NEW.units <> l.units - reserved THEN
    PERFORM market.refuse('below_min_lot', format('%s is below the minimum lot %s (20 §2)', NEW.units, l.min_lot));
  END IF;

  SELECT p.remaining_units INTO remaining
    FROM market.attestation_poll p WHERE p.listing_id = l.id AND p.result = 'ok'
   ORDER BY p.polled_at DESC LIMIT 1;
  IF remaining IS NOT NULL AND l.units > remaining THEN
    PERFORM market.refuse('listing_exceeds_attested', 'the listing exceeds the attested remaining units (08 §2.3)');
  END IF;

  RETURN NEW;
END $$ LANGUAGE plpgsql;

-- 0007 declared `slice_units_available` AFTER UPDATE OF units, released_at. A transition's
-- UPDATE sets only `state` (and `exit_reason`); `released_at` is written by the BEFORE trigger
-- (`guard_slice_transition`), and a column a BEFORE trigger changes does not fire an
-- `UPDATE OF` trigger — so an exit reserved the units for ever: `units_available` never came
-- back when a slice was withdrawn, expired, refused or refunded (found by the SEC-028 test:
-- a lapsed funding window must give the units back). The function recomputes from every
-- unreleased slice and is unchanged; the trigger now also fires on `state`.
DROP TRIGGER IF EXISTS slice_units_available ON market.slice;
CREATE TRIGGER slice_units_available
  AFTER INSERT OR UPDATE OF units, released_at, state OR DELETE ON market.slice
  FOR EACH ROW EXECUTE FUNCTION market.sync_units_available();

-- ══ §3 · one match per quote ═══════════════════════════════════════════════════════════════
CREATE UNIQUE INDEX IF NOT EXISTS match_quote_once ON market.match (quote_id) WHERE quote_id IS NOT NULL;

-- ══ §4 · who sent, who recorded ════════════════════════════════════════════════════════════
ALTER TABLE market.consent_request        ADD COLUMN IF NOT EXISTS sent_by     uuid REFERENCES auth."user"(id);
ALTER TABLE market.consent_instrument     ADD COLUMN IF NOT EXISTS recorded_by uuid REFERENCES auth."user"(id);
ALTER TABLE market.execution_confirmation ADD COLUMN IF NOT EXISTS recorded_by uuid REFERENCES auth."user"(id);

-- Fix round (verifier 2 #7): a request still open when this file lands had no `sent_by`, and
-- both checks below skip an unknown sender — so one desk person could answer every request
-- open at deploy. Its sender is recovered from the audit trail: the newest successful
-- `consent.request` row for its slice written no later than the request itself. A request the
-- trail cannot name stays NULL, and the desk may not answer it (lib/actions/transfers/core/
-- consent.ts and the trigger below). Runs as app_migrator, which the sender trigger exempts;
-- a second run finds nothing left to fill.
UPDATE market.consent_request cr
   SET sent_by = (
         SELECT e.actor_user_id FROM ops.audit_event e
          WHERE e.action = 'consent.request' AND e.resource_type = 'slice' AND e.resource_id = cr.slice_id::text
            AND e.actor_user_id IS NOT NULL AND (e.detail->>'outcome') IS DISTINCT FROM 'refused'
            AND e.at <= cr.sent_at + interval '5 minutes'
          ORDER BY e.at DESC, e.id DESC LIMIT 1)
 WHERE cr.sent_by IS NULL
   AND cr.state = 'sent';

CREATE OR REPLACE FUNCTION market.consent_request_sender() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.sent_by IS DISTINCT FROM OLD.sent_by THEN
      PERFORM market.refuse('second_person_required', 'who sent a consent request is written once (19 §5)');
    END IF;
    RETURN NEW;
  END IF;
  NEW.sent_by := core.current_user();
  IF NEW.sent_by IS NULL THEN
    PERFORM market.refuse('second_person_required', 'a consent request is sent by a named person (19 §5)');
  END IF;
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS consent_request_sender ON market.consent_request;
CREATE TRIGGER consent_request_sender
  BEFORE INSERT OR UPDATE OF sent_by ON market.consent_request
  FOR EACH ROW EXECUTE FUNCTION market.consent_request_sender();

CREATE OR REPLACE FUNCTION market.consent_instrument_second_person() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE sender uuid;
BEGIN
  IF NOT pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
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

CREATE OR REPLACE FUNCTION market.execution_second_person() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE consenter uuid;
BEGIN
  IF NOT pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    NEW.recorded_by := core.current_user();
    IF NEW.recorded_by IS NULL THEN
      PERFORM market.refuse('second_person_required', 'an execution is confirmed by a named person (20 §3)');
    END IF;
  END IF;
  SELECT ci.recorded_by INTO consenter FROM market.consent_instrument ci WHERE ci.slice_id = NEW.slice_id;
  IF NEW.recorded_by IS NOT NULL AND consenter IS NOT NULL AND NEW.recorded_by = consenter THEN
    PERFORM market.refuse('second_person_required', 'the person who recorded the consent does not also confirm the execution (20 §3)');
  END IF;
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS execution_second_person ON market.execution_confirmation;
CREATE TRIGGER execution_second_person
  BEFORE INSERT ON market.execution_confirmation
  FOR EACH ROW EXECUTE FUNCTION market.execution_second_person();

-- ══ §5 · the destination actually paid; a halt by its scope ═════════════════════════════════
ALTER TABLE market.settlement ADD COLUMN IF NOT EXISTS payee_account_id uuid REFERENCES compliance.trusted_payout_account(id);

-- 0007's function, with the halt read by scope and the destination checked (marked 0604).
CREATE OR REPLACE FUNCTION market.assert_payout_allowed() RETURNS trigger AS $$
DECLARE acct compliance.trusted_payout_account;
BEGIN
  IF NEW.payout_at IS NULL OR NEW.payout_at IS NOT DISTINCT FROM OLD.payout_at THEN RETURN NEW; END IF;

  -- 0604 (SEC-008): a halt covers what its scope names. `settlement_run` with no scope_ref is
  -- every payout; with one, that organisation's payouts. `seller` covers payouts to it.
  IF EXISTS (
    SELECT 1 FROM ops.halt h
     WHERE h.restored_at IS NULL
       AND (h.scope = 'all'
            OR (h.scope = 'settlement_run' AND (h.scope_ref IS NULL
                                                OR h.scope_ref IN (NEW.tenant_id::text, NEW.buyer_tenant_id::text)))
            OR (h.scope = 'seller' AND h.scope_ref IN (NEW.tenant_id::text, NEW.payee_tenant_id::text)))
  ) THEN
    PERFORM market.refuse('halt_open', 'a halt covering this payout is open (08 §11, CB table)');
  END IF;

  IF EXISTS (
    SELECT 1 FROM ops.reconciliation_run r
     WHERE r.status = 'breaks_open'
       AND r.blocks_counterparty_tenant_id IN (NEW.tenant_id, NEW.buyer_tenant_id)
  ) THEN
    PERFORM market.refuse('recon_break_open', 'an unresolved reconciliation break blocks this counterparty''s next settlement (Invariant 22)');
  END IF;

  -- 0604 (SEC-007): the payout being made now goes to one destination, and it is that
  -- destination's own 24-hour hold — not the tenant's history — that decides.
  IF OLD.payout_at IS NULL THEN
    -- 0604 (SEC-001, SEC-008; fix round, verifier 2 #1): a payee that may not trade — admin-
    -- suspended after the match, on a suspended/delisted sanction step, holding a sanctions hit
    -- nobody has disposed of, or named by an unrestored seller halt — is not paid. The nightly
    -- screen only pages an analyst, so without this the automatic settlement_run paid an
    -- organisation between its hit and the disposition.
    IF market.party_trading_blocked(NEW.payee_tenant_id) THEN
      PERFORM market.refuse('party_suspended', 'payouts to an organisation that may not trade wait (08 §3.4; 08 §11)');
    END IF;
    IF NEW.payee_account_id IS NOT NULL THEN
      SELECT a.* INTO acct FROM compliance.trusted_payout_account a WHERE a.id = NEW.payee_account_id;
      IF NOT FOUND OR acct.tenant_id <> NEW.payee_tenant_id OR NOT acct.active THEN
        PERFORM market.refuse('payee_account_missing', 'the payout destination is not an active account of the payee (08 §6)');
      END IF;
    ELSE
      SELECT a.* INTO acct FROM compliance.trusted_payout_account a
       WHERE a.tenant_id = NEW.payee_tenant_id AND a.active
       ORDER BY a.added_at DESC LIMIT 1;
      IF NOT FOUND THEN
        PERFORM market.refuse('payee_account_missing', 'the payee has no active payout account (08 §6)');
      END IF;
      NEW.payee_account_id := acct.id;
    END IF;
    IF acct.first_settlement_hold_until IS NOT NULL AND acct.first_settlement_hold_until > least(NEW.payout_at, ops.now()) THEN
      PERFORM market.refuse('payout_held', 'a payout to a destination added or changed less than 24 hours ago waits (08 §6)');
    END IF;
    IF EXISTS (
      SELECT 1 FROM compliance.kyb_check k
       WHERE k.tenant_id = NEW.payee_tenant_id AND k.status = 'pending' AND k.event_trigger IS NOT NULL
    ) THEN
      PERFORM market.refuse('payout_held', 'the payee''s re-verification is still open (08 §6)');
    END IF;
  END IF;

  RETURN NEW;
END $$ LANGUAGE plpgsql;

-- ══ §6 · one currency under every fee ══════════════════════════════════════════════════════
ALTER TABLE market.fee_assessment ADD COLUMN IF NOT EXISTS base_fx_rate_id uuid REFERENCES register.fx_rate(id);

CREATE OR REPLACE FUNCTION market.assert_fee_base_currency() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE sc text; cc text;
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;
  SELECT l.settlement_currency, l.committed_rate_currency INTO sc, cc FROM market.listing l WHERE l.id = NEW.listing_id;
  IF NEW.base_currency IS DISTINCT FROM sc THEN
    PERFORM market.refuse('currency_mismatch', format('the fee base is %s; the listing settles in %s (05 §6; 20 §6)', NEW.base_currency, sc));
  END IF;
  IF cc IS DISTINCT FROM sc AND NEW.base_fx_rate_id IS NULL THEN
    PERFORM market.refuse('fx_rate_missing', format('the committed rate is in %s and the listing settles in %s: the fee base names the dated FX row it was converted with (05 §6)', cc, sc));
  END IF;
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS fee_base_currency ON market.fee_assessment;
CREATE TRIGGER fee_base_currency
  BEFORE INSERT OR UPDATE OF base_currency, base_fx_rate_id, listing_id ON market.fee_assessment
  FOR EACH ROW EXECUTE FUNCTION market.assert_fee_base_currency();

-- ══ §7 · a tenant never reads a consent letter ══════════════════════════════════════════════
-- The letter names both parties (19 §5), so it is the provider's to read and nobody else's
-- before the reveal. It stays under the seller's tenant_id (a NULL tenant would make it every
-- tenant's) and keeps the buyer's name (the provider needs it). Restrictive, ANDed with
-- tenant_rw, mirroring 0021's tenant_no_index_documents.
DROP POLICY IF EXISTS tenant_no_consent_letters ON core.document;
CREATE POLICY tenant_no_consent_letters ON core.document AS RESTRICTIVE FOR SELECT TO app_tenant
  USING (kind <> 'consent_letter');

COMMENT ON POLICY tenant_no_consent_letters ON core.document IS
  '0604 (SEC-020): the consent letter names the buyer; a tenant session never reads it. The provider reads it through market.v_provider_consent_request (0802).';

-- ══ §8 · the evidence pack: its manifest, and frozen once complete ═════════════════════════
ALTER TABLE market.evidence_pack ADD COLUMN IF NOT EXISTS manifest jsonb;

COMMENT ON COLUMN market.evidence_pack.manifest IS
  '0604 (SEC-063): the manifest pack_sha256 is computed over (sha256 of its RFC 8785 canonical JSON), so a holder of the pack can recompute the hash.';

-- Fix round (verifier 2 #5): the freeze made a REJECTED pack impossible to re-seal, so the
-- index's "reject and re-complete" loop (lib/actions/index/intake.ts) dead-ended at `settled`
-- unless the index accepted the very pack it had rejected. The index administrator now RETURNS
-- a sealed pack through market.return_evidence_pack() (below), which keeps the old seal in the
-- insert-only market.evidence_pack_seal and sets `returned_at`. A returned pack may be sealed
-- again exactly once — the re-seal clears `returned_at` — and is frozen again after it. Nothing
-- else about a completed pack moves, and a printed slice's pack is never returned.
ALTER TABLE market.evidence_pack ADD COLUMN IF NOT EXISTS returned_at timestamptz;

COMMENT ON COLUMN market.evidence_pack.returned_at IS
  '0604 (fix round): set by market.return_evidence_pack() when the index rejects the sealed pack; the next completion re-seals it once and clears this.';

CREATE TABLE IF NOT EXISTS market.evidence_pack_seal (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evidence_pack_id uuid NOT NULL REFERENCES market.evidence_pack(id),
  slice_id         uuid NOT NULL REFERENCES market.slice(id),
  pack_sha256      text NOT NULL,
  manifest         jsonb,
  completed_at     timestamptz NOT NULL,
  returned_at      timestamptz NOT NULL,
  returned_by      uuid REFERENCES auth."user"(id)
);
CREATE INDEX IF NOT EXISTS evidence_pack_seal_pack_idx ON market.evidence_pack_seal (evidence_pack_id, returned_at);

COMMENT ON TABLE market.evidence_pack_seal IS
  '0604 (fix round): every seal an index rejection returned — the hash, the manifest it covered, when it was sealed and returned, by whom. Insert-only; written by market.return_evidence_pack() alone.';

-- Insert-only history: nobody writes it but the definer below. Staff and the regulator read it
-- (0017's defaults); the index needs no window onto it — it decides on the pack it is shown.
REVOKE ALL ON market.evidence_pack_seal FROM PUBLIC, app_tenant, app_index;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON market.evidence_pack_seal FROM app_staff, app_regulator;
GRANT SELECT ON market.evidence_pack_seal TO app_staff, app_regulator;

CREATE OR REPLACE FUNCTION market.evidence_pack_frozen() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  IF OLD.completed_at IS NOT NULL THEN
    -- The one re-seal a return allows: the pack keeps its identity, is completed again, and the
    -- return is consumed — and never for a slice already printed.
    IF TG_OP = 'UPDATE'
       AND OLD.returned_at IS NOT NULL
       AND NEW.returned_at IS NULL
       AND NEW.completed_at IS NOT NULL
       AND (NEW.id, NEW.slice_id, NEW.tenant_id, NEW.buyer_tenant_id, NEW.listing_id)
           IS NOT DISTINCT FROM (OLD.id, OLD.slice_id, OLD.tenant_id, OLD.buyer_tenant_id, OLD.listing_id)
       AND NOT EXISTS (SELECT 1 FROM market.slice s WHERE s.id = OLD.slice_id AND s.state = 'printed')
    THEN
      RETURN NEW;
    END IF;
    PERFORM market.refuse('evidence_pack_frozen', 'a completed evidence pack is never rewritten or removed (20 §9)');
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END
$fn$;

DROP TRIGGER IF EXISTS evidence_pack_frozen ON market.evidence_pack;
CREATE TRIGGER evidence_pack_frozen
  BEFORE UPDATE OR DELETE ON market.evidence_pack
  FOR EACH ROW EXECUTE FUNCTION market.evidence_pack_frozen();

-- The index's return of a sealed pack. SECURITY DEFINER (owned by app_migrator, which the
-- freeze exempts) so the index can mark a pack it may only read; pinned search_path, every
-- name qualified. Idempotent: a pack already returned is left as it is.
CREATE OR REPLACE FUNCTION market.return_evidence_pack(p_slice uuid) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  p market.evidence_pack;
BEGIN
  SELECT * INTO p FROM market.evidence_pack WHERE slice_id = p_slice FOR UPDATE;
  IF NOT FOUND OR p.completed_at IS NULL THEN
    PERFORM market.refuse('evidence_pack_incomplete', 'only a sealed evidence pack is returned (20 §9)');
  END IF;
  IF EXISTS (SELECT 1 FROM market.slice s WHERE s.id = p_slice AND s.state = 'printed') THEN
    PERFORM market.refuse('already_printed', 'a printed slice''s evidence pack is never returned (ADR-03)');
  END IF;
  IF p.returned_at IS NOT NULL THEN
    RETURN;
  END IF;
  INSERT INTO market.evidence_pack_seal (evidence_pack_id, slice_id, pack_sha256, manifest, completed_at, returned_at, returned_by)
  VALUES (p.id, p.slice_id, p.pack_sha256, p.manifest, p.completed_at, ops.now(), core.current_user());
  UPDATE market.evidence_pack SET returned_at = ops.now() WHERE id = p.id;
END
$fn$;

REVOKE EXECUTE ON FUNCTION market.return_evidence_pack(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION market.return_evidence_pack(uuid) TO app_index;

-- ══ §9 · the funding window closes ═════════════════════════════════════════════════════════
-- 0602's function, byte for byte, except the expiry branch (marked 0604).
CREATE OR REPLACE FUNCTION market.guard_slice(g text, s market.slice) RETURNS jsonb AS $$
DECLARE
  l market.listing;
  res jsonb := jsonb_build_object('guard', g, 'at', ops.now());
BEGIN
  SELECT * INTO l FROM market.listing WHERE id = s.listing_id;

  IF g = 'g_consent_requested' THEN
    IF NOT EXISTS (SELECT 1 FROM market.consent_request cr WHERE cr.slice_id = s.id AND cr.state = 'sent') THEN
      PERFORM market.refuse('consent_request_missing', 'the consent request has not been sent (19 §5)');
    END IF;
    IF NOT market.has_fresh_attestation(s.listing_id) THEN
      PERFORM market.refuse('attestation_stale', 'the attestation is re-polled at consent request (08 §2.5)');
    END IF;

  ELSIF g = 'g_consented' THEN
    IF NOT EXISTS (SELECT 1 FROM market.consent_instrument ci WHERE ci.slice_id = s.id) THEN
      PERFORM market.refuse('consent_instrument_missing', 'a signed consent instrument is required (19 §5)');
    END IF;
    -- ADR-04: the money is collected on entry to `consented`, in the same transaction.
    IF NOT EXISTS (SELECT 1 FROM market.settlement st WHERE st.slice_id = s.id AND st.funds_collected_at IS NOT NULL) THEN
      PERFORM market.refuse('funds_not_collected', 'funds are collected on consent (ADR-04); the slice stays at consent_requested with funding_pending');
    END IF;

  ELSIF g = 'g_executed' THEN
    IF NOT EXISTS (SELECT 1 FROM market.execution_confirmation e WHERE e.slice_id = s.id) THEN
      PERFORM market.refuse('execution_unconfirmed', 'the provider has not confirmed the three operations (20 §3)');
    END IF;

  ELSIF g = 'g_settled' THEN
    IF NOT EXISTS (SELECT 1 FROM market.settlement st WHERE st.slice_id = s.id AND st.payout_at IS NOT NULL) THEN
      PERFORM market.refuse('payout_missing', 'the payout has not been made (20 §6; 28-day rule)');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM market.fee_assessment f WHERE f.slice_id = s.id AND f.finalised_at IS NOT NULL) THEN
      PERFORM market.refuse('fee_not_finalised', 'the fee assessment is finalised at execution and invoiced separately (Invariant 2)');
    END IF;

  ELSIF g = 'g_printed' THEN
    IF NOT EXISTS (SELECT 1 FROM market.evidence_pack p WHERE p.slice_id = s.id AND p.complete) THEN
      PERFORM market.refuse('evidence_pack_incomplete', 'a print needs a complete evidence pack (20 §9)');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM index.market_reference mr WHERE mr.slice_id = s.id AND mr.is_print) THEN
      PERFORM market.refuse('no_market_reference', 'the print is entered across the barrier by market.print() (ADR-03)');
    END IF;

  ELSIF g = 'g_withdrawn_from_matched' THEN
    IF NOT EXISTS (SELECT 1 FROM market.match m WHERE m.slice_id = s.id AND m.buyer_documented_costs IS NOT NULL) THEN
      PERFORM market.refuse('buyer_costs_undocumented', 'withdrawing after a match costs the seller the buyer''s documented costs (20 §3, ADR-18)');
    END IF;

  ELSIF g IN ('g_slice_expired', 'g_listing_expired') THEN
    -- 0604 (SEC-028): a slice also expires when the buyer's funding window has closed — the
    -- provider consented, the collection failed, and two business days passed without a retry
    -- that funded it. `s` is the row being written (state already `expired`, funding_pending
    -- unchanged), so the window is read from the consent request.
    IF NOT (
      (l.transfer_by IS NOT NULL AND ops.today() > l.transfer_by)
      OR (g = 'g_slice_expired' AND s.funding_pending AND EXISTS (
            SELECT 1 FROM market.consent_request cr
             WHERE cr.slice_id = s.id AND cr.state = 'consented' AND cr.responded_at IS NOT NULL
               AND ops.now() >= ops.add_business_days(cr.responded_at, 2)))
    ) THEN
      PERFORM market.refuse('not_yet_expired', 'transfer_by has not passed (20 §3)');
    END IF;

  ELSIF g = 'g_refused' THEN
    IF NOT EXISTS (
      SELECT 1 FROM market.consent_request cr
       WHERE cr.slice_id = s.id AND cr.state = 'refused' AND cr.refusal_document_id IS NOT NULL
    ) THEN
      PERFORM market.refuse('refusal_undocumented', 'a refusal is a written refusal (19 §5); no fee is due');
    END IF;

  ELSIF g = 'g_failed_execution' THEN
    IF EXISTS (SELECT 1 FROM market.execution_confirmation e WHERE e.slice_id = s.id) THEN
      PERFORM market.refuse('already_executed', 'the provider confirmed execution');
    END IF;
    IF s.consented_at IS NULL OR ops.now() < ops.add_business_days(s.consented_at, 10) THEN
      PERFORM market.refuse('execution_window_open', 'the provider has ten business days from consent (integrity.md §5 choice 11)');
    END IF;

  ELSIF g = 'g_refunded' THEN
    IF NOT EXISTS (
      SELECT 1 FROM market.payment_event pe JOIN market.settlement st ON st.id = pe.settlement_id
       WHERE st.slice_id = s.id AND pe.kind = 'refund'
    ) THEN
      PERFORM market.refuse('refund_missing', 'a failed execution is refunded in full before the slice is refunded (20 §3)');
    END IF;

  ELSE
    PERFORM market.refuse('guard_unknown', format('no guard named %s', g));
  END IF;

  RETURN res || jsonb_build_object('passed', true);
END $$ LANGUAGE plpgsql;

-- ══ §10 · the print door ════════════════════════════════════════════════════════════════════
-- SECURITY DEFINER (ADR-03): its search_path ends in pg_temp so no temporary object can shadow
-- a name it resolves, and app_staff — which no code path needs — loses EXECUTE. The print is
-- the index administrator's act (lib/actions/lifecycle/transition.ts performPrint, withIndex).
ALTER FUNCTION market.print(uuid) SET search_path = pg_catalog, market, index, core, register, ops, public, pg_temp;
REVOKE EXECUTE ON FUNCTION market.print(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION market.print(uuid) FROM app_staff;
GRANT EXECUTE ON FUNCTION market.print(uuid) TO app_index;
