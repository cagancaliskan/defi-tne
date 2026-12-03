-- 0106 · officers are an owner's to appoint; a new signer after T1 is reviewed; the first grants
-- bind to the approval transaction. Owner P2 (SECURITY-R2 lane SEC2-L2).
-- Needs 0009 (compliance.kyb_check), 0048 (core.tenant.account_kind), 0100 (the membership
-- perimeter), 0101 (the grants) and 0105 (basis, core.v_member_authority with `basis`).
-- Corpus: SECURITY-R2 SEC2-002, SEC2-006, SEC2-045; DECISIONS-SPEC D7, J41; ADR-0003 #9 amended;
-- F1 (24 Sep 2026).
--   §1  auth.assert_officer_by_owner() — an officer seat is offered, made, changed or unmade by an
--       owner only (`officer_by_owner_only`, 42501): the invitation row, the role change, and the
--       seat an invitation becomes
--   §2  core.open_authority_review() — someone new can sign or buy in a customer company at T1 or
--       above: one pending `compliance.kyb_check` with `event_trigger = 'authority_change'`
--   §3  core.authority_confirmed(tenant, user) — has compliance seen this person's authority?
--   §4  core.assert_member_grant() — 0105 condition (4) for personal accounts too, bound to the
--       approval TRANSACTION rather than to the clock
--   §5  the reviews nobody opened: live authority granted after a company's last clear, before
--       this file
--
-- THE GAP (SEC2-002). `signing_officer` and `buyer_officer` hold exactly the verbs of the `sign`
-- and `buy` grants (lib/auth/roles.ts GRANT_PERMS is derived from them). A grant is owner-only at
-- both layers (`settings.authority.grant`; 0101 `grant_by_owner_only`), but the officer seat was
-- owner-only at neither: an admin invited a mailbox of their own as a signing officer, or turned a
-- viewer into one, and 0100's `assert_role_fits_org` judged only the organisation type. The
-- TypeScript now refuses it (lib/actions/auth/guard.ts `authoritySeatRefusal`); this file is the
-- enforcement below it, for Better Auth's own writes (app_auth) and psql included.
--
-- THE GAP (SEC2-006). J41 asks the authority question at the T1 clear only. A holder added after
-- it — an owner granting `sign` to a second mailbox of their own, an officer appointed — was never
-- reviewed, and counted at once as the "second person" who verifies the first person's terms.
-- §2 opens the review itself; §3 is the one answer to "has compliance seen them"; the register's
-- verifier rule (L3, 0205 clause b‴) and `authorityHoldersOf(…, { confirmedOnly })` ask it.
--
-- WHO IS EXEMPT. The migrator (the seed, test factories, DDL), as in 0101/0105. Every function
-- here that must run for app_auth is SECURITY DEFINER (owner app_migrator; app_auth holds no USAGE
-- on schema core, ADR-10), so the exemption is judged on `session_user` — inside a definer
-- `current_user` is always the owner. The runtime connects as app_login and SETs its role;
-- Better Auth connects as app_auth; neither is a member of app_migrator.
--
-- FRESH vs LIVE. On a fresh database this runs after 0105 and before 0204/0606/0908; on the
-- project database after 1202. It reads only 0002/0009/0048/0100/0101/0105 objects. Every
-- statement is idempotent (CREATE OR REPLACE, DROP TRIGGER IF EXISTS, REVOKE; §5 opens a review
-- only where none is pending). No column and no table is added: no Drizzle mirror changes.

-- ══ §1 · officers are appointed by an owner (SEC2-002) ══════════════════════════════════════
-- On auth.invitation (INSERT, or a later change of role / inviter / organisation): an officer
-- role needs `inviter_id` to hold the organisation's owner seat.
-- On auth.member INSERT with an officer role: an invitation of THIS organisation, for this
-- person's address and this role, whose inviter holds the owner seat now. Better Auth flips the
-- invitation to `accepted` BEFORE it writes the seat (crud-invites acceptInvitation), so an
-- accepted one counts as well as a pending one.
-- On auth.member UPDATE of role / organisation: when the seat's role before OR after is an
-- officer role, the session's person (`core.current_user()`) holds the owner seat of the
-- organisation concerned. An owner-made officer is not demoted by an admin either.
-- Officer roles exist only in customer organisations (0100: core.org_role), so no org-type test.
CREATE OR REPLACE FUNCTION auth.assert_officer_by_owner() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  officers constant text[] := ARRAY['signing_officer', 'buyer_officer'];
  actor uuid;
