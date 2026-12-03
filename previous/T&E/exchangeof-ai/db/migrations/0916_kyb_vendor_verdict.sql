-- 0916 · the identity vendor's verdict on a verification check, and a screen that is still running. Owner
-- H-compliance (the compliance range 09xx), written by Round 4 · Part 3 · Stage A, lane L4 identity (plan "PART 3",
-- "Identity (Sumsub)"; ADR-0017 §3 decision 6; CONNECT LIST rows 12–15). Needs 0907 (the case perimeter), 0908/0909
-- (the person columns) and 1016 (the `kyb_poll` job kind, which reads what this file adds).
--
-- WHY. Until Part 3 the identity vendor answered at once: a check opened, the mock decided, and compliance read the
-- answer. Sumsub does not answer at once — an applicant is created, the person finishes Sumsub's own page (reached by
-- `/go/verify?id=<checkId>`), a review runs, and a signed webhook says it is done. The check must therefore remember
-- where the vendor's review stands and what it answered, separately from compliance's own decision (`status`), and a
-- sanctions screen must be able to wait.
--
-- WHAT THIS FILE DOES.
--   §1  compliance.kyb_check gains
--         vendor_status        the vendor's review: init (applicant created, the person has not finished the hosted
--                              page) · pending (the review runs) · on_hold (the vendor's own manual review) ·
--                              completed. NULL: no applicant yet (an older check, or a vendor call that failed —
--                              "Continue verification" creates it). Readable by app_staff: it is where the
--                              APPLICANT stands ("Checking…"), never what anyone found;
--         vendor_answer        green | red — the vendor's answer once completed (app_compliance only: a finding);
--         vendor_reject_type   final | retry — Sumsub's reviewRejectType on a red answer (app_compliance only);
--         vendor_labels        the vendor's reject or risk labels, verbatim codes (app_compliance only);
--         vendor_reviewed_at   when the app recorded the completed review (app_compliance only);
--         liveness_status      the video check: consented (the J32 tick, nothing started) · started (the session
--                              exists, the person has not finished) · pending (the vendor reviews it) · passed ·
--                              failed. Readable by app_staff — the applicant was always told passed or failed;
--         liveness_checked_at  when the video check's verdict was recorded (app_compliance only);
--         decided_by_policy    'f6_t1_green' when the check was cleared by the founder's F6 default rather than by an
--                              analyst: a T1 check, the vendor's GREEN, no sanctions hit or near miss, no PEP answer,
--                              no pending screen, no duplicate person, no signing authority left to confirm
--                              (lib/identity/policy.ts). Anything else waits in the compliance queue.
--   §2  compliance.sanctions_screen gains `source` (legacy · mock · sumsub · manual — which screen produced the row;
--       every row before this file is `legacy`) and `vendor_ref` (the vendor's case for the subject, so a later
--       ongoing-monitoring answer is matched to the subject it is about). No new result value: a screen that has not
--       answered is NOT a row here (§3) — every reader that takes `result <> 'clear'` as a candidate keeps meaning it.
--   §3  compliance.screen_request — a screen the vendor has not answered yet (an AML-only applicant under review). One
--       open request per subject (partial unique index); `kyb_poll` and the Sumsub webhook complete it into a
--       `sanctions_screen` row and point the owner row at it. Its rows carry a subject reference (a keyed name hash,
--       `person:<tenant>` or the organisation's id) and the vendor's case reference — never a name, never a result.
--       Staff-only like the screen itself: app_tenant holds no privilege (tipping off, 0904); the `tenant_rw` SELECT
--       policy exists for Invariant 14 and admits nothing without the grant.
--
-- WHO WRITES WHAT. The onboarding actions (app_staff, lib/actions/onboarding/kyb.ts) set vendor_status and
-- liveness_status through 0012's table UPDATE, and insert screen requests. The verdict (lib/identity/record.ts
-- `recordVendorVerdict`, called by the Sumsub webhook handler, the `/back/verify` landing and the `kyb_poll` job) runs
-- as app_compliance (`asComplianceJob`), which reads and writes every column through 0907's table grant.
--
-- tests/db/kyb-vendor-verdict.test.ts holds the columns, the grants and the F6 rule end to end;
-- tests/db/staff-case-perimeter.test.ts lists the five compliance-only columns. FRESH vs LIVE: after 0909 and 1016 in
-- either database; every statement is idempotent. The Drizzle mirror is lib/db/schema/compliance.ts.

-- ══ §1 · the vendor's review on the check ═══════════════════════════════════════════════════════════════════════
ALTER TABLE compliance.kyb_check
  ADD COLUMN IF NOT EXISTS vendor_status       text NULL,
  ADD COLUMN IF NOT EXISTS vendor_answer       text NULL,
  ADD COLUMN IF NOT EXISTS vendor_reject_type  text NULL,
  ADD COLUMN IF NOT EXISTS vendor_labels       text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS vendor_reviewed_at  timestamptz NULL,
  ADD COLUMN IF NOT EXISTS liveness_status     text NULL,
  ADD COLUMN IF NOT EXISTS liveness_checked_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS decided_by_policy   text NULL;

ALTER TABLE compliance.kyb_check DROP CONSTRAINT IF EXISTS kyb_check_vendor_status_known;
ALTER TABLE compliance.kyb_check ADD CONSTRAINT kyb_check_vendor_status_known
  CHECK (vendor_status IS NULL OR vendor_status IN ('init', 'pending', 'on_hold', 'completed'));
ALTER TABLE compliance.kyb_check DROP CONSTRAINT IF EXISTS kyb_check_vendor_answer_completed;
ALTER TABLE compliance.kyb_check ADD CONSTRAINT kyb_check_vendor_answer_completed
  CHECK ((vendor_answer IS NULL OR (vendor_answer IN ('green', 'red') AND vendor_status IS NOT DISTINCT FROM 'completed'))
         AND (vendor_reject_type IS NULL OR (vendor_reject_type IN ('final', 'retry') AND vendor_answer IS NOT DISTINCT FROM 'red')));
ALTER TABLE compliance.kyb_check DROP CONSTRAINT IF EXISTS kyb_check_liveness_status_known;
ALTER TABLE compliance.kyb_check ADD CONSTRAINT kyb_check_liveness_status_known
  CHECK (liveness_status IS NULL OR liveness_status IN ('consented', 'started', 'pending', 'passed', 'failed'));
ALTER TABLE compliance.kyb_check DROP CONSTRAINT IF EXISTS kyb_check_policy_t1_only;
ALTER TABLE compliance.kyb_check ADD CONSTRAINT kyb_check_policy_t1_only
  CHECK (decided_by_policy IS NULL
         OR (decided_by_policy = 'f6_t1_green' AND tier_granted IS NOT DISTINCT FROM 'T1' AND vendor_answer IS NOT DISTINCT FROM 'green'));

CREATE INDEX IF NOT EXISTS kyb_check_vendor_open_idx ON compliance.kyb_check (created_at)
  WHERE status = 'pending' AND (vendor_status IN ('init', 'pending', 'on_hold') OR liveness_status IN ('started', 'pending'));

COMMENT ON COLUMN compliance.kyb_check.vendor_status IS
  '0916 (ADR-0017 §3 decision 6): the identity vendor''s review — init, pending, on_hold, completed; NULL before an applicant exists. Where the applicant stands, never a finding (app_staff reads it).';
COMMENT ON COLUMN compliance.kyb_check.vendor_answer IS '0916: the vendor''s answer once completed (green or red). app_compliance only.';
COMMENT ON COLUMN compliance.kyb_check.vendor_reject_type IS '0916: on a red answer, final or retry (Sumsub reviewRejectType). app_compliance only.';
COMMENT ON COLUMN compliance.kyb_check.vendor_labels IS '0916: the vendor''s reject or risk labels, as its own codes. app_compliance only.';
COMMENT ON COLUMN compliance.kyb_check.vendor_reviewed_at IS '0916: when the completed review was recorded. app_compliance only.';
COMMENT ON COLUMN compliance.kyb_check.liveness_status IS
  '0916 (J32): the video check — consented, started, pending, passed, failed. app_staff reads it (the applicant is told passed or failed).';
COMMENT ON COLUMN compliance.kyb_check.liveness_checked_at IS '0916: when the video check''s verdict was recorded. app_compliance only.';
COMMENT ON COLUMN compliance.kyb_check.decided_by_policy IS
  '0916 (founder F6 default, pending the founder''s line): f6_t1_green when a T1 check was cleared on the vendor''s GREEN with no hit, near miss, PEP answer, pending screen, duplicate or unconfirmed authority.';

-- app_staff reads where the applicant stands (0907: a column added later is not granted until a migration says so).
GRANT SELECT (vendor_status, liveness_status) ON compliance.kyb_check TO app_staff;

-- ══ §2 · which screen produced a screen row, and the vendor's case for its subject ══════════════════════════════
ALTER TABLE compliance.sanctions_screen
  ADD COLUMN IF NOT EXISTS source     text NOT NULL DEFAULT 'legacy',
  ADD COLUMN IF NOT EXISTS vendor_ref text NULL;
ALTER TABLE compliance.sanctions_screen DROP CONSTRAINT IF EXISTS sanctions_screen_source_known;
ALTER TABLE compliance.sanctions_screen ADD CONSTRAINT sanctions_screen_source_known
  CHECK (source IN ('legacy', 'mock', 'sumsub', 'manual'));
COMMENT ON COLUMN compliance.sanctions_screen.source IS '0916: which screen produced the row — legacy (before 0916), mock, sumsub, manual.';
COMMENT ON COLUMN compliance.sanctions_screen.vendor_ref IS '0916: the vendor''s case for the subject (an AML-only applicant), for ongoing monitoring.';

-- ══ §3 · a screen that has not answered yet ═════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS compliance.screen_request (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  subject_type        text NOT NULL CHECK (subject_type IN ('org', 'ubo', 'person')),
  subject_ref         text NOT NULL,
  kyb_check_id        uuid NULL REFERENCES compliance.kyb_check(id) ON DELETE CASCADE,
  kyb_ubo_id          uuid NULL REFERENCES compliance.kyb_ubo(id) ON DELETE CASCADE,
  source              text NOT NULL CHECK (source IN ('mock', 'sumsub')),
  vendor_ref          text NOT NULL,
  reason              text NOT NULL CHECK (reason IN ('onboarding', 'delta', 'monthly', 'manual')),
  requested_at        timestamptz NOT NULL DEFAULT ops.now(),
  completed_at        timestamptz NULL,
  sanctions_screen_id uuid NULL REFERENCES compliance.sanctions_screen(id),
  CONSTRAINT screen_request_completed_with_row CHECK ((completed_at IS NULL) = (sanctions_screen_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS screen_request_one_open ON compliance.screen_request (tenant_id, subject_type, subject_ref)
  WHERE completed_at IS NULL;
CREATE INDEX IF NOT EXISTS screen_request_vendor_ref_idx ON compliance.screen_request (vendor_ref);

COMMENT ON TABLE compliance.screen_request IS
  '0916 (ADR-0017 §3 decision 6): a sanctions screen the vendor has not answered yet (an AML-only applicant under review). Completed into compliance.sanctions_screen by kyb_poll or the Sumsub webhook. Staff-only (tipping off).';

ALTER TABLE compliance.screen_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE compliance.screen_request FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS migrator_all ON compliance.screen_request;
CREATE POLICY migrator_all ON compliance.screen_request TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON compliance.screen_request;
CREATE POLICY reg_r ON compliance.screen_request FOR SELECT TO app_regulator USING (true);
DROP POLICY IF EXISTS staff_r ON compliance.screen_request;
CREATE POLICY staff_r ON compliance.screen_request FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_i ON compliance.screen_request;
CREATE POLICY staff_i ON compliance.screen_request FOR INSERT TO app_staff WITH CHECK (true);
DROP POLICY IF EXISTS staff_u ON compliance.screen_request;
CREATE POLICY staff_u ON compliance.screen_request FOR UPDATE TO app_staff USING (true) WITH CHECK (true);
-- Named `tenant_rw` for Invariant 14 (tests/db/invariants.test.ts); app_tenant holds no privilege, so it admits nothing.
DROP POLICY IF EXISTS tenant_rw ON compliance.screen_request;
CREATE POLICY tenant_rw ON compliance.screen_request FOR SELECT TO app_tenant USING (tenant_id = core.current_tenant());

REVOKE ALL ON compliance.screen_request FROM PUBLIC, app_tenant, app_index, app_auth;
GRANT SELECT, INSERT, UPDATE ON compliance.screen_request TO app_staff;
GRANT SELECT ON compliance.screen_request TO app_regulator, app_compliance;
