-- 1201 · mock adapter state. Owner P4a. Corpus: plan "Adapters" (mocks are DB-backed state
-- machines with input-keyed outcomes, never random); delivery.md §3 mock behaviour rules;
-- critic C21-C28; 16 §10.1 (the secret store is external — the app holds only a NAME);
-- 08 §2.2 (attestation strength), §2.1 (KYB tiers), §5 (sanctions lists); 20 §3 (funds
-- collected at consented, payout on execution, 28 days, refunds); 20 §6 (fee invoiced
-- separately, TRY for a TR-resident party).
--
-- Why a schema and not memory: a Server Action in one request, a job in another process and
-- a Playwright click in a third must all see the same envelope, the same payment and the
-- same outbox row. An in-memory mock would make the walkthrough unreproducible and would
-- make `pnpm clock advance` meaningless.
--
-- Why these tables are NOT the application's: everything in `mock` stands in for a system
-- OUTSIDE T&E — the vault, the processor, the KYB vendor, the e-signature provider. That is
-- why `mock.secret` may hold a credential and `register.provider_account` may not
-- (Invariant 1): the credential lives in the vault, and this schema IS the vault.
--
-- Production guard: the last statement of this file drops the schema when the migration runs
-- with `app.env = 'production'`, so a production build carries no mock state at all. Net
-- effect in production: nothing is created. (P1 owns lib/db/migrate.ts; it can additionally
-- call `mock.drop_all()` — see the function at the foot of this file.)

CREATE SCHEMA IF NOT EXISTS mock;

COMMENT ON SCHEMA mock IS
  'Stand-ins for systems outside T&E (vault, processor, KYB, e-sign, sanctions). DB-backed so every process shares one state. Dropped in a production build (P4a, 1201).';

-- ── the vault (16 §10.1) ──────────────────────────────────────────────────────────────
-- The application stores `register.provider_account.secret_name` — a pointer. The value
-- lives here, and `SecretStore.withSecret` is the only way to reach it: it hands the value
-- to a callback and never returns it to the caller's scope, never logs it, and refuses
-- entirely while a CB7 (`secret_reads`) halt is open (08 §11; critic A9).
CREATE TABLE IF NOT EXISTS mock.secret (
  name        text PRIMARY KEY,
  -- lint-schema: allow material this schema IS the external vault; the app's own tables hold only secret_name (Invariant 1, 16 §10.1).
  material    text NOT NULL,
  -- The recognisable prefix, kept so `/admin/mocks` can show WHICH kind of credential was
  -- stored without ever showing one. Same discipline as register.connector_refusal.
  prefix      text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT ops.now(),
  rotated_at  timestamptz,
  revoked_at  timestamptz
);

COMMENT ON COLUMN mock.secret.material IS 'The credential, inside the vault. Never selected outside mock.secret_read(); never logged (lib/log.ts redaction test).';

