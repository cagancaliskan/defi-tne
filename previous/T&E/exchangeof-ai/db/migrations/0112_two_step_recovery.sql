-- 0112 · recovery from a lost phone: core.two_step_recovery (Round 4 · Part 2, debt register #47;
-- founder Q-F7: a video check and a 72-hour hold; Q-F9: a one-person company or a personal account
-- has no second owner to reset a lost second factor). Owner P2 (L-AUTH).
-- Needs 0001 (core.current_user(), ops.now()), 0002 (auth."user"), 1009 (the job-kind slot).
--   §1  core.two_step_recovery — one row per recovery: open → cancelled | done
--   §2  the trigger — what may change, when a recovery may be done, three a month
--   §3  RLS and grants — written and read as app_staff only
--
-- THE FLOW. On /mfa ("Lost your phone?"), between the password and the code, a person ticks the
-- video-check consent (DECISIONS-SPEC J32) and passes the liveness check (adapters' Liveness,
-- mocked); `startTwoStepRecoveryAction` (lib/actions/auth/recovery.ts) then writes an OPEN row whose
-- `completes_at` is 72 hours on, and mails `two_step.recovery_started` with a one-time cancel link
-- whose SHA-256 alone is kept here (`cancel_token_sha256`, rule 14). The cancel link's one button
-- (`cancelTwoStepRecoveryAction`) makes it `cancelled`. The `two_step_recovery` job (hourly at :10,
-- lib/jobs/two-step-recovery.ts) makes every open row whose hold has run out `done`: the person's
-- two-step sign-in and passkeys are cleared (as app_auth) and `two_step.recovery_done` is mailed.
-- Staff, index and regulator seats are never recovered this way (ops_admin resets them on
-- /admin/users); the action and the job refuse them.
--
-- WHO WRITES. All three writers run as app_staff through `asStaff(null, …)` — the way sign-up and
-- /contact write their signed-out rows (0914): the person is signed out at every step. The trigger
-- (§2) is the rule a writer cannot skip: an insert is born open with a 72-hour hold, nothing but the
-- state and its stamp ever changes, `done` waits for the hold, and a fourth recovery inside thirty
-- days is refused. One open recovery per person is the partial unique index.
--
-- FRESH vs LIVE. Idempotent: CREATE TABLE / INDEX IF NOT EXISTS, CREATE OR REPLACE FUNCTION, DROP
-- TRIGGER / POLICY IF EXISTS then CREATE, REVOKE then GRANT. The tenant write perimeter (0023/0040)
-- leaves a table outside its list alone. No 0014 object is touched, so no `reapply-after` line. No
-- SECURITY DEFINER function. One Drizzle mirror table (lib/db/schema/core.ts `coreTwoStepRecovery`,
-- W0 C0a), column for column.

-- ══ §1 · the recovery ═════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS core.two_step_recovery (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES auth."user"(id) ON DELETE CASCADE,
  state               text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'cancelled', 'done')),
  -- J32: the explicit consent tick to the video check, before it started.
  consented_at        timestamptz NOT NULL,
  -- The liveness session that passed (adapters' Liveness), bound to this recovery's id.
  liveness_ref        text,
  -- SHA-256 hex of the one-time cancel token the mails carry; never the token (rule 14).
  cancel_token_sha256 char(64) NOT NULL UNIQUE CHECK (cancel_token_sha256 ~ '^[0-9a-f]{64}$'),
  started_at          timestamptz NOT NULL DEFAULT ops.now(),
  -- Q-F7: the 72-hour hold.
  completes_at        timestamptz NOT NULL,
  cancelled_at        timestamptz,
  completed_at        timestamptz,
  CONSTRAINT two_step_recovery_hold CHECK (completes_at >= started_at + interval '72 hours'),
  CONSTRAINT two_step_recovery_consent_first CHECK (consented_at <= started_at),
  CONSTRAINT two_step_recovery_cancelled_pair CHECK ((state = 'cancelled') = (cancelled_at IS NOT NULL)),
  CONSTRAINT two_step_recovery_done_pair CHECK ((state = 'done') = (completed_at IS NOT NULL))
);
-- One open recovery per person (`recovery_already_open`).
CREATE UNIQUE INDEX IF NOT EXISTS two_step_recovery_one_open ON core.two_step_recovery (user_id) WHERE state = 'open';
-- The job's scan and the three-a-month count.
CREATE INDEX IF NOT EXISTS two_step_recovery_due_idx ON core.two_step_recovery (completes_at) WHERE state = 'open';
CREATE INDEX IF NOT EXISTS two_step_recovery_user_idx ON core.two_step_recovery (user_id, started_at DESC);