BEGIN
  IF pg_has_role(session_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'invitation' THEN
    IF NOT coalesce(NEW.role = ANY (officers), false) THEN
      RETURN NEW;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM auth.member m
                    WHERE m.organization_id = NEW.organization_id AND m.user_id = NEW.inviter_id AND m.role = 'owner') THEN
      RAISE EXCEPTION 'officer_by_owner_only: only an owner invites a signing or buying officer (SEC2-002; ADR-0003 #9)'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- auth.member
  IF TG_OP = 'INSERT' THEN
    IF NOT coalesce(NEW.role = ANY (officers), false) THEN
      RETURN NEW;
    END IF;
    IF NOT EXISTS (
      SELECT 1
        FROM auth.invitation i
        JOIN auth."user" u ON u.id = NEW.user_id
       WHERE i.organization_id = NEW.organization_id
         AND lower(i.email) = lower(u.email)
         AND i.role = NEW.role
         AND i.status IN ('pending', 'accepted')
         AND EXISTS (SELECT 1 FROM auth.member o
                      WHERE o.organization_id = i.organization_id AND o.user_id = i.inviter_id AND o.role = 'owner')) THEN
      RAISE EXCEPTION 'officer_by_owner_only: a signing or buying officer''s seat comes only from an owner''s invitation (SEC2-002; ADR-0003 #9)'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE OF role, organization_id
  IF NOT coalesce(NEW.role = ANY (officers), false) AND NOT coalesce(OLD.role = ANY (officers), false) THEN
    RETURN NEW;
  END IF;
  IF NEW.role IS NOT DISTINCT FROM OLD.role AND NEW.organization_id = OLD.organization_id THEN
    RETURN NEW;
  END IF;
  actor := core.current_user();
  IF actor IS NULL
     OR (coalesce(OLD.role = ANY (officers), false) AND NOT EXISTS (SELECT 1 FROM auth.member o
                                                    WHERE o.organization_id = OLD.organization_id AND o.user_id = actor AND o.role = 'owner'))
     OR (coalesce(NEW.role = ANY (officers), false) AND NOT EXISTS (SELECT 1 FROM auth.member o
                                                    WHERE o.organization_id = NEW.organization_id AND o.user_id = actor AND o.role = 'owner')) THEN
    RAISE EXCEPTION 'officer_by_owner_only: only an owner appoints, changes or removes a signing or buying officer (SEC2-002; ADR-0003 #9)'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $fn$;

COMMENT ON FUNCTION auth.assert_officer_by_owner() IS
  '0106 (SEC2-002): an officer seat (signing_officer, buyer_officer — exactly the sign / buy grant) is invited by an owner, becomes a seat only from an owner''s invitation, and is changed to or from only by an owner''s session. The migrator (session_user) is exempt. SECURITY DEFINER because app_auth writes seats and invitations and holds no USAGE on schema core; callable by no role, a trigger fires without EXECUTE.';

REVOKE EXECUTE ON FUNCTION auth.assert_officer_by_owner() FROM PUBLIC;

DROP TRIGGER IF EXISTS invitation_officer_by_owner ON auth.invitation;
CREATE TRIGGER invitation_officer_by_owner
  BEFORE INSERT OR UPDATE OF role, inviter_id, organization_id ON auth.invitation
  FOR EACH ROW EXECUTE FUNCTION auth.assert_officer_by_owner();

DROP TRIGGER IF EXISTS member_officer_by_owner ON auth.member;
CREATE TRIGGER member_officer_by_owner
  BEFORE INSERT OR UPDATE OF role, organization_id ON auth.member
  FOR EACH ROW EXECUTE FUNCTION auth.assert_officer_by_owner();

