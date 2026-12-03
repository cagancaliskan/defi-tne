-- 1009 · the lost-phone recovery job (Round 4 · Part 2 · W0, lane C0a; debt register #47, founder
-- Q-F7: a video check and a 72-hour hold). Owner I-admin (the 10xx ops range: job kinds), written
-- for L-AUTH.
--
-- WHAT THIS FILE DOES. One job-kind slot for `two_step_recovery` (lib/jobs/two-step-recovery.ts),
-- so it is queued, recorded in ops.job_run and run by `pnpm clock advance` like every other job
-- (ADR-17). Hourly at :10 (vercel.json) it clears two-step for every core.two_step_recovery row
-- (0112, L-AUTH) whose 72-hour hold has run out uncancelled, and sends `two_step.recovery_done`.
-- Until L-AUTH lands, the registry's stub returns a zero summary with `detail.pending`.
--
-- Appended, never inserted: it follows 1008's `prices_digest` (tests/db/enums.test.ts compares
-- label ORDER). ONE value per migration. The value is not used in this file, so the migration's
-- own transaction is enough. No table or column is added; the Drizzle enum mirror
-- (lib/db/schema/enums.ts) carries the new label. Idempotent.
--
-- FRESH vs LIVE: needs only 0003 (ops.job_kind) and 1008; on a live database it appends one label
-- and touches no row.

ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'two_step_recovery';
