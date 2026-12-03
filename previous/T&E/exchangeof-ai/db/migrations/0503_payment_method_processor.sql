-- 0503 · market.buyer_payment_method learns the processor that holds it. Owner D-market-buyer (Round 4 · Part 3 ·
-- Stage A, lane L3b; the 05xx range; P3-CONTRACTS "0503 unchanged (L3b payment method processor)").
-- Plan "PART 3", "Payments" (the hosted hops); ADR-0017 §3 decisions 2 and 5; CONNECT LIST rows 17, 18 and 20.
-- Needs 0007 (market.buyer_payment_method, market.listing), 0013 (its RLS), 0023 (the tenant write perimeter).
--
-- WHY. Until Part 3 a payment method was four typed digits and a brand: the app minted a reference itself and asked
-- the mock's rules whether "the processor" would verify it. From here a method exists only because the PROCESSOR holds
-- it: the person leaves for the processor's own page (`/go/payment-method` → Stripe Checkout `mode=setup`, cards and US
-- bank debit; iyzico's checkout form with card storage), adds it there, and comes back (`/back/payment-method`). The
-- app learns what was added by ASKING the processor (`payments.setupSessionStatus`, then `paymentMethodStatus`) — never
-- from the return URL — and records it here (lib/payments/method.ts).
--
--   processor          stripe | iyzico | mock: the processor the hosted session was opened at (lib/payments/processor.ts
--                      chooses it from the route the money will take). NULL on a row recorded before Part 3 (the typed
--                      card, the seeds): such a row is ADOPTED by the mock processor at money time (0610, lane L3a) and
--                      a real processor never collects on it.
--   customer_ref       the payer's customer at the processor (cus_… / an iyzico cardUserKey). The same value is written
--                      on market.processor_party (0610) for (tenant, processor), which is what the money path reads.
--   kind               card | bank_debit, as the processor reports it.
--   state              open      the hosted session was opened and nothing came back yet (the row is the intent);
--                      verified  the processor holds a method it will charge;
--                      pending   held, not chargeable yet (a bank debit waiting for its micro-deposits);
--                      failed    the processor declined it (the mock's `0000`);
--                      expired   the hosted session lapsed unfinished.
--                      NULL exactly when `processor` is NULL (a pre-Part-3 row).
--   session_ref        the processor's hosted session (cs_… / an iyzico checkout token / the mock's ss_…), unique.
--   return_listing_id  the offer whose Buy sheet sent the person out, so `/back/payment-method` lands on that sheet
--                      again ("hop out to the hosted page and back"); NULL from Settings. Orchestrator decision, pending
--                      the founder's line: the plan named five columns, this sixth one carries the way back.
--
-- THE ROW IS THE INTENT. `/go/payment-method` inserts the row `open` and INACTIVE before it asks the processor for a
-- session (deviation 4: the intent before the network), so a person who abandons the processor's page leaves no
-- method "on file" — every reader of a payment method reads `active` rows. The processor's answer makes it active.
-- `processor_ref` is therefore NULL while the row is open or expired, and only then.
--
-- WHO WRITES. The new columns are the PLATFORM's (app_staff, lib/payments/method.ts): 0023's perimeter grants the
-- buyer INSERT on (tenant_id, processor_ref, brand, last4, active) and UPDATE on (active) only, so a buyer session can
-- neither claim a processor's verdict nor name a session. The one tenant UPDATE (`active`, the Remove button) cannot
-- bring an open or expired row to life: `buyer_payment_method_open_inactive` refuses it.
--
-- FRESH vs LIVE. Idempotent (ADD COLUMN IF NOT EXISTS, constraints added only when absent). Existing rows keep every
-- new column NULL and stay valid under every constraint below. No grant, policy, definer, enum or job kind changes.

ALTER TABLE market.buyer_payment_method
  ADD COLUMN IF NOT EXISTS processor         text,
  ADD COLUMN IF NOT EXISTS customer_ref      text,
  ADD COLUMN IF NOT EXISTS kind              text,
  ADD COLUMN IF NOT EXISTS state             text,
  ADD COLUMN IF NOT EXISTS session_ref       text,
  ADD COLUMN IF NOT EXISTS return_listing_id uuid REFERENCES market.listing(id) ON DELETE SET NULL;

-- An open session has no method yet.
ALTER TABLE market.buyer_payment_method ALTER COLUMN processor_ref DROP NOT NULL;

DO $$ BEGIN
  ALTER TABLE market.buyer_payment_method ADD CONSTRAINT buyer_payment_method_processor
    CHECK (processor IS NULL OR processor IN ('stripe', 'iyzico', 'mock'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE market.buyer_payment_method ADD CONSTRAINT buyer_payment_method_kind
    CHECK (kind IS NULL OR kind IN ('card', 'bank_debit'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE market.buyer_payment_method ADD CONSTRAINT buyer_payment_method_state
    CHECK (state IS NULL OR state IN ('open', 'verified', 'pending', 'failed', 'expired'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- A hosted row names its processor and its state; a pre-Part-3 row names neither.
DO $$ BEGIN
  ALTER TABLE market.buyer_payment_method ADD CONSTRAINT buyer_payment_method_hosted_pair
    CHECK ((processor IS NULL) = (state IS NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- The processor's reference is missing only while nothing came back (an open or a lapsed session).
DO $$ BEGIN
  ALTER TABLE market.buyer_payment_method ADD CONSTRAINT buyer_payment_method_ref_present
    CHECK (processor_ref IS NOT NULL OR state IN ('open', 'expired'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- An open or lapsed session is never a method on file (the Remove button's UPDATE of `active` included).
DO $$ BEGIN
  ALTER TABLE market.buyer_payment_method ADD CONSTRAINT buyer_payment_method_open_inactive
    CHECK (state IS NULL OR state NOT IN ('open', 'expired') OR NOT active);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- "Verified" is the processor's word, stamped when it was said.
DO $$ BEGIN
  ALTER TABLE market.buyer_payment_method ADD CONSTRAINT buyer_payment_method_verified_stamped
    CHECK (state IS DISTINCT FROM 'verified' OR verified_at IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE market.buyer_payment_method ADD CONSTRAINT buyer_payment_method_refs_shape
    CHECK ((customer_ref IS NULL OR length(customer_ref) BETWEEN 1 AND 255)
       AND (session_ref IS NULL OR length(session_ref) BETWEEN 1 AND 255));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- One row per hosted session: a second return for the same session finds the row the first one wrote.
CREATE UNIQUE INDEX IF NOT EXISTS buyer_payment_method_session_uniq
  ON market.buyer_payment_method (session_ref) WHERE session_ref IS NOT NULL;

-- The open sessions a return or the re-entry of `/go/payment-method` looks for.
CREATE INDEX IF NOT EXISTS buyer_payment_method_open_idx
  ON market.buyer_payment_method (tenant_id, added_at DESC) WHERE state = 'open';

COMMENT ON COLUMN market.buyer_payment_method.processor IS
  '0503: the processor holding the method (stripe|iyzico|mock); NULL on a pre-Part-3 row, which the mock processor adopts at money time.';
COMMENT ON COLUMN market.buyer_payment_method.state IS
  '0503: open (the hosted session is the intent; inactive) | verified | pending | failed | expired — the processor''s answer, written by the platform (lib/payments/method.ts).';
COMMENT ON COLUMN market.buyer_payment_method.return_listing_id IS
  '0503: the offer whose Buy sheet sent the person to the processor''s page; /back/payment-method lands on that sheet again.';
