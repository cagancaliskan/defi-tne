-- 1302 · ops.secret_envelope — the secret store's ciphertext, readable only through three doors (Round 4 · Part 3 ·
-- Stage A, lane L7; plan "PART 3", "Storage/secrets/audit (AWS)": "secrets = KMS envelope (migration 1302
-- `ops.secret_envelope` with definer-only access `ops.secret_read/write/revoke`; GenerateDataKey + AES-256-GCM;
-- `withSecret` = halt gate → read → decrypt → callback → zero)"; ADR-0017 §3 decision 9; CONNECT LIST row 5).
-- Package Q-platform (the 13xx range). Needs 0001 (schemas, ops.now()), 0017 (the default read grants this file takes
-- back).
--   §1  ops.secret_envelope — one row per secret NAME: the wrapped data key and the AES-256-GCM ciphertext
--   §2  the doors — ops.secret_write / secret_read / secret_exists / secret_revoke, SECURITY DEFINER, app_staff only
--   §3  RLS and grants — NO runtime role holds any privilege on the table, SELECT included
--
-- WHAT IS STORED, AND WHAT IS NOT (CLAUDE.md rule 14 as decision 9 clarifies it: "ciphertext only in
-- ops.secret_envelope"). `register.provider_account.secret_name` keeps the NAME (`te/<tenantSlug>/<adapter>/<attempt>`,
-- adapters/shared/providers.ts). This table keeps, under that name, what lib/crypto/envelope.ts `seal` produced: the
-- data key WRAPPED by KMS (`wrapped_dek`, KMS's CiphertextBlob — useless without a KMS Decrypt that CloudTrail records
-- and that disabling the key stops), the GCM nonce and tag, and the ciphertext. Never a plaintext, never a data key in
-- the clear; the KMS key is named by its id (`kms_key_id`, an ARN or alias — an identifier, not a credential). In the
-- dev tier the wrapper is the local one (`kek_mode = 'local'`); the real secret store (ADAPTER_SECRETS=real) seals
-- with KMS in every tier, so a `local` row exists only in a developer's database or a test clone.
--
-- WHY NO SELECT, NOT EVEN FOR STAFF OR THE REGULATOR. ADR-10's "the regulator reads everything" is about records; this
-- is a vault, and a vault the support desk can SELECT from is a second copy of every credential's ciphertext in every
-- database dump a staff session can make. The only reader is `ops.secret_read(name)`, which returns ONE row for a name
-- the caller already knows (the connector's `secret_name`), never a list; `withSecret` (adapters/real/aws/secret-store.ts)
-- calls it only after the CB7 halt gate (adapters/shared/halt.ts) and opens it only in memory. tests/db/secret-envelope.test.ts
-- proves no app role holds SELECT and that every door refuses everyone but app_staff; grants-rls-coverage names the
-- table in EXEMPT with this reason, and schema-drift mirrors it (lib/db/schema/ops.ts) only so the types exist.
--
-- REVOKE IS A SHREDDER. A revoked row keeps its name and the instants and loses every byte (`wrapped_dek`, `iv`,
-- `auth_tag`, `ciphertext` NULL): a revoked credential that is still decryptable is not revoked. Writing the name again
-- (a fresh connect attempt reuses nothing — SEC-047 — but a rotation may) brings it back with new bytes.
--
-- FRESH vs LIVE. Idempotent: CREATE TABLE IF NOT EXISTS, CREATE OR REPLACE FUNCTION, DROP POLICY IF EXISTS then CREATE,
-- REVOKE then GRANT. Four SECURITY DEFINER functions, appended to tests/db/definer-catalog.test.ts and
-- tests/db/tenant-read-perimeter.test.ts DEFINER_EXECUTE. No enum, no job kind, no 0014 object.

-- ══ §1 · the envelope ════════════════════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS ops.secret_envelope (
  secret_name   text PRIMARY KEY
                CONSTRAINT secret_envelope_name CHECK (secret_name ~ '^te/[a-z0-9][a-z0-9-]*/[a-z0-9_]+(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?$'),
  envelope_version smallint NOT NULL DEFAULT 1 CONSTRAINT secret_envelope_version CHECK (envelope_version = 1),
  kek_mode      text NOT NULL CONSTRAINT secret_envelope_kek_mode CHECK (kek_mode IN ('local', 'kms')),
  kms_key_id    text NOT NULL CONSTRAINT secret_envelope_kms_key_id CHECK (length(kms_key_id) BETWEEN 1 AND 2048),
  wrapped_dek   bytea,
  iv            bytea,
  auth_tag      bytea,
  ciphertext    bytea,
  created_at    timestamptz NOT NULL DEFAULT ops.now(),
  rotated_at    timestamptz,
  revoked_at    timestamptz,
  -- A live row has every byte; a revoked row has none.
  CONSTRAINT secret_envelope_bytes CHECK (
    (revoked_at IS NULL AND wrapped_dek IS NOT NULL AND iv IS NOT NULL AND auth_tag IS NOT NULL AND ciphertext IS NOT NULL
       AND octet_length(iv) = 12 AND octet_length(auth_tag) = 16 AND octet_length(wrapped_dek) BETWEEN 32 AND 1024
       AND octet_length(ciphertext) BETWEEN 1 AND 65536)
    OR (revoked_at IS NOT NULL AND wrapped_dek IS NULL AND iv IS NULL AND auth_tag IS NULL AND ciphertext IS NULL))
);

COMMENT ON TABLE ops.secret_envelope IS
  '1302 (Round 4 · Part 3, ADR-0017 §3 decision 9): the secret store. One row per secret NAME holding the KMS-wrapped data key and the AES-256-GCM ciphertext (lib/crypto/envelope.ts) — never a plaintext. No runtime role holds any privilege on it; ops.secret_write/read/exists/revoke (SECURITY DEFINER, app_staff) are the only doors. Revoke nulls every byte.';
COMMENT ON COLUMN ops.secret_envelope.kms_key_id IS
  '1302: the key-encryption key''s identifier — a KMS key ARN or alias, or local:<variable>:<fingerprint> for the dev wrapper. An identifier, never key material.';

-- ══ §2 · the doors ═══════════════════════════════════════════════════════════════════════════════════════════════
-- Owned by app_migrator (no BYPASSRLS): its `migrator_all` policy below is what admits them. Every name is qualified;
-- search_path is pinned. A malformed name is refused with 22023 by the table's CHECK.

-- Write (or rotate) one secret. A rotation stamps rotated_at; a revoked name comes back with its new bytes.
CREATE OR REPLACE FUNCTION ops.secret_write(
  p_name text, p_kek_mode text, p_kms_key_id text, p_wrapped_dek bytea, p_iv bytea, p_auth_tag bytea, p_ciphertext bytea
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
BEGIN
  INSERT INTO ops.secret_envelope AS s (secret_name, kek_mode, kms_key_id, wrapped_dek, iv, auth_tag, ciphertext)
  VALUES (p_name, p_kek_mode, p_kms_key_id, p_wrapped_dek, p_iv, p_auth_tag, p_ciphertext)
  ON CONFLICT (secret_name) DO UPDATE
     SET kek_mode = EXCLUDED.kek_mode,
         kms_key_id = EXCLUDED.kms_key_id,
         wrapped_dek = EXCLUDED.wrapped_dek,
         iv = EXCLUDED.iv,
         auth_tag = EXCLUDED.auth_tag,
         ciphertext = EXCLUDED.ciphertext,
         rotated_at = ops.now(),
         revoked_at = NULL;
END
$fn$;

-- Read ONE live secret by its name: zero rows for an unknown or revoked name. Never a list.
CREATE OR REPLACE FUNCTION ops.secret_read(p_name text)
RETURNS TABLE (kek_mode text, kms_key_id text, wrapped_dek bytea, iv bytea, auth_tag bytea, ciphertext bytea)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
  SELECT s.kek_mode, s.kms_key_id, s.wrapped_dek, s.iv, s.auth_tag, s.ciphertext
    FROM ops.secret_envelope s
   WHERE s.secret_name = p_name AND s.revoked_at IS NULL
$fn$;

-- Is there a live secret under this name? No bytes leave.
CREATE OR REPLACE FUNCTION ops.secret_exists(p_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
  SELECT EXISTS (SELECT 1 FROM ops.secret_envelope s WHERE s.secret_name = p_name AND s.revoked_at IS NULL)
$fn$;

-- Revoke: every byte goes. True when a live secret was revoked, false when there was none.
CREATE OR REPLACE FUNCTION ops.secret_revoke(p_name text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE
  n integer;
BEGIN
  UPDATE ops.secret_envelope s
     SET wrapped_dek = NULL, iv = NULL, auth_tag = NULL, ciphertext = NULL, revoked_at = ops.now()
   WHERE s.secret_name = p_name AND s.revoked_at IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n > 0;
END
$fn$;

COMMENT ON FUNCTION ops.secret_write(text, text, text, bytea, bytea, bytea, bytea) IS
  '1302: seal-then-store — writes or rotates one secret''s envelope (the caller sealed it, lib/crypto/envelope.ts). SECURITY DEFINER; EXECUTE app_staff only (the AWS secret store adapter runs asStaff).';
COMMENT ON FUNCTION ops.secret_read(text) IS
  '1302: the one reader — one live envelope by its name, after the CB7 halt gate (withSecret). SECURITY DEFINER; EXECUTE app_staff only.';
COMMENT ON FUNCTION ops.secret_exists(text) IS
  '1302: whether a live secret is stored under the name; returns no bytes. SECURITY DEFINER; EXECUTE app_staff only.';
COMMENT ON FUNCTION ops.secret_revoke(text) IS
  '1302: revoke = shred — nulls every byte of the envelope and stamps revoked_at. SECURITY DEFINER; EXECUTE app_staff only.';

REVOKE ALL ON FUNCTION ops.secret_write(text, text, text, bytea, bytea, bytea, bytea) FROM PUBLIC;
REVOKE ALL ON FUNCTION ops.secret_read(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION ops.secret_exists(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION ops.secret_revoke(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops.secret_write(text, text, text, bytea, bytea, bytea, bytea) TO app_staff;
GRANT EXECUTE ON FUNCTION ops.secret_read(text) TO app_staff;
GRANT EXECUTE ON FUNCTION ops.secret_exists(text) TO app_staff;
GRANT EXECUTE ON FUNCTION ops.secret_revoke(text) TO app_staff;

-- ══ §3 · RLS and grants ══════════════════════════════════════════════════════════════════════════════════════════
-- RLS on, forced, and one policy: the migrator's — which is the owner the four doors run as. No runtime role has a
-- policy, and none has a privilege (0017's default SELECT for app_staff and app_regulator is taken back here).
ALTER TABLE ops.secret_envelope ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.secret_envelope FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON ops.secret_envelope;
CREATE POLICY migrator_all ON ops.secret_envelope TO app_migrator USING (true) WITH CHECK (true);

REVOKE ALL ON ops.secret_envelope FROM PUBLIC, app_login, app_tenant, app_staff, app_compliance, app_index, app_regulator, app_auth;
