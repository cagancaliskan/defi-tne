-- 0402 · selling without the second person: the listing guard, the provenance hold, and the
-- commitment check an offer carries (Round 3 · Stage 4, plan 3a/3b; founder, 9 Oct 2026: "every
-- paperwork step goes"). Owner: market guards (C-market-seller's 04xx range). Needs 0005
-- (register.commitment), 0007 (market.listing, market.guard_listing, market.refuse,
-- market.has_fresh_attestation, market.seller_is_suspended), 0009 + 0900 (the provenance
-- declaration and its decision columns — read at CALL time by plpgsql, so a fresh database that
-- applies this file before 0900 is fine). No 0014 object is touched, so no `reapply-after` line.
--
-- WHAT THIS FILE DOES.
--   §1 market.guard_listing is 0007's function with two edits, everything else byte-for-byte:
--      (a) `g_attested` loses the source-document clause (`commitment_unevidenced`) and the
--          verified clause (`commitment_unverified`). A listing no longer waits for the Order Form
--          or for a second person's verification. The fresh provider poll stays (08 §2.5): it is
--          the automatic ownership check, and every later guard still asks for it again.
--          What replaced the person is an automatic check of the committed rate against the
--          instrument's list rate, made by the application before the offer exists
--          (lib/actions/market-seller/rules.ts `committedRateCheck`, refusal
--          `committed_rate_out_of_range`, remedy "Ask us to check"); a verified commitment skips it.
--      (b) `g_listed` gains the hold `provenance_review_pending`: an offer whose source declaration
--          went to compliance does not reach the market until compliance clears it. The hold is
--          keyed on the REVIEW'S OUTCOME (`decision`, 0900), not on how the review was opened:
--            open   = the declaration routes to review (`manual_review`, read at call time, so
--                     0913 widening that generated column to the dispute / not-permitted /
--                     pledged answers and a note widens this hold with it — plpgsql takes no
--                     dependency on the column) or it already carries a decision;
--            passes = `decision = 'cleared'`.
--          A declaration that needs no review and carries no decision does not hold. A `rejected`
--          decision holds too (compliance's rejection also ends the offer, provenance.ts SEC2-038;
--          this is the backstop for an offer it could not end).
--   §2 market.listing.commitment_check — THE CONTRACT between the seller side and the index:
--      'verified' when the commitment was verified by a person when the offer was made, 'auto'
--      when only the automatic check stood behind it. Derived by the database at INSERT from the
--      commitment's `data_quality` (§3), never written by a session: 0023 gives the seller no
--      INSERT or UPDATE on it, and §3 refuses any change after the insert. The index intake holds
--      an 'auto' trade's price out of the series until the commitment is verified (lane C, 1004).
--      Existing rows default to 'verified' (every row past `intake` passed the old g_attested,
--      which required verification); a live row still at `intake` on a commitment that is not
--      verified today is backfilled to 'auto'.
--   §3 market.derive_commitment_check() — BEFORE INSERT: the value from the commitment the
--      listing names, read as the invoker; a commitment the inserting session cannot read is
--      'auto' (fail closed: an unknown check is not a person's check). BEFORE UPDATE: the value
--      never changes — it records what stood behind the offer when it was signed.
--
-- The TypeScript mirrors move with this file: domain/lifecycle/guards.ts (`gAttested`, `gListed`)
-- and lib/actions/lifecycle/guards.ts (the loaders and GUARD_REASON); lib/db/schema/market.ts
-- mirrors §2. Every statement is idempotent (CREATE OR REPLACE, ADD COLUMN IF NOT EXISTS, a
-- guarded CHECK, a predicate backfill, DROP TRIGGER IF EXISTS before CREATE).

-- ══ §1 · the listing guard ═════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION market.guard_listing(g text, l market.listing) RETURNS jsonb AS $$
DECLARE
  c register.commitment;
  r market.instrument_rule;
  res jsonb := jsonb_build_object('guard', g, 'at', ops.now());
  ok boolean;
BEGIN
  SELECT * INTO c FROM register.commitment WHERE id = l.commitment_id;
  SELECT * INTO r FROM market.instrument_rule WHERE id = l.instrument_rule_id;

  IF g = 'free' THEN
    RETURN res;

  ELSIF g = 'g_attested' THEN
    -- 0402 (a): the fresh poll only. The Order Form and the second person no longer gate a listing.
    IF NOT market.has_fresh_attestation(l.id) THEN
      PERFORM market.refuse('attestation_stale', 'no attestation_poll with result=ok in the last 24 hours (08 §2.5)');
    END IF;

  ELSIF g = 'g_kyb' THEN
    IF l.seller_kyb_tier < 'T2' THEN
      PERFORM market.refuse('kyb_failed', 'a seller is T2 or above (08 §2.1)');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM compliance.trusted_payout_account t WHERE t.tenant_id = l.tenant_id AND t.active) THEN
      PERFORM market.refuse('no_trusted_payout_account', 'no active trusted payout account in the seller''s own name (08 §6)');
    END IF;

  ELSIF g = 'g_precheck' THEN
    IF r.refused_in_writing THEN
      PERFORM market.refuse('class_refused_in_writing', 'the provider has refused this class in writing (19 §2)');
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM market.consent_authority a
       WHERE a.provider = r.provider AND (a.instrument IS NULL OR a.instrument = r.instrument) AND a.active
    ) THEN
      PERFORM market.refuse('authority_unknown', 'no active consent authority on the register for this provider (19 §5)');
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM compliance.provenance_declaration d WHERE d.listing_id = l.id AND NOT d.from_credit_broker
    ) THEN
      PERFORM market.refuse('provenance_missing', 'a signed provenance declaration is required, and never from a credit broker (08 §2.3)');
    END IF;
    IF r.consent_cycle_days_p50 IS NULL AND (l.expires_on - ops.today()) < 120 THEN
      PERFORM market.refuse('term_too_short', 'until the consent cycle is measured we work only on commitments with 120+ days left (20 §3)');
    END IF;
    IF r.consent_cycle_days_p50 IS NOT NULL AND l.transfer_by IS NOT NULL
       AND l.transfer_by > (l.expires_on - r.consent_cycle_days_p50) THEN
      PERFORM market.refuse('transfer_by_too_late', 'transfer_by leaves less than the measured consent cycle before expiry');
    END IF;

  ELSIF g = 'g_listed' THEN
    IF l.corridor_status IS DISTINCT FROM 'open' THEN
      PERFORM market.refuse('corridor_empty', 'the corridor is empty: there is no price that helps both sides (20 §5)');
    END IF;
    IF l.screen_band IS NULL THEN
      PERFORM market.refuse('not_screened', 'the listing has not been screened (08 §2.4, ADR-02)');
    END IF;
    IF l.screen_band = 'red' THEN
      PERFORM market.refuse('stolen_inventory_red', 'the screen returned red (08 §2.4)');
    END IF;
    IF l.screen_band = 'amber' THEN
      SELECT EXISTS (SELECT 1 FROM compliance.screen_review s WHERE s.listing_id = l.id AND s.outcome = 'approved') INTO ok;
      IF NOT ok THEN
        PERFORM market.refuse('amber_review_pending', 'an amber band is held until a four-business-hour review approves it (08 §2.4)');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM compliance.distress_attestation d WHERE d.listing_id = l.id) THEN
        PERFORM market.refuse('distress_attestation_missing', 'an amber listing needs a signed distress attestation (08 §2.4)');
      END IF;
    END IF;
    -- 0402 (b): a source declaration under review holds the offer until compliance clears it.
    IF EXISTS (
      SELECT 1 FROM compliance.provenance_declaration d
       WHERE d.listing_id = l.id
         AND (d.manual_review OR d.decision IS NOT NULL)
         AND d.decision IS DISTINCT FROM 'cleared'
    ) THEN
      PERFORM market.refuse('provenance_review_pending', 'the source declaration is waiting for compliance''s review (08 §2.3)');
    END IF;
    IF NOT market.has_fresh_attestation(l.id) THEN
      PERFORM market.refuse('attestation_stale', 'a fresh attestation poll is required to enter listed (08 §2.5)');
    END IF;
    IF market.seller_is_suspended(l.tenant_id) THEN
      PERFORM market.refuse('seller_suspended', 'the seller is suspended (08 §3.4)');
    END IF;

  ELSIF g = 'g_rejected' THEN
    IF l.exit_reason IS NULL OR l.exit_reason NOT IN (
      -- domain/lifecycle REJECTED_REASON_CODES is the source: integrity.md's seven plus the
      -- three the listability trigger and the precheck guard can produce.
      'attestation_failed', 'kyb_failed', 'class_refused_in_writing', 'authority_unknown',
      'stolen_inventory_red', 'corridor_empty', 'credit_broker',
      'promotional', 'unverified_commitment', 'under_120_days'
    ) THEN
      PERFORM market.refuse('rejection_reason_unknown', 'a rejection carries one of the documented reason codes (20 §3; domain/lifecycle)');
    END IF;

  ELSIF g = 'g_listing_expired' THEN
    IF l.transfer_by IS NULL OR ops.today() <= l.transfer_by THEN
      PERFORM market.refuse('not_yet_expired', 'transfer_by has not passed (20 §3)');
    END IF;

  ELSE
    PERFORM market.refuse('guard_unknown', format('no guard named %s', g));
  END IF;

  RETURN res || jsonb_build_object('passed', true);
