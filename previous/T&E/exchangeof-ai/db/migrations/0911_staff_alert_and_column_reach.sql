-- 0911 · compliance's pager is compliance's, and the staff column reach that was proven safe to
-- cut. Owner SEC2-L6 (security round 2; compliance range 09xx). 26 Sep 2026. Needs 0705 (the
-- index barrier's restrictive policy on the same table) and db/roles.sql's `app_compliance`
-- (a member of app_staff, applied before the numbered migrations by lib/db/migrate.ts).
--
-- ══ §1 · ops.internal_alert: the compliance titles (SEC2-014; lens LP2-02) ════════════════
-- THE DEFECT. lib/jobs/compliance.ts pages compliance through `ops.internal_alert` — a raw
-- sanctions hit (`sanctions_hit`, "A nightly sanctions re-screen returned a hit…") and an amber
-- review past its SLA (`sla_breach`). 0020's `staff_r USING (true)` lets every app_staff session
-- read them, and the desk's register-ops board listed them: the desk read "sanctions hit" at
-- 02:15 and the refusal `party_suspended` that followed — the tipping-off the neutral code exists
-- to prevent — while the analyst the page was for read no pager at all.
--
-- THE FIX. A RESTRICTIVE SELECT policy for app_staff: a row whose title is compliance's is
-- visible only when the session runs as `app_compliance` (compliance and head_compliance seats,
-- and the compliance jobs, `asComplianceJob`). RESTRICTIVE, so it narrows 0020's permissive
-- policies and sits beside 0705's `staff_index_barrier` rather than replacing it; app_compliance
-- inherits every `TO app_staff` policy, hence the `current_user` test. An UPDATE (acknowledge)
-- can only reach a row the session may see. INSERT is untouched: the jobs, the desk's actions
-- (L4's `desk_mode1_red`), onboarding (L1's `registration_collision`) and IT's burst pages
-- (`reveal_burst`, `search_burst`) write the row without RETURNING and never read it back.
--
-- The list is `COMPLIANCE_ALERT_TITLES` (lib/queries/compliance/alerts.ts), which
-- tests/perimeter/compliance-alerts.test.ts holds equal to the array below. A title added later
-- is added there and in a migration that recreates this policy. app_index (0020 index_*),
-- app_regulator (SELECT everywhere, read-only) and app_login (1202 login_*, the non-production
-- mock panel, which filters these titles itself: lib/queries/admin/mocks.ts) are not app_staff
-- and are untouched.
DROP POLICY IF EXISTS staff_compliance_alerts ON ops.internal_alert;
CREATE POLICY staff_compliance_alerts ON ops.internal_alert AS RESTRICTIVE FOR SELECT TO app_staff
  USING (
    title <> ALL (ARRAY['sanctions_hit', 'sla_breach', 'registration_collision', 'desk_mode1_red', 'reveal_burst', 'search_burst']::text[])
    OR current_user = 'app_compliance'
  );

COMMENT ON POLICY staff_compliance_alerts ON ops.internal_alert IS
  'SECURITY-R2 SEC2-014: a pager row titled for compliance (sanctions_hit, sla_breach, registration_collision, desk_mode1_red, reveal_burst, search_burst) is visible to app_compliance only; every other staff session reads the rest.';

-- ══ §2 · column reach (SEC2-047; lenses LP2-08, ADM-09 item 2, PR-04) — nothing revoked ═════
-- The rule for this section: revoke only a column that has no app_staff reader, proven by grep
-- AND by the DB suite. The lane checked the candidates on 26 Sep 2026 and none qualifies yet:
--
--   core.waitlist_entry
--     representative_case_ref, representative_liveness_ref
--         read by lib/actions/auth/waitlist.ts `readEntry` (the approval), which runs through
--         `asStaff(actor)` — role null, so app_staff, NOT app_compliance as assumed.
--     representative_verified_at
--         the same `readEntry`, and the applicant's own lib/actions/auth/representative.ts
--         (`asStaff(session.userId)`, app_staff) reads it to answer a repeat.
--     representative_liveness_consent_at, acts_for_company_declared_at, email, registration_number …
--         lib/queries/auth/{admission,tenant}.ts and the approval, all app_staff.
--     business_use_declared_at
--         no runtime reader but app_compliance (lib/queries/compliance/waitlist.ts) — yet
--         tests/db/account-kind.test.ts reads it back as app_staff (`RETURNING`), so the DB suite
--         does not prove it either.
--   compliance.trusted_payout_account.processor_external_account_ref
--         createMatch, settlement, consent (lib/actions/transfers/core/*) compare it as app_staff.
--   compliance.screen_attempt, compliance.distress_attestation
--         the seller wizard, quotes and the transfer screen read them as app_staff.
--   auth."user".email
--         needs a definer view first: a debt row (§4.2 of SECURITY-R2).
--
-- WHAT UNLOCKS IT (hand-off, L1): when `readEntry` reads through `asCompliance(session, …)`
-- (the approver is a compliance seat), representative_case_ref and representative_liveness_ref
-- have no app_staff reader, and a later migration revokes them the 0907 way — table-level
-- REVOKE, column-level re-GRANT of every other column to app_staff (a column added later is not
-- granted until a migration says so), table-level GRANT to app_compliance.
--
-- Idempotent end to end (DROP POLICY IF EXISTS, CREATE POLICY). No definer, no table, no column:
-- no Drizzle mirror and no definer-catalog row. tests/db/internal-alert-barrier.test.ts holds §1.
