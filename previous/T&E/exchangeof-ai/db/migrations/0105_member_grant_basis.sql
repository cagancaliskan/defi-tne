-- 0105 · the first person acts: sole-member grants, and a personal account's one seat. Owner P2.
-- Needs 0048 (core.tenant.account_kind, core.waitlist_entry declarations) and 0101 (the grants).
-- Corpus: DECISIONS-SPEC 25 Sep 2026 D7, D13, J14, J39, J41; decisions/solo.md §3; ADR-0003 #9
-- amended; ADR-0013.
--   §1  core.member_grant.basis — who gave the grant: an owner, or the account's own opening
--   §2  core.assert_member_grant() — 0101's body, `basis` immutable, and the `sole_member` branch
--   §3  RLS: the approval transaction (a compliance session) may insert a `sole_member` row
--   §4  core.v_member_authority — with `basis`
--   §5  auth.assert_personal_seat() — a personal account has exactly one seat, an owner, for ever
--
-- THE FIRST PERSON (D7). At waitlist approval the only member of a new customer account receives
-- `sign` and `buy` on their own sign-up declaration ("I can act for this company"; implicit for a
-- personal account). The database accepts such a row only when ALL of these hold:
--   (1) granted_by = user_id — the person gives it to themselves by their declaration;
--   (2) the tenant is a customer with exactly one member, that member is this user, an owner;
--   (3) nothing else was ever granted in the tenant: no row of another basis, no revoked row, no
--       earlier sole-member row of the same authority — "once per tenant, ever";
--   (4) the tenant is a personal account, or the waitlist entry that created it declared
--       `acts_for_company_declared_at` and is being approved in THIS transaction
--       (`approved_at = ops.now()`, the business clock of the approval). The migrator (the seed,
--       fixtures) skips (4) only.
-- The "giver is the session" rule of 0101 is skipped in this branch alone: the session is the
-- compliance person approving; the giver is the applicant's declaration. No other path writes
-- `sole_member` (lib/actions/auth/sole-member.ts `grantSoleMember`, called by the approval).
-- Nothing trades before T1/T2, which check this same person (J41: lib/actions/compliance/kyb.ts).

-- ══ §1 · basis ═══════════════════════════════════════════════════════════════════════════
ALTER TABLE core.member_grant ADD COLUMN IF NOT EXISTS basis text NOT NULL DEFAULT 'owner';
ALTER TABLE core.member_grant DROP CONSTRAINT IF EXISTS member_grant_basis;
ALTER TABLE core.member_grant ADD CONSTRAINT member_grant_basis CHECK (basis IN ('owner', 'sole_member'));

COMMENT ON COLUMN core.member_grant.basis IS
  '0105 (D7): owner — given by an owner on /settings/members; sole_member — the only member of a new account, at waitlist approval, on their own sign-up declaration. Immutable. lib/auth/roles.ts GRANT_BASES.';

-- ══ §2 · integrity ═══════════════════════════════════════════════════════════════════════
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
      -- (4) a personal account, or the declaring company's approval transaction
      IF NOT migrator AND kind IS DISTINCT FROM 'personal' THEN
        SELECT EXISTS (SELECT 1 FROM core.waitlist_entry w
                        WHERE w.created_org_id = NEW.tenant_id
                          AND w.acts_for_company_declared_at IS NOT NULL
                          AND w.approved_at = ops.now())
          INTO declared;
        IF NOT declared THEN
          RAISE EXCEPTION 'sole_member_refused: a company''s first grants are given only in the approval of an application that declared it (0105, D7)' USING ERRCODE = '42501';
        END IF;
      END IF;
      IF NOT migrator THEN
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
  '0101, 0105: a grant is given live, in a customer organisation, to an owner, by an owner whose session gives it — or, basis sole_member, by the only member to themselves when the account opens (D7); the only update is one revocation stamp by an owner whose session takes it away. basis is immutable.';

REVOKE EXECUTE ON FUNCTION core.assert_member_grant() FROM PUBLIC;

-- ══ §3 · the approval transaction may write the first grants ═════════════════════════════
-- The approval runs as the compliance person (app_compliance, a member of app_staff); 0101's
-- staff_i pins granted_by to that person. This permissive policy admits a sole-member row, and
-- §2 decides whether it is one.
DROP POLICY IF EXISTS staff_i_sole ON core.member_grant;
CREATE POLICY staff_i_sole ON core.member_grant FOR INSERT TO app_staff WITH CHECK (basis = 'sole_member');
GRANT INSERT (tenant_id, user_id, authority, granted_by, basis) ON core.member_grant TO app_staff;

