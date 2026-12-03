-- 0613 · the processor's ledger, cached. Owner E-transfers (Round 4 · Part 3 · Stage A, lane L3a; the 06xx range; the
-- plan's 0612, renumbered by L0 — P3-CONTRACTS "0612 -> 0613 processor balance cache"). Plan "PART 3", "Payments"
-- (`balanceTransactions` with a cursor; `processor_sync` pages it every 15 minutes) and "Connectors … third leg" (the
-- money reconciliation is "ledger vs processor cache, exact to 0.01, open settlements only"); ADR-0017 §3 decision 5.
-- Needs 0011 (ops.now()), 0017 (the default read grants for app_staff and app_regulator).
--
--   §1 ops.processor_balance_tx — one row per movement the processor reports (collect, payout, refund, fee), keyed by
--      the processor's own id, so a page read twice adds nothing. `ref` is the business reference the money call
--      carried (`slice:<id>`), and `slice_id` is read from it once, here, for the reconciliation's join. No foreign key:
--      the processor's record is the processor's, and outlives ours.
--   §2 ops.vendor_cursor — where the last page ended, per (vendor, stream): the processor's cursor while a walk is in
--      the middle of its pages, and the instant of the last movement seen, from which the next walk starts again
--      (with an overlap the primary key makes harmless).
--
-- Both are the platform's (no tenant_id): written by the `processor_sync` job as app_staff, read by the reconciliation
-- as app_staff, read by the regulator (ADR-10). FRESH vs LIVE: idempotent throughout.

-- ══ §1 · ops.processor_balance_tx ═════════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS ops.processor_balance_tx (
  processor    text NOT NULL CONSTRAINT processor_balance_tx_processor CHECK (processor IN ('stripe', 'iyzico', 'mock')),
  -- The processor's id for the movement (Stripe txn_…, iyzico's transaction id, the mock's uuid).
  txn_ref      text NOT NULL CONSTRAINT processor_balance_tx_txn_ref CHECK (length(txn_ref) BETWEEN 1 AND 255),
  kind         text NOT NULL CONSTRAINT processor_balance_tx_kind CHECK (kind IN ('collect', 'payout', 'refund', 'fee')),
  -- As the processor reports it: positive; the kind says which way it moved.
  amount       numeric(20,6) NOT NULL,
  currency     char(3) NOT NULL,
  at           timestamptz NOT NULL,
  ref          text NOT NULL CONSTRAINT processor_balance_tx_ref CHECK (length(ref) BETWEEN 1 AND 500),
  slice_id     uuid,
  account_ref  text,
  fetched_at   timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT processor_balance_tx_pk PRIMARY KEY (processor, txn_ref)
);
CREATE INDEX IF NOT EXISTS processor_balance_tx_slice_idx ON ops.processor_balance_tx (slice_id) WHERE slice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS processor_balance_tx_at_idx ON ops.processor_balance_tx (processor, at);

COMMENT ON TABLE ops.processor_balance_tx IS
  '0613 (Round 4 · Part 3, ADR-0017 §3 decision 5): the processor''s balance transactions, cached page by page by processor_sync (lib/actions/transfers/core/processor-sync.ts). The money reconciliation compares the ledger with this cache, exact to 0.01, on open settlements (lib/jobs/recon.ts).';

-- ══ §2 · ops.vendor_cursor ════════════════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS ops.vendor_cursor (
  vendor        text NOT NULL CONSTRAINT vendor_cursor_vendor CHECK (vendor ~ '^[a-z][a-z0-9_]{0,31}$'),
  stream        text NOT NULL CONSTRAINT vendor_cursor_stream CHECK (stream ~ '^[a-z][a-z0-9_:.-]{0,63}$'),
  -- The processor's own cursor while a walk is mid-pages; NULL once a walk reached its last page.
  page_cursor   text CONSTRAINT vendor_cursor_page_cursor CHECK (page_cursor IS NULL OR length(page_cursor) BETWEEN 1 AND 1000),
  -- The start of the walk in progress, and the newest movement seen so far.
  window_from   timestamptz,
  last_seen_at  timestamptz,
  updated_at    timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT vendor_cursor_pk PRIMARY KEY (vendor, stream)
);

COMMENT ON TABLE ops.vendor_cursor IS
  '0613: where a vendor walk stopped, per (vendor, stream) — the processor''s page cursor mid-walk and the newest instant seen, from which the next walk starts with an overlap.';

-- ══ §3 · RLS and grants ═══════════════════════════════════════════════════════════════════════════════════════════
ALTER TABLE ops.processor_balance_tx ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.processor_balance_tx FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS migrator_all ON ops.processor_balance_tx;
CREATE POLICY migrator_all ON ops.processor_balance_tx TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON ops.processor_balance_tx;
CREATE POLICY staff_r ON ops.processor_balance_tx FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_i ON ops.processor_balance_tx;
CREATE POLICY staff_i ON ops.processor_balance_tx FOR INSERT TO app_staff WITH CHECK (true);
DROP POLICY IF EXISTS staff_u ON ops.processor_balance_tx;
CREATE POLICY staff_u ON ops.processor_balance_tx FOR UPDATE TO app_staff USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON ops.processor_balance_tx;
CREATE POLICY reg_r ON ops.processor_balance_tx FOR SELECT TO app_regulator USING (true);

REVOKE ALL ON ops.processor_balance_tx FROM PUBLIC, app_login, app_tenant, app_index, app_auth;
GRANT SELECT, INSERT, UPDATE ON ops.processor_balance_tx TO app_staff;
GRANT SELECT ON ops.processor_balance_tx TO app_regulator;
GRANT SELECT, INSERT, UPDATE, DELETE ON ops.processor_balance_tx TO app_migrator;

ALTER TABLE ops.vendor_cursor ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.vendor_cursor FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS migrator_all ON ops.vendor_cursor;
CREATE POLICY migrator_all ON ops.vendor_cursor TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON ops.vendor_cursor;
CREATE POLICY staff_r ON ops.vendor_cursor FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_i ON ops.vendor_cursor;
CREATE POLICY staff_i ON ops.vendor_cursor FOR INSERT TO app_staff WITH CHECK (true);
DROP POLICY IF EXISTS staff_u ON ops.vendor_cursor;
CREATE POLICY staff_u ON ops.vendor_cursor FOR UPDATE TO app_staff USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON ops.vendor_cursor;
CREATE POLICY reg_r ON ops.vendor_cursor FOR SELECT TO app_regulator USING (true);

REVOKE ALL ON ops.vendor_cursor FROM PUBLIC, app_login, app_tenant, app_index, app_auth;
GRANT SELECT, INSERT, UPDATE ON ops.vendor_cursor TO app_staff;
GRANT SELECT ON ops.vendor_cursor TO app_regulator;
GRANT SELECT, INSERT, UPDATE, DELETE ON ops.vendor_cursor TO app_migrator;
