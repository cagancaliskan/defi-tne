-- 0111 · passkeys: Better Auth's `passkey` model (Round 4 · Part 2, debt register #3; founder Q4,
-- 11 Oct 2026: "a passkey with user verification IS two-step on its own; added only by someone with
-- two-step on, after 'Confirm it's you'; password + code stays"). Owner P2 (L-AUTH).
-- Needs 0001 (ops.now()), 0002 (auth."user"), 0012 (app_auth's schema grants).
-- Corpus: ADR-10 (app_auth holds Better Auth's tables alone); ADR-11 (Better Auth's model, uuid
-- ids, schema `auth`); SECURITY-R1 SEC-011 (two-step sign-in).
--
-- WHAT THIS FILE DOES.
--   §1 auth.passkey — `@better-auth/passkey` 1.7.4's model, field for field
--      (node_modules/@better-auth/passkey/dist/index.mjs `schema`), plus `last_used_at` for
--      Account › Security's "Last used" line (stamped by lib/actions/auth/passkey.ts after a
--      sign-in with it; wall clock, like every Better Auth stamp). The Drizzle mirror is
--      lib/db/schema/auth.ts `authPasskey` (W0, C0a), column for column.
--   §2 grants — SELECT/INSERT/UPDATE/DELETE for app_auth and nobody else, like auth.two_factor
--      (0103 §1): the plugin writes as app_auth through Better Auth's own pool, and the
--      application reads the person's own rows as app_auth (lib/auth/passkey-policy.ts).
--
-- lint:schema. `credential_public_cose` is the credential's COSE PUBLIC key, base64url — a public
-- value, never a secret — but CLAUDE.md rule 14 bans any column named *key*, so the column says
-- what it holds without the word; the mirror maps Better Auth's `publicKey` field onto it and
-- lib/auth/server.ts configures `passkey()` with NO `schema.passkey.fields` mapping (see the
-- mirror's comment). `credential_id` is the authenticator's credential id: an identifier the
-- browser sends in the clear with every assertion, not a secret. T&E still holds no provider
-- credential (rule 14): a passkey is the PERSON's second factor.
--
-- One credential is one passkey: `credential_id` is UNIQUE, so the same authenticator credential
-- cannot be registered to two people (the plugin's verify-authentication finds the row by it).
-- A passkey goes with its person (ON DELETE CASCADE): erasure and account deletion leave none.
--
-- FRESH vs LIVE. Nothing after 0012 grants ON ALL TABLES IN SCHEMA auth, so the explicit REVOKE and
-- GRANT below are the grants on a fresh database and on the live one alike. Every statement is
-- idempotent (IF NOT EXISTS, REVOKE then GRANT). No 0014 object is touched, so no `reapply-after`
-- line. No SECURITY DEFINER function.

-- ══ §1 · auth.passkey ═════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS auth.passkey (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- The person's own label ("Work laptop"); null when they gave none.
  name                   text CHECK (name IS NULL OR length(name) BETWEEN 1 AND 64),
  -- Better Auth's `publicKey` field: the credential's COSE public key, base64url (see lint:schema above).
  credential_public_cose text NOT NULL,
  user_id                uuid NOT NULL REFERENCES auth."user"(id) ON DELETE CASCADE,
  credential_id          text NOT NULL UNIQUE,
  -- The authenticator's signature counter (WebAuthn §6.1.1); the plugin stores what it verified.
  counter                integer NOT NULL DEFAULT 0 CHECK (counter >= 0),
  -- 'singleDevice' | 'multiDevice' (synced), as @simplewebauthn reports it.
  device_type            text NOT NULL CHECK (device_type IN ('singleDevice', 'multiDevice')),
  backed_up              boolean NOT NULL DEFAULT false,
  -- Comma-separated transports the browser reported ('internal,hybrid'); may be empty.
  transports             text,
  created_at             timestamptz NOT NULL DEFAULT ops.now(),
  -- The authenticator model (AAGUID); all zeroes under `attestation: 'none'` on most platforms.
  aaguid                 text,
  -- Not a Better Auth field: the last successful sign-in with this passkey (wall clock).
  last_used_at           timestamptz
);
CREATE INDEX IF NOT EXISTS passkey_user_idx ON auth.passkey (user_id);

COMMENT ON TABLE auth.passkey IS
  '0111 (Round 4 · Part 2, debt register #3; founder Q4): @better-auth/passkey 1.7.4''s model. A passkey with user verification is two-step sign-in on its own; one is added only by a person with two-step on, after confirming it is them. credential_public_cose is the COSE public key (Better Auth''s publicKey field). app_auth only.';

-- ══ §2 · grants: app_auth alone ═══════════════════════════════════════════════════════════
REVOKE ALL ON auth.passkey FROM PUBLIC, app_login, app_tenant, app_staff, app_index, app_regulator;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth.passkey TO app_auth;
