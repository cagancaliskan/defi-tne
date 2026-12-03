-- 1005 · the proof-pack job (Round 3 · Stage 5, plan 3d; founder, 9 Oct 2026: "after delivery
-- nothing to sign"; "mostly full-autonomous"). Owner I-admin (the 10xx ops range: job kinds), for
-- lane C.
--
-- WHAT THIS FILE DOES. One job-kind slot for `evidence_assembly` (lib/jobs/evidence-assembly.ts),
-- so it is queued, recorded in ops.job_run and run by `pnpm clock advance` like every other job
-- (ADR-17). The job seals the proof pack of a posted-offer trade once `settlement_run` has paid
-- the seller (`completeEvidencePack`, lib/actions/transfers/core/evidence.ts) — nobody presses
-- anything: the signed offer's ask and the buyer's order prove the price, and the desk lead's
-- standing "broker, never principal" statement is the attestation.
--
-- Appended, never inserted: domain/enums.ts JOB_KIND is the single source and
-- tests/db/enums.test.ts compares label ORDER — it follows 1004's `listing_advance`. ONE value per
-- migration. The value is not used in this file, so the migration's own transaction is enough.
-- No table or column is added: the standing statement is a `core.document` of kind
-- `broker_statement` (lib/actions/desk/standing-statement.ts), and the Drizzle enum mirror
-- (lib/db/schema/enums.ts) carries the new label. Idempotent.

ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'evidence_assembly';