END $$ LANGUAGE plpgsql;

COMMENT ON FUNCTION market.guard_listing(text, market.listing) IS
  '0007, 0402: the listing entry guards. 0402 took the source-document and verified clauses out of g_attested (selling does not wait for the second person, founder 9 Oct 2026) and added the provenance_review_pending hold to g_listed. Mirrored by domain/lifecycle/guards.ts and lib/actions/lifecycle/guards.ts.';

-- ══ §2 · the commitment check an offer carries ══════════════════════════════════════════════
ALTER TABLE market.listing ADD COLUMN IF NOT EXISTS commitment_check text NOT NULL DEFAULT 'verified';

DO $$ BEGIN
  ALTER TABLE market.listing ADD CONSTRAINT listing_commitment_check_values
    CHECK (commitment_check IN ('verified', 'auto'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMENT ON COLUMN market.listing.commitment_check IS
  '0402 (plan 3a/3b): what stood behind the offer when it was made — ''verified'' (a person verified the commitment) or ''auto'' (only the automatic committed-rate check). Derived at INSERT from register.commitment.data_quality by market.derive_commitment_check(); never written by a session and never changed after. The index intake holds an ''auto'' trade''s price out of the series until the commitment is verified.';

-- A draft still at intake on a commitment that is not verified today would have met the old
-- g_attested; it now goes on, so it says what stands behind it. Runs before §3's trigger exists.
UPDATE market.listing l
   SET commitment_check = 'auto'
  FROM register.commitment c
 WHERE c.id = l.commitment_id
   AND l.state = 'intake'
   AND c.data_quality <> 'verified'
   AND l.commitment_check = 'verified';

-- ══ §3 · derived once, never changed ═══════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION market.derive_commitment_check() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE
  dq text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT c.data_quality::text INTO dq FROM register.commitment c WHERE c.id = NEW.commitment_id;
    NEW.commitment_check := CASE WHEN dq = 'verified' THEN 'verified' ELSE 'auto' END;
    RETURN NEW;
  END IF;
  IF NEW.commitment_check IS DISTINCT FROM OLD.commitment_check THEN
    PERFORM market.refuse('commitment_check_frozen', 'the commitment check is what stood behind the offer when it was made; it never changes (plan 3a)');
  END IF;
  RETURN NEW;
END $fn$;

COMMENT ON FUNCTION market.derive_commitment_check() IS
  '0402: market.listing.commitment_check from the commitment''s data_quality at INSERT (a commitment the session cannot read is ''auto''); refuses any later change (commitment_check_frozen).';

DROP TRIGGER IF EXISTS listing_commitment_check ON market.listing;
CREATE TRIGGER listing_commitment_check
  BEFORE INSERT OR UPDATE OF commitment_check ON market.listing
  FOR EACH ROW EXECUTE FUNCTION market.derive_commitment_check();