-- ── KYB vendor (08 §2.1) ──────────────────────────────────────────────────────────────
-- Deterministic: an entity whose legal name contains FAIL-KYB fails, everything else clears.
-- The UBOs come back from the submitted input, so the screening step downstream has real
-- subjects to screen; `bank_account_in_own_name` is false when the bank name differs from
-- the entity name (08 §6 — a payout account in someone else's name is the fraud pattern).
CREATE TABLE IF NOT EXISTS mock.kyb_case (
  id                       uuid PRIMARY KEY,
  legal_name               text NOT NULL,
  jurisdiction             char(2) NOT NULL,
  tier                     core.kyb_tier NOT NULL,
  status                   compliance.kyb_status NOT NULL,
  ubos                     jsonb NOT NULL DEFAULT '[]',
  bank_account_in_own_name boolean NOT NULL DEFAULT true,
  incorporated_on          date,
  findings                 text[] NOT NULL DEFAULT '{}',
  input                    jsonb NOT NULL DEFAULT '{}',
  started_at               timestamptz NOT NULL DEFAULT ops.now()
);

-- ── sanctions lists (08 §5) ───────────────────────────────────────────────────────────
-- The fixture lists. A subject matches by containment, so the trigger strings are visible
-- in the seed and in a Playwright fixture: SANCTIONED* is a hit, SANCTION-NEAR* a near miss.
CREATE TABLE IF NOT EXISTS mock.sanctions_list (
  list         compliance.sanctions_list NOT NULL,
  entry_name   text NOT NULL,
  country      char(2),
  list_version text NOT NULL,
  added_at     timestamptz NOT NULL DEFAULT ops.now(),
  PRIMARY KEY (list, entry_name)
);

INSERT INTO mock.sanctions_list (list, entry_name, country, list_version) VALUES
  ('OFAC',    'SANCTIONED HOLDINGS LLC',       'RU', '2026-09-01'),
  ('OFAC',    'SANCTIONED TRADING CO',         'IR', '2026-09-01'),
  ('EU',      'SANCTIONED ENERJI A.S.',        'TR', '2026-09-01'),
  ('UK',      'SANCTIONED VENTURES LTD',       'GB', '2026-09-01'),
  ('UN',      'SANCTIONED GLOBAL FOUNDATION',  'SY', '2026-09-01'),
  ('TR_6415', 'SANCTIONED FINANS A.S.',        'TR', '2026-09-01'),
  ('TR_7262', 'SANCTIONED VAKFI',              'TR', '2026-09-01'),
  ('BIS',     'SANCTIONED SEMICONDUCTOR INC',  'CN', '2026-09-01'),
  ('OFAC',    'SANCTION-NEAR INDUSTRIES',      'AE', '2026-09-01'),
  ('EU',      'SANCTION-NEAR LOJISTIK',        'TR', '2026-09-01')
ON CONFLICT (list, entry_name) DO NOTHING;

-- ── e-signature (critic C28) ──────────────────────────────────────────────────────────
-- `countersignature_ref` is the DOCUMENT's sha256, not an opaque vendor id: the evidence
-- pack has to be checkable by a third party (20 §9, Invariant 11), and an opaque id proves
-- nothing. The envelope becomes `countersigned` only when every countersigner has clicked
-- in `/signatures` — so the state machine lives here and the click is a row.
CREATE TABLE IF NOT EXISTS mock.esign_envelope (
  id                   uuid PRIMARY KEY,
  title                text NOT NULL,
  document_sha256      char(64) NOT NULL,
  signers              jsonb NOT NULL,
  state                text NOT NULL DEFAULT 'sent' CHECK (state IN ('sent', 'signed', 'countersigned', 'declined')),
  signed_at            timestamptz,
  countersignature_ref char(64),
  declined_reason      text,
  created_at           timestamptz NOT NULL DEFAULT ops.now()
);

CREATE TABLE IF NOT EXISTS mock.esign_signature (
  envelope_id uuid NOT NULL REFERENCES mock.esign_envelope(id) ON DELETE CASCADE,
  user_id     text NOT NULL,
  party       text NOT NULL CHECK (party IN ('signer', 'countersigner')),
  signed_at   timestamptz NOT NULL DEFAULT ops.now(),
  PRIMARY KEY (envelope_id, user_id)
);

-- ── payments (20 §3; Invariant 2) ─────────────────────────────────────────────────────
-- T&E never holds a balance: this table is the PROCESSOR's ledger, not ours. `deadline` is
-- what makes the 28-day rule demonstrable rather than decorative — `payout` refuses when
-- `deadline < clock.now()`, so `pnpm clock advance` past day 28 produces the refusal live.
CREATE TABLE IF NOT EXISTS mock.payment (
  id               uuid PRIMARY KEY,
  idempotency_key  text NOT NULL UNIQUE,
  buyer_account    text NOT NULL,
  seller_account   text,
  amount           numeric(20,6) NOT NULL,
  currency         char(3) NOT NULL,
  ref              text NOT NULL,
  state            market.settlement_state NOT NULL DEFAULT 'collected',
  collected_at     timestamptz NOT NULL,
  hold_until       timestamptz,
  deadline         timestamptz,
  payout_id        uuid,
  paid_at          timestamptz,
  refund_id        uuid,
  refunded_at      timestamptz,
  refund_reason    text,
  CONSTRAINT payment_amount_positive CHECK (amount > 0),
  CONSTRAINT payment_paid_pairs CHECK ((payout_id IS NULL) = (paid_at IS NULL)),
  CONSTRAINT payment_refund_pairs CHECK ((refund_id IS NULL) = (refunded_at IS NULL))
);

-- Every movement the processor would report back, for the three-way reconciliation leg
-- `ledger_processor` (05 §4.4). One row per collect / payout / refund / fee.
CREATE TABLE IF NOT EXISTS mock.balance_tx (
  id         uuid PRIMARY KEY,
  payment_id uuid REFERENCES mock.payment(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('collect', 'payout', 'refund', 'fee')),
  amount     numeric(20,6) NOT NULL,
  currency   char(3) NOT NULL,
  at         timestamptz NOT NULL,
  ref        text NOT NULL
);
CREATE INDEX IF NOT EXISTS mock_balance_tx_at_idx ON mock.balance_tx (at);

-- ── invoicing (20 §6; Invariant 7) ────────────────────────────────────────────────────
-- The fee is invoiced separately and never netted against a payout. A TR-resident party is
-- invoiced in TRY by the TR issuer, with the USD reference alongside (03 §4; 05 §6).
CREATE TABLE IF NOT EXISTS mock.invoice (
  id              uuid PRIMARY KEY,
  idempotency_key text NOT NULL UNIQUE,
  number          text NOT NULL UNIQUE,
  customer        text NOT NULL,
  lines           jsonb NOT NULL,
  amount          numeric(20,6) NOT NULL,
  currency        char(3) NOT NULL,
  issuer          char(2) NOT NULL CHECK (issuer IN ('US', 'TR')),
  usd_ref         numeric(20,6),
  status          text NOT NULL DEFAULT 'open' CHECK (status IN ('draft', 'open', 'paid', 'void')),
  issued_at       timestamptz NOT NULL,
  CONSTRAINT invoice_try_carries_usd_ref CHECK (currency <> 'TRY' OR usd_ref IS NOT NULL),
  CONSTRAINT invoice_issuer_matches_currency CHECK ((issuer = 'TR') = (currency = 'TRY'))
);

-- ── attestation (08 §2.2, §2.5) ───────────────────────────────────────────────────────
-- One row per commitment ref. `strength` is `weak` for the instruments whose provider
-- exposes no read-only capacity surface (OpenAI Guaranteed Capacity, Anthropic Priority
-- Tier — 19 §2 table), and is upgraded to `strong` only when the seller has uploaded a
-- signed rate-limit probe receipt (critic A1): the app never sees the seller's key.
-- `fail_after` is the hard-fail knob that drives the 24h re-poll job and the A1 re-polls:
-- past that instant the poll returns `fail`, and the listing suspends within one cycle.
CREATE TABLE IF NOT EXISTS mock.attestation (
  commitment_ref  text PRIMARY KEY,
  strength        market.attestation_strength NOT NULL DEFAULT 'strong',
  status          text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'exhausted', 'expired', 'not_found', 'promotional')),
  remaining_units numeric(20,6),
  remaining_unit  text,
  fail_after      timestamptz,
  raw             jsonb NOT NULL DEFAULT '{}',
  created_at      timestamptz NOT NULL DEFAULT ops.now()
);

