-- 0212 · register.probe_receipt — the seller's probe receipt on file, as an application record (Round 4 · Part 3 ·
-- Stage A, lane L5; plan "PART 3", "Connectors, attestation, third leg": "0212 (`register.probe_receipt` app table)";
-- ADR-0017 §3 decision 8's migration table). Owner A-register (the register's 02xx range); the number is the plan's,
-- unchanged by L0 (P3-CONTRACTS).
--
-- WHAT IT REPLACES. A weak instrument (OpenAI Guaranteed Capacity, Anthropic Priority Tier — no read-only capacity
-- surface, 19 §2) is upgraded to `strong` by the seller's own probe receipt (critic A1; 08 §2.2): the seller runs the
-- published script locally against its own key and uploads the signed rate-limit response; the app never sees a key
-- (Invariant 1). The bytes are a `core.document` and the listing's row is market.seller_probe_receipt (0007). Until this
-- file the FACT "a receipt is on file for this commitment", which the attestation poll reads, lived in the mock vendor's
-- `mock.probe_receipt` (1201) — written through the mock adapter's `recordProbeReceipt` on the bare app_login connection.
-- It is the application's own record, not a vendor's: the real attestation (lane L10: openai/anthropic weak + probe
-- receipt) reads it the same way. 1206 copies the mock rows here and drops mock.probe_receipt.
--
--   §1  register.probe_receipt — one row per commitment ref (the key the attestation is polled by: the commitment id),
--       the newest receipt; written by the broker (app_staff: lib/actions/market-seller/wizard.ts receiptStep, after the
--       seller's own transaction filed the document)
--   §2  register.probe_receipt_on_file(ref) — the one question the attestation asks, SECURITY DEFINER: the mock runs on
--       the bare app_login connection (1202), which holds no privilege on the register; app_login and app_staff
--   §3  RLS and grants — staff reads and writes; the regulator reads; the tenant reads its own (tenant_rw, SELECT only)
--
-- Idempotent: CREATE TABLE IF NOT EXISTS, CREATE OR REPLACE FUNCTION, DROP POLICY IF EXISTS then CREATE, REVOKE then
-- GRANT. One SECURITY DEFINER function, appended to tests/db/definer-catalog.test.ts and tests/db/tenant-read-perimeter
-- .test.ts DEFINER_EXECUTE. The tenant cannot write it (S in 0023's classification: the broker writes it).

-- ══ §1 · the table ═══════════════════════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS register.probe_receipt (
  commitment_ref  text PRIMARY KEY CONSTRAINT probe_receipt_ref CHECK (length(commitment_ref) BETWEEN 1 AND 200),
  tenant_id       uuid NOT NULL REFERENCES core.tenant(id) ON DELETE RESTRICT,
  listing_id      uuid REFERENCES market.listing(id) ON DELETE SET NULL,
  document_id     uuid REFERENCES core.document(id) ON DELETE RESTRICT,
  document_sha256 char(64) NOT NULL CONSTRAINT probe_receipt_document_hex CHECK (document_sha256 ~ '^[0-9a-f]{64}$'),
  observed_at     timestamptz NOT NULL,
  headroom        jsonb NOT NULL DEFAULT '{}' CONSTRAINT probe_receipt_headroom CHECK (jsonb_typeof(headroom) = 'object'),
  -- 'app' since 0212; 'mock_copy' for a row 1206 copied from mock.probe_receipt.
  origin          text NOT NULL DEFAULT 'app' CONSTRAINT probe_receipt_origin CHECK (origin IN ('app', 'mock_copy')),
  created_at      timestamptz NOT NULL DEFAULT ops.now(),
  updated_at      timestamptz NOT NULL DEFAULT ops.now()
);
CREATE INDEX IF NOT EXISTS probe_receipt_tenant_idx ON register.probe_receipt (tenant_id);

COMMENT ON TABLE register.probe_receipt IS
  '0212 (Round 4 · Part 3): the seller''s probe receipt on file for a commitment — the fact that upgrades a weak attestation to strong (critic A1). Keyed by the ref the attestation is polled by (the commitment id). Written by the broker after the seller filed the document (wizard.ts receiptStep); read by the attestation through register.probe_receipt_on_file.';

-- ══ §2 · the one question ════════════════════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION register.probe_receipt_on_file(p_ref text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
  SELECT EXISTS (SELECT 1 FROM register.probe_receipt r WHERE r.commitment_ref = p_ref)
$fn$;

COMMENT ON FUNCTION register.probe_receipt_on_file(text) IS
  '0212: is a probe receipt on file for the commitment ref — yes or no, nothing else. SECURITY DEFINER; EXECUTE app_login (the mock attestation''s bare connection, 1202) and app_staff (the vendor attestation, lane L10).';

REVOKE ALL ON FUNCTION register.probe_receipt_on_file(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION register.probe_receipt_on_file(text) TO app_login, app_staff;

-- ══ §3 · RLS and grants ══════════════════════════════════════════════════════════════════════════════════════════
ALTER TABLE register.probe_receipt ENABLE ROW LEVEL SECURITY;
ALTER TABLE register.probe_receipt FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON register.probe_receipt;
CREATE POLICY migrator_all ON register.probe_receipt TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON register.probe_receipt;
CREATE POLICY staff_r ON register.probe_receipt FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_i ON register.probe_receipt;
CREATE POLICY staff_i ON register.probe_receipt FOR INSERT TO app_staff WITH CHECK (true);
DROP POLICY IF EXISTS staff_u ON register.probe_receipt;
CREATE POLICY staff_u ON register.probe_receipt FOR UPDATE TO app_staff USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON register.probe_receipt;
CREATE POLICY reg_r ON register.probe_receipt FOR SELECT TO app_regulator USING (true);
DROP POLICY IF EXISTS tenant_rw ON register.probe_receipt;
CREATE POLICY tenant_rw ON register.probe_receipt FOR SELECT TO app_tenant USING (tenant_id = core.current_tenant());

REVOKE ALL ON register.probe_receipt FROM PUBLIC, app_login, app_tenant, app_staff, app_compliance, app_index, app_regulator, app_auth;
GRANT SELECT ON register.probe_receipt TO app_tenant;
GRANT SELECT, INSERT, UPDATE ON register.probe_receipt TO app_staff;
GRANT SELECT ON register.probe_receipt TO app_regulator;
GRANT SELECT, INSERT, UPDATE, DELETE ON register.probe_receipt TO app_migrator;
