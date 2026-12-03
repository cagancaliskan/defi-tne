-- 1204 · the mock processor speaks payments v2. Owner: Round 4 · Part 3 · Stage A, lane L1 (adapter core); the
-- number is the plan's (P3-CONTRACTS: "1204, 1205, 1206 unchanged (L1)"). Plan "PART 3", "Payments"; PART3-PLAN
-- "Payments interface v2"; adapters/types.ts `Payments`; adapters/mock/payments-v2.ts is the state machine.
--
-- What v2 asks of a processor that v1 did not, and therefore what the stand-in must remember:
--   §1  mock.payee_account — the payee's connected account (Stripe Express) / sub-merchant (iyzico): created by
--       `onboardPayee`, its payouts DISABLED until the person finishes the processor's hosted onboarding page (the
--       mock hosted page, app/[locale]/dev/mock-hosted/payee-onboarding), which writes the verified payout account —
--       the account the app's `trusted_payout_account` is written FROM, never from a form.
--   §2  mock.payment_method and mock.setup_session — the payer's stored method, added on the processor's hosted page
--       (`addPaymentMethod` → a session → the hosted page → `setupSessionStatus` names the method). Input-keyed by the
--       last four digits the person types on the mock page, the Stripe test cards' own convention:
--         0000 → the method fails verification (round 3's `instrumentVerifies` rule, now the processor's answer);
--         3155 → collect answers `pending` / `requires_action` (3-D Secure) until the payer finishes `actionLink`;
--         9995 → collect fails `insufficient_funds`;  0002 → collect fails `card_declined`.
--   §3  mock.payment grows the v2 facts: the collect outcome (`collected | pending | failed`), why it waits, the
--       failure code, the payer's customer and method, the payee's account, and how the release went. v1 rows (the
--       walkthrough's, written by `PaymentsV1`) keep the defaults and read exactly as before.
--   §4  mock.balance_tx.account_ref — which connected account a movement belongs to (v2 `balanceTransactions` takes
--       an `accountRef` and a cursor).
--   §5  the production guard, as in 1201 and 1203.
--
-- Not tenant data (the processor's database, standing in): no RLS, the 1201 grants. Idempotent: IF NOT EXISTS
-- throughout, so a re-run is a no-op.

CREATE SCHEMA IF NOT EXISTS mock;

-- ══ §1 · the payee's account at the processor ═══════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS mock.payee_account (
  account_ref       text PRIMARY KEY,
  idempotency_key   text NOT NULL UNIQUE,
  tenant_id         uuid NOT NULL,
  processor         text NOT NULL CHECK (processor IN ('stripe', 'iyzico', 'mock')),
  country           char(2) NOT NULL,
  legal_name        text,
  payouts_enabled   boolean NOT NULL DEFAULT false,
  requirements_due  text[] NOT NULL DEFAULT '{external_account,representative}',
  -- { ref, last4, holderName, country, bankName } once the hosted onboarding wrote it.
  external_account  jsonb,
  onboarded_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT payee_enabled_has_account CHECK (NOT payouts_enabled OR external_account IS NOT NULL)
);

-- ══ §2 · the payer's stored methods and the hosted sessions that add them ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS mock.payment_method (
  method_ref    text PRIMARY KEY,
  customer_ref  text NOT NULL,
  tenant_id     uuid NOT NULL,
  processor     text NOT NULL CHECK (processor IN ('stripe', 'iyzico', 'mock')),
  kind          text NOT NULL CHECK (kind IN ('card', 'bank_debit')),
  brand         text,
  last4         char(4) NOT NULL CHECK (last4 ~ '^[0-9]{4}$'),
  state         text NOT NULL CHECK (state IN ('verified', 'pending', 'failed')),
  created_at    timestamptz NOT NULL DEFAULT ops.now()
);
CREATE INDEX IF NOT EXISTS mock_payment_method_customer_idx ON mock.payment_method (customer_ref);

