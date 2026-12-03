-- 0914 · core.lead — what a visitor without an account sends from /contact: "Join the waitlist",
-- "Contact us", and an AI provider's enrolment (Round 3 · Stage 6, lane B; plan Part 5a; founder,
-- 10 Oct 2026: "providers join through this same form"). Owner: lane B (the 0914 slot the stage
-- spec gives `core.lead`). Needs 0001 (core.current_user(), ops.now()), 0002 (auth."user").
--   §1  core.lead — one row per message; no account, no organisation, no tenant_id
--   §2  RLS and grants — staff read, insert (unhandled) and record their own handling; the
--       regulator reads; no tenant, index or provider session reads a row at all
--
-- WHO WRITES. `submitLeadAction` (lib/actions/public/leads.ts) through `asStaff(null, …)`, the way
-- sign-up writes core.waitlist_entry: the row is born unhandled and uninvited (the insert policy
-- says so). The desk records "Invite to apply" and "Mark handled" through Desk › Deals ›
-- Enquiries (lib/actions/desk/enquiries.ts) as the person of the session — the update policy
-- refuses a handling that names anybody else. Nothing deletes a row but the nightly retention job
-- (lib/jobs/retention.ts, twelve months; it runs as the migrator).
--
-- WHY NOT core.waitlist_entry. That table is for applicants WITH accounts (sign-up creates the
-- account and the entry together; approval turns the entry into an organisation). A lead is a
-- person who is not ready for an account, or has a question; it never becomes an organisation by
-- itself — the desk invites them to apply, and the application is a waitlist entry like any other.
--
-- FRESH vs LIVE. Idempotent: CREATE TABLE / INDEX IF NOT EXISTS, DROP POLICY IF EXISTS then CREATE,
-- REVOKE then GRANT. The tenant write perimeter (0023/0040, re-run after every migration) leaves a
-- table outside its list alone. No 0014 object is touched, so no `reapply-after` line. No SECURITY
-- DEFINER function. One Drizzle mirror table (lib/db/schema/core.ts `coreLead`).

-- ══ §1 · the message ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS core.lead (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind        text NOT NULL CHECK (kind IN ('waitlist', 'contact')),
  name        text NOT NULL,
  email       text NOT NULL,
  company     text,
  interest    text NOT NULL CHECK (interest IN ('buy', 'sell', 'both', 'provider', 'question')),
  message     text CHECK (length(message) <= 2000),
  locale      text NOT NULL CHECK (locale IN ('en', 'tr')),
  created_at  timestamptz NOT NULL DEFAULT ops.now(),
  handled_at  timestamptz,
  handled_by  uuid REFERENCES auth."user"(id),
  invited_at  timestamptz,
  invited_by  uuid REFERENCES auth."user"(id),
  note        text,
  CONSTRAINT lead_handled_pair CHECK ((handled_at IS NULL) = (handled_by IS NULL)),
  CONSTRAINT lead_invited_pair CHECK ((invited_at IS NULL) = (invited_by IS NULL))
);
CREATE INDEX IF NOT EXISTS lead_created_idx ON core.lead (created_at DESC);

COMMENT ON TABLE core.lead IS
  '0914 (Round 3 plan Part 5a): a message from /contact — the waitlist, a question, or an AI provider enrolling — from a person with no account. Written signed out as app_staff (born unhandled, uninvited); the desk invites to apply or marks it handled as itself. Read by staff and the regulator only. Kept twelve months (lib/jobs/retention.ts).';

-- ══ §2 · RLS and grants ═══════════════════════════════════════════════════════════════════
ALTER TABLE core.lead ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.lead FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON core.lead;
CREATE POLICY migrator_all ON core.lead TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON core.lead;
CREATE POLICY reg_r ON core.lead FOR SELECT TO app_regulator USING (true);
DROP POLICY IF EXISTS staff_r ON core.lead;
CREATE POLICY staff_r ON core.lead FOR SELECT TO app_staff USING (true);
-- A message arrives as nobody's work yet: never already handled or invited.
DROP POLICY IF EXISTS staff_i ON core.lead;
CREATE POLICY staff_i ON core.lead FOR INSERT TO app_staff
  WITH CHECK (handled_at IS NULL AND handled_by IS NULL AND invited_at IS NULL AND invited_by IS NULL);
-- The desk records its own handling: the person the row names last is the person of the session.
DROP POLICY IF EXISTS staff_u ON core.lead;
CREATE POLICY staff_u ON core.lead FOR UPDATE TO app_staff
  USING (true) WITH CHECK (coalesce(handled_by, invited_by) = core.current_user());

REVOKE ALL ON core.lead FROM PUBLIC, app_tenant, app_staff, app_index, app_regulator, app_auth;
GRANT SELECT ON core.lead TO app_staff, app_regulator;
GRANT INSERT (kind, name, email, company, interest, message, locale) ON core.lead TO app_staff;
GRANT UPDATE (handled_at, handled_by, invited_at, invited_by, note) ON core.lead TO app_staff;
