-- 0010 · ledger — double entry, and the reconciliation runs that gate settlement.
-- Owner P1. Corpus: 05 §4.4 · 03 §5 · 16 §11 · integrity.md §1.8; Invariant 22.
--
-- The load-bearing object here is the DEFERRED constraint trigger. A journal entry is
-- written line by line, so it is unbalanced in the middle of the transaction and must be
-- balanced at COMMIT. An immediate trigger would make correct code impossible; no trigger
-- at all would make an unbalanced ledger possible. Deferred is the only right answer.

CREATE TABLE IF NOT EXISTS ledger.account (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid REFERENCES core.tenant(id) ON DELETE CASCADE,
  counterparty_tenant_id uuid REFERENCES core.tenant(id) ON DELETE CASCADE,
  currency              char(3) NOT NULL,
  account_type          ledger.account_type NOT NULL,
  created_at            timestamptz NOT NULL DEFAULT ops.now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ledger_account_key
  ON ledger.account (coalesce(tenant_id, core.zero_uuid()), coalesce(counterparty_tenant_id, core.zero_uuid()), currency, account_type);

CREATE TABLE IF NOT EXISTS ledger.journal_entry (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key   text NOT NULL UNIQUE,
  external_ref      text,
  currency          char(3) NOT NULL,       -- one currency per entry; FX is its own entry
  description       text NOT NULL,
  reverses_entry_id uuid REFERENCES ledger.journal_entry(id),
  posted_at         timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT journal_entry_not_its_own_reversal CHECK (reverses_entry_id IS DISTINCT FROM id)
);

CREATE TABLE IF NOT EXISTS ledger.journal_line (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id   uuid NOT NULL REFERENCES ledger.journal_entry(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES ledger.account(id),
  debit      numeric(20,6) NOT NULL DEFAULT 0,
  credit     numeric(20,6) NOT NULL DEFAULT 0,
  currency   char(3) NOT NULL,
  memo       text,
  at         timestamptz NOT NULL DEFAULT ops.now(),
  -- A line is a debit or a credit. Never both, never neither, never negative.
  CONSTRAINT journal_line_debit_xor_credit CHECK (
    (debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0)
  )
);
CREATE INDEX IF NOT EXISTS journal_line_entry_idx ON ledger.journal_line (entry_id);
CREATE INDEX IF NOT EXISTS journal_line_account_idx ON ledger.journal_line (account_id, at);

-- A cross-currency entry is a mistake dressed as a posting.
CREATE OR REPLACE FUNCTION ledger.assert_line_currency() RETURNS trigger AS $$
DECLARE e_currency char(3); a_currency char(3);
BEGIN
  SELECT currency INTO e_currency FROM ledger.journal_entry WHERE id = NEW.entry_id;
  IF NEW.currency <> e_currency THEN
    RAISE EXCEPTION 'journal_line_currency: line is % but entry % is % — one currency per entry (05 §4.4)', NEW.currency, NEW.entry_id, e_currency
      USING ERRCODE = '23514';
  END IF;
  SELECT currency INTO a_currency FROM ledger.account WHERE id = NEW.account_id;
  IF NEW.currency <> a_currency THEN
    RAISE EXCEPTION 'journal_line_account_currency: line is % but the account is %', NEW.currency, a_currency
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS journal_line_currency ON ledger.journal_line;
CREATE TRIGGER journal_line_currency
  BEFORE INSERT OR UPDATE ON ledger.journal_line
  FOR EACH ROW EXECUTE FUNCTION ledger.assert_line_currency();

CREATE OR REPLACE FUNCTION ledger.assert_balanced() RETURNS trigger AS $$
DECLARE d numeric(20,6); c numeric(20,6);
BEGIN
  SELECT coalesce(sum(debit), 0), coalesce(sum(credit), 0) INTO d, c
    FROM ledger.journal_line WHERE entry_id = NEW.entry_id;
  IF d <> c THEN
    RAISE EXCEPTION 'journal_unbalanced: entry % has debits % and credits % at commit (05 §4.4)', NEW.entry_id, d, c
      USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS journal_balanced ON ledger.journal_line;
CREATE CONSTRAINT TRIGGER journal_balanced
  AFTER INSERT OR UPDATE ON ledger.journal_line
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION ledger.assert_balanced();

-- ── reconciliation (Invariant 22) ─────────────────────────────────────────────────────
-- Lives in `ops` because it gates settlement across every schema, and market.settlement's
-- payout trigger reads it. A break over one cent is a Sev-2 and blocks that counterparty.
CREATE TABLE IF NOT EXISTS ops.reconciliation_run (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind          ops.recon_kind NOT NULL,
  ran_at        timestamptz NOT NULL DEFAULT ops.now(),
  scope_ref     text,
  break_count   int NOT NULL DEFAULT 0,
  breaks        jsonb NOT NULL DEFAULT '[]',
  max_break_abs numeric(20,6) NOT NULL DEFAULT 0,
  currency      char(3) NOT NULL DEFAULT 'USD',
  status        text NOT NULL DEFAULT 'clean' CHECK (status IN ('clean', 'breaks_open', 'resolved')),
  blocks_counterparty_tenant_id uuid REFERENCES core.tenant(id),
  sev           int,
  resolved_at   timestamptz,
  CONSTRAINT recon_sev_two_over_a_cent CHECK (max_break_abs <= 0.01 OR sev IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS reconciliation_run_open_idx ON ops.reconciliation_run (status, blocks_counterparty_tenant_id);
