-- 1300 · ops.webhook_event — the webhook inbox (Round 4 · Part 3 · Stage A, lane L2; plan "PART 3", "Webhooks":
-- "migration 1300 `ops.webhook_event` (unique provider+event id, payload sha256, attempts, next_attempt_at; Sumsub
-- payloads nulled after processing; 90-day retention); route `app/api/webhooks/[provider]` (raw bytes ≤ 1 MB, verify per
-- vendor …, insert ON CONFLICT DO NOTHING, `after()` process, 200); handlers in each area via
-- `lib/webhooks/registry.ts`, idempotent, re-fetch the object; job `webhook_process` every 5 min, dead-letter Sev-3
-- after 8 attempts"; ADR-0017 §3 decision 3; CONNECT LIST rows 6, 12–18). Package Q-platform (the 13xx range).
-- Needs 0001 (schemas, ops.now()), 0017 (the default read grants for app_staff and app_regulator).
--   §1  ops.webhook_event — one row per (provider, the provider's own event id), stored only after its signature passed
--   §2  RLS and grants — app_staff reads, inserts and updates (the route and the job run asStaff); the regulator reads
--
-- WHAT A ROW IS. The route (`app/api/webhooks/[provider]/route.ts`) verifies the request FIRST (lib/webhooks/verify/*),
-- then inserts the parsed body here with ON CONFLICT (provider, event_id) DO NOTHING — a provider that retries a delivery,
-- or an attacker who replays a captured one, adds nothing — and answers 200. The work happens after the response
-- (`after()`), and again every five minutes for whatever did not finish (lib/jobs/webhook-process.ts): claim with a short
-- lease, run the area's handler (lib/webhooks/registry.ts — idempotent, and it RE-FETCHES the object from the provider
-- rather than trusting the payload), then stamp `processed_at` and `outcome`, or back off by `next_attempt_at`. After
-- eight failed attempts the row is dead-lettered (`dead_at`) and pages Sev-3.
--
-- WHAT IS KEPT, AND FOR HOW LONG. `payload_sha256` is the sha256 of the raw bytes that were verified, so a replay with a
-- different body under the same event id is visible (the route logs it). A Sumsub payload names a person (identity
-- documents, addresses): it is NULLED the moment the event is processed or dead-lettered — the CHECK below makes any
-- other state impossible — and the event id keeps the applicant id a replay needs. Every row goes after 90 days
-- (lib/jobs/retention.ts, as the migrator).
--
-- FRESH vs LIVE. Idempotent: CREATE TABLE IF NOT EXISTS, CREATE INDEX IF NOT EXISTS, DROP POLICY IF EXISTS then CREATE,
-- REVOKE then GRANT. No SECURITY DEFINER function, no enum, no job kind (webhook_process is 1012's).

-- ══ §1 · the inbox ════════════════════════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS ops.webhook_event (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider         text NOT NULL CONSTRAINT webhook_event_provider CHECK (provider IN ('stripe', 'sumsub', 'iyzico', 'postmark')),
  -- The provider's own id for the event (Stripe `evt_…`, iyzico's reference code, a Sumsub or Postmark composite).
  event_id         text NOT NULL CONSTRAINT webhook_event_event_id CHECK (length(event_id) BETWEEN 1 AND 300),
  event_type       text NOT NULL CONSTRAINT webhook_event_event_type CHECK (length(event_type) BETWEEN 1 AND 200),
  -- Stripe's two endpoints (the platform account and Connect); NULL for every other provider.
  scope            text CONSTRAINT webhook_event_scope CHECK (scope IN ('platform', 'connect')),
  payload          jsonb,
  payload_sha256   char(64) NOT NULL CONSTRAINT webhook_event_payload_sha256 CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  received_at      timestamptz NOT NULL DEFAULT ops.now(),
  attempts         integer NOT NULL DEFAULT 0 CONSTRAINT webhook_event_attempts CHECK (attempts >= 0),
  next_attempt_at  timestamptz NOT NULL DEFAULT ops.now(),
  -- The processing lease: a worker owns the row until then (a crashed worker's lease simply runs out).
  claimed_until    timestamptz,
  -- A short code, never a message (a message could carry a payload's words).
  last_error       text CONSTRAINT webhook_event_last_error CHECK (last_error ~ '^[a-z][a-z0-9_.]{0,63}$'),
  processed_at     timestamptz,
  outcome          text CONSTRAINT webhook_event_outcome CHECK (outcome IN ('handled', 'ignored')),
  dead_at          timestamptz,
  CONSTRAINT webhook_event_unique UNIQUE (provider, event_id),
  CONSTRAINT webhook_event_processed CHECK ((processed_at IS NULL) = (outcome IS NULL)),
  CONSTRAINT webhook_event_final CHECK (processed_at IS NULL OR dead_at IS NULL),
  CONSTRAINT webhook_event_payload_kept CHECK (payload IS NOT NULL OR processed_at IS NOT NULL OR dead_at IS NOT NULL),
  CONSTRAINT webhook_event_sumsub_nulled CHECK (provider <> 'sumsub' OR (processed_at IS NULL AND dead_at IS NULL) OR payload IS NULL)
);

CREATE INDEX IF NOT EXISTS webhook_event_due_idx ON ops.webhook_event (next_attempt_at) WHERE processed_at IS NULL AND dead_at IS NULL;
CREATE INDEX IF NOT EXISTS webhook_event_received_idx ON ops.webhook_event (received_at);

COMMENT ON TABLE ops.webhook_event IS
  '1300 (Round 4 · Part 3, ADR-0017 §3 decision 3): the webhook inbox. One row per (provider, event id), written only after the request''s signature passed (lib/webhooks/verify/*), ON CONFLICT DO NOTHING; processed after the response and by the webhook_process job (lib/webhooks/inbox.ts), dead-lettered with a Sev-3 page after eight attempts. A Sumsub payload is nulled once processed or dead-lettered; every row goes after 90 days (lib/jobs/retention.ts).';
COMMENT ON COLUMN ops.webhook_event.payload_sha256 IS
  '1300: sha256 of the raw bytes that were verified — a replay with another body under the same event id is visible.';
COMMENT ON COLUMN ops.webhook_event.payload IS
  '1300: the verified body as JSON. NULL for a Sumsub event once processed or dead-lettered (webhook_event_sumsub_nulled).';

-- ══ §2 · RLS and grants ═══════════════════════════════════════════════════════════════════════════════════════════
-- No tenant_id: the row belongs to the platform. The route (no session) and the job write as app_staff (`asStaff`); the
-- regulator reads everything (ADR-10); no tenant, index or login session touches it. The migrator deletes (retention).
ALTER TABLE ops.webhook_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.webhook_event FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON ops.webhook_event;
CREATE POLICY migrator_all ON ops.webhook_event TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON ops.webhook_event;
CREATE POLICY staff_r ON ops.webhook_event FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_i ON ops.webhook_event;
CREATE POLICY staff_i ON ops.webhook_event FOR INSERT TO app_staff WITH CHECK (true);
DROP POLICY IF EXISTS staff_u ON ops.webhook_event;
CREATE POLICY staff_u ON ops.webhook_event FOR UPDATE TO app_staff USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON ops.webhook_event;
CREATE POLICY reg_r ON ops.webhook_event FOR SELECT TO app_regulator USING (true);

REVOKE ALL ON ops.webhook_event FROM PUBLIC, app_login, app_tenant, app_index, app_auth;
GRANT SELECT, INSERT, UPDATE ON ops.webhook_event TO app_staff;
GRANT SELECT ON ops.webhook_event TO app_regulator;
GRANT SELECT, INSERT, UPDATE, DELETE ON ops.webhook_event TO app_migrator;
