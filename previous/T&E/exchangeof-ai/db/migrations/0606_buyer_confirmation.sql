-- 0606 · the buyer's confirmation of price and units (founder decision 4, 25 Sep 2026; SECURITY-R1 §8 Q1).
-- Owner W2-L8 (E-transfers' 06xx range; DECISIONS-SPEC §2.8, §2.10, J7). Needs 0101/0105
-- (core.v_member_authority), 0604 (market.guard_slice as it stands) and 0605 (the two party
-- predicates are DEFINER; nothing here re-creates them). Design: decisions/buyer-confirm.md §3.
--
-- WHAT THIS FILE DOES.
--   §1 market.buyer_confirmation_policy — the organisation's option; append-only; latest row wins;
--      none = off. Changed by an owner or an admin of the organisation, as themselves.
--   §2 market.buyer_confirmation_required(tenant), market.confirmation_window_business_days()
--   §3 market.buyer_confirmation — one per Mode 1 slice matched while the option was on
--   §4 its integrity trigger (terms copied from the match; one decision, once; the decider can buy)
--   §5 a consent request waits for it; an exit voids an open one
--   §6 market.guard_slice(): three limbs (consent_requested, withdrawn_from_matched, slice_expired)
--   §7 RLS and grants — class S (0023): no tenant write; buyer-only tenant read
--   §8 market.buyer_confirmation_due(slice) — the one fact a SELLER learns: the date a pending
--      confirmation is due, and nothing else (who decides, why, the terms' document stay the buyer's)
--
-- ORDER. After 0604, whose market.guard_slice §6 re-declares WHOLE (0604's body byte for byte plus
-- the three blocks marked 0606). No 0014 object is touched, so no `reapply-after: 0014` line.
--
-- WHO IS BOUND. The runtime stamps (set_by / decided_by from app.user_id, set_at / required_at /
-- decided_at from ops.now()) and the confirmation-window floor exempt app_migrator, which runs DDL
-- and the seed and is never a runtime connection (0604 makes the same exception). Every other rule
-- holds for every role. The functions pin search_path; only §8's is SECURITY DEFINER.
--
-- BILLING. `billing_moves` is the listing's take-or-pay structure (`economic_structure <>
-- 'prepaid'`) — exactly what createMatch hands the hook (core/match.ts) and what
-- `provider_billing_to_buyer` is non-zero for (0007's generated column). Every statement is
-- idempotent (IF NOT EXISTS, CREATE OR REPLACE, DROP … IF EXISTS before CREATE, REVOKE/GRANT).

-- ══ §1 · the option ════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS market.buyer_confirmation_policy (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq       bigint GENERATED ALWAYS AS IDENTITY,          -- order of changes; the e2e fixture rewinds the clock
  tenant_id uuid NOT NULL REFERENCES core.tenant(id) ON DELETE RESTRICT,
  required  boolean NOT NULL,
  set_by    uuid NOT NULL REFERENCES auth."user"(id) ON DELETE RESTRICT,
  set_at    timestamptz NOT NULL DEFAULT ops.now()
);
CREATE INDEX IF NOT EXISTS buyer_confirmation_policy_latest ON market.buyer_confirmation_policy (tenant_id, seq DESC);
COMMENT ON TABLE market.buyer_confirmation_policy IS
  'Founder decision 4 (25 Sep 2026): a buyer may require its own confirmation of a Mode 1 price and units before the desk asks the provider. Off unless the latest row says on. Append-only: every change is a row (who, when).';

CREATE OR REPLACE FUNCTION market.assert_buyer_confirmation_policy() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE migrator boolean := pg_has_role(current_user, 'app_migrator', 'MEMBER');
BEGIN
  IF TG_OP <> 'INSERT' THEN
    PERFORM market.refuse('policy_append_only', 'the option changes by a new row; its history is never rewritten (founder decision 4)');
  END IF;
  IF (SELECT t.org_type::text FROM core.tenant t WHERE t.id = NEW.tenant_id) IS DISTINCT FROM 'customer' THEN
    PERFORM market.refuse('policy_customer_only', 'only a customer organisation buys, so only it has this option');
  END IF;
  IF NOT migrator THEN
    IF NEW.set_by IS DISTINCT FROM core.current_user() THEN
      PERFORM market.refuse('policy_not_the_session', 'set_by is the person whose session changes the option');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM auth.member m
                    WHERE m.organization_id = NEW.tenant_id AND m.user_id = NEW.set_by AND m.role IN ('owner', 'admin')) THEN
      PERFORM market.refuse('policy_owner_admin_only', 'an owner or an admin of the organisation changes the option');
    END IF;
    NEW.set_at := ops.now();
  END IF;
  IF NEW.required AND NOT EXISTS (SELECT 1 FROM core.v_member_authority a WHERE a.tenant_id = NEW.tenant_id AND a.authority = 'buy') THEN
    PERFORM market.refuse('confirmer_missing', 'the option is turned on only when somebody can buy for the organisation, and so confirm');
  END IF;
  RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS buyer_confirmation_policy_integrity ON market.buyer_confirmation_policy;
CREATE TRIGGER buyer_confirmation_policy_integrity
  BEFORE INSERT OR UPDATE OR DELETE ON market.buyer_confirmation_policy
  FOR EACH ROW EXECUTE FUNCTION market.assert_buyer_confirmation_policy();

-- ══ §2 · is it on; how long ══════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION market.buyer_confirmation_required(p_tenant uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp AS $fn$
  SELECT coalesce((SELECT p.required FROM market.buyer_confirmation_policy p
                    WHERE p.tenant_id = p_tenant ORDER BY p.seq DESC LIMIT 1), false)
$fn$;
-- The window floor the database enforces; domain/lifecycle CONFIRMATION_WINDOW_BUSINESS_DAYS must
-- equal it (tests/db/buyer-confirmation.test.ts). Founder answer Q-F5: two business days.
CREATE OR REPLACE FUNCTION market.confirmation_window_business_days() RETURNS int
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, pg_temp AS $fn$ SELECT 2 $fn$;

-- ══ §3 · the confirmation ════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS market.buyer_confirmation (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_tenant_id uuid NOT NULL REFERENCES core.tenant(id) ON DELETE RESTRICT,
  slice_id        uuid NOT NULL UNIQUE REFERENCES market.slice(id) ON DELETE CASCADE,
  match_id        uuid NOT NULL UNIQUE REFERENCES market.match(id) ON DELETE CASCADE,
  state           text NOT NULL DEFAULT 'pending',
  -- the terms: copied from the match at insert and checked against it (§4); never change
  price_per_unit  numeric(20,10) NOT NULL,          -- signed (20 §5): below zero the buyer is paid
  currency        char(3) NOT NULL,
  units           numeric(20,6) NOT NULL CHECK (units > 0),
  unit            text NOT NULL,
  billing_moves   boolean NOT NULL,                 -- take-or-pay: the provider's billing moves to the buyer
  required_at     timestamptz NOT NULL DEFAULT ops.now(),
  due_on          date NOT NULL,                    -- match + 2 business days, the buyer's calendar (TS, holidays)
  due_at          timestamptz NOT NULL,             -- end of due_on in the buyer's primary_timezone (trigger)
  -- the decision, once
  decided_by      uuid REFERENCES auth."user"(id) ON DELETE RESTRICT,
  decided_at      timestamptz,
  document_id     uuid REFERENCES core.document(id),
  envelope_id     text,
  text_version    text,
  text_locale     text,
  text_sha256     char(64),
  decline_reason  text,
  CONSTRAINT buyer_confirmation_state  CHECK (state IN ('pending', 'confirmed', 'declined', 'lapsed', 'void')),
  CONSTRAINT buyer_confirmation_locale CHECK (text_locale IS NULL OR text_locale IN ('en', 'tr')),
  CONSTRAINT buyer_confirmation_reason CHECK (decline_reason IS NULL OR decline_reason IN ('price', 'units', 'timing', 'other')),
  CONSTRAINT buyer_confirmation_whole CHECK (
       (state = 'pending'   AND decided_at IS NULL AND decided_by IS NULL AND document_id IS NULL AND decline_reason IS NULL)
    OR (state = 'confirmed' AND decided_at IS NOT NULL AND decided_by IS NOT NULL AND document_id IS NOT NULL
                            AND envelope_id IS NOT NULL AND text_version IS NOT NULL AND text_locale IS NOT NULL
                            AND text_sha256 ~ '^[0-9a-f]{64}$' AND decline_reason IS NULL)
    OR (state = 'declined'  AND decided_at IS NOT NULL AND decided_by IS NOT NULL AND document_id IS NULL)
    OR (state IN ('lapsed', 'void') AND decided_at IS NOT NULL AND decided_by IS NULL AND document_id IS NULL AND decline_reason IS NULL))
);
CREATE INDEX IF NOT EXISTS buyer_confirmation_open_idx  ON market.buyer_confirmation (due_at) WHERE state = 'pending';
CREATE INDEX IF NOT EXISTS buyer_confirmation_buyer_idx ON market.buyer_confirmation (buyer_tenant_id, state);
COMMENT ON TABLE market.buyer_confirmation IS
  'Founder decision 4: a Mode 1 match whose buyer chose the option waits here for a person who can buy for the buyer to confirm the exact price, units and currency (a signed act), to decline, or to let two business days pass. The consent request waits for it (§5, §6).';

-- ══ §4 · its integrity ═══════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION market.assert_buyer_confirmation() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE
  migrator boolean := pg_has_role(current_user, 'app_migrator', 'MEMBER');
  m record; slice_state text; tz text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM market.refuse('confirmation_decided', 'a confirmation is never deleted; it ends confirmed, declined, lapsed or void');
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT mt.price_per_unit, mt.price_currency, mt.price_mode::text AS price_mode, s.units, s.state::text AS state,
           s.buyer_tenant_id, l.unit, (l.economic_structure::text <> 'prepaid') AS billing_moves
      INTO m
      FROM market.match mt JOIN market.slice s ON s.id = mt.slice_id JOIN market.listing l ON l.id = s.listing_id
     WHERE mt.id = NEW.match_id AND mt.slice_id = NEW.slice_id;
    IF NOT FOUND OR m.price_mode <> 'desk'
       OR (NEW.buyer_tenant_id, NEW.price_per_unit, NEW.currency, NEW.units, NEW.unit, NEW.billing_moves)
          IS DISTINCT FROM (m.buyer_tenant_id, m.price_per_unit, m.price_currency, m.units, m.unit, m.billing_moves)
       OR NEW.state <> 'pending' OR NEW.decided_by IS NOT NULL OR NEW.decided_at IS NOT NULL OR NEW.document_id IS NOT NULL THEN
      PERFORM market.refuse('confirmation_terms_mismatch', 'a confirmation opens pending, on exactly the terms of its Mode 1 match (20 §4)');
    END IF;
    IF m.state <> 'matched' THEN
      PERFORM market.refuse('state_mismatch', 'a confirmation opens at the match');
    END IF;
    IF NOT market.buyer_confirmation_required(NEW.buyer_tenant_id) THEN
      PERFORM market.refuse('confirmation_not_required', 'a confirmation exists only when the buyer chose the option');
    END IF;
    IF NOT migrator THEN
      NEW.required_at := ops.now();
      IF NEW.due_on < (ops.add_business_days(ops.now(), market.confirmation_window_business_days()) AT TIME ZONE 'UTC')::date THEN
        PERFORM market.refuse('confirmation_window_short', 'the buyer has at least the full confirmation window');
      END IF;
    END IF;
    SELECT t.primary_timezone INTO tz FROM core.tenant t WHERE t.id = NEW.buyer_tenant_id;
    NEW.due_at := ((NEW.due_on + 1)::timestamp AT TIME ZONE coalesce(tz, 'UTC'));
    RETURN NEW;
  END IF;

  -- UPDATE: one decision, once; the terms never move.
  IF OLD.state <> 'pending' THEN
    PERFORM market.refuse('confirmation_decided', 'a confirmation is decided once');
  END IF;
  IF (NEW.id, NEW.buyer_tenant_id, NEW.slice_id, NEW.match_id, NEW.price_per_unit, NEW.currency, NEW.units, NEW.unit,
      NEW.billing_moves, NEW.required_at, NEW.due_on, NEW.due_at)
     IS DISTINCT FROM (OLD.id, OLD.buyer_tenant_id, OLD.slice_id, OLD.match_id, OLD.price_per_unit, OLD.currency, OLD.units,
      OLD.unit, OLD.billing_moves, OLD.required_at, OLD.due_on, OLD.due_at) THEN
    PERFORM market.refuse('confirmation_decided', 'the terms of a confirmation never change');
  END IF;
  SELECT s.state::text INTO slice_state FROM market.slice s WHERE s.id = OLD.slice_id;

  IF NEW.state IN ('confirmed', 'declined') THEN
    IF slice_state <> 'matched' THEN
      PERFORM market.refuse('state_mismatch', 'the buyer decides while the transfer is matched');
    END IF;
    IF ops.now() >= OLD.due_at THEN
      PERFORM market.refuse('confirmation_lapsed', 'the time to confirm has passed (founder decision 4; SEC-028 pattern)');
    END IF;
    IF NOT migrator THEN
      NEW.decided_by := core.current_user();
      NEW.decided_at := ops.now();
    END IF;
    IF NEW.decided_by IS NULL OR NOT EXISTS (SELECT 1 FROM core.v_member_authority a
         WHERE a.tenant_id = OLD.buyer_tenant_id AND a.user_id = NEW.decided_by AND a.authority = 'buy') THEN
      PERFORM market.refuse('not_a_confirmer', 'only a person who can buy for the organisation confirms or declines (ADR-0003 #9; F1)');
    END IF;
    IF NEW.state = 'confirmed' AND NOT EXISTS (SELECT 1 FROM core.document d
         WHERE d.id = NEW.document_id AND d.tenant_id = OLD.buyer_tenant_id AND d.kind = 'buyer_price_confirmation') THEN
      PERFORM market.refuse('document_mismatch', 'the confirmation document is the buyer''s own, of its kind');
    END IF;
  ELSIF NEW.state = 'lapsed' THEN
    IF ops.now() < OLD.due_at THEN
      PERFORM market.refuse('not_yet_expired', 'the time to confirm is still open');
    END IF;
    NEW.decided_by := NULL; NEW.decided_at := ops.now();
  ELSIF NEW.state = 'void' THEN
    IF slice_state = 'matched' THEN
      PERFORM market.refuse('state_mismatch', 'a confirmation is void only once its transfer ended another way');
    END IF;
    NEW.decided_by := NULL; NEW.decided_at := ops.now();
  ELSE
    PERFORM market.refuse('confirmation_decided', 'pending moves to confirmed, declined, lapsed or void');
  END IF;
  RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS buyer_confirmation_integrity ON market.buyer_confirmation;
CREATE TRIGGER buyer_confirmation_integrity
  BEFORE INSERT OR UPDATE OR DELETE ON market.buyer_confirmation
  FOR EACH ROW EXECUTE FUNCTION market.assert_buyer_confirmation();

-- ══ §5 · the consent request waits; an exit voids ═════════════════════════════════════════════
CREATE OR REPLACE FUNCTION market.consent_request_needs_buyer() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $fn$
BEGIN
  IF EXISTS (SELECT 1 FROM market.buyer_confirmation bc WHERE bc.slice_id = NEW.slice_id AND bc.state <> 'confirmed') THEN
    PERFORM market.refuse('buyer_confirmation_pending', 'the buyer asked to confirm price and units before the provider is asked (founder decision 4)');
  END IF;
  RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS consent_request_needs_buyer ON market.consent_request;
CREATE TRIGGER consent_request_needs_buyer BEFORE INSERT ON market.consent_request
  FOR EACH ROW EXECUTE FUNCTION market.consent_request_needs_buyer();

CREATE OR REPLACE FUNCTION market.void_open_buyer_confirmation() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $fn$
BEGIN
  UPDATE market.buyer_confirmation SET state = 'void' WHERE slice_id = NEW.id AND state = 'pending';
  RETURN NULL;
END $fn$;
DROP TRIGGER IF EXISTS slice_exit_voids_confirmation ON market.slice;
CREATE TRIGGER slice_exit_voids_confirmation AFTER UPDATE OF state ON market.slice
  FOR EACH ROW WHEN (OLD.state = 'matched' AND NEW.state IN ('withdrawn', 'expired'))
  EXECUTE FUNCTION market.void_open_buyer_confirmation();

REVOKE EXECUTE ON FUNCTION market.assert_buyer_confirmation_policy() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION market.assert_buyer_confirmation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION market.consent_request_needs_buyer() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION market.void_open_buyer_confirmation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION market.buyer_confirmation_required(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION market.confirmation_window_business_days() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION market.buyer_confirmation_required(uuid) TO app_staff, app_regulator;
GRANT EXECUTE ON FUNCTION market.confirmation_window_business_days() TO app_staff, app_regulator;

-- ══ §6 · market.guard_slice(): 0604's function byte for byte, except the three blocks marked 0606 ══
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
    -- 0606 (founder decision 4): the buyer's confirmation, when it asked for one.
    IF EXISTS (SELECT 1 FROM market.buyer_confirmation bc WHERE bc.slice_id = s.id AND bc.state <> 'confirmed') THEN
      PERFORM market.refuse('buyer_confirmation_pending', 'the buyer asked to confirm price and units before the provider is asked (founder decision 4)');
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
    IF NOT EXISTS (SELECT 1 FROM market.match m WHERE m.slice_id = s.id AND m.buyer_documented_costs IS NOT NULL)
       -- 0606: the buyer declined its confirmation — the buyer withdraws, at no one's cost
       AND NOT EXISTS (SELECT 1 FROM market.buyer_confirmation bc WHERE bc.slice_id = s.id AND bc.state = 'declined') THEN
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
      -- 0606: the buyer's confirmation window closed (the SEC-028 funding-window pattern)
      OR (g = 'g_slice_expired' AND EXISTS (
            SELECT 1 FROM market.buyer_confirmation bc
             WHERE bc.slice_id = s.id AND bc.state IN ('pending', 'lapsed') AND ops.now() >= bc.due_at))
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

-- ══ §7 · RLS and grants — class S ═══════════════════════════════════════════════════════════
ALTER TABLE market.buyer_confirmation_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE market.buyer_confirmation_policy FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS migrator_all ON market.buyer_confirmation_policy;
CREATE POLICY migrator_all ON market.buyer_confirmation_policy TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON market.buyer_confirmation_policy;
CREATE POLICY staff_r ON market.buyer_confirmation_policy FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_i ON market.buyer_confirmation_policy;
CREATE POLICY staff_i ON market.buyer_confirmation_policy FOR INSERT TO app_staff WITH CHECK (set_by = core.current_user());
DROP POLICY IF EXISTS reg_r ON market.buyer_confirmation_policy;
CREATE POLICY reg_r ON market.buyer_confirmation_policy FOR SELECT TO app_regulator USING (true);
DROP POLICY IF EXISTS tenant_rw ON market.buyer_confirmation_policy;
CREATE POLICY tenant_rw ON market.buyer_confirmation_policy FOR SELECT TO app_tenant USING (tenant_id = core.current_tenant());
REVOKE ALL ON market.buyer_confirmation_policy FROM PUBLIC, app_tenant, app_staff, app_index, app_regulator, app_auth;
GRANT SELECT ON market.buyer_confirmation_policy TO app_tenant, app_staff, app_regulator;
GRANT INSERT (tenant_id, required, set_by) ON market.buyer_confirmation_policy TO app_staff;

ALTER TABLE market.buyer_confirmation ENABLE ROW LEVEL SECURITY;
ALTER TABLE market.buyer_confirmation FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS migrator_all ON market.buyer_confirmation;
CREATE POLICY migrator_all ON market.buyer_confirmation TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON market.buyer_confirmation;
CREATE POLICY staff_r ON market.buyer_confirmation FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_i ON market.buyer_confirmation;
CREATE POLICY staff_i ON market.buyer_confirmation FOR INSERT TO app_staff WITH CHECK (true);
DROP POLICY IF EXISTS staff_u ON market.buyer_confirmation;
CREATE POLICY staff_u ON market.buyer_confirmation FOR UPDATE TO app_staff USING (state = 'pending') WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON market.buyer_confirmation;
CREATE POLICY reg_r ON market.buyer_confirmation FOR SELECT TO app_regulator USING (true);
-- The BUYER reads its own; the seller does not (least data: who decided, why, the document).
DROP POLICY IF EXISTS party_rw ON market.buyer_confirmation;
CREATE POLICY party_rw ON market.buyer_confirmation FOR SELECT TO app_tenant USING (buyer_tenant_id = core.current_tenant());
REVOKE ALL ON market.buyer_confirmation FROM PUBLIC, app_tenant, app_staff, app_index, app_regulator, app_auth;
GRANT SELECT ON market.buyer_confirmation TO app_tenant, app_staff, app_regulator;
GRANT INSERT (buyer_tenant_id, slice_id, match_id, price_per_unit, currency, units, unit, billing_moves, due_on)
  ON market.buyer_confirmation TO app_staff;
GRANT UPDATE (state, decided_by, decided_at, document_id, envelope_id, text_version, text_locale, text_sha256, decline_reason)
  ON market.buyer_confirmation TO app_staff;

-- ══ §8 · the seller's one fact ════════════════════════════════════════════════════════════════
-- The seller's transfer sheet reads in the seller's own session, and §7 keeps every row of the
-- table from it: the row names the buyer (`buyer_tenant_id`) before consent (SEC-020) and, once
-- decided, who decided and why. What the seller is owed is the next step and its date — "The
-- buyer confirms the price and units next, by {date}." So one DEFINER door answers exactly that:
-- the due instant of a PENDING confirmation of a slice the CALLER's organisation is a party to,
-- else NULL. Owned by the migrator (NOBYPASSRLS; it reads through migrator_all), search_path
-- pinned, EXECUTE for app_tenant only (staff read the table itself).
-- tests/db/definer-catalog.test.ts and tests/db/tenant-read-perimeter.test.ts pin both.
CREATE OR REPLACE FUNCTION market.buyer_confirmation_due(p_slice uuid) RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
  SELECT bc.due_at
    FROM market.buyer_confirmation bc
    JOIN market.slice s ON s.id = bc.slice_id
   WHERE bc.slice_id = p_slice
     AND bc.state = 'pending'
     AND core.current_tenant() IS NOT NULL
     AND core.current_tenant() IN (s.tenant_id, s.buyer_tenant_id)
$fn$;
COMMENT ON FUNCTION market.buyer_confirmation_due(uuid) IS
  '0606 (founder decision 4): the due instant of a pending buyer confirmation, to a party of its slice only; NULL otherwise. Never who, why or the terms.';
REVOKE ALL ON FUNCTION market.buyer_confirmation_due(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION market.buyer_confirmation_due(uuid) TO app_tenant;
