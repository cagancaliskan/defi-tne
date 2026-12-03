-- 0101 · owner authority grants (founder decision F1, 24 Sep 2026; ADR-0003 #9 amended). Owner P2.
-- Needs 0100 (the membership perimeter) and 0033 (the second-person verification it tightens).
-- Corpus: docs/design/2026-09-24-radical-simplification-plan.md F1 · ADR-09/10/11 · 16 §4.4 ·
-- Invariants 14, 15 · BUILD-SPEC §3.1 (W2-L1, R22).
--   §3  core.member_grant — the ledger (append-only; revocation is a stamp)
--   §4  its integrity trigger, and the seat trigger that keeps a grant from outliving its owner
--   §5  RLS and grants — class S (0023): no tenant write; staff writes pinned to the session
--   §6  core.v_member_authority — who can sign / buy for a company, one SQL answer
--   §7  16 §4.4 tightened: a verifier authored no term of the commitment
--
-- THE MODEL. A seat still carries exactly one role, of its organisation's type (0100). In a
-- customer organisation an `owner` seat may ALSO hold `sign` (every verb of `signing_officer`) or
-- `buy` (every verb of `buyer_officer`), or both. The verb sets are derived in lib/auth/roles.ts
-- (`GRANT_PERMS`); which owner holds which grant is data, read with the seat at session start
-- (lib/queries/auth/tenant.ts `membershipsOf`). Only an owner gives or takes away a grant, only an
-- owner holds one, only in a customer organisation — the index barrier and the org-type rule are
-- untouched. A grant never outlives the owner seat: the action takes it away first and audits it
-- (`role_changed` / `member_removed`), and §4's seat trigger refuses every path that forgets.
--
-- WHO WRITES. lib/actions/auth/members.ts `grantAuthorityAction` / `revokeAuthorityAction` and the
-- role-change, removal and leave actions, all through `asStaff(session.userId)` — app_staff with
-- `app.user_id` = the owner acting. So the RLS write policies pin `granted_by` / `revoked_by` to
-- `core.current_user()`, and the trigger re-checks that the person is an owner of the
-- organisation. The seed (app_migrator) writes directly, as the owner it names.
--
-- NO "revoked_at >= granted_at" CHECK: e2e/fixtures/isolation.ts moves the business clock back
-- between journey files, and a revocation must never fail on that.

-- ══ §3 · the grants ledger ═══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS core.member_grant (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES core.tenant(id) ON DELETE RESTRICT,
  user_id       uuid NOT NULL REFERENCES auth."user"(id) ON DELETE RESTRICT,
  -- lib/auth/roles.ts AUTHORITY_GRANTS; `sign` = every verb of signing_officer, `buy` = of buyer_officer
  authority     text NOT NULL,
  granted_by    uuid NOT NULL REFERENCES auth."user"(id) ON DELETE RESTRICT,
  granted_at    timestamptz NOT NULL DEFAULT ops.now(),
  revoked_by    uuid REFERENCES auth."user"(id) ON DELETE RESTRICT,
  revoked_at    timestamptz,
  revoke_reason text,
  CONSTRAINT member_grant_authority CHECK (authority IN ('sign', 'buy')),
  CONSTRAINT member_grant_revoke_reason CHECK (revoke_reason IS NULL OR revoke_reason IN ('revoked', 'role_changed', 'member_removed')),
  CONSTRAINT member_grant_revocation_whole CHECK (
    (revoked_at IS NULL AND revoked_by IS NULL AND revoke_reason IS NULL)
    OR (revoked_at IS NOT NULL AND revoked_by IS NOT NULL AND revoke_reason IS NOT NULL))
);
-- At most one LIVE grant per person, company and authority; history rows are unlimited.
CREATE UNIQUE INDEX IF NOT EXISTS member_grant_one_live ON core.member_grant (tenant_id, user_id, authority) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS member_grant_tenant_idx ON core.member_grant (tenant_id, user_id);

COMMENT ON TABLE core.member_grant IS
  'F1 (24 Sep 2026; ADR-0003 #9 amended): an OWNER of a customer organisation may also hold `sign` (the signing officer''s verbs) and/or `buy` (the buyer officer''s). Given and taken away by an owner, audited as auth.member.grant_authority / auth.member.revoke_authority. Append-only: revocation is a stamp; a revoked grant is never revived.';

-- ══ §4 · integrity ═══════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION core.assert_member_grant() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  migrator boolean := pg_has_role(current_user, 'app_migrator', 'MEMBER');
  ot text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT t.org_type::text INTO ot FROM core.tenant t WHERE t.id = NEW.tenant_id;
    IF ot IS DISTINCT FROM 'customer' THEN
      RAISE EXCEPTION 'grant_customer_only: authority grants exist only in customer organisations — never in te_staff, benchmark_admin, provider or regulator (ADR-0003 #9 amended; GOV3)'
        USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM auth.member m WHERE m.organization_id = NEW.tenant_id AND m.user_id = NEW.user_id AND m.role = 'owner') THEN
      RAISE EXCEPTION 'grant_owner_only: only an owner of this organisation holds an authority grant (ADR-0003 #9 amended)'
        USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM auth.member m WHERE m.organization_id = NEW.tenant_id AND m.user_id = NEW.granted_by AND m.role = 'owner') THEN
      RAISE EXCEPTION 'grant_by_owner_only: only an owner of this organisation gives an authority grant (ADR-0003 #9 amended)'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.revoked_at IS NOT NULL OR NEW.revoked_by IS NOT NULL OR NEW.revoke_reason IS NOT NULL THEN
      RAISE EXCEPTION 'grant_born_revoked: a grant is written live; revocation is a later act' USING ERRCODE = '42501';
    END IF;
    IF NOT migrator THEN
      IF NEW.granted_by IS DISTINCT FROM core.current_user() THEN
        RAISE EXCEPTION 'grant_not_the_session: granted_by is the person whose session gives it' USING ERRCODE = '42501';
      END IF;
      NEW.granted_at := ops.now();   -- ADR-17: the business clock, never the session's
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE: the only update is the revocation stamp, once.
  IF OLD.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'grant_already_revoked: a revoked grant stays revoked; give a new one' USING ERRCODE = '42501';
  END IF;
  IF (NEW.id, NEW.tenant_id, NEW.user_id, NEW.authority, NEW.granted_by, NEW.granted_at)
     IS DISTINCT FROM (OLD.id, OLD.tenant_id, OLD.user_id, OLD.authority, OLD.granted_by, OLD.granted_at) THEN
    RAISE EXCEPTION 'grant_immutable: only the revocation stamp of a grant changes' USING ERRCODE = '42501';
  END IF;
  IF NEW.revoked_by IS NULL THEN
    RAISE EXCEPTION 'grant_update_is_revocation: the only change to a grant is taking it away' USING ERRCODE = '42501';
  END IF;
  IF NOT migrator THEN
    IF NEW.revoked_by IS DISTINCT FROM core.current_user() THEN
      RAISE EXCEPTION 'grant_not_the_session: revoked_by is the person whose session takes it away' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM auth.member m WHERE m.organization_id = OLD.tenant_id AND m.user_id = NEW.revoked_by AND m.role = 'owner') THEN
      RAISE EXCEPTION 'grant_by_owner_only: only an owner of this organisation takes an authority grant away' USING ERRCODE = '42501';
    END IF;
    NEW.revoked_at := ops.now();
  END IF;
  RETURN NEW;