-- ══ §4 · who can sign / buy, with the basis of a grant ═══════════════════════════════════
CREATE OR REPLACE VIEW core.v_member_authority WITH (security_invoker = true) AS
  SELECT m.organization_id AS tenant_id, m.user_id, 'sign'::text AS authority, 'role'::text AS via,
         NULL::uuid AS grant_id, m.created_at AS since, NULL::text AS basis
    FROM auth.member m JOIN core.tenant t ON t.id = m.organization_id AND t.org_type = 'customer'
   WHERE m.role = 'signing_officer'
  UNION ALL
  SELECT m.organization_id, m.user_id, 'buy', 'role', NULL, m.created_at, NULL
    FROM auth.member m JOIN core.tenant t ON t.id = m.organization_id AND t.org_type = 'customer'
   WHERE m.role = 'buyer_officer'
  UNION ALL
  SELECT g.tenant_id, g.user_id, g.authority, 'grant', g.id, g.granted_at, g.basis
    FROM core.member_grant g
    JOIN auth.member m ON m.organization_id = g.tenant_id AND m.user_id = g.user_id AND m.role = 'owner'
    JOIN core.tenant t ON t.id = g.tenant_id AND t.org_type = 'customer'
   WHERE g.revoked_at IS NULL;

COMMENT ON VIEW core.v_member_authority IS
  '0101, 0105: every person who can sign / buy for a customer organisation — the officer role (basis NULL), or an owner''s live grant (basis owner | sole_member). The one SQL answer for the baseline countersigner, the settled-price signers, the Market "who acts" line, the person-level self-match check and the KYB file''s grant holders (J41).';

REVOKE ALL ON core.v_member_authority FROM PUBLIC, app_tenant, app_index, app_auth;
GRANT SELECT ON core.v_member_authority TO app_staff, app_regulator;

-- ══ §5 · a personal account has one seat, for ever (D13) ═════════════════════════════════
-- DEFINER for the reason of 0100/0101: app_auth writes seats and invitations and holds no USAGE on
-- schema core. The advisory lock serialises every seat write of one personal account, so two
-- concurrent seats cannot both see "no other member".
CREATE OR REPLACE FUNCTION auth.assert_personal_seat() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  kind text;
  others int;
BEGIN
  SELECT t.account_kind::text INTO kind FROM core.tenant t WHERE t.id = NEW.organization_id;
  IF kind IS DISTINCT FROM 'personal' THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('tenant_seats:' || NEW.organization_id::text, 0));
  IF TG_TABLE_NAME = 'invitation' THEN
    RAISE EXCEPTION 'personal_account_single_member: a personal account has exactly one person; colleagues need a company account (0105, D13)'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'personal_account_single_member: the one person of a personal account is its owner (0105, D13)'
      USING ERRCODE = '42501';
  END IF;
  SELECT count(*) INTO others FROM auth.member m WHERE m.organization_id = NEW.organization_id AND m.id <> NEW.id;
  IF others > 0 THEN
    RAISE EXCEPTION 'personal_account_single_member: a personal account has exactly one person; colleagues need a company account (0105, D13)'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $fn$;

COMMENT ON FUNCTION auth.assert_personal_seat() IS
  '0105 (D13): a personal account has exactly one seat, an owner — a second member, another role and any invitation are refused, concurrently too (advisory lock per account). Company accounts are untouched. Callable by no role; a trigger fires without EXECUTE.';

REVOKE EXECUTE ON FUNCTION auth.assert_personal_seat() FROM PUBLIC;

DROP TRIGGER IF EXISTS member_personal_seat ON auth.member;
CREATE TRIGGER member_personal_seat
  BEFORE INSERT OR UPDATE OF organization_id, role ON auth.member
  FOR EACH ROW EXECUTE FUNCTION auth.assert_personal_seat();

DROP TRIGGER IF EXISTS invitation_personal_seat ON auth.invitation;
CREATE TRIGGER invitation_personal_seat
  BEFORE INSERT ON auth.invitation
  FOR EACH ROW EXECUTE FUNCTION auth.assert_personal_seat();