COMMENT ON TABLE core.two_step_recovery IS
  '0112 (Round 4 · Part 2, debt register #47; founder Q-F7): recovery of two-step sign-in after a lost phone — a consented video check, then a 72-hour hold the person can cancel from the mail. open → cancelled | done; the two_step_recovery job completes it. One open per person, three per thirty days. Written and read as app_staff only; only the cancel token''s SHA-256 is kept.';

-- ══ §2 · the trigger ══════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION core.assert_two_step_recovery() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  recent integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.state <> 'open' OR NEW.cancelled_at IS NOT NULL OR NEW.completed_at IS NOT NULL THEN
      RAISE EXCEPTION 'recovery_born_open: a recovery starts open (0112)' USING ERRCODE = '42501';
    END IF;
    -- Three a month (Q-F7): counted over the thirty days before this one starts, every state.
    SELECT count(*) INTO recent FROM core.two_step_recovery
     WHERE user_id = NEW.user_id AND started_at > NEW.started_at - interval '30 days';
    IF recent >= 3 THEN
      RAISE EXCEPTION 'recovery_limited: three recoveries in thirty days (0112)' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE: nothing but the state and its stamp ever changes, and only an open recovery changes.
  IF (NEW.id, NEW.user_id, NEW.consented_at, NEW.liveness_ref, NEW.cancel_token_sha256, NEW.started_at, NEW.completes_at)
     IS DISTINCT FROM (OLD.id, OLD.user_id, OLD.consented_at, OLD.liveness_ref, OLD.cancel_token_sha256, OLD.started_at, OLD.completes_at) THEN
    RAISE EXCEPTION 'recovery_immutable: only the state of a recovery changes (0112)' USING ERRCODE = '42501';
  END IF;
  IF OLD.state <> 'open' THEN
    RAISE EXCEPTION 'recovery_not_open: a cancelled or done recovery is final (0112)' USING ERRCODE = '42501';
  END IF;
  IF NEW.state = 'done' AND NEW.completes_at > ops.now() THEN
    RAISE EXCEPTION 'recovery_hold_running: a recovery is done only after its 72-hour hold (0112)' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS two_step_recovery_rules ON core.two_step_recovery;
CREATE TRIGGER two_step_recovery_rules
  BEFORE INSERT OR UPDATE ON core.two_step_recovery
  FOR EACH ROW EXECUTE FUNCTION core.assert_two_step_recovery();

-- ══ §3 · RLS and grants ═══════════════════════════════════════════════════════════════════
ALTER TABLE core.two_step_recovery ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.two_step_recovery FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON core.two_step_recovery;
CREATE POLICY migrator_all ON core.two_step_recovery TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON core.two_step_recovery;
CREATE POLICY staff_r ON core.two_step_recovery FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_i ON core.two_step_recovery;
CREATE POLICY staff_i ON core.two_step_recovery FOR INSERT TO app_staff
  WITH CHECK (state = 'open' AND cancelled_at IS NULL AND completed_at IS NULL);
DROP POLICY IF EXISTS staff_u ON core.two_step_recovery;
CREATE POLICY staff_u ON core.two_step_recovery FOR UPDATE TO app_staff
  USING (state = 'open') WITH CHECK (state IN ('cancelled', 'done'));

REVOKE ALL ON core.two_step_recovery FROM PUBLIC, app_tenant, app_staff, app_index, app_regulator, app_auth;
GRANT SELECT ON core.two_step_recovery TO app_staff;
GRANT INSERT (id, user_id, consented_at, liveness_ref, cancel_token_sha256, completes_at) ON core.two_step_recovery TO app_staff;
GRANT UPDATE (state, cancelled_at, completed_at) ON core.two_step_recovery TO app_staff;