-- The seller-run probe receipt (critic A1 / item 9). The seller runs a published script
-- locally against its own key and uploads the signed response; this is the mock vendor's
-- record that one exists, keyed by the same commitment ref the attestation is keyed by.
CREATE TABLE IF NOT EXISTS mock.probe_receipt (
  commitment_ref  text PRIMARY KEY,
  document_sha256 char(64) NOT NULL,
  observed_at     timestamptz NOT NULL,
  headroom        jsonb NOT NULL DEFAULT '{}',
  created_at      timestamptz NOT NULL DEFAULT ops.now()
);

-- ── domain proof (critic C23) and liveness (C24) ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS mock.domain_proof (
  domain      text PRIMARY KEY,
  record      text NOT NULL,
  issued_at   timestamptz NOT NULL,
  expires_at  timestamptz NOT NULL,
  verified_at timestamptz
);

CREATE TABLE IF NOT EXISTS mock.liveness (
  session_id uuid PRIMARY KEY,
  user_id    text NOT NULL,
  subject    text NOT NULL,
  status     text NOT NULL CHECK (status IN ('pending', 'passed', 'failed')),
  at         timestamptz NOT NULL
);

-- ── blob store (critic C21) ───────────────────────────────────────────────────────────
-- Chosen over a local `.blobs/` directory: a directory is not shared by the Playwright
-- process, the job runner and the dev server on a reset, and `pnpm db:reset` would leave
-- orphans behind. bytea keeps the evidence pack and the database in one lifecycle.
-- `core.document` stores (kind, storage_key, sha256, mime, byte_size) and points here.
CREATE TABLE IF NOT EXISTS mock.blob (
  storage_key text PRIMARY KEY,
  bytes       bytea NOT NULL,
  mime        text NOT NULL,
  sha256      char(64) NOT NULL,
  byte_size   bigint NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT ops.now()
);
CREATE INDEX IF NOT EXISTS mock_blob_sha_idx ON mock.blob (sha256);

