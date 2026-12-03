-- 1205 · the mock identity vendor answers asynchronously when asked to. Owner: Round 4 · Part 3 · Stage A, lane L1
-- (adapter core); plan "PART 3", "Identity (Sumsub)"; PART3-PLAN "Other interfaces v2"; adapters/types.ts
-- `KybVendor`, `Liveness`, `SanctionsScreen` (identity v2).
--
-- Sumsub is asynchronous: an applicant is created, the person completes the hosted page, a review runs, a webhook
-- arrives. The mock answered at once, and every journey written so far depends on that, so it still does — unless the
-- caller opens the case HOSTED (`startCase(…, { hosted: true })`, `liveness.start(…, { hosted: true })`), which is
-- what lane L4's "Continue verification" → `/go/verify/<checkId>` does. A hosted case:
--   §1  mock.kyb_case — `status` is `pending` until the person finishes the mock hosted page
--       (app/[locale]/dev/mock-hosted/verify), which copies the verdict the mock decided at start (`decided_status`)
--       into `status`. `external_ref` is the app's own id for the subject, echoed as Sumsub echoes `externalUserId`.
--   §2  mock.liveness — the same, for the video check (app/[locale]/dev/mock-hosted/liveness).
--   §3  mock.sanctions_case — a screen that answers `pending` (input-keyed: `SCREEN-PENDING` in a subject's name) and
--       completes on the next `result(caseRef)`, as an AML-only applicant's review would.
--   §4  the production guard, as in 1201.
-- A case opened without `hosted` keeps `review_state = 'completed'` and reads exactly as before.
--
-- Not tenant data: no RLS, the 1201 grants. Idempotent.

CREATE SCHEMA IF NOT EXISTS mock;

-- ══ §1 · KYB / KYC cases ════════════════════════════════════════════════════════════════════════════════════════
-- `IF EXISTS` and `to_regclass` throughout §1–§2: in a production run 1201 has already dropped the schema, this file
-- re-creates it empty, and the ALTERs must find nothing to do rather than fail (§4 then drops it again).
ALTER TABLE IF EXISTS mock.kyb_case
  ADD COLUMN IF NOT EXISTS external_ref        text,
  ADD COLUMN IF NOT EXISTS review_state        text NOT NULL DEFAULT 'completed',
  ADD COLUMN IF NOT EXISTS decided_status      compliance.kyb_status,
  ADD COLUMN IF NOT EXISTS hosted_completed_at timestamptz;

DO $$
BEGIN
  IF to_regclass('mock.kyb_case') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'kyb_case_review_state_check' AND conrelid = to_regclass('mock.kyb_case')) THEN
    ALTER TABLE mock.kyb_case
      ADD CONSTRAINT kyb_case_review_state_check CHECK (review_state IN ('init', 'completed')),
      ADD CONSTRAINT kyb_case_init_waits CHECK (review_state = 'completed' OR (status = 'pending' AND decided_status IS NOT NULL));
    CREATE INDEX IF NOT EXISTS mock_kyb_case_external_ref_idx ON mock.kyb_case (external_ref) WHERE external_ref IS NOT NULL;
  END IF;
END $$;

-- ══ §2 · liveness sessions ══════════════════════════════════════════════════════════════════════════════════════
ALTER TABLE IF EXISTS mock.liveness
  ADD COLUMN IF NOT EXISTS hosted              boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS decided_status      text,
  ADD COLUMN IF NOT EXISTS hosted_completed_at timestamptz;

DO $$
BEGIN
  IF to_regclass('mock.liveness') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'liveness_decided_status_check' AND conrelid = to_regclass('mock.liveness')) THEN
    ALTER TABLE mock.liveness
      ADD CONSTRAINT liveness_decided_status_check CHECK (decided_status IS NULL OR decided_status IN ('passed', 'failed'));
  END IF;
END $$;

-- ══ §3 · pending sanctions screens ══════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS mock.sanctions_case (
  case_ref      text PRIMARY KEY,
  subjects      jsonb NOT NULL,
  reason        text,
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'complete')),
  -- { hits, screenedAt, listVersion } once complete.
  outcome       jsonb,
  created_at    timestamptz NOT NULL DEFAULT ops.now(),
  completed_at  timestamptz,
  CONSTRAINT sanctions_case_complete_has_outcome CHECK ((status = 'complete') = (outcome IS NOT NULL))
);

GRANT SELECT, INSERT, UPDATE, DELETE ON mock.sanctions_case TO app_login;

-- ══ §4 · the production guard (1201) ════════════════════════════════════════════════════════════════════════════
DO $$
BEGIN
  IF coalesce(current_setting('app.env', true), '') = 'production' THEN
    DROP SCHEMA mock CASCADE;
    RAISE NOTICE 'mock schema dropped: app.env = production (1205_mock_identity_async.sql)';
  END IF;
END $$;
