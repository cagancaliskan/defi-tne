-- 0018_z · the `ops.job_kind` tail, in domain/enums.ts order. Owner P1 (wave-3 fixer S).
--
-- Filename order is apply order on a FRESH database. 0019 appends quarterly_review,
-- desk_handoff_leads and desk_sla_breach, and it sorts before 0601 and 0900, which append
-- their own kinds. On the live database 0601 and 0900 ran first, so 0019's three landed last;
-- on a fresh one they would land BEFORE execution_window — one enum, two label orders, and
-- tests/db/enums.test.ts compares order against domain/enums.ts JOB_KIND.
--
-- This file sorts just before 0019 and appends 0601's and 0900's kinds in their order. On a
-- fresh database it creates them (0601/0900's `IF NOT EXISTS` later become no-ops); on the
-- live database they already exist and nothing changes. Both databases end in the same order.
-- (A separate file rather than an edit: 0019 was applied to the shared database while it was
-- being written, and an applied migration is immutable.)
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'execution_window';
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'recon';
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'settlement_run';
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'monthly_full_screen';
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'tm_rules';
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'concentration';
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'halt_notices';
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'screen_review_sla';
