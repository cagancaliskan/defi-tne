-- 1010 · the desk's weekly figure snapshot (Round 4 · Part 2 · W0, lane C0a; debt register #66,
-- "Last week" beside every figure). Owner I-admin (the 10xx ops range: job kinds), written for
-- L-DESK.
--
-- WHAT THIS FILE DOES. One job-kind slot for `desk_weekly_snapshot`
-- (lib/jobs/desk-weekly-snapshot.ts), so it is queued, recorded in ops.job_run and run by
-- `pnpm clock advance` like every other job (ADR-17). Mondays 00:05 UTC (vercel.json) it writes
-- last week's desk figures into desk.weekly_figure (0305, L-DESK), so Desk › Reports can show
-- "Last week" beside each one. Until L-DESK lands, the registry's stub returns a zero summary with
-- `detail.pending`.
--
-- Appended, never inserted: it follows 1009's `two_step_recovery` (tests/db/enums.test.ts
-- compares label ORDER). ONE value per migration. The value is not used in this file, so the
-- migration's own transaction is enough. No table or column is added; the Drizzle enum mirror
-- (lib/db/schema/enums.ts) carries the new label. Idempotent.
--
-- FRESH vs LIVE: needs only 0003 (ops.job_kind) and 1009; on a live database it appends one label
-- and touches no row.

ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'desk_weekly_snapshot';