-- ══ §2 · the review opens itself (SEC2-006) ═══════════════════════════════════════════════
-- For a customer COMPANY at T1 or above: an owner-given grant (`core.member_grant`, basis
-- `owner`) or a seat that becomes `signing_officer` / `buyer_officer` opens ONE pending
-- `compliance.kyb_check` (`event_trigger = 'authority_change'`, at the tier held — the 0044
-- shape), unless one is pending, and names the person in `collected.authority_users`; a second
-- change while it is pending adds its person to the same review. Compliance clears it in the
-- ordinary KYB decision with the J41 tick (lib/actions/compliance/kyb.ts; the tick is bound to
-- the holders shown, SEC2-030). A sole-member grant is written at approval, at T0 — J41 checks it
-- at the T1 clear. A personal account has one person, identified at T1 (D13). The payout holds
-- ignore this trigger (founder default; L5 0608, settlement.ts).
-- The advisory lock serialises two changes of one company, so "unless one is pending" holds.
-- DEFINER: the seat is written by app_auth (Better Auth accepting an invitation), which reads
-- nothing in core or compliance, and a grant by app_staff, which may not append to a check.
CREATE OR REPLACE FUNCTION core.open_authority_review() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  tenant  uuid;
  person  uuid;
  ot      text;
  kind    text;
  tier    core.kyb_tier;
  pending uuid;
BEGIN
  IF pg_has_role(session_user, 'app_migrator', 'MEMBER') THEN
    RETURN NULL;
  END IF;

  IF TG_TABLE_NAME = 'member_grant' THEN
    IF NEW.basis IS DISTINCT FROM 'owner' THEN
      RETURN NULL;
    END IF;
    tenant := NEW.tenant_id;
    person := NEW.user_id;
  ELSE
    IF NEW.role IS DISTINCT FROM 'signing_officer' AND NEW.role IS DISTINCT FROM 'buyer_officer' THEN
      RETURN NULL;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.role IS NOT DISTINCT FROM OLD.role AND NEW.organization_id = OLD.organization_id THEN
      RETURN NULL;
    END IF;
    tenant := NEW.organization_id;
    person := NEW.user_id;
  END IF;

  SELECT t.org_type::text, t.account_kind::text, t.kyb_tier INTO ot, kind, tier FROM core.tenant t WHERE t.id = tenant;
  IF ot IS DISTINCT FROM 'customer' OR kind IS DISTINCT FROM 'company' OR tier IS NULL OR tier = 'T0' THEN
    RETURN NULL;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('authority_change:' || tenant::text, 0));
  SELECT k.id INTO pending
    FROM compliance.kyb_check k
   WHERE k.tenant_id = tenant AND k.event_trigger = 'authority_change' AND k.status = 'pending'
   ORDER BY k.created_at, k.id
   LIMIT 1;

  IF pending IS NULL THEN
    INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, event_trigger, collected)
    VALUES (tenant, tier, 'pending', 'authority_change', jsonb_build_object('authority_users', jsonb_build_array(person::text)));
  ELSE
    UPDATE compliance.kyb_check k
       SET collected = jsonb_set(k.collected, '{authority_users}',
                                 coalesce(k.collected -> 'authority_users', '[]'::jsonb) || to_jsonb(person::text))
     WHERE k.id = pending
       AND NOT (coalesce(k.collected -> 'authority_users', '[]'::jsonb) ? person::text);
  END IF;
  RETURN NULL;
END $fn$;

COMMENT ON FUNCTION core.open_authority_review() IS
  '0106 (SEC2-006): in a customer company at T1+, an owner-given grant or a new officer seat opens one pending compliance.kyb_check (event_trigger authority_change, at the tier held) naming the person in collected.authority_users, or adds the person to the pending one. The migrator (session_user) is exempt. Callable by no role.';

REVOKE EXECUTE ON FUNCTION core.open_authority_review() FROM PUBLIC;

DROP TRIGGER IF EXISTS member_grant_authority_review ON core.member_grant;
CREATE TRIGGER member_grant_authority_review
  AFTER INSERT ON core.member_grant
  FOR EACH ROW EXECUTE FUNCTION core.open_authority_review();

DROP TRIGGER IF EXISTS member_officer_authority_review ON auth.member;
CREATE TRIGGER member_officer_authority_review
  AFTER INSERT OR UPDATE OF role, organization_id ON auth.member
  FOR EACH ROW EXECUTE FUNCTION core.open_authority_review();

