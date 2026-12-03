-- 0903 · compliance — a four-eyes request is born unsigned, and a payout approval is spent by
-- the move it authorises (08 §6). Owner P5-H. Wave 0, 24 Sep 2026 (the adversarial verifier's
-- finding #5 against 0902).
--
-- What 0902 still allowed, in the database's own terms:
--   · a runtime role could INSERT an `ops.four_eyes_action` row that was ALREADY approved (or
--     executed). `ops.four_eyes_once` is a BEFORE UPDATE trigger and never saw it, so the
--     approve step — the second person — was skipped entirely, and the account then moved to
--     the inserted payload. Probe: app_staff inserted a payout request with `approved_by` /
--     `approved_at` filled in and moved the account to 'preapproved'.
--   · `compliance.assert_payout_account_change` required the approval to be unexecuted but
--     never marked it executed. The TypeScript stamped it afterwards; a writer that moved the
--     account and did not stamp left an approval that had moved the account and could move it
--     again — back and forth — for as long as the account's `change_four_eyes_id` pointed
--     elsewhere. Probe: approval F2 moved the account, F3 moved it back, F2 moved it again.
--
-- What this file adds:
--   1. `ops.four_eyes_born_unsigned()` — BEFORE INSERT: for every role but the migrator (the
--      seed writes historical exhibits, e.g. a restore approved and executed six days ago), a
--      new row carries no `approved_by`, `approved_at` or `executed_at`. The second signature
--      is an UPDATE by a different person, which 0902's `four_eyes_once` and 0011's
--      `four_eyes_two_people` already judge.
--   2. `compliance.assert_payout_account_change()` replaced — everything 0902 checks, plus:
--        · binding a NEW approval id (`change_four_eyes_id`) is itself a change that must pass
--          the checks, so an approval cannot be attached without being judged and spent;
--        · the approval row is read FOR UPDATE, and stamped `executed_at = ops.now()` by the
--          trigger in the same statement that moves the account. An approval that has moved
--          an account is spent the instant it does, whoever the writer is.
--      lib/actions/compliance/payouts.ts no longer consumes; it checks the stamp.
--
-- Every statement is idempotent (CREATE OR REPLACE, DROP TRIGGER IF EXISTS).

-- 1 ── born unsigned ──────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION ops.four_eyes_born_unsigned() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  -- db/roles.sql: app_migrator runs DDL and the seed and is never a runtime connection.
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;
  IF NEW.approved_by IS NOT NULL OR NEW.approved_at IS NOT NULL OR NEW.executed_at IS NOT NULL THEN
    RAISE EXCEPTION 'four_eyes_born_signed: a four-eyes request is recorded unsigned; the second person approves it afterwards (08 §6)'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS four_eyes_born_unsigned ON ops.four_eyes_action;
CREATE TRIGGER four_eyes_born_unsigned
  BEFORE INSERT ON ops.four_eyes_action
  FOR EACH ROW EXECUTE FUNCTION ops.four_eyes_born_unsigned();

-- 2 ── the account moves only to what was approved, and the move spends the approval ─────
CREATE OR REPLACE FUNCTION compliance.assert_payout_account_change() RETURNS trigger AS $$
DECLARE
  fe record;
BEGIN
  IF NEW.processor_external_account_ref IS DISTINCT FROM OLD.processor_external_account_ref
     OR NEW.account_holder_name IS DISTINCT FROM OLD.account_holder_name
     OR NEW.bank_jurisdiction IS DISTINCT FROM OLD.bank_jurisdiction
     OR (NEW.active AND NOT OLD.active)
     OR NEW.change_four_eyes_id IS DISTINCT FROM OLD.change_four_eyes_id THEN
    IF NEW.change_four_eyes_id IS NULL THEN
      RAISE EXCEPTION 'payout_change_four_eyes: changing a payout destination is a four-eyes action (08 §6)' USING ERRCODE = '42501';
    END IF;
    IF NEW.change_four_eyes_id IS NOT DISTINCT FROM OLD.change_four_eyes_id THEN
      RAISE EXCEPTION 'payout_change_unbound: this approval has already changed this account (08 §6)' USING ERRCODE = '42501';
    END IF;

    -- Locked: two writers presenting the same approval queue here, and the second finds it
    -- spent by the first.
    SELECT f.kind::text AS kind, f.subject_ref, f.approved_at, f.executed_at, f.payload
      INTO fe
      FROM ops.four_eyes_action f
     WHERE f.id = NEW.change_four_eyes_id
       FOR UPDATE;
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

    -- Spent by the move itself: one approval, one change (0902 `four_eyes_once` refuses any
    -- later rewrite of the stamp).
    UPDATE ops.four_eyes_action SET executed_at = ops.now()
     WHERE id = NEW.change_four_eyes_id AND executed_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'payout_change_unbound: the change must be the one a second person approved for this account, unused (08 §6)' USING ERRCODE = '42501';
    END IF;

    -- The change re-opens KYB as an event trigger; listings are held until it clears.
    INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, event_trigger)
    VALUES (NEW.tenant_id, (SELECT kyb_tier FROM core.tenant WHERE id = NEW.tenant_id), 'pending', 'payout_destination_change');
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

-- The trigger itself (0009, `trusted_payout_account_change`) keeps its name; recreated so this
-- file alone leaves it bound to the function above.
DROP TRIGGER IF EXISTS trusted_payout_account_change ON compliance.trusted_payout_account;
CREATE TRIGGER trusted_payout_account_change
  BEFORE UPDATE ON compliance.trusted_payout_account
  FOR EACH ROW EXECUTE FUNCTION compliance.assert_payout_account_change();
