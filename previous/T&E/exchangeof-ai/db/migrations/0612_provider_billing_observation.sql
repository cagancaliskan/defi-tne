-- 0612 · the provider's execution statement — the third reconciliation leg, as the application's own record (Round 4 ·
-- Part 3 · Stage A, lane L10; plan "PART 3", "Connectors, attestation, third leg": "the provider's execution statement
-- (amount+units on the execution form) recorded in 0611 `market.provider_billing_observation` and, after ingest, the
-- buyer's connector rows"; renumbered 0611 → 0612 by L0, P3-CONTRACTS; CONNECT LIST row 33). Owner E-transfers (06xx).
-- Needs 0004 (core.tenant), 0005 (register.provider_kind), 0007 (market.slice, market.execution_confirmation), 0011
-- (ops.now()), 0002 (auth."user").
--
-- THE TAUTOLOGY THIS REMOVES. Until Part 3 the "provider billing" leg was written by `recordExecution` from the
-- settlement's own transfer amount (adapters/mock/provider-billing.ts `record`, mock.provider_billing_obs) and then
-- compared with the ledger by lib/jobs/recon.ts — the ledger checked against a copy of itself, so the leg could never
-- break and proved nothing about operation 2 of 19 §2 ("the buyer is invoiced for the slice … under its own agreement").
-- From here the three legs are two comparisons (lib/jobs/recon.ts):
--
--   money       ledger ↔ processor cache (exact to 0.01, open settlements only; lane L3a)
--   obligation  what the PROVIDER STATES it bills the buyer for the slice (this table, entered on the execution form by
--               the provider or by the desk on its behalf: an amount and the units it covers) ↔ what the BUYER'S OWN
--               connector shows the provider billing it once ingested (register.usage_line on the buyer's account at
--               that provider, Layer 0; 05 §4.4 "provider billing as observed through Layer 0"); bands 0.5 % / 2 %
--               (domain/reconcile reconcileMonth's, 16 §5.3 check 10); nothing on the buyer's side = `unobserved`,
--               a Sev-3 note, never a guess.
--
-- WHAT IT ADDS. market.provider_billing_observation — one statement per slice (and per execution confirmation), written
-- once in the execution's own transaction as the broker (app_staff), never rewritten: the statement columns are not
-- updatable by any runtime role. The recon job writes only the five outcome columns (`verdict`, `connector_amount`,
-- `connector_rows`, `delta_pct`, `checked_at`), through a column grant. The period is the statement's own: from the
-- execution day for OBLIGATION_WINDOW_DAYS (lib/recon/obligation.ts), the stretch of the buyer's billing the leg reads.
--
-- RLS: forced; staff reads and writes, the regulator reads (ADR-10). No tenant_id column and no tenant grant: the
-- statement names both parties and the provider, and the customer surfaces read the slice, not this.
--
-- Idempotent: CREATE TABLE IF NOT EXISTS, DROP POLICY IF EXISTS then CREATE, REVOKE then GRANT. Re-applies cleanly.

CREATE TABLE IF NOT EXISTS market.provider_billing_observation (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slice_id                  uuid NOT NULL UNIQUE REFERENCES market.slice(id) ON DELETE CASCADE,
  execution_confirmation_id uuid NOT NULL UNIQUE REFERENCES market.execution_confirmation(id) ON DELETE CASCADE,
  seller_tenant_id          uuid NOT NULL REFERENCES core.tenant(id) ON DELETE RESTRICT,
  buyer_tenant_id           uuid NOT NULL REFERENCES core.tenant(id) ON DELETE RESTRICT,
  provider                  register.provider_kind NOT NULL,
  -- The buyer's account at the provider, as the execution names it (market.execution_confirmation.buyer_provider_tenant_ref).
  buyer_provider_ref        text NOT NULL CONSTRAINT provider_billing_observation_ref CHECK (length(buyer_provider_ref) BETWEEN 1 AND 200),
  statement_amount          numeric(20,6) NOT NULL CONSTRAINT provider_billing_observation_amount CHECK (statement_amount >= 0),
  statement_currency        char(3) NOT NULL CONSTRAINT provider_billing_observation_currency CHECK (statement_currency ~ '^[A-Z]{3}$'),
  statement_units           numeric(20,6) NOT NULL CONSTRAINT provider_billing_observation_units CHECK (statement_units > 0),
  statement_unit            text NOT NULL CONSTRAINT provider_billing_observation_unit CHECK (length(statement_unit) BETWEEN 1 AND 40),
  period_start              date NOT NULL,
  period_end                date NOT NULL,
  stated_by                 uuid REFERENCES auth."user"(id) ON DELETE SET NULL,
  stated_at                 timestamptz NOT NULL DEFAULT ops.now(),
  -- The obligation leg's last reading (lib/jobs/recon.ts), never the statement itself.
  verdict                   text CONSTRAINT provider_billing_observation_verdict
                              CHECK (verdict IS NULL OR verdict IN ('pass', 'warn', 'break', 'unobserved', 'currency_mismatch')),
  connector_amount          numeric(20,6),
  connector_rows            integer CONSTRAINT provider_billing_observation_rows CHECK (connector_rows IS NULL OR connector_rows >= 0),
  delta_pct                 numeric(8,4),
  checked_at                timestamptz,
  CONSTRAINT provider_billing_observation_period CHECK (period_end > period_start),
  CONSTRAINT provider_billing_observation_parties CHECK (seller_tenant_id <> buyer_tenant_id),
  CONSTRAINT provider_billing_observation_checked CHECK ((verdict IS NULL) = (checked_at IS NULL))
);
CREATE INDEX IF NOT EXISTS provider_billing_observation_open_idx ON market.provider_billing_observation (period_end) WHERE verdict IS NULL OR verdict = 'unobserved';
CREATE INDEX IF NOT EXISTS provider_billing_observation_buyer_idx ON market.provider_billing_observation (buyer_tenant_id, provider);

COMMENT ON TABLE market.provider_billing_observation IS
  '0612 (Round 4 · Part 3): the provider''s execution statement — what it bills the buyer for the slice (amount, currency, units) — entered on the execution form; the obligation leg of the reconciliation compares it with the buyer''s own connector rows (register.usage_line) over [period_start, period_end). Written once by the broker; only the outcome columns move (lib/jobs/recon.ts).';

ALTER TABLE market.provider_billing_observation ENABLE ROW LEVEL SECURITY;
ALTER TABLE market.provider_billing_observation FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON market.provider_billing_observation;
CREATE POLICY migrator_all ON market.provider_billing_observation TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON market.provider_billing_observation;
CREATE POLICY staff_r ON market.provider_billing_observation FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_i ON market.provider_billing_observation;
CREATE POLICY staff_i ON market.provider_billing_observation FOR INSERT TO app_staff WITH CHECK (true);
DROP POLICY IF EXISTS staff_u ON market.provider_billing_observation;
CREATE POLICY staff_u ON market.provider_billing_observation FOR UPDATE TO app_staff USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON market.provider_billing_observation;
CREATE POLICY reg_r ON market.provider_billing_observation FOR SELECT TO app_regulator USING (true);

REVOKE ALL ON market.provider_billing_observation FROM PUBLIC, app_login, app_tenant, app_index, app_auth, app_staff, app_regulator;
GRANT SELECT, INSERT ON market.provider_billing_observation TO app_staff;
-- The statement is never rewritten; the recon writes only its reading.
GRANT UPDATE (verdict, connector_amount, connector_rows, delta_pct, checked_at) ON market.provider_billing_observation TO app_staff;
GRANT SELECT ON market.provider_billing_observation TO app_regulator;
GRANT SELECT, INSERT, UPDATE, DELETE ON market.provider_billing_observation TO app_migrator;
