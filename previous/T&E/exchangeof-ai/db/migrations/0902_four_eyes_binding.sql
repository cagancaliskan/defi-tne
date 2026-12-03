-- 0902 · compliance — a four-eyes approval authorises ONE change, and a payout approval
-- authorises exactly the change that was asked for (08 §6). Owner P5-H. Wave 0, 24 Sep 2026
-- (docs/design/2026-09-24-radical-simplification-plan.md §1 "Three control gaps").
--
-- What was wrong, in the database's own terms:
--   · `compliance.assert_payout_account_change` (0009) asked only that `change_four_eyes_id`
--     be NOT NULL. Any approved row — of any kind, for any subject, already used or not —
--     satisfied it, and the new reference, holder and jurisdiction were typed by the
--     approving officer AFTER approval, so the approved change and the applied change were
--     never compared. A holder or jurisdiction change did not fire the trigger at all.
--   · `ops.four_eyes_action.executed_at` could be written again, so one approval passed the
--     TypeScript check twice.
--
-- What this file adds:
--   1. `ops.four_eyes_action.payload` — what the requester asked for, written once at
--      insert. app_staff and app_index hold UPDATE on three columns only (0012/0702), so the
--      payload cannot move after the request.
--   2. `four_eyes_payout_bound` — a payout change names its account as
--      `payout_account:<uuid>` and carries the new reference, holder, jurisdiction and the
--      reference it replaces. NOT VALID: an incrementally migrated development database may
--      still hold rows in the two retired subject formats (`tenant:<uuid>` and
--      `tenant:<uuid>:payout:<ref>`); a fresh database holds only valid rows (the seeds are
--      fixed in the same wave), and every new or updated row is checked either way.
--   3. `ops.four_eyes_once()` — approval is written once, execution is written once, and
--      nothing executes before it is approved.
--   4. `compliance.assert_payout_account_change()` replaced — a change of reference, holder,
--      jurisdiction, or a reactivation, must carry a DIFFERENT approval from the one already
--      on the row, of kind `payout_destination_change`, for this account, approved, not yet
--      executed, whose payload is exactly the new values and whose `from_ref` is the value
--      being replaced. The re-KYB insert is kept.
--
-- The other kinds' subject formats (`sanction_event:<uuid>`, `halt:<uuid>`,
-- `series:<uuid>`) are enforced in TypeScript (`FOUR_EYES_SUBJECT`, lib/auth/access.ts), not
-- here: tests insert placeholder subjects for unrelated constraints.

-- 1 ── the request's own words ───────────────────────────────────────────────────────────
ALTER TABLE ops.four_eyes_action ADD COLUMN IF NOT EXISTS payload jsonb;
COMMENT ON COLUMN ops.four_eyes_action.payload IS
  'What the requester asked for, written once at insert (08 §6). For payout_destination_change: {processor_ref, holder, jurisdiction, from_ref[, supersedes]}.';

-- 2 ── a payout change is bound to one account and one set of values ─────────────────────
DO $$ BEGIN
  ALTER TABLE ops.four_eyes_action ADD CONSTRAINT four_eyes_payout_bound CHECK (
    kind <> 'payout_destination_change'
    -- Every test is coalesced to a boolean: a CHECK passes on NULL, and a missing key or a
    -- NULL payload would otherwise read as "unknown" and be let through.
    OR (
      subject_ref ~ '^payout_account:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND payload IS NOT NULL
      AND coalesce(jsonb_typeof(payload -> 'processor_ref') = 'string', false)
      AND coalesce(jsonb_typeof(payload -> 'holder') = 'string', false)
      AND coalesce(jsonb_typeof(payload -> 'jurisdiction') = 'string', false)
      AND coalesce(jsonb_typeof(payload -> 'from_ref') = 'string', false)
      AND coalesce(payload -> 'supersedes' IS NULL OR jsonb_typeof(payload -> 'supersedes') = 'array', false)
    )
  ) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3 ── approved once, executed once, never executed unapproved ───────────────────────────
