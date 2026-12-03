-- 1004 · the held-offer job and the index intake hold (Round 3 · Stage 4, plan 3a/3b; founder,
-- 9 Oct 2026: "every paperwork step goes"; "mostly full-autonomous"). Owner I-admin (the 10xx ops
-- range: job kinds), for lane C. Needs 0007 (market.listing), 0008 (index.market_reference),
-- 0402 (market.listing.commitment_check) and 0005 (register.commitment.data_quality) — the two
-- functions below read them at CALL time (plpgsql / sql bodies are not bound at CREATE).
--
-- WHAT THIS FILE DOES.
--   §1 a job-kind slot for `listing_advance` (lib/jobs/listing-advance.ts), so it is queued,
--      recorded in ops.job_run and run by `pnpm clock advance` like every other job (ADR-17).
--      Appended, never inserted: domain/enums.ts JOB_KIND is the single source and
--      tests/db/enums.test.ts compares label ORDER — which is why this is 1004 and not lower: it
--      follows 1002's `retention`. ONE value per migration (Stage 5's `evidence_assembly` is
--      1005). The value is not used in this file, so the migration's own transaction is enough.
--
--   §2 THE INDEX INTAKE HOLD. Selling no longer waits for a person to verify the commitment
--      (0402): an offer made on a commitment only the automatic committed-rate check stands
--      behind carries `market.listing.commitment_check = 'auto'`. Its trade still settles and is
--      still printed, but its price is not a series input until the commitment is verified —
--      the index must not lean on a rate nobody has checked (04 §8.2; 20 §5 (ii)'s hold, a new
--      reason). The hold is taken AT THE PRINT, inside `market.print()`'s own transaction, by a
--      BEFORE INSERT trigger on index.market_reference: the print and its hold are one write, so
--      no recompute can ever see the price unheld, and no path that writes a print can skip it.
--      It fires only on a print that names a listing (`is_print AND listing_id IS NOT NULL`) whose
--      `commitment_check = 'auto'` AND whose commitment is still not verified at that moment —
--      a commitment verified between the offer and the print has nothing left to wait for.
--        hold_reason   'commitment_unverified', or 'commitment_unverified,outlier_band' when the
--                      row arrives already held for the outlier band; a row already held for any
--                      other (free-text) reason keeps that reason — it is held either way and an
--                      administrator decides it.
--      lib/actions/index/intake.ts (`acceptIntakeAction`) reads the hold back from the reference
--      row it already reads, answers `accepted_held`, audits `index.point.hold` with the reason
--      code, and adds `outlier_band` to the reason when the band hold applies as well.
--      app_index never reads market.listing or register.* for this (ADR-10: nothing here widens
--      the market-side window of 0012/0701): the trigger runs as its owner.
--
--   §3 THE RELEASE. `index.release_commitment_holds()` lifts every commitment hold whose
--      commitment is now verified (`register.commitment.data_quality = 'verified'` — 0402: the
--      listing's own column is frozen and never flips) and returns each row it touched. A row held
--      for the band as well stays held, now for `outlier_band` alone; a released row's reason
--      reads 'released: commitment_verified', as an administrator's release reads 'released: …'
--      (lib/actions/index/reference.ts). Called by the `listing_advance` job in an app_index
--      session (the index's own rows are written by the index's own role) — the simplest home:
--      the job already runs hourly for the market side, and the release needs no person. It
--      takes no argument, so the caller chooses only WHEN the rule is applied, never what it says.
--
-- Definer discipline (tests/db/definer-catalog.test.ts, A-LP8): both functions are SECURITY
-- DEFINER, owned by app_migrator (whose `migrator_all` policy from 0013 reads market.listing and
-- register.commitment), search_path pinned to pg_catalog, pg_temp with every name qualified, no
-- EXECUTE for PUBLIC; the trigger function is called by no role, the release by app_index only.
-- No table or column is added (the Drizzle enum mirror, lib/db/schema/enums.ts, carries the new
-- label). Every statement is idempotent.

-- ══ §1 · the job kind ══════════════════════════════════════════════════════════════════════
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'listing_advance';

-- ══ §2 · the hold, taken at the print ═══════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION index.hold_unchecked_commitment_print() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
BEGIN
  IF NEW.is_print AND NEW.listing_id IS NOT NULL AND EXISTS (
    SELECT 1
      FROM market.listing l
      JOIN register.commitment c ON c.id = l.commitment_id
     WHERE l.id = NEW.listing_id
       AND l.commitment_check = 'auto'
       AND c.data_quality IS DISTINCT FROM 'verified'
  ) THEN
    IF NOT NEW.held_for_review THEN
      NEW.hold_reason := 'commitment_unverified';
    ELSIF NEW.hold_reason = 'outlier_band' THEN
      NEW.hold_reason := 'commitment_unverified,outlier_band';
    END IF;
    NEW.held_for_review := true;
  END IF;
  RETURN NEW;
END $fn$;

COMMENT ON FUNCTION index.hold_unchecked_commitment_print() IS
  '1004 (plan 3a/3b): a print of an offer made on an unverified commitment (market.listing.commitment_check = ''auto'', commitment still not verified) is held out of the series inputs at insert, reason ''commitment_unverified''. Released by index.release_commitment_holds() once the commitment is verified. Called by no role.';

REVOKE ALL ON FUNCTION index.hold_unchecked_commitment_print() FROM PUBLIC;

DROP TRIGGER IF EXISTS market_reference_commitment_hold ON index.market_reference;
CREATE TRIGGER market_reference_commitment_hold
  BEFORE INSERT ON index.market_reference
  FOR EACH ROW EXECUTE FUNCTION index.hold_unchecked_commitment_print();

-- ══ §3 · the release, once a person has verified the commitment ═════════════════════════════
CREATE OR REPLACE FUNCTION index.release_commitment_holds()
RETURNS TABLE (reference_id uuid, still_held boolean)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
  UPDATE index.market_reference r
     SET held_for_review = (r.hold_reason <> 'commitment_unverified'),
         hold_reason = CASE r.hold_reason
                         WHEN 'commitment_unverified' THEN 'released: commitment_verified'
                         ELSE 'outlier_band'
                       END
   WHERE r.held_for_review
     AND r.is_print
     AND r.hold_reason IN ('commitment_unverified', 'commitment_unverified,outlier_band')
     AND EXISTS (
       SELECT 1
         FROM market.listing l
         JOIN register.commitment c ON c.id = l.commitment_id
        WHERE l.id = r.listing_id
          AND c.data_quality = 'verified'
     )
  RETURNING r.id, r.held_for_review;
$fn$;

COMMENT ON FUNCTION index.release_commitment_holds() IS
  '1004 (plan 3a/3b): lifts the commitment hold of every print whose commitment is now verified (register.commitment.data_quality); a row also held for the outlier band stays held for that alone. Returns each row touched. Run by the listing_advance job as app_index.';

REVOKE ALL ON FUNCTION index.release_commitment_holds() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION index.release_commitment_holds() TO app_index;
