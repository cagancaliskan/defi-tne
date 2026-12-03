# Backup and restore — the quarterly drill, and the real thing

Neon keeps the history (point-in-time restore within the project's history window); this runbook proves, every quarter,
that we can get a past state back and that the audit chain in it still verifies. Written in Round 4 · Part 3 · Stage A
(lane L8, 12 Oct 2026; plan "PART 3": "backup-restore drill (quarterly PITR to a branch + audit verify)"); first drill in
stage B, on staging, then on production every quarter.

## The drill (quarterly; about an hour)

1. **Pick an instant** a few hours ago and write it down (UTC).
2. **Branch at that instant**: Neon console → the tier's project → Branches → Create branch → "from a point in time" →
   the instant. Name it `drill-YYYY-MM-DD`. Nothing touches the main branch.
3. **Point a local shell at the branch**, DIRECT endpoint, as `app_migrator` (the branch has the parent's roles and
   passwords). Keep the URL in that shell's environment only.
4. **Verify the audit chain** on the branch: `DATABASE_MIGRATOR_URL=<branch> DATABASE_URL=<branch pooled, app_login>
   pnpm jobs run audit_verify` — every chain head must re-hash to what it stored (the same job the platform runs nightly).
5. **Compare a sample** with the main branch: the latest `ops.schema_migration` filename, the row counts of
   `core.tenant`, `market.settlement` and `ledger.journal_entry`, the latest `ops.audit_event` id. The branch must be the main
   branch as it was at the instant.
6. **Delete the branch** (Neon console). Record on CONNECT LIST row 1: the date, the instant restored, the verify result,
   the time it took.

## The real thing

Never restore over the main branch first. Branch at the instant before the damage (steps 1–3), find what is wrong by
comparing, and copy back only that — through a reviewed migration or the admin path, with a halt open on the affected
scope while you do. Neon's "restore branch to a point in time" on the main branch is the last resort: it discards every
write after the instant, including payments and signatures, and needs the founder's line first.

## What is not in Neon

Documents and the audit archive live in S3 (CONNECT LIST rows 3 and 4): versioned, and the audit bucket under Object Lock
in compliance mode — nobody, the founder included, can delete or shorten it.
