-- 0115 · the registry path's check finishes later. Owner P2-auth (the 01xx range), written by Round 4 · Part 3 ·
-- Stage A, lane L4 identity (plan "PART 3", "Identity (Sumsub)": "representative path async (migration 0110)",
-- renumbered 0115 by L0; ADR-0017 §3 decision 6; CONNECT LIST row 13). Needs 0048 and 0050 (the representative
-- columns of core.waitlist_entry).
--
-- WHY. `startRepresentativeCheckAction` (lib/actions/auth/representative.ts) asked the identity vendor whether the
-- company's registry record names the applicant, started the video check, and read both answers in the same request
-- — which only a mock can do. Sumsub reviews later and says so by a signed webhook. The stamps the approval reads
-- (`representative_verified_at`, `representative_identity_matched_at`, `registry_legal_name`) are therefore written
-- either at once (a vendor that has already decided) or later, by `kyb_poll` and the Sumsub webhook through
-- lib/identity/record.ts `settleRepresentative` — and the entry has to say which.
--
-- WHAT THIS FILE DOES. core.waitlist_entry gains
--   representative_review_state   pending (the vendor has not answered the case or the video check) · completed (the
--                                 stamps above say what it answered); NULL when no registry check was started;
--   representative_reviewed_at    when the completed answer was recorded.
-- Nothing is said to the applicant either way ("Done. We finish the rest during the review."); compliance reads the
-- stamps at /compliance/waitlist exactly as before. app_staff reads and writes both through 0012's table grants, as
-- every other representative column. FRESH vs LIVE: idempotent; an entry already stamped reads `completed`. The
-- Drizzle mirror is lib/db/schema/core.ts.

ALTER TABLE core.waitlist_entry
  ADD COLUMN IF NOT EXISTS representative_review_state text NULL,
  ADD COLUMN IF NOT EXISTS representative_reviewed_at  timestamptz NULL;

ALTER TABLE core.waitlist_entry DROP CONSTRAINT IF EXISTS waitlist_representative_review_known;
ALTER TABLE core.waitlist_entry ADD CONSTRAINT waitlist_representative_review_known
  CHECK (representative_review_state IS NULL OR representative_review_state IN ('pending', 'completed'));

-- A check started before this file was read in the same request: it is completed.
UPDATE core.waitlist_entry
   SET representative_review_state = 'completed'
 WHERE representative_case_ref IS NOT NULL AND representative_review_state IS NULL;

COMMENT ON COLUMN core.waitlist_entry.representative_review_state IS
  '0115 (ADR-0017 §3 decision 6): the registry path''s vendor answer — pending until the case and the video check are decided (kyb_poll, the Sumsub webhook), then completed.';
COMMENT ON COLUMN core.waitlist_entry.representative_reviewed_at IS '0115: when the completed answer was recorded.';
