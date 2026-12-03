-- 0110 · the staff email barrier — app_staff reads every column of auth."user" but `email`.
-- Owner P2 (01xx range; Round 4 · Part 2 · W2 lane L-EMAIL, debt register #60, SECURITY-R2 SEC2-047).
-- Needs 0001 (core.current_user(), ops.now()), 0002 (auth."user", auth.member), 0011
-- (ops.audit_event), 0012 (app_staff's table-level SELECT, revoked here), 0103 (two_factor_enabled).
-- Corpus: ADR-10 (app_staff is te_staff); ADR-0012 (staff least privilege; the definer catalog);
-- founder answer Q-F2, 25 Sep 2026 (support finds people by searching, the address is read one
-- person at a time, with a reason, on the record).
--
--   §1  the column grants — app_staff keeps SELECT on every column of auth."user" but `email`
--   §2  auth.v_user_masked — the masked address (`d•••@northwind.example`), cut in the database
--   §3  auth.email_for_mail(uuid) — the whole address, for the fenced mail senders only
--   §4  auth.email_reveal(uuid) — the whole address, behind the reveal's own audit row
--   §5  auth.user_id_by_email(text) — whose account a KNOWN address is, never an address back
--   §6  auth.seat_email(uuid, uuid) — a colleague's address, to a member list of one organisation
--
-- THE DEFECT. 0012 line 40 granted app_staff SELECT on the whole of auth."user". Every staff page
-- masked the address (lib/queries/admin/{users,orgs}.ts cut it in SQL), but the mask was a
-- property of two queries, not of the role: any staff-shaped statement — a desk read, a compliance
-- list, a bug, a new page — could select `email` whole, for every person on the venue. 0911 §2
-- wrote the item down ("auth."user".email needs a definer view first") and left it.
--
-- THE FIX. The table-level SELECT goes; a column-level SELECT on every OTHER column replaces it
-- (the 0907 way: a column added to auth."user" later is not readable by staff until a migration
-- says so — tests/db/staff-email-barrier.test.ts names the set, so the omission is a red test and
-- never a silent grant). A statement that names `email` as app_staff — or app_compliance, which
-- inherits app_staff (db/roles.sql) — now fails 42501. What the application still needs of the
-- address goes through five doors, each a SECURITY DEFINER owned by app_migrator (no BYPASSRLS)
-- with a pinned search_path and EXECUTE for app_staff alone (app_compliance by inheritance):
--
--   v_user_masked     the operating side's lists (/admin/users, /admin/orgs/[id]): the mask is the
--                     view's, so no staff page can draw more than the first character and domain.
--   email_for_mail    the mail senders: the person the mail is for, one id at a time. The fence is
--                     tests/perimeter/staff-email-reads.test.ts FENCED_MAIL_SENDERS: a file that
--                     calls it and is not on that list is a red test (the database cannot tell a
--                     mailer from a page; the census can).
--   email_reveal      /admin/users' "Open details" (lib/actions/admin/users.ts `revealEmailAction`):
--                     answers only when the CALLER (app.user_id) has written, within the last five
--                     minutes of business time, the `admin.users.reveal_email` audit row for THAT
--                     person with a reason of three characters or more — the row the reveal has
--                     always required (SEC-033, required: true). No row, no address (42501
--                     `reveal_needs_audit_row`). The action used to read the address on the app_auth
--                     connection; it now reads it here, after its row.
--   user_id_by_email  "which account is this address?" for an address the caller already holds
--                     (an invitation, a waitlist entry, an address an operator typed): sign-up's
--                     existing-account check, invitation acceptance, waitlist approval, org
--                     creation's first person, the sign-in audit's target, /admin/users' "a whole
--                     address is a reveal" refusal, and the two compliance joins of an entry to its
--                     applicant. It answers an id, never an address.
--   seat_email        Settings › Members (lib/queries/auth/tenant.ts `seatsOf`): the address of a
--                     person who holds a seat in the named organisation, else null. The page shows
--                     it to that organisation's member managers, and the reader's own row to
--                     everyone else (LP-5; DECISIONS-SPEC §3.3 L1 (d)) — never to staff.
--
-- WHAT IS NOT CHANGED. app_regulator keeps SELECT on the whole table (ADR-10: the regulator reads
-- everything). app_auth (Better Auth's own pool) keeps its four privileges: erasure, two-step,
-- recovery and the sign-in hooks read the address there. app_staff's `UPDATE (status)` (0022)
-- stays — an update that finds its row by `id` needs no address. 0106/0107's officer-seat triggers
-- compare `lower(i.email) = lower(u.email)` as SECURITY DEFINER and are untouched. app_tenant and
-- app_index never held a privilege on auth."user".
--
-- FRESH vs LIVE. On a fresh database this runs after 0109 and before 0111; on a live one after
-- 1203. Nothing after 0012 grants SELECT on auth."user" (0022 grants UPDATE (status) only; 0111 and
-- 0112 grant their own tables to app_auth), and no later file adds a column to auth."user", so the
-- column list below is the whole table but `email` in both orders. Idempotent: REVOKE then GRANT,
-- CREATE OR REPLACE. No 0014 object is touched, so no `reapply-after` line.
--
-- Two lists outside this file name the definers (append-only, J28): tests/db/definer-catalog.test.ts
-- and tests/db/tenant-read-perimeter.test.ts DEFINER_EXECUTE (`{ tenant: false, index: false }`).

-- ══ §1 · the column grants ════════════════════════════════════════════════════════════════
REVOKE SELECT ON auth."user" FROM app_staff, app_compliance;
GRANT SELECT (id, name, email_verified, image, status, locale, role, banned, ban_reason, ban_expires,
              created_at, updated_at, two_factor_enabled)
  ON auth."user" TO app_staff;

-- ══ §2 · the masked view ══════════════════════════════════════════════════════════════════
-- A view runs with its OWNER's privileges (app_migrator owns auth."user"), so it may read the
-- address it cuts; app_staff reads only what it selects. security_barrier: a caller's predicate
-- cannot be pushed beneath the mask to probe the whole address.
CREATE OR REPLACE VIEW auth.v_user_masked
WITH (security_barrier = true) AS
  SELECT u.id,
         u.name,
         left(split_part(u.email, '@', 1), 1) || '•••@' || split_part(u.email, '@', 2) AS email_masked,
         u.email_verified,
         u.status,
         u.locale,
         u.two_factor_enabled,
         u.created_at
    FROM auth."user" u;

COMMENT ON VIEW auth.v_user_masked IS
  '0110 (debt #60, SEC2-047): a person as the operating side may list them — the address cut to its first character and its domain (d•••@northwind.example). app_staff (and app_compliance by inheritance) only.';

REVOKE ALL ON auth.v_user_masked FROM PUBLIC;
GRANT SELECT ON auth.v_user_masked TO app_staff;

-- ══ §3 · the mail senders' door ═══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION auth.email_for_mail(p_user_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
  SELECT u.email FROM auth."user" u WHERE u.id = p_user_id
$fn$;

COMMENT ON FUNCTION auth.email_for_mail(uuid) IS
  '0110 (debt #60, SEC2-047): the whole address of one person, for a mail (or an e-sign envelope) addressed to them. Callable by the fenced mail senders only: tests/perimeter/staff-email-reads.test.ts FENCED_MAIL_SENDERS. SECURITY DEFINER; EXECUTE app_staff.';

REVOKE ALL ON FUNCTION auth.email_for_mail(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth.email_for_mail(uuid) TO app_staff;

-- ══ §4 · the reveal, behind its audit row ═════════════════════════════════════════════════
-- The row `revealEmailAction` writes FIRST (lib/queries/auth/audit.ts writeAudit, required: true):
-- action 'admin.users.reveal_email', resource 'user:<id>' (resource_type 'user', resource_id the
-- id), actor the operator, detail.reason the operator's words. The window is business time
-- (ops.now(), the clock the row's `at` was stamped with) and short: one act, one address.
CREATE OR REPLACE FUNCTION auth.email_reveal(p_user_id uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  actor uuid := core.current_user();
  addr  text;
BEGIN
  IF actor IS NULL OR p_user_id IS NULL OR NOT EXISTS (
       SELECT 1
         FROM ops.audit_event e
        WHERE e.action = 'admin.users.reveal_email'
          AND e.resource_type = 'user'
          AND e.resource_id = p_user_id::text
          AND e.actor_user_id = actor
          AND length(btrim(coalesce(e.detail->>'reason', ''))) >= 3
          AND e.at >  ops.now() - interval '5 minutes'
          AND e.at <= ops.now() + interval '1 minute') THEN
    RAISE EXCEPTION 'reveal_needs_audit_row: an address is revealed only after its audit row, with a reason (debt #60, SEC-033)'
      USING ERRCODE = '42501';
  END IF;
  SELECT u.email INTO addr FROM auth."user" u WHERE u.id = p_user_id;
  RETURN addr;
END
$fn$;

COMMENT ON FUNCTION auth.email_reveal(uuid) IS
  '0110 (debt #60, SEC2-047; founder Q-F2): the whole address of one person, only when the caller has written the admin.users.reveal_email audit row for that person, with a reason, in the last five minutes of business time; else 42501 reveal_needs_audit_row. SECURITY DEFINER; EXECUTE app_staff.';

REVOKE ALL ON FUNCTION auth.email_reveal(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth.email_reveal(uuid) TO app_staff;

-- ══ §5 · whose account a known address is ═════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION auth.user_id_by_email(p_email text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
  SELECT u.id FROM auth."user" u
   WHERE p_email IS NOT NULL AND lower(u.email) = lower(p_email)
   ORDER BY u.id
   LIMIT 1
$fn$;

COMMENT ON FUNCTION auth.user_id_by_email(text) IS
  '0110 (debt #60, SEC2-047): the account an address the caller already holds belongs to (case-insensitive), else NULL. Answers an id, never an address. SECURITY DEFINER; EXECUTE app_staff.';

REVOKE ALL ON FUNCTION auth.user_id_by_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth.user_id_by_email(text) TO app_staff;

-- ══ §6 · a colleague's address, to one organisation's member list ═════════════════════════
CREATE OR REPLACE FUNCTION auth.seat_email(p_organization_id uuid, p_user_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
  SELECT u.email FROM auth."user" u
   WHERE u.id = p_user_id
     AND EXISTS (SELECT 1 FROM auth.member m WHERE m.organization_id = p_organization_id AND m.user_id = p_user_id)
$fn$;

COMMENT ON FUNCTION auth.seat_email(uuid, uuid) IS
  '0110 (debt #60, SEC2-047): the address of a person who holds a seat in the organisation, else NULL — for that organisation''s own member list (lib/queries/auth/tenant.ts seatsOf). SECURITY DEFINER; EXECUTE app_staff.';

REVOKE ALL ON FUNCTION auth.seat_email(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth.seat_email(uuid, uuid) TO app_staff;