END $fn$;

COMMENT ON FUNCTION core.assert_member_grant() IS
  '0101: a grant is given live, in a customer organisation, to an owner, by an owner whose session gives it; the only update is one revocation stamp by an owner whose session takes it away. The migrator (the seed) names its own giver.';

REVOKE EXECUTE ON FUNCTION core.assert_member_grant() FROM PUBLIC;

DROP TRIGGER IF EXISTS member_grant_integrity ON core.member_grant;
CREATE TRIGGER member_grant_integrity
  BEFORE INSERT OR UPDATE ON core.member_grant
  FOR EACH ROW EXECUTE FUNCTION core.assert_member_grant();

-- A grant never outlives the owner's seat: the action takes grants away first (and audits
-- each), in the same transaction; this refuses any path that forgets — Better Auth's own
-- endpoints (app_auth), an erasure, psql.
CREATE OR REPLACE FUNCTION auth.refuse_seat_change_with_live_grant() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER   -- same reason as auth.assert_role_fits_org() (0100): app_auth has no USAGE on core
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.role = 'owner'
     AND NEW.organization_id = OLD.organization_id
     AND NEW.user_id = OLD.user_id THEN
    RETURN NEW;   -- still the same owner's seat: nothing a grant depends on moved
  END IF;
  IF EXISTS (SELECT 1 FROM core.member_grant g
              WHERE g.tenant_id = OLD.organization_id AND g.user_id = OLD.user_id AND g.revoked_at IS NULL) THEN
    RAISE EXCEPTION 'grants_live: take this owner''s authority grants away before changing or removing the seat (ADR-0003 #9 amended)'
      USING ERRCODE = '42501';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $fn$;

