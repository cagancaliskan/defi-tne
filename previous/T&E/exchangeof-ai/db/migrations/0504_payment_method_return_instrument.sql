-- 0504 · market.buyer_payment_method remembers the Ask sheet that sent the person out. Owner D-market-buyer (Round 4 ·
-- Part 3 · Stage A, the SEAMS lane, item 4; the 05xx range, the next free number after 0503).
-- Plan "PART 3", "Payments" (the hosted hops: "hop out to the hosted page and back"); ADR-0017 §3 decision 2.
-- Needs 0003 (market.instrument_kind), 0503 (the hosted columns and return_listing_id).
--
-- WHY. 0503 carries the way back for a hop that started on an offer's Buy sheet (`return_listing_id`). The
-- Ask-for-prices sheet is keyed by INSTRUMENT, not by an offer (`/market?i=<instrument>&sheet=ask`), so its card step
-- could carry no listing and `/back/payment-method` landed on Settings › Payments. This column is that sheet's way back:
-- `/go/payment-method?id=<instrument>` (from the Ask sheet) writes it on the intent row, and the return lands on the Ask
-- sheet for that instrument again (lib/payments/doors.ts `backPaymentMethod`). It is a landing only — the method's
-- processor is the payer's own (no offer is routed on an Ask), exactly as from Settings.
--
--   return_instrument   the instrument whose Ask sheet sent the person out; NULL from Settings or a Buy sheet.
--
-- One way back: a row names an offer or an instrument, never both. Platform-written like 0503's columns (app_staff,
-- lib/payments/method.ts); 0023's tenant perimeter grants the buyer no column here. Idempotent; existing rows keep NULL.
-- No grant, policy, definer, enum value or job kind changes.

ALTER TABLE market.buyer_payment_method
  ADD COLUMN IF NOT EXISTS return_instrument market.instrument_kind;

DO $$ BEGIN
  ALTER TABLE market.buyer_payment_method ADD CONSTRAINT buyer_payment_method_one_way_back
    CHECK (return_listing_id IS NULL OR return_instrument IS NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMENT ON COLUMN market.buyer_payment_method.return_instrument IS
  '0504: the instrument whose Ask sheet sent the person to the processor''s page; /back/payment-method lands on that sheet again.';
