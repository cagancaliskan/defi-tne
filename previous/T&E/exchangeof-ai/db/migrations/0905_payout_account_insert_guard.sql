-- 0905 · compliance — a payout destination is added without four eyes only when the
-- organisation has none, and after that it is never added to, retired, deleted, re-homed or
-- re-dated except by the four-eyes move (08 §6). Owner P5-H. Wave 0 round 3, 24 Sep 2026
-- (verdict2-0 #3, the verifier's probe C4).
--
-- What 0903 still allowed, in the database's own terms:
--   · INSERT. `app_staff` inserted a second ACTIVE `trusted_payout_account` for any tenant:
--     accepted, with no four-eyes row at all. Settlement pays the NEWEST active destination
--     (lib/actions/transfers/core/settlement.ts, consent.ts: `order by added_at desc limit 1`),
--     so the payouts went to 'staff-inserted-ref'. Only the 24-hour hold stood in the way —
--     and the hold is `hold_24h(added_at)`, and the insert chose `added_at`.
--   · RETIRE. `active` true → false was not a change to `assert_payout_account_change`. With
--     two active destinations, retiring the newer one re-points settlement at the older; with
--     one, it stops every payout — and, because lib/actions/onboarding/payout.ts counted only
--     ACTIVE accounts, it re-opened the four-eyes-free "first destination" path, so a retire
--     followed by an add was a destination change nobody approved.
--   · DELETE, TENANT, ADDED_AT. None was judged either. A delete empties the list and re-opens
--     the first-destination path the same way; `tenant_id` moves a destination (one staff
--     inserted as "first" for a throwaway organisation) onto another organisation; `added_at`
--     back-dated ends the 24-hour hold without moving anything.
--
-- What this file adds (every rule is for every role but the migrator, which runs DDL and the
-- seed and is never a runtime connection — db/roles.sql; 0903 makes the same exception):
--   1. `compliance.payout_account_first_only()` — BEFORE INSERT. Takes the lock the onboarding
--      action takes (`payout_first:<tenant>`, the same key and hash), then refuses the insert
--      when the organisation has ANY destination, active or retired. The first destination
--      carries no approval (`change_four_eyes_id` NULL) and is added NOW (`added_at` is set
--      to `ops.now()`, whatever the statement said), so its hold is the full 24 hours. READ
--      COMMITTED only: a REPEATABLE READ or SERIALIZABLE snapshot is taken before the lock is
--      granted and cannot see a destination committed while this insert waited for it.
--   2. `compliance.payout_account_kept()` — BEFORE DELETE: refused.
--   3. `compliance.assert_payout_account_change()` replaced — everything 0903 checks, plus:
--        · RETIRE IS REFUSED. The product has no retire: the four-eyes move rewrites the
--          account in place and always leaves it active (lib/actions/compliance/payouts.ts),
--          and the four-eyes payload (`processor_ref`, `holder`, `jurisdiction`, `from_ref`,
--          0902) has no shape for "stop paying here". A retire is therefore not something a
--          second person could have approved, and it is refused outright rather than bound
--          to an approval that cannot describe it. (Reactivation stays what 0902/0903 made
--          it: a four-eyes change.)
--        · `id` and `tenant_id` never change: a destination belongs to one organisation, and
--          its four-eyes subject is `payout_account:<id>`.
--        · `added_at` changes only inside an approved move, and that move sets it to
--          `ops.now()` — the hold restarts with every new destination, which is what the
--          apply already writes; a back-date inside the same UPDATE is overwritten.
--
-- The function bodies read only schema-qualified objects and run with a pinned search_path.
-- Every statement is idempotent (CREATE OR REPLACE, DROP TRIGGER IF EXISTS).

-- 1 ── the first destination, and only the first ───────────────────────────────────────────
CREATE OR REPLACE FUNCTION compliance.payout_account_first_only() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'payout_first_isolation: a payout destination is added under READ COMMITTED, where the per-organisation lock is enough (08 §6)'
      USING ERRCODE = '42501';
  END IF;
  -- lib/actions/onboarding/payout.ts takes this lock with this key before it counts; a writer
  -- that did not go through the action waits here for the one that did, and then sees its row.
  PERFORM pg_advisory_xact_lock(hashtextextended('payout_first:' || NEW.tenant_id::text, 0));
  IF EXISTS (SELECT 1 FROM compliance.trusted_payout_account p WHERE p.tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'payout_first_only: this organisation already has a payout destination; another one is a four-eyes change of it (08 §6)'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.change_four_eyes_id IS NOT NULL THEN
    RAISE EXCEPTION 'payout_first_only: the first payout destination carries no approval; there is nothing yet to change (08 §6)'
      USING ERRCODE = '42501';
  END IF;
  NEW.added_at := ops.now();
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS payout_account_first_only ON compliance.trusted_payout_account;
CREATE TRIGGER payout_account_first_only
  BEFORE INSERT ON compliance.trusted_payout_account
  FOR EACH ROW EXECUTE FUNCTION compliance.payout_account_first_only();

-- 2 ── a destination is a record, never deleted at runtime ──────────────────────────────────
CREATE OR REPLACE FUNCTION compliance.payout_account_kept() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'payout_delete_refused: a payout destination is not deleted; an organisation left with none could add a first one without four eyes (08 §6)'
    USING ERRCODE = '42501';
END
$fn$;

DROP TRIGGER IF EXISTS payout_account_kept ON compliance.trusted_payout_account;
CREATE TRIGGER payout_account_kept
  BEFORE DELETE ON compliance.trusted_payout_account
  FOR EACH ROW EXECUTE FUNCTION compliance.payout_account_kept();

-- 3 ── the account moves only to what was approved, never away, never back in time ─────────
CREATE OR REPLACE FUNCTION compliance.assert_payout_account_change() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  fe record;
  runtime boolean := NOT pg_has_role(current_user, 'app_migrator', 'MEMBER');
BEGIN
  IF runtime THEN
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
      RAISE EXCEPTION 'payout_account_rehomed: a payout destination belongs to one organisation, under one id (08 §6)' USING ERRCODE = '42501';
    END IF;
    IF OLD.active AND NOT NEW.active THEN
      RAISE EXCEPTION 'payout_retire_refused: a payout destination is not retired; settlement pays the newest active one, so a retire moves the money or stops it, and only the four-eyes move changes a destination (08 §6)' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.processor_external_account_ref IS DISTINCT FROM OLD.processor_external_account_ref
     OR NEW.account_holder_name IS DISTINCT FROM OLD.account_holder_name
     OR NEW.bank_jurisdiction IS DISTINCT FROM OLD.bank_jurisdiction
     OR (NEW.active AND NOT OLD.active)
     OR NEW.change_four_eyes_id IS DISTINCT FROM OLD.change_four_eyes_id
     OR (runtime AND NEW.added_at IS DISTINCT FROM OLD.added_at) THEN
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

    -- A new destination starts a new 24-hour hold, whatever the statement wrote.
    NEW.added_at := ops.now();

    -- The change re-opens KYB as an event trigger; listings are held until it clears.
    INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, event_trigger)
    VALUES (NEW.tenant_id, (SELECT t.kyb_tier FROM core.tenant t WHERE t.id = NEW.tenant_id), 'pending', 'payout_destination_change');
  END IF;
  RETURN NEW;
END
$fn$;

-- The trigger itself (0009, `trusted_payout_account_change`) keeps its name; recreated so this
-- file alone leaves it bound to the function above.
DROP TRIGGER IF EXISTS trusted_payout_account_change ON compliance.trusted_payout_account;
CREATE TRIGGER trusted_payout_account_change
  BEFORE UPDATE ON compliance.trusted_payout_account
  FOR EACH ROW EXECUTE FUNCTION compliance.assert_payout_account_change();
