-- 0019 · `ops.job_kind` += quarterly_review, desk_handoff_leads, desk_sla_breach. Owner P1 (wave-3 fixer S).
-- Corpus: 04 §8.5 / 05 §5 (the oversight committee's periodic methodology review) · ADR-16 ·
-- ADR-17 · P5-F report request (lib/jobs/index.ts `quarterlyReview` had no job-kind slot, so
-- `pnpm clock advance` could never run it and `ops.job_run` could not record it). The two
-- desk jobs (lib/jobs/desk.ts: the ≥$150k lead hand-off, 09 §6(a).7; the scan/first-number
-- SLA page) had the same gap and sat in lib/jobs/registry.ts UNSCHEDULED_JOBS; both are
-- idempotent (a NOT EXISTS guard; a per-day internal_alert check), so they join the clock.
--
-- Appended, never inserted: domain/enums.ts JOB_KIND is the single source and
-- tests/db/enums.test.ts compares label ORDER. Same `ADD VALUE IF NOT EXISTS` pattern as
-- 0601 and 0900; idempotent.
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'quarterly_review';
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'desk_handoff_leads';
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'desk_sla_breach';