CREATE OR REPLACE FUNCTION ops.four_eyes_once() RETURNS trigger AS $$
BEGIN
  IF OLD.executed_at IS NOT NULL AND NEW.executed_at IS DISTINCT FROM OLD.executed_at THEN
    RAISE EXCEPTION 'four_eyes_already_executed: a four-eyes approval authorises one change (08 §6)' USING ERRCODE = '42501';
  END IF;
  IF OLD.approved_at IS NOT NULL
     AND (NEW.approved_at IS DISTINCT FROM OLD.approved_at OR NEW.approved_by IS DISTINCT FROM OLD.approved_by) THEN
    RAISE EXCEPTION 'four_eyes_already_approved: the second signature is written once (08 §6)' USING ERRCODE = '42501';
  END IF;
  IF NEW.executed_at IS NOT NULL AND NEW.approved_at IS NULL THEN
    RAISE EXCEPTION 'four_eyes_not_approved: nothing executes before the second person approves it (08 §6)' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS four_eyes_once ON ops.four_eyes_action;
CREATE TRIGGER four_eyes_once
  BEFORE UPDATE ON ops.four_eyes_action
  FOR EACH ROW EXECUTE FUNCTION ops.four_eyes_once();

-- 4 ── the account moves only to what was approved, once ─────────────────────────────────
CREATE OR REPLACE FUNCTION compliance.assert_payout_account_change() RETURNS trigger AS $$
DECLARE
  fe record;
BEGIN
  IF NEW.processor_external_account_ref IS DISTINCT FROM OLD.processor_external_account_ref
     OR NEW.account_holder_name IS DISTINCT FROM OLD.account_holder_name
     OR NEW.bank_jurisdiction IS DISTINCT FROM OLD.bank_jurisdiction
     OR (NEW.active AND NOT OLD.active) THEN
    IF NEW.change_four_eyes_id IS NULL THEN
      RAISE EXCEPTION 'payout_change_four_eyes: changing a payout destination is a four-eyes action (08 §6)' USING ERRCODE = '42501';
    END IF;
    IF NEW.change_four_eyes_id IS NOT DISTINCT FROM OLD.change_four_eyes_id THEN
      RAISE EXCEPTION 'payout_change_unbound: this approval has already changed this account (08 §6)' USING ERRCODE = '42501';
    END IF;

    SELECT f.kind::text AS kind, f.subject_ref, f.approved_at, f.executed_at, f.payload
      INTO fe
      FROM ops.four_eyes_action f
     WHERE f.id = NEW.change_four_eyes_id;
    -- Its own test: the record is unassigned when nothing was found, and reading a field
    -- of an unassigned record is an error rather than a NULL.
    IF NOT FOUND THEN
      RAISE EXCEPTION 'payout_change_unbound: the change must be the one a second person approved for this account, unused (08 §6)' USING ERRCODE = '42501';
    END IF;

    IF fe.kind <> 'payout_destination_change'
       OR fe.subject_ref IS DISTINCT FROM 'payout_account:' || NEW.id::text
       OR fe.approved_at IS NULL
       OR fe.executed_at IS NOT NULL
       OR fe.payload IS NULL
       OR NEW.processor_external_account_ref IS DISTINCT FROM (fe.payload ->> 'processor_ref')
       OR NEW.account_holder_name IS DISTINCT FROM (fe.payload ->> 'holder')
       OR NEW.bank_jurisdiction::text IS DISTINCT FROM (fe.payload ->> 'jurisdiction')
       OR OLD.processor_external_account_ref IS DISTINCT FROM (fe.payload ->> 'from_ref') THEN
      RAISE EXCEPTION 'payout_change_unbound: the change must be the one a second person approved for this account, unused (08 §6)' USING ERRCODE = '42501';
    END IF;

    -- The change re-opens KYB as an event trigger; listings are held until it clears.
    INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, event_trigger)
    VALUES (NEW.tenant_id, (SELECT kyb_tier FROM core.tenant WHERE id = NEW.tenant_id), 'pending', 'payout_destination_change');
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

-- The trigger itself (0009, `trusted_payout_account_change`) is unchanged and keeps its
-- name; recreated here so this file alone leaves it bound to the function above.
DROP TRIGGER IF EXISTS trusted_payout_account_change ON compliance.trusted_payout_account;
CREATE TRIGGER trusted_payout_account_change
  BEFORE UPDATE ON compliance.trusted_payout_account
  FOR EACH ROW EXECUTE FUNCTION compliance.assert_payout_account_change();
