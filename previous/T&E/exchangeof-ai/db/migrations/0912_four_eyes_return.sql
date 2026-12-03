-- 0912 · compliance — a two-person request can be RETURNED (Wave 5, W5-S; w5-staff-lists.md
-- §11.2, W5-13; BUILD-SPEC-W3-7 V28, founder question Q5-2 default "yes"). Compliance range 09xx:
-- the next free number after security round 2's 0909–0911 (SECURITY-R2 §4.1). 26 Sep 2026.
--
-- THE DEFECT. `ops.four_eyes_action` had two ways out — approved, then executed — and one open
-- request per subject ("open" = not executed: lib/actions/compliance/four-eyes.ts). A request
-- nobody would approve (the wrong halt, a ladder lift asked for too early, a payout change the
-- account holder did not mean) blocked every new request for its subject for good, because
-- nothing could close it.
--
-- THE FIX. A third way out: a DIFFERENT person who holds the approving verb returns it with a
-- reason, and the request is closed. Returned is final — a returned request is never approved,
-- never executed and never un-returned; asking again is a new request.
--
--   1. three columns — `returned_at`, `returned_by` (the person), `return_reason` (kept in the
--      record; never shown to the customer a payout request came from);
--   2. `four_eyes_return_or_approve` — a request is approved or returned, never both;
--      `four_eyes_return_complete` — the three are set together or not at all;
--      `four_eyes_return_not_requester` — the requester does not return their own request (they
--      would withdraw it, which is not built), as `four_eyes_two_people` holds for approval;
--   3. `ops.four_eyes_return_guard()` — BEFORE INSERT OR UPDATE, for every role but the migrator
--      (the seed writes historical exhibits): a request is born unreturned; the return is written
--      once and never moved; and it is written by the session's own person
--      (`returned_by = core.current_user()`), so no one returns in someone else's name;
--   4. grants as 0012 / 0702 gave the approval: UPDATE on the three columns only, to app_staff
--      (compliance's seats inherit it through app_compliance) and to app_index (the index
--      override's return). RLS is unchanged: 0020's staff and index_w policies already bound
--      which rows each role may update.
--
-- Every reader of an "open" request treats `returned_at IS NOT NULL` as closed
-- (lib/auth/access.ts `requireFourEyes`, the request handlers' one-open-request check, and the
-- compliance, index and customer reads). The Drizzle mirror is lib/db/schema/ops.ts.
--
-- Idempotent end to end (ADD COLUMN IF NOT EXISTS, constraints in DO blocks, CREATE OR REPLACE,
-- DROP TRIGGER IF EXISTS). No definer, so no definer-catalog row. tests/db/four-eyes-return.test.ts
-- holds this file.

-- 1 ── the columns ───────────────────────────────────────────────────────────────────────
ALTER TABLE ops.four_eyes_action ADD COLUMN IF NOT EXISTS returned_at timestamptz;
ALTER TABLE ops.four_eyes_action ADD COLUMN IF NOT EXISTS returned_by uuid REFERENCES auth."user"(id);
ALTER TABLE ops.four_eyes_action ADD COLUMN IF NOT EXISTS return_reason text;

COMMENT ON COLUMN ops.four_eyes_action.returned_at IS
  'W5-S (0912): when a second person closed the request without approving it. Final: never approved or executed after.';
COMMENT ON COLUMN ops.four_eyes_action.returned_by IS
  'W5-S (0912): who returned the request — never its requester, always the session''s own person.';
COMMENT ON COLUMN ops.four_eyes_action.return_reason IS
  'W5-S (0912): why it was returned, kept in the record. Staff-only; never shown to a customer.';

-- 2 ── approved or returned, never both; the three together; never by the requester ──────
DO $$ BEGIN
  ALTER TABLE ops.four_eyes_action ADD CONSTRAINT four_eyes_return_or_approve
    CHECK (returned_at IS NULL OR approved_at IS NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE ops.four_eyes_action ADD CONSTRAINT four_eyes_return_complete
    CHECK ((returned_at IS NULL) = (returned_by IS NULL) AND (returned_at IS NULL) = (return_reason IS NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE ops.four_eyes_action ADD CONSTRAINT four_eyes_return_not_requester
    CHECK (returned_by IS NULL OR returned_by <> requested_by);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3 ── born unreturned, returned once, by the session's own person ────────────────────────
CREATE OR REPLACE FUNCTION ops.four_eyes_return_guard() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  -- db/roles.sql: app_migrator runs DDL and the seed and is never a runtime connection.
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.returned_at IS NOT NULL OR NEW.returned_by IS NOT NULL OR NEW.return_reason IS NOT NULL THEN
      RAISE EXCEPTION 'four_eyes_born_returned: a four-eyes request is recorded open; a second person returns it afterwards (08 §6)'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.returned_at IS NOT NULL
     AND (NEW.returned_at IS DISTINCT FROM OLD.returned_at
          OR NEW.returned_by IS DISTINCT FROM OLD.returned_by
          OR NEW.return_reason IS DISTINCT FROM OLD.return_reason) THEN
    RAISE EXCEPTION 'four_eyes_already_returned: a return is written once (08 §6)' USING ERRCODE = '42501';
  END IF;
  IF OLD.returned_at IS NULL AND NEW.returned_at IS NOT NULL
     AND NEW.returned_by IS DISTINCT FROM core.current_user() THEN
    RAISE EXCEPTION 'four_eyes_return_not_the_session: a request is returned by the person signed in, in their own name (08 §6)'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$fn$;
REVOKE ALL ON FUNCTION ops.four_eyes_return_guard() FROM PUBLIC;

DROP TRIGGER IF EXISTS four_eyes_return_guard ON ops.four_eyes_action;
CREATE TRIGGER four_eyes_return_guard
  BEFORE INSERT OR UPDATE ON ops.four_eyes_action
  FOR EACH ROW EXECUTE FUNCTION ops.four_eyes_return_guard();

-- 4 ── who may write a return: the roles that may write an approval ─────────────────────────
GRANT UPDATE (returned_at, returned_by, return_reason) ON ops.four_eyes_action TO app_staff;
GRANT UPDATE (returned_at, returned_by, return_reason) ON ops.four_eyes_action TO app_index;
