-- 1007 · the weekly prices email: core.prices_subscriber (Round 4 · Part 2, lane L-PRICES; plan "PART 2",
-- the weekly prices email; founder, 11 Oct 2026: "the weekly prices email is built now — form, double
-- opt-in, unsubscribe, audit row, job — with the real delivery connected later", CONNECT LIST row 34).
-- Owner I-admin (the 10xx ops range), written by L-PRICES. Needs 0001 (ops.now()), 1008 (the
-- `prices_digest` job-kind slot, used by the job, not by this file).
--   §1  core.prices_subscriber — one row per address: pending → confirmed, deleted on unsubscribe
--   §2  the trigger — a confirmed address never goes back to pending; the address never changes
--   §3  RLS and grants — as core.lead (0914): written and read as app_staff, read by the regulator
--
-- THE FLOW. The landing's closing section has one address field, "Email me the prices weekly"
-- (components/landing/prices-subscribe.tsx → `subscribePricesAction`, lib/actions/public/prices.ts).
-- A new address is written PENDING with the SHA-256 of a one-time confirm token (48 hours) and gets
-- `prices.confirm`; the one button on /subscribe/<token> (`confirmPricesAction`) makes it CONFIRMED.
-- Every Monday 07:00 UTC the `prices_digest` job (lib/jobs/prices-digest.ts) sends `prices.weekly`
-- to each confirmed row and stamps `last_sent_week` ('2026-W42'). The one button on
-- /unsubscribe/<token> (`unsubscribePricesAction`) DELETES the row; the audit row keeps
-- `email_sha256` (`public.prices.unsubscribed`). The nightly retention job (lib/jobs/retention.ts,
-- as the migrator) deletes a pending row older than seven days.
--
-- ONLY HASHES OF TOKENS (CLAUDE.md rule 14; lint:schema). `confirm_token_sha256` and
-- `unsubscribe_token_sha256` are SHA-256 hex; the tokens themselves exist only in the mails.
-- `email_sha256` is sha256(lower(trim(email))) — the plan's `email_key`, renamed because rule 14
-- bans *key* columns — UNIQUE, so one address is one row whatever its case.
--
-- WHO WRITES. Every writer runs as app_staff through `asStaff(null, …)`, the way /contact writes
-- core.lead (0914): the person is signed out at every step, and the job has no person either.
-- What each may do is the grant (§3): insert the pending row, re-issue a pending row's confirm link,
-- confirm, stamp the week, re-mint the unsubscribe hash, delete. Nobody reads the table but staff
-- and the regulator; no tenant, provider or index session sees a row.
--
-- FRESH vs LIVE. Idempotent: CREATE TABLE / INDEX IF NOT EXISTS, DROP POLICY IF EXISTS then CREATE,
-- REVOKE then GRANT, CREATE OR REPLACE FUNCTION, DROP TRIGGER IF EXISTS then CREATE. The tenant write
-- perimeter (0023/0040) leaves a table outside its list alone. No 0014 object is touched, so no
-- `reapply-after` line. No SECURITY DEFINER function. One Drizzle
-- mirror table (lib/db/schema/core.ts `corePricesSubscriber`, W0 C0a), column for column.

-- ══ §1 · the subscriber ═══════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS core.prices_subscriber (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email                     text NOT NULL CHECK (length(email) BETWEEN 3 AND 320),
  email_sha256              char(64) NOT NULL UNIQUE CHECK (email_sha256 ~ '^[0-9a-f]{64}$'),
  locale                    text NOT NULL CHECK (locale IN ('en', 'tr')),
  status                    text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed')),
  -- The double opt-in link: set while pending, cleared when confirmed (one use).
  confirm_token_sha256      char(64) CHECK (confirm_token_sha256 ~ '^[0-9a-f]{64}$'),
  confirm_expires_at        timestamptz,
  confirmed_at              timestamptz,
  -- Every mail's unsubscribe link; the row goes with it.
  unsubscribe_token_sha256  char(64) NOT NULL UNIQUE CHECK (unsubscribe_token_sha256 ~ '^[0-9a-f]{64}$'),
  -- The ISO week of the last prices.weekly ('2026-W42'): one mail per subscriber per week.
  last_sent_week            text CHECK (last_sent_week ~ '^[0-9]{4}-W[0-9]{2}$'),
  created_at                timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT prices_subscriber_pending_link CHECK (
    status <> 'pending' OR (confirm_token_sha256 IS NOT NULL AND confirm_expires_at IS NOT NULL AND confirmed_at IS NULL)),
  CONSTRAINT prices_subscriber_confirmed CHECK (
    status <> 'confirmed' OR (confirmed_at IS NOT NULL AND confirm_token_sha256 IS NULL AND confirm_expires_at IS NULL)),
  -- Nothing is sent to an address that has not confirmed.
  CONSTRAINT prices_subscriber_sent_confirmed CHECK (last_sent_week IS NULL OR status = 'confirmed')
);
-- The confirm link's lookup; a live link names one row.
CREATE UNIQUE INDEX IF NOT EXISTS prices_subscriber_confirm_idx ON core.prices_subscriber (confirm_token_sha256)
  WHERE confirm_token_sha256 IS NOT NULL;
-- The job's scan and retention's.
CREATE INDEX IF NOT EXISTS prices_subscriber_status_idx ON core.prices_subscriber (status, created_at);

COMMENT ON TABLE core.prices_subscriber IS
  '1007 (Round 4 · Part 2, the weekly prices email): an address with no account that asked for the published prices by mail. pending (prices.confirm, 48 h) → confirmed (prices.weekly, Mondays 07:00 UTC, prices_digest); unsubscribe deletes the row (the audit keeps email_sha256); retention deletes a pending row after seven days. Only token hashes are kept. Written and read as app_staff, read by the regulator, as core.lead.';

-- ══ §2 · the trigger ══════════════════════════════════════════════════════════════════════
-- A policy cannot compare the row before and after, so the one rule that needs both is here: the
-- double opt-in is one way (a confirmed address is never pending again — asking again re-issues a
-- link only for a pending row), and the row keeps the address it was confirmed for.
CREATE OR REPLACE FUNCTION core.assert_prices_subscriber() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF OLD.status = 'confirmed' AND NEW.status <> 'confirmed' THEN
    RAISE EXCEPTION 'prices_subscriber_confirmed_final: a confirmed address is never pending again (1007)' USING ERRCODE = '42501';
  END IF;
  IF (NEW.id, NEW.email, NEW.email_sha256, NEW.created_at) IS DISTINCT FROM (OLD.id, OLD.email, OLD.email_sha256, OLD.created_at) THEN
    RAISE EXCEPTION 'prices_subscriber_immutable: the address of a subscriber never changes (1007)' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS prices_subscriber_rules ON core.prices_subscriber;
CREATE TRIGGER prices_subscriber_rules
  BEFORE UPDATE ON core.prices_subscriber
  FOR EACH ROW EXECUTE FUNCTION core.assert_prices_subscriber();

-- ══ §3 · RLS and grants ═══════════════════════════════════════════════════════════════════
ALTER TABLE core.prices_subscriber ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.prices_subscriber FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON core.prices_subscriber;
CREATE POLICY migrator_all ON core.prices_subscriber TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON core.prices_subscriber;
CREATE POLICY reg_r ON core.prices_subscriber FOR SELECT TO app_regulator USING (true);
DROP POLICY IF EXISTS staff_r ON core.prices_subscriber;
CREATE POLICY staff_r ON core.prices_subscriber FOR SELECT TO app_staff USING (true);
-- An address arrives unconfirmed and never sent to.
DROP POLICY IF EXISTS staff_i ON core.prices_subscriber;
CREATE POLICY staff_i ON core.prices_subscriber FOR INSERT TO app_staff
  WITH CHECK (status = 'pending' AND confirmed_at IS NULL AND last_sent_week IS NULL);
-- Re-issuing a link is for a pending row only; a confirmed row never goes back (the §2 trigger).
DROP POLICY IF EXISTS staff_u ON core.prices_subscriber;
CREATE POLICY staff_u ON core.prices_subscriber FOR UPDATE TO app_staff
  USING (true) WITH CHECK (status = 'confirmed' OR confirmed_at IS NULL);
-- Unsubscribe: the row goes.
DROP POLICY IF EXISTS staff_d ON core.prices_subscriber;
CREATE POLICY staff_d ON core.prices_subscriber FOR DELETE TO app_staff USING (true);

REVOKE ALL ON core.prices_subscriber FROM PUBLIC, app_tenant, app_staff, app_index, app_regulator, app_auth;
GRANT SELECT ON core.prices_subscriber TO app_staff, app_regulator;
GRANT INSERT (id, email, email_sha256, locale, confirm_token_sha256, confirm_expires_at, unsubscribe_token_sha256)
  ON core.prices_subscriber TO app_staff;
GRANT UPDATE (locale, status, confirm_token_sha256, confirm_expires_at, confirmed_at, unsubscribe_token_sha256, last_sent_week)
  ON core.prices_subscriber TO app_staff;
GRANT DELETE ON core.prices_subscriber TO app_staff;
