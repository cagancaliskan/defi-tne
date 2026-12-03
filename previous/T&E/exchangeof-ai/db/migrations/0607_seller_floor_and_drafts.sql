-- 0607 · the seller's signed floor binds a Mode 1 match, and a draft can be discarded
-- (SECURITY-R2 SEC2-004, SEC2-038; founder default (a) for Q-SEC2-004). Owner SEC2-L4 (E-transfers'
-- 06xx range). Needs 0007 (market.listing, market.match, market.refuse, the listing matrix) and
-- 0906 (the screen basis the wizard stores). No 0014 object is touched, so no `reapply-after` line.
--
-- WHAT THIS FILE DOES.
--   §1 market.listing.seller_floor_price — the "Lowest price you accept" a desk (Mode 1) or RFQ
--      (Mode 2) seller enters on Sell screen 2 and signs on screen 3. It used to live only inside
--      `screen_basis.screenedPrice` and bound nothing: the desk matched below it (probe P2: a floor
--      of 110 matched at 90). The platform writes it ONCE, in the staff transaction that writes the
--      band (lib/actions/market-seller/wizard.ts `screenStep`, under `screen_band IS NULL`); a seller
--      session holds no INSERT or UPDATE on it (0023's column lists do not name it).
--   §2 a backfill from `screen_basis->>'screenedPrice'` for every live desk or RFQ listing that was
--      screened before this file (intake to listed; an exited listing has nothing left to bind).
--   §3 a BEFORE INSERT/UPDATE trigger on market.match: a match on a Mode 1 listing below the floor
--      is refused `below_seller_floor`. createMatch refuses first, with no number (ADR-18: the desk
--      is told only that the seller does not accept the price); this is the backstop. RFQ prices
--      are the seller's own, quote by quote, and are not floored.
--   §4 `intake → withdrawn` (exit, guard `free`): the seller discards a draft it will not finish,
--      and its units stop counting against the listing cap (SEC2-038; 08 §2.3). The matrix's
--      source is domain/lifecycle LISTING_TRANSITIONS, which gains the same row (tests/db/
--      transitions.test.ts compares the two).
--
-- Every statement is idempotent (ADD COLUMN IF NOT EXISTS, a WHERE … IS NULL backfill, CREATE OR
-- REPLACE, DROP … IF EXISTS before CREATE, ON CONFLICT DO NOTHING). The one new function is an
-- invoker with a pinned search_path, like 0007's corridor trigger beside it: a role that cannot
-- read the listing cannot insert a match on it either (the corridor trigger refuses first).

-- ══ §1 · the floor ══════════════════════════════════════════════════════════════════════════
ALTER TABLE market.listing ADD COLUMN IF NOT EXISTS seller_floor_price numeric(20,10);

COMMENT ON COLUMN market.listing.seller_floor_price IS
  'SECURITY-R2 SEC2-004: the lowest price per unit the seller accepts, in the settlement currency — entered on Sell screen 2, printed in and signed with the seller slice schedule, written once by the platform with the screen. A Mode 1 match below it is refused (below_seller_floor). Never shown to the desk or a buyer (ADR-18). NULL for posted offers, whose ask is the price.';

-- ══ §2 · the backfill ═══════════════════════════════════════════════════════════════════════
UPDATE market.listing
   SET seller_floor_price = (screen_basis->>'screenedPrice')::numeric(20,10)
 WHERE seller_floor_price IS NULL
   AND price_mode_at_listing IN ('desk', 'rfq')
   AND state IN ('intake', 'attested', 'kyb_cleared', 'consent_precheck', 'listed')
   AND screen_basis IS NOT NULL
   AND jsonb_typeof(screen_basis) = 'object'
   AND (screen_basis->>'screenedPrice') ~ '^-?[0-9]{1,10}(\.[0-9]{1,10})?$';

-- ══ §3 · the match backstop ═════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION market.assert_match_seller_floor() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE
  v_mode  text;
  v_floor numeric;
BEGIN
  SELECT l.price_mode_at_listing::text, l.seller_floor_price
    INTO v_mode, v_floor
    FROM market.listing l
   WHERE l.id = NEW.listing_id;
  IF v_mode = 'desk' AND v_floor IS NOT NULL AND NEW.price_per_unit < v_floor THEN
    -- No number in the message: the refusal travels back to the desk (ADR-18).
    PERFORM market.refuse('below_seller_floor', 'the seller does not accept this price (20 §4 Mode 1; SEC2-004)');
  END IF;
  RETURN NEW;
END
$fn$;

COMMENT ON FUNCTION market.assert_match_seller_floor() IS
  '0607 (SEC2-004): a Mode 1 match is never below the floor the seller signed. The backstop behind createMatch''s own refusal.';

REVOKE ALL ON FUNCTION market.assert_match_seller_floor() FROM PUBLIC;

DROP TRIGGER IF EXISTS match_seller_floor ON market.match;
CREATE TRIGGER match_seller_floor
  BEFORE INSERT OR UPDATE OF price_per_unit, listing_id ON market.match
  FOR EACH ROW EXECUTE FUNCTION market.assert_match_seller_floor();

-- ══ §4 · a draft the seller discards ════════════════════════════════════════════════════════
-- `free`: market.guard_listing answers the guard with no condition (0007), as for listed →
-- withdrawn. The exit stamps exited_at and exit_reason = 'withdrawn' (guard_listing_transition).
INSERT INTO market.listing_transition (from_state, to_state, exit_kind, guard_name) VALUES
  ('intake', 'withdrawn', 'exit', 'free')
ON CONFLICT DO NOTHING;