COMMENT ON FUNCTION auth.refuse_seat_change_with_live_grant() IS
  '0101: a seat holding a live authority grant is not demoted, moved or removed until the grant is taken away (and audited). SECURITY DEFINER because app_auth writes seats and holds no USAGE on schema core; callable by no role, a trigger fires without EXECUTE.';

REVOKE EXECUTE ON FUNCTION auth.refuse_seat_change_with_live_grant() FROM PUBLIC;

DROP TRIGGER IF EXISTS member_live_grants ON auth.member;
CREATE TRIGGER member_live_grants
  BEFORE UPDATE OF role, organization_id, user_id OR DELETE ON auth.member
  FOR EACH ROW EXECUTE FUNCTION auth.refuse_seat_change_with_live_grant();

-- ══ §5 · RLS and grants — class S (0023): no tenant write; staff writes pinned to the session ══
ALTER TABLE core.member_grant ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.member_grant FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON core.member_grant;
CREATE POLICY migrator_all ON core.member_grant TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON core.member_grant;
CREATE POLICY reg_r ON core.member_grant FOR SELECT TO app_regulator USING (true);
DROP POLICY IF EXISTS staff_r ON core.member_grant;
CREATE POLICY staff_r ON core.member_grant FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_i ON core.member_grant;
CREATE POLICY staff_i ON core.member_grant FOR INSERT TO app_staff WITH CHECK (granted_by = core.current_user());
DROP POLICY IF EXISTS staff_u ON core.member_grant;
CREATE POLICY staff_u ON core.member_grant FOR UPDATE TO app_staff
  USING (revoked_at IS NULL) WITH CHECK (revoked_by = core.current_user());
-- Named `tenant_rw` because tests/db/grants-rls-coverage.test.ts names every tenant table's policy
-- so; it is FOR SELECT only — a tenant writes no grant (class S, 0023).
DROP POLICY IF EXISTS tenant_rw ON core.member_grant;
CREATE POLICY tenant_rw ON core.member_grant FOR SELECT TO app_tenant USING (tenant_id = core.current_tenant());

REVOKE ALL ON core.member_grant FROM PUBLIC, app_tenant, app_staff, app_index, app_regulator, app_auth;
GRANT SELECT ON core.member_grant TO app_tenant, app_staff, app_regulator;
GRANT INSERT (tenant_id, user_id, authority, granted_by) ON core.member_grant TO app_staff;
GRANT UPDATE (revoked_by, revoked_at, revoke_reason) ON core.member_grant TO app_staff;

