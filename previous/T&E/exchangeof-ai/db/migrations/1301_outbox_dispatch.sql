-- 1301 · the outbox learns to send — sealed variables, a dispatcher's columns, and the suppression list (Round 4 ·
-- Part 3 · Stage A, lane L2; plan "PART 3", "Mail/chat/pager": "`enqueueOutbox` stops redacting before send; the outbox
-- stores the masked body + `sealed_vars` (envelope-encrypted: KMS in hardened tiers, `OUTBOX_SEAL_KEY` in dev);
-- `lib/mail/dispatch.ts` (SKIP LOCKED claim, unseal, suppression list, İYS hold for commercial mail to TR recipients,
-- Postmark streams, List-Unsubscribe one-click, sets sent_at and nulls sealed_vars) inline via `after()` + job
-- `outbox_dispatch` every minute; migration 1301 (outbox columns + `ops.mail_suppression`)"; ADR-0017 §3 decision 4;
-- debt register #79; CONNECT LIST rows 6, 8). Package Q-platform (the 13xx range). Needs 0011 (ops.outbox_message), 1300
-- (ops.webhook_event, which a suppression cites), 0017 (the default read grants).
--   §1  ops.outbox_message — the dispatcher's columns and the rules that hold them together
--   §2  ops.mail_suppression — addresses a provider told us not to mail, by the sha256 of the address
--   §3  grants and RLS
--
-- THE ROW, SINCE PART 3. `subject` and `body` are rendered with every bearer secret MASKED (a reset link keeps its shape
-- and loses its key — lib/queries/auth/redact-links.ts); that is what /admin/tools, a staff session or the regulator can
-- ever read. The TRUE variables are in `sealed_vars` — a `tev1.…` envelope (lib/crypto/envelope.ts, context
-- {purpose: outbox, name: <row id>}) — only while the mail waits: the dispatcher opens them in memory, sends, and nulls
-- them in the same statement that stamps `sent_at` (outbox_sent_nulls_sealed). A mail with no secret in it has no
-- envelope (`sealed_vars` and `unsealed_reason` both NULL).
--
-- WHEN SEALING IS NOT AVAILABLE (the binding rule from batch 1; ADR-0017 §3 decision 9). The hardened tiers seal only
-- with KMS, and KMS arrives in stage C; a staging deploy before then cannot seal. The queue NEVER fails a mail over that:
-- it stores the masked body with `sealed_vars` NULL and says why in `unsealed_reason` (a short code), and the dispatcher
-- sends the masked body only. Nothing of the true values is stored, logged or carried in an error.
--
-- THE DISPATCHER'S COLUMNS. `attempts`, `next_attempt_at` (NULL = due now), `claimed_until` (the lease of the worker that
-- holds the row — FOR UPDATE SKIP LOCKED claims, the send happens outside any transaction), `last_error` (a short code),
-- `failed_at` (eight failed attempts: given up, sealed values nulled, Sev-3), `provider_message_id` (Postmark's id), and
-- the HOLD: `held_reason` 'suppressed' (the address is on the suppression list — terminal, sealed values nulled) or
-- 'iys_pending' (a commercial mail to a recipient in Türkiye, waiting for the İYS registration — connect-list row 8).
-- `mail_class` is the catalogue's (lib/mail/catalogue.ts): transactional | commercial.
--
-- FRESH vs LIVE. Idempotent: ADD COLUMN IF NOT EXISTS, constraints in duplicate_object guards, CREATE … IF NOT EXISTS,
-- DROP POLICY IF EXISTS then CREATE, REVOKE then GRANT. Every existing row is valid under the new rules (no envelope, no
-- hold, transactional, never attempted), and the first dispatcher run sends the unsent ones through the chosen transport
-- (the mock delivers nowhere). No SECURITY DEFINER function, no enum, no job kind (outbox_dispatch is 1011's).

-- ══ §1 · ops.outbox_message ═══════════════════════════════════════════════════════════════════════════════════════
ALTER TABLE ops.outbox_message
  ADD COLUMN IF NOT EXISTS mail_class          text NOT NULL DEFAULT 'transactional',
  ADD COLUMN IF NOT EXISTS sealed_vars         text,
  ADD COLUMN IF NOT EXISTS unsealed_reason     text,
  ADD COLUMN IF NOT EXISTS attempts            integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS next_attempt_at     timestamptz,
  ADD COLUMN IF NOT EXISTS claimed_until       timestamptz,
  ADD COLUMN IF NOT EXISTS last_error          text,
  ADD COLUMN IF NOT EXISTS held_reason         text,
  ADD COLUMN IF NOT EXISTS held_at             timestamptz,
  ADD COLUMN IF NOT EXISTS failed_at           timestamptz,
  ADD COLUMN IF NOT EXISTS provider_message_id text;

DO $$ BEGIN
  ALTER TABLE ops.outbox_message ADD CONSTRAINT outbox_mail_class CHECK (mail_class IN ('transactional', 'commercial'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE ops.outbox_message ADD CONSTRAINT outbox_sealed_shape CHECK (sealed_vars IS NULL OR sealed_vars ~ '^tev1\.(local|kms)\.[A-Za-z0-9_.-]+$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE ops.outbox_message ADD CONSTRAINT outbox_unsealed_reason CHECK (unsealed_reason IS NULL OR unsealed_reason IN ('seal_mode_refused', 'seal_not_built', 'seal_failed'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  -- A row is sealed, or says why it is not, or carried nothing to seal — never both.
  ALTER TABLE ops.outbox_message ADD CONSTRAINT outbox_sealed_or_reason CHECK (sealed_vars IS NULL OR unsealed_reason IS NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  -- "sets sent_at and nulls sealed_vars": a sent mail keeps no true value.
  ALTER TABLE ops.outbox_message ADD CONSTRAINT outbox_sent_nulls_sealed CHECK (sent_at IS NULL OR sealed_vars IS NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE ops.outbox_message ADD CONSTRAINT outbox_failed_nulls_sealed CHECK (failed_at IS NULL OR sealed_vars IS NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE ops.outbox_message ADD CONSTRAINT outbox_sent_or_failed CHECK (sent_at IS NULL OR failed_at IS NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE ops.outbox_message ADD CONSTRAINT outbox_held_reason CHECK (held_reason IS NULL OR held_reason IN ('suppressed', 'iys_pending'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE ops.outbox_message ADD CONSTRAINT outbox_held_at CHECK ((held_reason IS NULL) = (held_at IS NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  -- A suppressed mail will never be sent, so it keeps no true value either.
  ALTER TABLE ops.outbox_message ADD CONSTRAINT outbox_suppressed_nulls_sealed CHECK (held_reason IS DISTINCT FROM 'suppressed' OR sealed_vars IS NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE ops.outbox_message ADD CONSTRAINT outbox_attempts CHECK (attempts >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE ops.outbox_message ADD CONSTRAINT outbox_last_error CHECK (last_error IS NULL OR last_error ~ '^[a-z][a-z0-9_.]{0,63}$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS outbox_due_idx ON ops.outbox_message (queued_at)
  WHERE sent_at IS NULL AND failed_at IS NULL AND held_reason IS NULL;

COMMENT ON COLUMN ops.outbox_message.sealed_vars IS
  '1301: the TRUE template variables, a tev1 envelope (lib/crypto/envelope.ts; context purpose=outbox, name=<row id>), only while the mail waits; nulled when it is sent, given up or suppressed. subject/body are always the MASKED rendering.';
COMMENT ON COLUMN ops.outbox_message.unsealed_reason IS
  '1301: why a mail that carries a secret was stored without an envelope (sealing unavailable: seal_mode_refused | seal_not_built | seal_failed); the dispatcher then sends the masked body only.';
COMMENT ON COLUMN ops.outbox_message.held_reason IS
  '1301: suppressed (the address is on ops.mail_suppression; terminal) or iys_pending (a commercial mail to a recipient in Türkiye, waiting for the İYS registration).';

-- ══ §2 · ops.mail_suppression ═════════════════════════════════════════════════════════════════════════════════════
-- Addresses a provider told us not to mail (a hard bounce, a spam complaint, an unsubscribe from a stream), by the sha256
-- of the trimmed, lower-cased address — the dispatcher only needs to MATCH an address, so the list never holds one. A
-- suppression is added from an authenticated Postmark webhook (adding one only ever stops mail); it is lifted only when a
-- re-fetch of the provider's own state confirms (lib/webhooks/handlers/postmark.ts). Kept until lifted: no retention.
CREATE TABLE IF NOT EXISTS ops.mail_suppression (
  address_sha256   char(64) NOT NULL CONSTRAINT mail_suppression_address CHECK (address_sha256 ~ '^[0-9a-f]{64}$'),
  stream           text NOT NULL CONSTRAINT mail_suppression_stream CHECK (stream IN ('transactional', 'broadcast', 'all')),
  reason           text NOT NULL CONSTRAINT mail_suppression_reason CHECK (reason IN ('hard_bounce', 'spam_complaint', 'manual_suppression', 'unsubscribed')),
  source           text NOT NULL CONSTRAINT mail_suppression_source CHECK (source IN ('postmark_webhook', 'staff')),
  webhook_event_id uuid REFERENCES ops.webhook_event(id) ON DELETE SET NULL,
  suppressed_at    timestamptz NOT NULL DEFAULT ops.now(),
  PRIMARY KEY (address_sha256, stream)
);

COMMENT ON TABLE ops.mail_suppression IS
  '1301 (Round 4 · Part 3, ADR-0017 §3 decision 4): addresses not to mail, by sha256(lower(trim(address))), per stream (or all). Written from authenticated Postmark webhooks (lib/webhooks/handlers/postmark.ts); read by the dispatcher (lib/mail/dispatch.ts) before every send.';

-- ══ §3 · grants and RLS ═══════════════════════════════════════════════════════════════════════════════════════════
-- The queue writes the outbox on the runtime login connection outside the caller's transaction (adapters/shared/db.ts;
-- 1201/1202 granted it for the mock mailer, which was the only writer then — the queue is now the platform's own,
-- lib/mail/outbox.ts, so the grant is restated here for every tier). The dispatcher and the webhook handler run as
-- app_staff, which already holds the outbox (0012) and gets the suppression list here.
GRANT SELECT, INSERT ON ops.outbox_message TO app_login;
GRANT UPDATE (template) ON ops.outbox_message TO app_login;

ALTER TABLE ops.mail_suppression ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.mail_suppression FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON ops.mail_suppression;
CREATE POLICY migrator_all ON ops.mail_suppression TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON ops.mail_suppression;
CREATE POLICY staff_r ON ops.mail_suppression FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_w ON ops.mail_suppression;
CREATE POLICY staff_w ON ops.mail_suppression TO app_staff USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON ops.mail_suppression;
CREATE POLICY reg_r ON ops.mail_suppression FOR SELECT TO app_regulator USING (true);

REVOKE ALL ON ops.mail_suppression FROM PUBLIC, app_login, app_tenant, app_index, app_auth;
GRANT SELECT, INSERT, UPDATE, DELETE ON ops.mail_suppression TO app_staff;
GRANT SELECT ON ops.mail_suppression TO app_regulator;
GRANT SELECT, INSERT, UPDATE, DELETE ON ops.mail_suppression TO app_migrator;
