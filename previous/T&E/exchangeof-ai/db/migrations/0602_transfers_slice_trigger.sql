-- 0602 · transfers — two defects in 0007's slice trigger, found by tests/db/transfers.test.ts
-- driving the lifecycle end to end. Owner E-transfers (range 06xx). 0601 was already applied
-- to the shared database when these were found, so they are a new file (migrations are
-- immutable once applied). Both functions are 0007's, byte for byte, except for the lines
-- each paragraph names.
--
-- Corpus: 20 §3 (the chain; the table of exits; "no exit after executed"); ADR-01.
-- (a) `market.slice_transition` (0007, seeded from domain/lifecycle) names the guard for
-- matched | consent_requested | consented → expired `g_slice_expired`, but 0007's
-- `market.guard_slice` only has a branch for `g_listing_expired` — so every slice expiry
-- fell through to `guard_unknown` and 20 §3's "expired: refund in full" exit could never
-- happen. The function below is 0007's, unchanged except that the expiry branch accepts
-- the slice guard's name.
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
    IF l.transfer_by IS NULL OR ops.today() <= l.transfer_by THEN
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


-- (b) `market.guard_slice_transition` refused EVERY move out of executed and settled with
-- `no_exit_after_executed` — including executed → settled and settled → printed, the happy
-- chain itself — because the terminality check ran before the matrix lookup. 20 §3 forbids
-- EXITS after executed; the matrix already has no such row. The function below is 0007's
-- with that check moved after the lookup, so it names the forbidden exit and nothing else.
CREATE OR REPLACE FUNCTION market.guard_slice_transition() RETURNS trigger AS $$
DECLARE t market.slice_transition; results jsonb;
BEGIN
  IF OLD.state = NEW.state THEN RETURN NEW; END IF;
  -- 20 §3, the sentence the whole exit table exists to protect.
  IF OLD.state IN ('withdrawn', 'expired', 'refused', 'refunded') THEN
    PERFORM market.refuse('terminal_state', format('the slice already exited at %s', OLD.state));
  END IF;
  SELECT * INTO t FROM market.slice_transition WHERE from_state = OLD.state AND to_state = NEW.state;
  IF NOT FOUND THEN
    -- The matrix has no row leaving executed / settled / printed except the happy chain,
    -- so an unmatched move from those states is exactly the exit 20 §3 forbids.
    IF OLD.state IN ('executed', 'settled', 'printed') THEN
      PERFORM market.refuse('no_exit_after_executed', format('no exit after executed: the slice is at %s (20 §3)', OLD.state));
    END IF;
    PERFORM market.refuse('transition_not_in_matrix', format('%s -> %s is not a legal slice move (20 §3)', OLD.state, NEW.state));
  END IF;
  results := market.guard_slice(t.guard_name, NEW);

  NEW.consent_requested_at := CASE WHEN NEW.state = 'consent_requested' THEN ops.now() ELSE NEW.consent_requested_at END;
  NEW.consented_at         := CASE WHEN NEW.state = 'consented'         THEN ops.now() ELSE NEW.consented_at END;
  NEW.executed_at          := CASE WHEN NEW.state = 'executed'          THEN ops.now() ELSE NEW.executed_at END;
  NEW.settled_at           := CASE WHEN NEW.state = 'settled'           THEN ops.now() ELSE NEW.settled_at END;
  NEW.printed_at           := CASE WHEN NEW.state = 'printed'           THEN ops.now() ELSE NEW.printed_at END;
  IF t.exit_kind = 'exit' THEN
    NEW.exited_at   := ops.now();
    NEW.exit_reason := coalesce(NEW.exit_reason, NEW.state::text);
    NEW.released_at := coalesce(NEW.released_at, ops.now());
  END IF;

  INSERT INTO market.slice_state_event (slice_id, from_state, to_state, at, actor, guard_results)
  VALUES (NEW.id, OLD.state, NEW.state, ops.now(), core.current_user(), results);
  RETURN NEW;
END $$ LANGUAGE plpgsql;