-- ══ §6 · who can sign / buy for a company ════════════════════════════════════════════════
-- `via` = 'role' for an officer seat, 'grant' for an owner's live grant (`grant_id` names it).
-- Ordered readers prefer `via = 'role'` (lib/actions/transfers/core/settlement.ts signersFor).
CREATE OR REPLACE VIEW core.v_member_authority WITH (security_invoker = true) AS
  SELECT m.organization_id AS tenant_id, m.user_id, 'sign'::text AS authority, 'role'::text AS via,
         NULL::uuid AS grant_id, m.created_at AS since
    FROM auth.member m JOIN core.tenant t ON t.id = m.organization_id AND t.org_type = 'customer'
   WHERE m.role = 'signing_officer'
  UNION ALL
  SELECT m.organization_id, m.user_id, 'buy', 'role', NULL, m.created_at
    FROM auth.member m JOIN core.tenant t ON t.id = m.organization_id AND t.org_type = 'customer'
   WHERE m.role = 'buyer_officer'
  UNION ALL
  SELECT g.tenant_id, g.user_id, g.authority, 'grant', g.id, g.granted_at
    FROM core.member_grant g
    JOIN auth.member m ON m.organization_id = g.tenant_id AND m.user_id = g.user_id AND m.role = 'owner'
    JOIN core.tenant t ON t.id = g.tenant_id AND t.org_type = 'customer'
   WHERE g.revoked_at IS NULL;

COMMENT ON VIEW core.v_member_authority IS
  '0101: every person who can sign / buy for a customer organisation — the officer role, or an owner''s live grant. The one SQL answer for the baseline countersigner, the settled-price signers, the Market "who acts" line and the person-level self-match check.';

REVOKE ALL ON core.v_member_authority FROM PUBLIC, app_tenant, app_index, app_auth;
GRANT SELECT ON core.v_member_authority TO app_staff, app_regulator;

-- ══ §7 · 16 §4.4 tightened: the verifier authored no term ════════════════════════════════
-- Invoker: a tenant session reads its own commitment's revisions under its own RLS (the verify
-- action and page run in the tenant session, lib/queries/register/computations.ts termAuthorsIn);
-- staff read every tenant's through their own window.
CREATE OR REPLACE FUNCTION register.commitment_term_authors(p_commitment uuid) RETURNS SETOF uuid
LANGUAGE sql STABLE
SET search_path = pg_catalog, pg_temp
AS $fn$
  SELECT DISTINCT r.changed_by
    FROM register.commitment_revision r
   WHERE r.commitment_id = p_commitment
     AND r.changed_by IS NOT NULL
     AND (r.version = 0
          OR EXISTS (SELECT 1
                       FROM jsonb_each(r.before) b
                       FULL JOIN jsonb_each(r.after) a ON a.key = b.key
                      WHERE coalesce(a.key, b.key) NOT IN ('data_quality', 'verified_by', 'verified_at', 'version', 'updated_at')
                        AND a.value IS DISTINCT FROM b.value))
$fn$;

COMMENT ON FUNCTION register.commitment_term_authors(uuid) IS
  '0101 / 16 §4.4: everyone who entered (revision 0) or changed a TERM of the commitment. Verification-only revisions are not authorship. Read by the trigger below and by lib/queries/register/computations.ts termAuthorsIn, so the refusal and the backstop cannot disagree.';