-- ── provider billing observation (critic C27; 05 §4.4 third leg) ──────────────────────
-- The third reconciliation leg. In 2·1 the provider's billing re-attribution is what the
-- execution confirmation records (19 §2, operation 2: "the buyer is invoiced for the slice
-- at the committed rate under its own agreement"), so P5-E calls `record(exec)` when it
-- writes `market.execution_confirmation` and the recon job reads it back here.
CREATE TABLE IF NOT EXISTS mock.provider_billing_obs (
  id            uuid PRIMARY KEY,
  slice_id      uuid NOT NULL,
  execution_ref text NOT NULL,
  amount        numeric(20,6) NOT NULL,
  currency      char(3) NOT NULL,
  observed_at   timestamptz NOT NULL,
  raw           jsonb NOT NULL DEFAULT '{}',
  UNIQUE (slice_id, execution_ref)
);

-- ── grants ────────────────────────────────────────────────────────────────────────────
-- The adapters run on the application's own login role, OUTSIDE the caller's transaction —
-- an external processor is not enlisted in your transaction, and a mock that pretended
-- otherwise would hide exactly the failure mode `fundOnConsent` has to handle. No RLS here:
-- this schema is not tenant data, it is another company's database.
GRANT USAGE ON SCHEMA mock TO app_login, app_migrator;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA mock TO app_login;
ALTER DEFAULT PRIVILEGES IN SCHEMA mock GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_login;

-- The mocks are the writers of the outbox, the internal pager and the token bucket (P1's
-- real tables — critic C25/C26), and they read the FX table P1 seeds (critic item 30).
GRANT USAGE ON SCHEMA ops, register TO app_login;
GRANT SELECT, INSERT ON ops.outbox_message TO app_login;
GRANT SELECT, INSERT ON ops.internal_alert TO app_login;
GRANT SELECT, INSERT, UPDATE ON ops.rate_limit_bucket TO app_login;
GRANT SELECT ON ops.halt TO app_login;
GRANT SELECT ON register.fx_rate TO app_login;

-- ── the production guard ──────────────────────────────────────────────────────────────
-- `mock.drop_all()` exists so a deploy can call it explicitly; the DO block makes the
-- migration self-guarding, so that applying 1201 with `app.env = 'production'` set leaves
-- the database exactly as it found it.
CREATE OR REPLACE FUNCTION mock.drop_all() RETURNS void AS $$
BEGIN
  DROP SCHEMA IF EXISTS mock CASCADE;
END $$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF coalesce(current_setting('app.env', true), '') = 'production' THEN
    DROP SCHEMA mock CASCADE;
    RAISE NOTICE 'mock schema dropped: app.env = production (1201_mock_state.sql)';
  END IF;
END $$;
