-- 0103 · session security: two-step sign-in storage, the step-up and activity stamps, an
-- impersonation that cannot be extended, and staff out of the session table. Owner SEC-L1
-- (the P2 range; 0101 stays reserved for W2-L1).
-- Corpus: SECURITY-R1 SEC-011 (two-step sign-in, step-up), SEC-014 (impersonation lifetime),
-- SEC-035 (staff idle timeout), SEC-065 (session tokens readable by app_staff); ADR-10 (app_auth
-- holds Better Auth's tables alone); ADR-11 (Better Auth's model, uuid ids, schema `auth`).
--
-- WHAT THIS FILE DOES.
--   §1 auth.two_factor — Better Auth 1.7.4's `twoFactor` plugin model, column for column
--      (node_modules/better-auth/dist/plugins/two-factor/schema.mjs): the TOTP secret and the
--      recovery codes, both CIPHERTEXT under Better Auth's symmetric encryption
--      (`storeBackupCodes: 'encrypted'`), the verified flag and the plugin's own lockout
--      counters. One row per person (UNIQUE user_id: the plugin updates the row it finds, it
--      never inserts a second). SELECT/INSERT/UPDATE/DELETE for app_auth and nobody else.
--   §2 auth."user".two_factor_enabled — the plugin's user field (default false).
--      auth.session.step_up_at — when this session last confirmed the password (and code):
--      `requireStepUp` (lib/auth/step-up.ts) allows ten minutes. auth.session.last_active_at —
--      touched at most once a minute for staff, index and regulator seats (30 minutes idle,
--      12 hours absolute). Both are WALL-CLOCK stamps, like every Better Auth stamp: written by
--      the application with the system clock, never `ops.now()`, so `pnpm clock advance` can
--      neither expire nor extend a confirmation.
--   §3 an impersonated session cannot be extended, un-marked or stepped up. Better Auth caps
--      an impersonation at one hour only while the `dont_remember` cookie is sent; without it
--      `/get-session` refreshed the row to now + 7 days on every call, for ever, and the
--      operator's own offboarding ended nothing (the row belongs to the customer). The trigger
--      compares NEW with OLD only — no clock — so it holds whatever the clock says.
--   §4 app_staff loses SELECT on auth.session (0015 §2 granted it for an /admin/users list of
--      live sessions that reads through Better Auth's API instead; no app_staff reader exists —
--      grepped app, lib, components, db/seed, scripts, e2e, 24 Sep 2026). The table carries
--      every live session TOKEN, and a token is the session.
--
-- lint:schema. `secret` in §1 is the ONE named exemption to Invariant 1's credential-column
-- ban (SECURITY-R1 founder question 11, default "add it"): the value is ciphertext under
-- Better Auth's symmetric encryption, readable by app_auth only, and it is a credential of the
-- PERSON's second factor — never a provider credential, which T&E still never holds.
-- Proposed ADR-0003 amendment text: "24 Sep 2026 — auth.two_factor.secret and .backup_codes
-- hold Better Auth ciphertext of a person's two-step sign-in (TOTP secret, recovery codes);
-- readable by app_auth only; the one named exemption to the *secret* column ban."
--
-- FRESH vs LIVE. Nothing after this file grants on auth.* (0012 is the only `ON ALL TABLES IN
-- SCHEMA auth`, and it runs first), so a fresh database and the live one reach the same
-- grants. Every statement is idempotent (IF NOT EXISTS, CREATE OR REPLACE, DROP TRIGGER IF
-- EXISTS, GRANT/REVOKE). No 0014 object is touched, so no `reapply-after` line.

-- ══ §1 · auth.two_factor ══════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS auth.two_factor (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- lint-schema: allow secret Better Auth's twoFactor plugin field: the person's TOTP secret as Better Auth ciphertext (symmetricEncrypt) readable by app_auth only and never a provider credential (SECURITY-R1 SEC-011 and founder question 11).
  secret                    text NOT NULL,
  -- Ciphertext of the ten recovery codes (`storeBackupCodes: 'encrypted'`).
  backup_codes              text NOT NULL,
  user_id                   uuid NOT NULL UNIQUE REFERENCES auth."user"(id) ON DELETE CASCADE,
  -- false while an enrolment waits for its first code (`skipVerificationOnEnable: false`).
  verified                  boolean NOT NULL DEFAULT true,
  failed_verification_count integer NOT NULL DEFAULT 0 CHECK (failed_verification_count >= 0),
  locked_until              timestamptz
);

REVOKE ALL ON auth.two_factor FROM PUBLIC, app_login, app_tenant, app_staff, app_index, app_regulator;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth.two_factor TO app_auth;

-- ══ §2 · the stamps ═══════════════════════════════════════════════════════════════════════
ALTER TABLE auth."user"
  ADD COLUMN IF NOT EXISTS two_factor_enabled boolean NOT NULL DEFAULT false;

ALTER TABLE auth.session
  ADD COLUMN IF NOT EXISTS step_up_at     timestamptz,
  ADD COLUMN IF NOT EXISTS last_active_at timestamptz;

-- ══ §3 · an impersonation stays what it was minted as ═════════════════════════════════════
-- On INSERT: an impersonated row carries no step-up (the operator does not hold the person's
-- password). On UPDATE of a row that WAS impersonated: the marker stays, `expires_at` may only
-- move earlier, and `step_up_at` stays null. A person's own session is untouched: it still
-- slides, and still records its step-up.
CREATE OR REPLACE FUNCTION auth.session_impersonation_is_fixed() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.impersonated_by IS NOT NULL THEN
      NEW.step_up_at := NULL;
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.impersonated_by IS NOT NULL THEN
    NEW.impersonated_by := OLD.impersonated_by;
    NEW.expires_at := LEAST(NEW.expires_at, OLD.expires_at);
    NEW.step_up_at := NULL;
  END IF;
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS session_impersonation_fixed ON auth.session;
CREATE TRIGGER session_impersonation_fixed
  BEFORE INSERT OR UPDATE ON auth.session
  FOR EACH ROW EXECUTE FUNCTION auth.session_impersonation_is_fixed();

-- ══ §4 · session tokens are app_auth's alone ══════════════════════════════════════════════
REVOKE SELECT ON auth.session FROM app_staff;
REVOKE ALL ON auth.session FROM app_regulator, app_tenant, app_index;