REVOKE EXECUTE ON FUNCTION register.commitment_term_authors(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION register.commitment_term_authors(uuid) TO app_tenant, app_staff, app_regulator;

CREATE OR REPLACE FUNCTION register.assert_second_person_verification() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  actor      uuid := core.current_user();
  terms_moved boolean;
BEGIN
  -- db/roles.sql: app_migrator "runs the seed; NEVER a runtime connection". The seed, the test
  -- factories and DDL write verified records directly and are not sessions with a second human.
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- (a) verification is a second ACT: nothing is born verified.
    IF NEW.data_quality = 'verified' THEN
      RAISE EXCEPTION 'verification_not_at_intake: a commitment cannot be inserted already verified — a second human verifies a saved record (16 §4.4)'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- Everything but the verification stamp itself is a TERM of the record.
  terms_moved := EXISTS (
    SELECT 1
      FROM jsonb_each(to_jsonb(OLD)) o
      FULL JOIN jsonb_each(to_jsonb(NEW)) n ON n.key = o.key
     WHERE coalesce(o.key, n.key) NOT IN ('data_quality', 'verified_by', 'verified_at', 'version', 'updated_at')
       AND o.value IS DISTINCT FROM n.value
  );

  -- (c) a change to a verified record re-opens it (16 §4.4). Without this, a record verified by
  -- a second human can be re-priced by the first and re-filed with
  -- register.record_observed_bilateral(), which is idempotent per VERSION, not per row.
  IF OLD.data_quality = 'verified' AND NEW.data_quality = 'verified' AND terms_moved THEN
    RAISE EXCEPTION 'verification_reopens: a change to a verified commitment returns data_quality to unverified until a second human confirms again (16 §4.4)'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.data_quality <> 'verified' THEN
    RETURN NEW;
  END IF;

  -- An already-verified row whose stamp is untouched: nothing to judge.
  IF OLD.data_quality = 'verified'
     AND NEW.verified_by IS NOT DISTINCT FROM OLD.verified_by
     AND NEW.verified_at IS NOT DISTINCT FROM OLD.verified_at THEN
    RETURN NEW;
  END IF;

  -- (b) the verifier is the session, and the session is not the last saver.
  IF actor IS NULL THEN
    RAISE EXCEPTION 'verification_no_actor: verification needs a signed-in verifier (16 §4.4)'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.verified_by IS DISTINCT FROM actor THEN
    RAISE EXCEPTION 'verification_not_the_session: verified_by must be the person whose session verifies (16 §4.4)'
      USING ERRCODE = '42501';
  END IF;
  -- ADR-17 / Invariant 17: verified_at is the platform clock — it becomes observed_at and
  -- effective_from on the index.market_reference 0201 writes.
  IF NEW.verified_at IS DISTINCT FROM ops.now() THEN
    RAISE EXCEPTION 'verification_clock: verified_at is stamped by the business clock, not by the session (ADR-17)'
      USING ERRCODE = '42501';
  END IF;

  -- (b′) F1, 24 Sep 2026: the verifier authored NO term of this record — not only "is not the last
  -- saver". Until F1 no role held both register.commitment.write and .verify, so "last saver"
  -- was enough; an owner holding the `sign` grant holds both, and could otherwise enter the
  -- terms, let a colleague save once, and verify their own figures. Verification-only
  -- revisions (data_quality / verified_* / version / updated_at) are not authorship.
  IF EXISTS (SELECT 1 FROM register.commitment_term_authors(OLD.id) a(user_id) WHERE a.user_id = NEW.verified_by) THEN
    RAISE EXCEPTION 'verifier_must_differ: the person who verifies may not have entered or changed any term of it (16 §4.4; ADR-0003 #9 amended 24 Sep 2026)'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END $fn$;

COMMENT ON FUNCTION register.assert_second_person_verification() IS
  '16 §4.4 / ADR-14: data_quality = ''verified'' needs a second human — verified_by is the session, authored no term of it (register.commitment_term_authors — every revision that moved a term, version 0 included; 0101), and a change to a verified record re-opens it. The backstop under lib/actions/register/commitments.ts verifyCommitmentAction.';

DROP TRIGGER IF EXISTS assert_second_person_verification ON register.commitment;
CREATE TRIGGER assert_second_person_verification
  BEFORE INSERT OR UPDATE ON register.commitment
  FOR EACH ROW EXECUTE FUNCTION register.assert_second_person_verification();