CREATE TABLE IF NOT EXISTS mock.setup_session (
  session_ref      text PRIMARY KEY,
  idempotency_key  text NOT NULL UNIQUE,
  customer_ref     text NOT NULL,
  tenant_id        uuid NOT NULL,
  processor        text NOT NULL CHECK (processor IN ('stripe', 'iyzico', 'mock')),
  methods          text[] NOT NULL,
  state            text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'complete', 'expired')),
  method_ref       text REFERENCES mock.payment_method (method_ref),
  return_url       text NOT NULL,
  cancel_url       text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT ops.now(),
  completed_at     timestamptz,
  CONSTRAINT setup_session_complete_has_method CHECK ((state = 'complete') = (method_ref IS NOT NULL))
);

-- ══ §3 · the v2 facts on a payment ═══════════════════════════════════════════════════════════════════════════════
-- `state` (market.settlement_state) stays the processor ledger's word for a COLLECTED payment; a pending or failed
-- collect is said by `collect_state`, and `collected_at` is then the instant of the attempt.
-- `IF EXISTS` and `to_regclass` throughout §3–§4: in a production run 1201 has already dropped the schema, this file
-- re-creates it empty, and the ALTERs must find nothing to do rather than fail (§5 then drops it again).
ALTER TABLE IF EXISTS mock.payment
  ADD COLUMN IF NOT EXISTS collect_state  text NOT NULL DEFAULT 'collected',
  ADD COLUMN IF NOT EXISTS pending_why    text,
  ADD COLUMN IF NOT EXISTS failure_code   text,
  ADD COLUMN IF NOT EXISTS processor      text,
  ADD COLUMN IF NOT EXISTS payer_customer text,
  ADD COLUMN IF NOT EXISTS payer_method   text,
  ADD COLUMN IF NOT EXISTS payee_account  text,
  ADD COLUMN IF NOT EXISTS release_state  text,
  ADD COLUMN IF NOT EXISTS refund_amount  numeric(20,6);

DO $$
BEGIN
  IF to_regclass('mock.payment') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_collect_state_check' AND conrelid = to_regclass('mock.payment')) THEN
    ALTER TABLE mock.payment
      ADD CONSTRAINT payment_collect_state_check CHECK (collect_state IN ('collected', 'pending', 'failed')),
      ADD CONSTRAINT payment_pending_why_check CHECK ((collect_state = 'pending') = (pending_why IS NOT NULL) AND (pending_why IS NULL OR pending_why IN ('processing', 'requires_action'))),
      ADD CONSTRAINT payment_failure_code_check CHECK ((collect_state = 'failed') = (failure_code IS NOT NULL)),
      ADD CONSTRAINT payment_release_state_check CHECK (release_state IS NULL OR release_state IN ('released', 'pending')),
      ADD CONSTRAINT payment_refund_amount_check CHECK (refund_amount IS NULL OR (refund_amount > 0 AND refund_amount <= amount));
  END IF;
END $$;

-- ══ §4 · the account a movement belongs to ═══════════════════════════════════════════════════════════════════════
ALTER TABLE IF EXISTS mock.balance_tx ADD COLUMN IF NOT EXISTS account_ref text;
DO $$
BEGIN
  IF to_regclass('mock.balance_tx') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS mock_balance_tx_account_idx ON mock.balance_tx (account_ref, at, id);
  END IF;
END $$;

-- 1201's default privileges already reach a table app_migrator creates in mock; said here too, as 1203 does.
GRANT SELECT, INSERT, UPDATE, DELETE ON mock.payee_account, mock.payment_method, mock.setup_session TO app_login;

-- ══ §5 · the production guard (1201) ═════════════════════════════════════════════════════════════════════════════
DO $$
BEGIN
  IF coalesce(current_setting('app.env', true), '') = 'production' THEN
    DROP SCHEMA mock CASCADE;
    RAISE NOTICE 'mock schema dropped: app.env = production (1204_mock_payments_v2.sql)';
  END IF;
END $$;
