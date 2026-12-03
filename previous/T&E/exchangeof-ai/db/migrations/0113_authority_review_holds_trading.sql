-- 0113 · trading waits for the authority review. Owner P2 (Round 4 · Part 2, lane L-AUTHORITY; debt
-- register #48; founder Q2, 11 Oct 2026: "YES — trading waits for the 0106 review", refusal
-- `authority_review_pending` naming the two-business-day SLA, with a database backstop on
-- listing → listed and on slice insert).
-- Needs 0001 (core.current_user/current_tenant), 0007 (market.listing, market.slice, market.refuse),
-- 0048 (core.tenant.account_kind), 0106 (core.authority_confirmed, the review) and 0107
-- (core.v_member_authority with the trader on both sides).
-- Corpus: SECURITY-R2 SEC2-006; DECISIONS-SPEC J41; ADR-0003 #9 amended; debt register #48.
--   §1  core.authority_review_pending(tenant, user) — is this person's authority still waiting for
--       compliance? The one answer the actions ask (sellAction, buyAction) and the triggers below
--   §2  listing → listed waits: neither the person who made the offer (`created_by`) nor the
--       person whose session lists it is under review
--   §3  a slice is not inserted for a buying person under review (the lift, the quote accepted)
--
-- THE GAP (#48). 0106 opens an `authority_change` review when someone gets a sign or buy seat or
-- grant after T1, and until compliance clears it that person is not a colleague who verifies
-- terms (`verifier_unconfirmed`). It did not stop them SELLING or BUYING meanwhile: the owner's
-- word, the step-up and the audit rows were the only control until the clear. Q2 closes it. The
-- actions refuse first, with the sentence "…We decide within two business days." (messages
-- `market-seller.refusals.authority_review_pending`, `market-buyer.refusals.…`); this file is the
-- enforcement below them, for every door that lists an offer or writes a slice (the desk's attest
-- and the listing_advance job included, through `created_by`).
--
-- WHO IS UNDER REVIEW (§1). A person with live authority (`core.v_member_authority`: a seller,
-- buyer or trader seat, or an owner's grant) in a customer COMPANY at T1 or above, whom
-- `core.authority_confirmed` does not confirm: authority given after the last cleared check, or
-- named by an `authority_change` review that is not cleared. Nobody else:
--   · at T0 nothing has been reviewed yet and `tier_required` answers (the review is a T1+ thing);
--   · a personal account has one person, identified at T1 (D13); 0106 opens no review for it;
--   · a person with no live authority holds no trading verb (lib/auth/roles.ts) — the permission
--     matrix answers them, not this rule; a staff person (the desk's Mode 1 match) is never under
--     an organisation's review;
--   · a null person (a job's session) is not under review.
-- A tenant session asks about its own organisation only (another organisation's id answers false,
-- as 0106 §3) — the answer is never an oracle about someone else's people.
--
-- DEFINER. §1 reads core.v_member_authority (app_staff, app_regulator only, 0101) for the seller's
-- tenant session; owner app_migrator, search_path pinned, EXECUTE app_staff and app_tenant only.
-- The two trigger functions are INVOKER: they read nothing but NEW and the session's person, and
-- ask §1. The migrator (the seed, test factories, DDL) is exempt, as everywhere since 0101.
--
-- THE REFUSAL. `market.refuse('authority_review_pending', …)` (SQLSTATE 23514, DETAIL
-- `reason=authority_review_pending`), so the transition service (`reasonOf`) and the Transfers
-- `operation` lift it into the same code the actions answer with. A listing the backstop stops on
-- its way to `listed` is HELD where it is (advance.ts: not a terminal refusal) and goes on once the
-- review clears.
--
-- FRESH vs LIVE. On a fresh database this runs after 0112 and before 0200; on the project database
-- after 1203. It reads only 0001/0007/0048/0106/0107 objects. Every statement is idempotent
-- (CREATE OR REPLACE, DROP TRIGGER IF EXISTS then CREATE, REVOKE then GRANT). No table and no
-- column is added: no Drizzle mirror changes. One new SECURITY DEFINER function (§1): its rows in
-- tests/db/definer-catalog.test.ts and tests/db/tenant-read-perimeter.test.ts `DEFINER_EXECUTE`
-- (tenant: true, index: false) are the catalogue's append-only lines (J28).

-- ══ §1 · is this person's authority still waiting for compliance? ═══════════════════════════
CREATE OR REPLACE FUNCTION core.authority_review_pending(p_tenant uuid, p_user uuid) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
  SELECT p_tenant IS NOT NULL
     AND p_user IS NOT NULL
     AND (core.current_tenant() IS NULL OR core.current_tenant() = p_tenant)
     AND EXISTS (SELECT 1 FROM core.tenant t
                  WHERE t.id = p_tenant
                    AND t.org_type = 'customer'
                    AND t.account_kind = 'company'
                    AND t.kyb_tier >= 'T1')
     AND EXISTS (SELECT 1 FROM core.v_member_authority v WHERE v.tenant_id = p_tenant AND v.user_id = p_user)
     AND NOT core.authority_confirmed(p_tenant, p_user)
$fn$;

COMMENT ON FUNCTION core.authority_review_pending(uuid, uuid) IS
  '0113 (#48, founder Q2; SEC2-006): true when the person holds live authority (core.v_member_authority) in a customer company at T1+ and core.authority_confirmed does not confirm it — authority given after the last cleared check, or named by an authority_change review not yet cleared. False at T0, for a personal account, for a person with no live authority, for a null person, and for another organisation when a tenant session asks. The one answer behind authority_review_pending: sellAction, buyAction and the 0113 backstops.';

REVOKE EXECUTE ON FUNCTION core.authority_review_pending(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.authority_review_pending(uuid, uuid) TO app_staff, app_tenant;

-- ══ §2 · an offer under review is not listed ═════════════════════════════════════════════
-- On the move INTO `listed` only (from `consent_precheck`, the one legal source; the matrix is
-- 0007's trigger). Two people are asked: the one who made the offer (`created_by`, the seller who
-- signed the schedule — so the desk's attest and the listing_advance job, which act as staff or as
-- nobody, are held too) and the person whose session makes the move (the seller's own press).
CREATE OR REPLACE FUNCTION market.assert_authority_reviewed_listing() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;
  IF NEW.state IS DISTINCT FROM 'listed' OR OLD.state IS NOT DISTINCT FROM 'listed' THEN
    RETURN NEW;
  END IF;
  IF core.authority_review_pending(NEW.tenant_id, NEW.created_by)
     OR core.authority_review_pending(NEW.tenant_id, core.current_user()) THEN
    PERFORM market.refuse('authority_review_pending',
      'selling waits for compliance''s review of who may act for the organisation — decided within two business days (founder Q2, 11 Oct 2026; SEC2-006; 0106)');
  END IF;
  RETURN NEW;
END $fn$;

COMMENT ON FUNCTION market.assert_authority_reviewed_listing() IS
  '0113 (#48, founder Q2): a listing enters listed only when neither its maker (created_by) nor the person whose session moves it is under the authority review (core.authority_review_pending) — refused authority_review_pending (23514), which holds the offer where it is. The migrator is exempt. A trigger function only.';

REVOKE EXECUTE ON FUNCTION market.assert_authority_reviewed_listing() FROM PUBLIC;

DROP TRIGGER IF EXISTS listing_authority_review ON market.listing;
CREATE TRIGGER listing_authority_review
  BEFORE UPDATE OF state ON market.listing
  FOR EACH ROW EXECUTE FUNCTION market.assert_authority_reviewed_listing();

-- ══ §3 · a buyer under review buys nothing ═══════════════════════════════════════════════
-- The slice is the trade (the match inserts it at `matched`, lib/actions/transfers/core/match.ts,
-- in a staff-shaped session whose person is the buyer for a lift or an accepted quote). The
-- person whose session writes it is asked about the BUYER's organisation; a desk person (Mode 1)
-- holds no authority there and passes — the buyer's confirmation (0606), when the buyer asked
-- for it, is that organisation's person.
CREATE OR REPLACE FUNCTION market.assert_authority_reviewed_slice() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;
  IF core.authority_review_pending(NEW.buyer_tenant_id, core.current_user()) THEN
    PERFORM market.refuse('authority_review_pending',
      'buying waits for compliance''s review of who may act for the organisation — decided within two business days (founder Q2, 11 Oct 2026; SEC2-006; 0106)');
  END IF;
  RETURN NEW;
END $fn$;

COMMENT ON FUNCTION market.assert_authority_reviewed_slice() IS
  '0113 (#48, founder Q2): a slice is inserted only when the person whose session writes it is not under the authority review of the buying organisation (core.authority_review_pending) — refused authority_review_pending (23514). The migrator is exempt. A trigger function only.';

REVOKE EXECUTE ON FUNCTION market.assert_authority_reviewed_slice() FROM PUBLIC;

DROP TRIGGER IF EXISTS slice_authority_review ON market.slice;
CREATE TRIGGER slice_authority_review
  BEFORE INSERT ON market.slice
  FOR EACH ROW EXECUTE FUNCTION market.assert_authority_reviewed_slice();
