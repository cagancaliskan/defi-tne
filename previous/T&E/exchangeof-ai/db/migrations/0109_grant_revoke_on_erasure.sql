-- 0109 · an erasure takes the person's authority grants away first. Owner P2 (01xx range; Round 4 ·
-- Part 2 lane L-ADMIN-SEC, debt register #50). Needs 0101 (core.member_grant, the seat trigger),
-- 0105 (`basis`) and 0106 (the trigger body this file extends).
-- Corpus: SECURITY-R1 SEC-037 (erasure) · SECURITY-R2 SEC2-053 · ADR-0003 #9 amended (F1) ·
-- ADR-0017 (#50: erasure is a legal right — grants revoked with reason `member_erased`, the other
-- owners told; the up-front refusal is removed).
--   §1  member_grant_revoke_reason admits `member_erased`
--   §2  core.assert_member_grant() — 0106's body, with one more revoker: an erasure
--
-- THE DEFECT (debt #50). lib/actions/admin/erasure.ts deletes the person's auth.member rows; since
-- 0101 a seat with a live grant cannot go (`grants_live`), and the revocation trigger accepted only
-- an OWNER of the organisation acting in their own session — which the erasing operator is not. So
-- an owner who held `sign` or `buy` could not be erased at all: SEC2-053 refused the erasure up
-- front ("another owner there must take that away first"), which made a legal right wait on a
-- customer's colleague.
--
-- THE FIX. A revocation with reason `member_erased` is accepted from exactly one place: the
-- operating desk's role (`current_user = 'app_staff'` — the erasure runs `asAdmin`, app_staff; not
-- app_compliance, which inherits app_staff's policies), stamped by the session's own person
-- (`revoked_by = core.current_user()`, as every revocation) who holds an `ops_admin` seat in a
-- te_staff organisation and is active. Every other reason keeps 0101's rule (an owner of the
-- organisation), and `member_erased` from an owner's session is refused — an owner takes a grant
-- away as `revoked`. The erasure revokes, audits each grant on the organisation's chain, tells the
-- other owners (`authority_revoked`), and only then deletes the seat; 0101's seat trigger stays the
-- backstop for a grant given in between.
--
-- FRESH vs LIVE. On a fresh database this runs after 0108 and before 0111; on the project database
-- after 1203. It reads only 0002 (auth.member, auth."user"), 0004 (core.tenant), 0101/0105/0106
-- objects; no later file redefines core.assert_member_grant(). Idempotent: DROP CONSTRAINT IF
-- EXISTS then ADD, CREATE OR REPLACE, REVOKE. No column and no table is added: no Drizzle mirror
-- changes (`revoke_reason` is text).

-- ══ §1 · the reason ═════════════════════════════════════════════════════════════════════════
ALTER TABLE core.member_grant DROP CONSTRAINT IF EXISTS member_grant_revoke_reason;
ALTER TABLE core.member_grant ADD CONSTRAINT member_grant_revoke_reason
  CHECK (revoke_reason IS NULL OR revoke_reason IN ('revoked', 'role_changed', 'member_removed', 'member_erased'));

-- ══ §2 · who takes a grant away ═════════════════════════════════════════════════════════════
-- 0106's body unchanged but for the UPDATE branch's revoker rule.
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
    IF NEW.revoke_reason = 'member_erased' THEN
      -- 0109 (debt #50): the erasure of the person who holds it. Only the operating desk's own role
      -- (exactly app_staff — not app_compliance, which inherits it), and only by a person who holds
      -- the ops_admin seat of a te_staff organisation and is active: lib/actions/admin/erasure.ts
      -- `anonymiseUserAction`, which revokes every live grant of the person before it deletes the seats.
      IF current_user <> 'app_staff' THEN
        RAISE EXCEPTION 'grant_erasure_staff_only: a grant is taken away for an erasure by the operating desk only (0109)' USING ERRCODE = '42501';
      END IF;
      IF NOT EXISTS (SELECT 1
                       FROM auth.member m
                       JOIN core.tenant t ON t.id = m.organization_id AND t.org_type = 'te_staff'
                       JOIN auth."user" u ON u.id = m.user_id AND u.status = 'active'
                      WHERE m.user_id = NEW.revoked_by
                        AND EXISTS (SELECT 1 FROM unnest(string_to_array(m.role, ',')) r(role) WHERE trim(r.role) = 'ops_admin')) THEN
        RAISE EXCEPTION 'grant_erasure_staff_only: only an operations administrator takes a grant away for an erasure (0109)' USING ERRCODE = '42501';
      END IF;
    ELSIF NOT EXISTS (SELECT 1 FROM auth.member m WHERE m.organization_id = OLD.tenant_id AND m.user_id = NEW.revoked_by AND m.role = 'owner') THEN
      RAISE EXCEPTION 'grant_by_owner_only: only an owner of this organisation takes an authority grant away' USING ERRCODE = '42501';
    END IF;
    NEW.revoked_at := ops.now();
  END IF;
  RETURN NEW;
END $fn$;

COMMENT ON FUNCTION core.assert_member_grant() IS
  '0101, 0105, 0106, 0109: a grant is given live, in a customer organisation, to an owner, by an owner whose session gives it — or, basis sole_member, by the only member to themselves in the approval transaction of the application that opened the account (personal or declaring company; D7, SEC2-045); the only update is one revocation stamp by an owner whose session takes it away — or, reason member_erased, by an active ops_admin of the operating desk as app_staff, for an erasure (0109, debt #50). basis is immutable.';

REVOKE EXECUTE ON FUNCTION core.assert_member_grant() FROM PUBLIC;
