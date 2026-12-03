-- 0104 · GOV4 in the database: a staff or index seat is the person's only kind of seat, and a
-- staff or index person signs their own trading prohibition. Owner SEC-L1 (the P2 range).
-- Corpus: SECURITY-R1 SEC-015; ADR-09 (no shared personnel); 04 §8 GOV3/GOV4; ADR-0003 #9.
--
-- THE GAP. 0002's barrier trigger (made SECURITY DEFINER by 0100 §4) forbade exactly one pair:
-- te_staff × benchmark_admin. A desk user could also hold `buyer_officer` in customer B — any
-- colluding owner invites any corporate address — match B at the corridor floor as the desk,
-- switch organisation, and act as the buyer. An index_admin with a signing-officer seat could
-- revise the point its own ask is screened against. Nothing forbade either.
--
-- WHAT THIS FILE DOES.
--   §0 pre-flight: refuses to migrate a database where a person already holds a staff or index
--      seat beside a seat of any other organisation type (the seed has none; grepped
--      db/seed/auth.ts 24 Sep 2026 — every seated person holds one organisation type).
--   §1 auth.assert_barrier_membership, same trigger, wider rule: a te_staff or benchmark_admin
--      seat is exclusive with EVERY other organisation type (customer, provider, regulator, and
--      the other side of the barrier), in both insert orders. Every seat write of one person is
--      serialised on an advisory lock keyed on the user id, so two concurrent inserts — a
--      customer seat and a staff seat for the same person, in two transactions — cannot both
--      pass: the second waits for the first and then sees its row. The message keeps its
--      `barrier_membership:` prefix, which lib/actions/auth/invitation.ts maps to
--      `org_type_exclusivity`.
--   §2 core.trading_prohibition_record gets its first runtime write path: an INSERT by
--      app_staff for the session's OWN user id (`core.current_user()`, the GUC withSession sets)
--      and only for an organisation in which that person holds a te_staff or benchmark_admin
--      seat. lib/actions/auth/trading-prohibition.ts `signTradingProhibitionAction` is its one
--      caller; until this file the table had no runtime writer at all (seed only), so the
--      annual reaffirmation GOV4 requires could not be made. No UPDATE, no DELETE: a signature
--      is a new row, and the session's staleness reads the latest one.
--
-- FRESH vs LIVE. Idempotent: CREATE OR REPLACE, DROP POLICY IF EXISTS. The trigger itself is
-- 0002's (`member_barrier_exclusivity`), unchanged; only its function body moves. No 0014 object
-- is touched, so no `reapply-after` line.

-- ══ §0 · pre-flight ═══════════════════════════════════════════════════════════════════════
DO $$
DECLARE
  violators integer;
BEGIN
  SELECT count(*) INTO violators FROM (
    SELECT m.user_id
      FROM auth.member m
      JOIN core.tenant t ON t.id = m.organization_id
     GROUP BY m.user_id
    HAVING bool_or(t.org_type::text IN ('te_staff', 'benchmark_admin'))
       AND count(DISTINCT t.org_type) > 1
  ) v;
  IF violators > 0 THEN
    RAISE EXCEPTION '0104: % person(s) hold a te_staff or benchmark_admin seat beside a seat of another organisation type; remove the extra seat before migrating (SECURITY-R1 SEC-015)', violators;
  END IF;
END $$;

-- ══ §1 · a staff or index seat is the person's only kind of seat ═════════════════════════════
CREATE OR REPLACE FUNCTION auth.assert_barrier_membership() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  new_type text;
  clash    text;
BEGIN
  -- One person's seat writes, one at a time, until the transaction ends: the check below then
  -- sees every seat another transaction committed first.
  PERFORM pg_advisory_xact_lock(hashtextextended('auth.member:' || NEW.user_id::text, 0));

  SELECT t.org_type::text INTO new_type FROM core.tenant t WHERE t.id = NEW.organization_id;
  IF new_type IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT t.org_type::text INTO clash
    FROM auth.member m
    JOIN core.tenant t ON t.id = m.organization_id
   WHERE m.user_id = NEW.user_id
     AND m.id IS DISTINCT FROM NEW.id
     AND t.org_type::text <> new_type
     AND (new_type IN ('te_staff', 'benchmark_admin') OR t.org_type::text IN ('te_staff', 'benchmark_admin'))
   LIMIT 1;
  IF clash IS NOT NULL THEN
    RAISE EXCEPTION 'barrier_membership: a user holding a % seat may not also hold a % seat (ADR-09, GOV3/GOV4, SECURITY-R1 SEC-015)', clash, new_type
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $fn$;

REVOKE EXECUTE ON FUNCTION auth.assert_barrier_membership() FROM PUBLIC;
COMMENT ON FUNCTION auth.assert_barrier_membership() IS
  '0104: a te_staff or benchmark_admin seat is exclusive with every other organisation type, in both insert orders; one person''s seat writes are serialised on an advisory lock. SECURITY DEFINER because app_auth, which accepts invitations, holds no USAGE on schema core (0100 §4).';

-- ══ §2 · a staff or index person signs their own prohibition ════════════════════════════════
DROP POLICY IF EXISTS self_sign ON core.trading_prohibition_record;
CREATE POLICY self_sign ON core.trading_prohibition_record FOR INSERT TO app_staff
  WITH CHECK (
    user_id = core.current_user()
    AND EXISTS (
      SELECT 1
        FROM auth.member m
        JOIN core.tenant t ON t.id = m.organization_id
       WHERE m.user_id = trading_prohibition_record.user_id
         AND m.organization_id = trading_prohibition_record.tenant_id
         AND t.org_type IN ('te_staff', 'benchmark_admin')
    )
  );