-- ══ §3 · has compliance seen this person's authority? (SEC2-006) ═══════════════════════════
-- True when the person holds live authority in the organisation (a row of core.v_member_authority)
-- and compliance has seen all of it:
--   · every live row's `since` is at or before the organisation's latest CLEARED check of tier
--     T1+ or of `authority_change` — the J41 tick at that clear named them. An organisation at T1+
--     with no cleared check on file (the seed, which sets tiers directly) counts as cleared at the
--     end of time: nothing it holds is new to a review it never had;
--   · the latest `authority_change` review that named them (§2) is cleared — which also covers a
--     viewer turned officer, whose seat (and so `since`) is older than the last clear.
-- False at T0, for a person with no live authority, and for another organisation's person when
-- a tenant session asks (the caller asks about its own organisation only).
-- EXECUTE: app_staff (`authorityHoldersOf(…, { confirmedOnly })` runs staff-shaped) and app_tenant
-- (the register's verification trigger runs in the verifier's tenant session, L3 0205 b‴).
CREATE OR REPLACE FUNCTION core.authority_confirmed(p_tenant uuid, p_user uuid) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
  WITH live AS (
    SELECT v.since FROM core.v_member_authority v WHERE v.tenant_id = p_tenant AND v.user_id = p_user
  ), ref AS (
    SELECT coalesce(
             (SELECT max(k.checked_at) FROM compliance.kyb_check k
               WHERE k.tenant_id = p_tenant AND k.status = 'cleared' AND k.checked_at IS NOT NULL
                 AND (k.tier_granted >= 'T1' OR k.event_trigger = 'authority_change')),
             (SELECT 'infinity'::timestamptz FROM core.tenant t WHERE t.id = p_tenant AND t.kyb_tier >= 'T1')
           ) AS at
  ), named AS (
    SELECT k.status::text AS status
      FROM compliance.kyb_check k
     WHERE k.tenant_id = p_tenant AND k.event_trigger = 'authority_change'
       AND coalesce(k.collected -> 'authority_users', '[]'::jsonb) ? p_user::text
     ORDER BY k.created_at DESC, k.id DESC
     LIMIT 1
  )
  SELECT (core.current_tenant() IS NULL OR core.current_tenant() = p_tenant)
     AND EXISTS (SELECT 1 FROM live)
     AND (SELECT at FROM ref) IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM live WHERE since > (SELECT at FROM ref))
     AND NOT EXISTS (SELECT 1 FROM named WHERE status <> 'cleared')
$fn$;

COMMENT ON FUNCTION core.authority_confirmed(uuid, uuid) IS
  '0106 (SEC2-006): true when the person holds live authority (core.v_member_authority) in the organisation, all of it dating from before its latest cleared T1+ or authority_change check (the seed''s T1+ organisations with no check on file count as cleared), and the latest authority_change review naming them is cleared. A tenant session asks about its own organisation only. The one answer for the register''s second-person rule (L3) and authorityHoldersOf(…, { confirmedOnly }).';

