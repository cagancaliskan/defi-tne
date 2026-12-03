-- 0910 · the red ladder, once, in the database (SECURITY-R2 SEC2-008; 08 §2.4; founder default Q5).
-- Owner SEC2-L4 (the compliance range 09xx). Needs 0906 (compliance.screen_attempt), 0009
-- (compliance.sanction_event), 0011 (ops.internal_alert) and 0907 (app_compliance's case
-- perimeter). No 0014 object is touched.
--
-- THE DEFECT. The ladder lived in TypeScript, twice (the wizard's screen and the ask update), and
-- counted only `surface = 'listing'`: a seller could quote red on every request it saw and never
-- reach the re-audit or the suspension (probe P1: five red quotes, no sanction row). It counted in
-- a READ COMMITTED staff transaction with no lock, and fired only at exactly 3 and exactly 5, so
-- two red screens at once from 3 both read 4 and the suspension never fired (probe P4b). And the
-- wizard told the seller its running count.
--
-- THE FIX. One AFTER INSERT trigger on the append-only attempt log, whoever writes the attempt:
--   · a red on the `listing` or `quote` surface takes the seller's ladder lock
--     (pg_advisory_xact_lock on 'red_ladder:<tenant>'), then counts the seller's red attempts on
--     both surfaces in thirty days on the business clock (compliance.red_ladder_reds);
--   · five or more, and no open suspension of the seller → one `suspended` row
--     (red_band_five_in_30_days), which market.party_trading_blocked reads;
--   · otherwise three or more, and no open re-audit in the window → one `observation` row
--     (red_band_three_in_30_days_provenance_reaudit);
--   · a `desk_mode1` red is a price the DESK chose, so it is not counted against the seller
--     (founder default Q5): it pages compliance instead — one `ops.internal_alert` titled
--     `desk_mode1_red`, a title on SEC2-014's compliance-only list (0911).
-- The lock is taken after the row is inserted and before the count, so the second of two
-- concurrent reds waits for the first to commit and then counts both (READ COMMITTED: the count
-- is a new statement with a new snapshot). "At least", never "exactly": a count that moved from 4
-- to 6 still suspends, and a sixth red while suspended adds nothing.
--
-- §3 grants compliance the provenance decision it could never write (SEC2-038's rejection path).
--
-- The trigger function is SECURITY DEFINER (owned by app_migrator, NOBYPASSRLS; it writes through
-- migrator_all), search_path pinned, EXECUTE for no role; tests/db/definer-catalog.test.ts pins it.
-- compliance.red_ladder_reds is an invoker (app_staff reads the log; app_compliance inherits), so
-- the compliance ladder page can count exactly what the trigger counts.

-- ══ §1 · the count ══════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION compliance.red_ladder_reds(p_tenant uuid) RETURNS integer
LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp AS $fn$
  SELECT count(*)::integer
    FROM compliance.screen_attempt a
   WHERE a.tenant_id = p_tenant
     AND a.band = 'red'
     AND a.surface IN ('listing', 'quote')
     AND a.attempted_at >= ops.now() - interval '30 days'
$fn$;

COMMENT ON FUNCTION compliance.red_ladder_reds(uuid) IS
  '0910 (SEC2-008; 08 §2.4): the seller''s red price screens in the last thirty days on the business clock, listing and quote surfaces together. A desk Mode 1 red is not the seller''s and is not counted.';

REVOKE ALL ON FUNCTION compliance.red_ladder_reds(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION compliance.red_ladder_reds(uuid) TO app_staff;

-- ══ §2 · the step ═══════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION compliance.red_ladder_step() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE
  v_reds     integer;
  v_evidence jsonb;
BEGIN
  IF NEW.band IS DISTINCT FROM 'red' THEN
    RETURN NULL;
  END IF;

  IF NEW.surface = 'desk_mode1' THEN
    -- The desk chose this price; the seller's ladder does not move. Compliance is told.
    INSERT INTO ops.internal_alert (severity, title, body, subject_ref)
    VALUES (2, 'desk_mode1_red',
            'A desk Mode 1 price screened red and was refused. It does not count on the seller''s ladder; the attempt is on file for review.',
            'screen_attempt:' || NEW.id::text);
    RETURN NULL;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('red_ladder:' || NEW.tenant_id::text, 0));
  v_reds := compliance.red_ladder_reds(NEW.tenant_id);
  v_evidence := jsonb_build_object(
    'rule', '08 §2.4',
    'surface', NEW.surface,
    'listing_id', NEW.listing_id,
    'quote_id', NEW.quote_id,
    'screen_attempt_id', NEW.id,
    'reds_in_30_days', v_reds);

  IF v_reds >= 5 THEN
    IF NOT EXISTS (
      SELECT 1 FROM compliance.sanction_event e
       WHERE e.tenant_id = NEW.tenant_id
         AND e.step IN ('suspended', 'delisted')
         AND e.lifted_at IS NULL
    ) THEN
      INSERT INTO compliance.sanction_event (tenant_id, step, trigger, evidence)
      VALUES (NEW.tenant_id, 'suspended', 'red_band_five_in_30_days', v_evidence);
    END IF;
  ELSIF v_reds >= 3 THEN
    IF NOT EXISTS (
      SELECT 1 FROM compliance.sanction_event e
       WHERE e.tenant_id = NEW.tenant_id
         AND e.step = 'observation'
         AND e.trigger = 'red_band_three_in_30_days_provenance_reaudit'
         AND e.lifted_at IS NULL
         AND e.at >= ops.now() - interval '30 days'
    ) THEN
      INSERT INTO compliance.sanction_event (tenant_id, step, trigger, evidence)
      VALUES (NEW.tenant_id, 'observation', 'red_band_three_in_30_days_provenance_reaudit', v_evidence);
    END IF;
  END IF;
  RETURN NULL;
END
$fn$;

COMMENT ON FUNCTION compliance.red_ladder_step() IS
  '0910 (SEC2-008; 08 §2.4): the one red ladder. Serialised per seller; three reds in thirty days open the provenance re-audit, five suspend; a desk Mode 1 red pages compliance instead.';

REVOKE ALL ON FUNCTION compliance.red_ladder_step() FROM PUBLIC;

DROP TRIGGER IF EXISTS screen_attempt_red_ladder ON compliance.screen_attempt;
CREATE TRIGGER screen_attempt_red_ladder
  AFTER INSERT ON compliance.screen_attempt
  FOR EACH ROW EXECUTE FUNCTION compliance.red_ladder_step();

-- ══ §3 · the provenance decision compliance records (SEC2-038) ══════════════════════════════
-- /compliance/provenance (lib/actions/compliance/provenance.ts) writes the manual-review decision
-- as the compliance function (app_compliance, 0907), and neither app_compliance nor app_staff held
-- UPDATE on the four decision columns (0900 added them; no grant followed), so every decision
-- failed with 42501 and a refused declaration never ended its offer. Compliance alone decides:
-- app_staff (the desk) keeps no write here, and 0907 already keeps reviewed_by and decision_note
-- out of its reads. The action writes a decision once (`WHERE decision IS NULL`).
GRANT UPDATE (decision, decision_note, reviewed_by, reviewed_at) ON compliance.provenance_declaration TO app_compliance;
