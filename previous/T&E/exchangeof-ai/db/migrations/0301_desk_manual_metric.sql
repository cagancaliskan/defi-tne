-- 0301 · desk manual metric — Layer 1. Owner P5-B (desk).
-- Corpus: 14 §1 ("the Friday five: emails sent · calls held · tenants connected · reports
-- delivered · days to CFTC filing") · P5B-desk.md build item 1 ("the roadmap five with
-- EDITABLE MANUAL ROWS for emails/calls/days-to-filing"). Four of the five roadmap figures
-- (emails sent, calls held, tenants connected, reports delivered) are hand-entered from the
-- week's own record — there is no table anywhere upstream that could derive them — so this
-- is a small, honest key/value ledger, one row per (metric, week), editable from the page,
-- and shown through <Figure> with sourceKind 'manual' and quality 'measured' so the reader
-- sees it is not a computed figure. `days to the CFTC filing target` is NOT stored here — it
-- is computed at render time from clock() and content/facts.ts's cftc.target_filing_date.
--
-- Global — the desk operates on one calendar, not per-tenant — same footing as
-- desk.provider_record (0300): no tenant_id, no RLS, a plain GRANT to app_staff.

CREATE TABLE IF NOT EXISTS desk.manual_metric (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_code  text NOT NULL,       -- 'roadmap.emails_sent' | 'roadmap.calls_held' | 'roadmap.tenants_connected' | 'roadmap.reports_delivered'
  week_start   date NOT NULL,       -- Monday of the ISO week this row reports
  reading      numeric(20,6) NOT NULL,  -- a count, not a money amount — no currency sibling needed
  note         text,
  updated_by   uuid REFERENCES auth."user"(id),
  updated_at   timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (metric_code, week_start)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON desk.manual_metric TO app_staff;