REVOKE EXECUTE ON FUNCTION core.authority_confirmed(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.authority_confirmed(uuid, uuid) TO app_staff, app_tenant;

-- ══ §4 · the first grants bind to the approval transaction (SEC2-045) ═════════════════════
-- 0105's body, with condition (4) changed: for a personal account AS FOR a company, the waitlist
-- entry that created the account was approved in THIS transaction — its row was written by the
-- transaction inserting the grant (`xmin` is this transaction's id; the approval updates the
-- entry and grants in one transaction, lib/actions/auth/waitlist.ts → createTenant's `after`
-- hook, no savepoint) and its `approved_at` is the business clock now. 0105 read the clock alone,
-- and a frozen clock (`pnpm clock set`, the e2e fixtures) reads the same in every later
-- transaction; and it skipped personal accounts entirely. A company entry must still have
-- declared `acts_for_company_declared_at`. The migrator (the seed, fixtures) skips (4) only.
-- `xmin` is a system column: a later column-level revoke on core.waitlist_entry must keep the
-- approval's role able to read it (tests/db/sole-member-grants.test.ts pins the approval path).
CREATE OR REPLACE FUNCTION core.assert_member_grant() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  migrator boolean := pg_has_role(current_user, 'app_migrator', 'MEMBER');
  ot text;
  kind text;
  members int;
  declared boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT t.org_type::text, t.account_kind::text INTO ot, kind FROM core.tenant t WHERE t.id = NEW.tenant_id;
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

    IF NEW.basis = 'sole_member' THEN
      -- (1) the person gives it to themselves, by their own declaration
      IF NEW.granted_by IS DISTINCT FROM NEW.user_id THEN
        RAISE EXCEPTION 'sole_member_refused: a sole-member grant is the member''s own (granted_by = user_id) (0105, D7)' USING ERRCODE = '42501';
      END IF;
      -- (2) the only member, an owner (checked above), of a customer (checked above)
      SELECT count(*) INTO members FROM auth.member m WHERE m.organization_id = NEW.tenant_id;
      IF members <> 1 THEN
        RAISE EXCEPTION 'sole_member_refused: only the one member of an account receives the first grants (0105, D7)' USING ERRCODE = '42501';
      END IF;
      -- (3) once per tenant, ever: nothing else was granted, nothing was taken away
      IF EXISTS (SELECT 1 FROM core.member_grant g
                  WHERE g.tenant_id = NEW.tenant_id
                    AND (g.basis <> 'sole_member' OR g.revoked_at IS NOT NULL OR g.authority = NEW.authority)) THEN
        RAISE EXCEPTION 'sole_member_refused: the first grants are given once per account, when it opens (0105, D7)' USING ERRCODE = '42501';
      END IF;
      -- (4) the approval of the application that opened this account, in THIS transaction (0106)
      IF NOT migrator THEN
        SELECT EXISTS (SELECT 1 FROM core.waitlist_entry w
                        WHERE w.created_org_id = NEW.tenant_id
                          AND (kind = 'personal' OR w.acts_for_company_declared_at IS NOT NULL)
                          AND w.approved_at IS NOT NULL
                          AND w.approved_at = ops.now()
                          AND w.xmin = pg_current_xact_id()::xid)
          INTO declared;
        IF NOT declared THEN
          RAISE EXCEPTION 'sole_member_refused: an account''s first grants are given only in the approval transaction of the application that opened it (0105, 0106, D7)' USING ERRCODE = '42501';
        END IF;
        NEW.granted_at := ops.now();
      END IF;
      RETURN NEW;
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
  IF (NEW.id, NEW.tenant_id, NEW.user_id, NEW.authority, NEW.granted_by, NEW.granted_at, NEW.basis)
     IS DISTINCT FROM (OLD.id, OLD.tenant_id, OLD.user_id, OLD.authority, OLD.granted_by, OLD.granted_at, OLD.basis) THEN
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
  '0101, 0105, 0106: a grant is given live, in a customer organisation, to an owner, by an owner whose session gives it — or, basis sole_member, by the only member to themselves in the approval transaction of the application that opened the account (personal or declaring company; D7, SEC2-045); the only update is one revocation stamp by an owner whose session takes it away. basis is immutable.';

REVOKE EXECUTE ON FUNCTION core.assert_member_grant() FROM PUBLIC;

-- ══ §5 · the reviews nobody opened (SEC2-006) ═════════════════════════════════════════════
-- Authority given in a customer company AFTER its latest cleared T1+ check, before this file
-- existed, was never reviewed and is unconfirmed by §3 — with no queue item to clear it. One
-- pending `authority_change` review per such company names every such person. A company with a
-- pending review already, or with no cleared check on file (the seed), gets none. Re-applying
-- this file opens nothing new once the reviews are pending or cleared.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    WITH ref AS (
      SELECT t.id AS tenant_id, t.kyb_tier,
             (SELECT max(k.checked_at) FROM compliance.kyb_check k
               WHERE k.tenant_id = t.id AND k.status = 'cleared' AND k.checked_at IS NOT NULL
                 AND (k.tier_granted >= 'T1' OR k.event_trigger = 'authority_change')) AS cleared_at
        FROM core.tenant t
       WHERE t.org_type = 'customer' AND t.account_kind = 'company' AND t.kyb_tier >= 'T1'
    )
    SELECT ref.tenant_id, ref.kyb_tier, jsonb_agg(DISTINCT v.user_id::text) AS users
      FROM ref
      JOIN core.v_member_authority v ON v.tenant_id = ref.tenant_id
     WHERE ref.cleared_at IS NOT NULL AND v.since > ref.cleared_at
     GROUP BY ref.tenant_id, ref.kyb_tier
  LOOP
    INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, event_trigger, collected)
    SELECT r.tenant_id, r.kyb_tier, 'pending', 'authority_change', jsonb_build_object('authority_users', r.users)
     WHERE NOT EXISTS (SELECT 1 FROM compliance.kyb_check k
                        WHERE k.tenant_id = r.tenant_id AND k.event_trigger = 'authority_change' AND k.status = 'pending');
  END LOOP;
END $$;
