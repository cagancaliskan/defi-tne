-- 0610 · processor operations: every money call is an intent row first. Owner E-transfers (Round 4 · Part 3 · Stage A,
-- lane L3a; the 06xx range; the plan's 0609, renumbered by L0 — P3-CONTRACTS "0609 -> 0610 processor operations").
-- Plan "PART 3", deviations 1 and 4 and "Payments"; ADR-0017 §3 decision 5; CONNECT LIST rows 17–20.
-- Needs 0004 (core.tenant), 0007 (market.slice, market.settlement, market.fee_invoice), 0011 (ops.now()), 0017 (the
-- default read grants for app_staff and app_regulator).
--
-- WHY. Until Part 3 the collection, the payout and the refund ran INSIDE the transaction that recorded them: a payment
-- the processor took and whose transaction then rolled back left no record of the money on our side (deviation 4).
-- From here every money call is three steps (lib/actions/transfers/core/processor.ts):
--
--     1. INTENT    in the business transaction, one `market.processor_operation` row says what is about to be asked
--                  of the processor, under the idempotency key the processor will see — and nothing else moves;
--     2. CALL      after the commit, outside any transaction, through the payments adapter; the answer (succeeded,
--                  pending, failed) is written back onto the row;
--     3. COMPLETE  a second transaction applies the answer — the settlement row and `consented` for a collection,
--                  the payout stamp and `settled` for a release, the refund stamp for a refund — and sets
--                  `completed_at`. A row that is not completed is the reconciler's (`processor_sync`, every 15
--                  minutes, and the processor's webhooks): it re-asks the processor by the same key and completes it.
--
--   §1 market.processor_party — who a tenant IS at a processor: the customer that pays (a Stripe Customer, an iyzico
--      buyer) and the account that is paid (a Stripe Express account, an iyzico sub-merchant), one row per (tenant,
--      processor), with the payee's payouts switch as the processor last reported it. Written by the hosted onboarding
--      and add-method returns (lane L3b), by `processor_sync` and the `account.updated` webhook (payouts_enabled,
--      requirements_due), and — on the MOCK processor only — by adoption: a payment method or payout account recorded
--      before Part 3 (the typed-card flow, the seeds) is adopted by the mock processor the first time money moves for
--      it (`origin = 'adopted'`). A real processor never adopts: a party it has not onboarded has no row and is refused.
--   §2 market.processor_operation — the intent rows (collect | release | refund). One row per idempotency key; at most
--      ONE open row (not completed) per slice and kind, so a retry re-asks the same operation rather than starting a
--      second one. `request` carries processor references only (customer, method, account, payment ids): never a card
--      number, never a key (rule 14).
--   §3 market.settlement gains `processor` and `payee_processor_ref` (the route the money took and the account it is
--      released to), the dispute facts (`dispute_state`, `dispute_ref`, `dispute_opened_at` — an open dispute blocks the
--      release, `dispute_open`) and `refund_clock_stage` (the `refund_due` job's day-21 / day-26 / day-28 marks, so a
--      page is sent once per stage).
--   The fee invoice is NOT touched: `market.fee_invoice` stays append-only BY GRANT (0012, Invariant 15). The invoice is
--      no longer issued inside the settlement's transaction — the processor's release is asked after the commit and the
--      invoices after it (lib/actions/transfers/core/fees.ts `issuePendingFeeInvoices`): a PENDING invoice is a side of a
--      finalised fee assessment with no `fee_invoice` row yet, and the row is INSERTED, issued, never updated. Lane L9's
--      0611 (status, tax, issuer) and its invoice_issue job build on that.
--
-- NOT HERE. The processor's ledger cache (`ops.processor_balance_tx`, `ops.vendor_cursor`) is 0613. The payment
-- method's processor columns are 0503 and the payout account's are 0917 (lane L3b).
--
-- FRESH vs LIVE. Idempotent: CREATE TABLE IF NOT EXISTS, ADD COLUMN IF NOT EXISTS, constraints added only when absent,
-- DROP POLICY IF EXISTS then CREATE, REVOKE then GRANT. Existing settlements keep `processor` NULL — they were collected
-- before routing existed, and the release reads the payee's processor party for them. No SECURITY DEFINER function, no
-- enum, no job kind (processor_sync is 1014's, refund_due 1015's).

-- ══ §1 · market.processor_party ═══════════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS market.processor_party (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  processor          text NOT NULL CONSTRAINT processor_party_processor CHECK (processor IN ('stripe', 'iyzico', 'mock')),
  -- The paying side's customer at the processor (cus_… / an iyzico buyer id).
  customer_ref       text CONSTRAINT processor_party_customer_ref CHECK (customer_ref IS NULL OR length(customer_ref) BETWEEN 1 AND 255),
  -- The receiving side's account at the processor (acct_… / an iyzico sub-merchant key reference).
  account_ref        text CONSTRAINT processor_party_account_ref CHECK (account_ref IS NULL OR length(account_ref) BETWEEN 1 AND 255),
  payouts_enabled    boolean NOT NULL DEFAULT false,
  requirements_due   text[] NOT NULL DEFAULT '{}',
  origin             text NOT NULL DEFAULT 'onboarded' CONSTRAINT processor_party_origin CHECK (origin IN ('onboarded', 'adopted')),
  status_checked_at  timestamptz,
  created_at         timestamptz NOT NULL DEFAULT ops.now(),
  updated_at         timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT processor_party_once UNIQUE (tenant_id, processor),
  CONSTRAINT processor_party_has_ref CHECK (customer_ref IS NOT NULL OR account_ref IS NOT NULL),
  CONSTRAINT processor_party_payouts_need_account CHECK (NOT payouts_enabled OR account_ref IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS processor_party_account_idx ON market.processor_party (processor, account_ref) WHERE account_ref IS NOT NULL;

COMMENT ON TABLE market.processor_party IS
  '0610 (Round 4 · Part 3, ADR-0017 §3 decision 5): who a tenant is at a processor — the paying customer and the paid account, one row per (tenant, processor), with the payouts switch as the processor last reported it (processor_sync, the account.updated webhook). origin = adopted only on the mock processor (a pre-Part-3 payment method or payout account, adopted the first time money moves for it).';

-- ══ §2 · market.processor_operation ═══════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS market.processor_operation (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind              text NOT NULL CONSTRAINT processor_operation_kind CHECK (kind IN ('collect', 'release', 'refund')),
  -- The key the processor sees (Idempotency-Key): `collect:<slice>:<attempt>`, `release:<settlement>:<attempt>`,
  -- `refund:<settlement>` — the same key asked twice is the same operation at the processor.
  idempotency_key   text NOT NULL CONSTRAINT processor_operation_key CHECK (length(idempotency_key) BETWEEN 1 AND 200),
  processor         text NOT NULL CONSTRAINT processor_operation_processor CHECK (processor IN ('stripe', 'iyzico', 'mock')),
  slice_id          uuid NOT NULL REFERENCES market.slice(id) ON DELETE CASCADE,
  settlement_id     uuid REFERENCES market.settlement(id) ON DELETE CASCADE,
  payer_tenant_id   uuid NOT NULL REFERENCES core.tenant(id),
  payee_tenant_id   uuid NOT NULL REFERENCES core.tenant(id),
  amount            numeric(20,6) NOT NULL CONSTRAINT processor_operation_amount CHECK (amount > 0),
  currency          char(3) NOT NULL,
  -- Processor references only (PayerRef, PayeeRef, the payment id, the refund reason, the 28-day deadline).
  request           jsonb NOT NULL DEFAULT '{}',
  state             text NOT NULL DEFAULT 'intent' CONSTRAINT processor_operation_state CHECK (state IN ('intent', 'sent', 'succeeded', 'pending', 'failed')),
  pending_why       text CONSTRAINT processor_operation_pending_why CHECK (pending_why IN ('processing', 'requires_action')),
  -- A short code, never a message (a processor's message can carry a person's words).
  failure_code      text CONSTRAINT processor_operation_failure_code CHECK (failure_code ~ '^[a-z][a-z0-9_]{0,63}$'),
  -- What the processor named the result: the payment id (collect), the release id, the refund id.
  processor_ref     text CONSTRAINT processor_operation_processor_ref CHECK (processor_ref IS NULL OR length(processor_ref) BETWEEN 1 AND 255),
  attempts          integer NOT NULL DEFAULT 0 CONSTRAINT processor_operation_attempts CHECK (attempts >= 0),
  last_attempt_at   timestamptz,
  next_attempt_at   timestamptz NOT NULL DEFAULT ops.now(),
  result_at         timestamptz,
  completed_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT ops.now(),
  created_by        uuid REFERENCES auth."user"(id),
  CONSTRAINT processor_operation_key_once UNIQUE (idempotency_key),
  CONSTRAINT processor_operation_parties_differ CHECK (payer_tenant_id <> payee_tenant_id),
  CONSTRAINT processor_operation_pending_pairs CHECK ((state = 'pending') = (pending_why IS NOT NULL)),
  CONSTRAINT processor_operation_failed_pairs CHECK ((state = 'failed') = (failure_code IS NOT NULL)),
  CONSTRAINT processor_operation_succeeded_ref CHECK (state <> 'succeeded' OR processor_ref IS NOT NULL),
  CONSTRAINT processor_operation_completed_final CHECK (completed_at IS NULL OR state IN ('succeeded', 'failed')),
  CONSTRAINT processor_operation_release_names_settlement CHECK (kind <> 'release' OR settlement_id IS NOT NULL)
);
-- One operation in flight per slice and kind: a retry re-asks it, never starts a second.
CREATE UNIQUE INDEX IF NOT EXISTS processor_operation_one_open ON market.processor_operation (slice_id, kind) WHERE completed_at IS NULL;
CREATE INDEX IF NOT EXISTS processor_operation_due_idx ON market.processor_operation (next_attempt_at) WHERE completed_at IS NULL;
CREATE INDEX IF NOT EXISTS processor_operation_ref_idx ON market.processor_operation (processor, processor_ref) WHERE processor_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS processor_operation_settlement_idx ON market.processor_operation (settlement_id) WHERE settlement_id IS NOT NULL;

COMMENT ON TABLE market.processor_operation IS
  '0610 (Round 4 · Part 3, deviation 4, ADR-0017 §3 decision 5): every money call is an intent row first. Written in the business transaction, called after the commit by its idempotency key, completed by a second transaction — or by processor_sync and the processor webhooks, which re-ask the processor. At most one open row per (slice, kind).';

-- ══ §3 · market.settlement: the route, the dispute, the refund clock ═════════════════════════════════════════════
ALTER TABLE market.settlement
  ADD COLUMN IF NOT EXISTS processor            text,
  ADD COLUMN IF NOT EXISTS payee_processor_ref  text,
  ADD COLUMN IF NOT EXISTS dispute_state        text,
  ADD COLUMN IF NOT EXISTS dispute_ref          text,
  ADD COLUMN IF NOT EXISTS dispute_opened_at    timestamptz,
  ADD COLUMN IF NOT EXISTS refund_clock_stage   text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'settlement_processor' AND conrelid = 'market.settlement'::regclass) THEN
    ALTER TABLE market.settlement
      ADD CONSTRAINT settlement_processor CHECK (processor IS NULL OR processor IN ('stripe', 'iyzico', 'mock')),
      ADD CONSTRAINT settlement_payee_processor_ref CHECK (payee_processor_ref IS NULL OR length(payee_processor_ref) BETWEEN 1 AND 255),
      ADD CONSTRAINT settlement_dispute_state CHECK (dispute_state IS NULL OR dispute_state IN ('open', 'won', 'lost')),
      ADD CONSTRAINT settlement_dispute_opened CHECK ((dispute_state IS NULL) = (dispute_opened_at IS NULL)),
      ADD CONSTRAINT settlement_refund_clock_stage CHECK (refund_clock_stage IS NULL OR refund_clock_stage IN ('day21', 'day26', 'day28'));
  END IF;
END $$;

COMMENT ON COLUMN market.settlement.processor IS
  '0610: the processor the money went through (lib/transfers/processor-route.ts processorFor); NULL for a settlement collected before routing existed.';
COMMENT ON COLUMN market.settlement.payee_processor_ref IS
  '0610: the payee''s account at that processor (market.processor_party.account_ref) the release pays.';
COMMENT ON COLUMN market.settlement.dispute_state IS
  '0610: open while the payer disputes the payment at the processor — the release waits (dispute_open). Lifted only from the processor''s own re-fetched state (founder F8).';
COMMENT ON COLUMN market.settlement.refund_clock_stage IS
  '0610: the refund_due job''s last mark on a collection not yet released — day21 (Sev-3 and a desk row), day26 (Sev-2), day28 (refunded as expired, or held by a halt with a Sev-1).';

-- ══ §4 · RLS and grants ═══════════════════════════════════════════════════════════════════════════════════════════
-- Both tables are the broker's: written as app_staff (`systemCtx`, every Transfers operation and the jobs), read by the
-- regulator (ADR-10). A tenant reads neither directly: its payout state reaches it through the staff-shaped queries.
ALTER TABLE market.processor_party ENABLE ROW LEVEL SECURITY;
ALTER TABLE market.processor_party FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS migrator_all ON market.processor_party;
CREATE POLICY migrator_all ON market.processor_party TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON market.processor_party;
CREATE POLICY staff_r ON market.processor_party FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_i ON market.processor_party;
CREATE POLICY staff_i ON market.processor_party FOR INSERT TO app_staff WITH CHECK (true);
DROP POLICY IF EXISTS staff_u ON market.processor_party;
CREATE POLICY staff_u ON market.processor_party FOR UPDATE TO app_staff USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON market.processor_party;
CREATE POLICY reg_r ON market.processor_party FOR SELECT TO app_regulator USING (true);
-- The tenant policy the coverage net asks of every tenant_id table (0101's read-only shape). No grant goes with it:
-- a tenant session holds no privilege on the table, so the policy only says whose row it would be.
DROP POLICY IF EXISTS tenant_rw ON market.processor_party;
CREATE POLICY tenant_rw ON market.processor_party FOR SELECT TO app_tenant USING (tenant_id = core.current_tenant());

REVOKE ALL ON market.processor_party FROM PUBLIC, app_login, app_tenant, app_index, app_auth;
GRANT SELECT, INSERT, UPDATE ON market.processor_party TO app_staff;
GRANT SELECT ON market.processor_party TO app_regulator;
GRANT SELECT, INSERT, UPDATE, DELETE ON market.processor_party TO app_migrator;

ALTER TABLE market.processor_operation ENABLE ROW LEVEL SECURITY;
ALTER TABLE market.processor_operation FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS migrator_all ON market.processor_operation;
CREATE POLICY migrator_all ON market.processor_operation TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON market.processor_operation;
CREATE POLICY staff_r ON market.processor_operation FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_i ON market.processor_operation;
CREATE POLICY staff_i ON market.processor_operation FOR INSERT TO app_staff WITH CHECK (true);
DROP POLICY IF EXISTS staff_u ON market.processor_operation;
CREATE POLICY staff_u ON market.processor_operation FOR UPDATE TO app_staff USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON market.processor_operation;
CREATE POLICY reg_r ON market.processor_operation FOR SELECT TO app_regulator USING (true);

REVOKE ALL ON market.processor_operation FROM PUBLIC, app_login, app_tenant, app_index, app_auth;
GRANT SELECT, INSERT, UPDATE ON market.processor_operation TO app_staff;
GRANT SELECT ON market.processor_operation TO app_regulator;
GRANT SELECT, INSERT, UPDATE, DELETE ON market.processor_operation TO app_migrator;
