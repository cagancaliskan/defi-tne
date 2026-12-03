# Rollback — the last good deployment back in front of people

For a failed smoke, a bad release, or an incident (`incident.md`). Written in Round 4 · Part 3 · Stage A (lane L8, 12 Oct
2026; ADR-0017 §3 decision 13); used from stage B on.

## The rule that makes rollback safe

Code rolls back; the database does not. Every migration a deploy applies is an EXPAND (`scripts/migration-lint.ts`
refuses anything else without a `contract-after` marker naming an expand that shipped earlier), so the previous code runs
on the new schema. There is no down-migration in this repository, and none is written in a hurry during an incident.

## Steps

1. **Promote the previous deployment.** In the tier's Vercel project → Deployments → the last deployment whose smoke
   passed → "Promote to Production" (Vercel's instant rollback re-points the domain; nothing is rebuilt). From a shell:
   `pnpm dlx vercel@<the pinned version> rollback <deployment url> --token=…` with the token from the GitHub Environment,
   never typed into a file.
2. **Check it.** `pnpm exec tsx scripts/smoke.ts https://<tier origin> --tier <tier>`. The smoke compares the database's
   migration head with the CHECKOUT's: run it from a checkout of the commit you rolled back to, and expect exactly one
   difference, the head (the database is ahead, which is what expand-only allows). Everything else must pass.
3. **Stop the line.** Revert the bad commit on `staging` (and `main`), so the next deploy does not bring it back.
4. **If the database is wrong, not the code** (a migration wrote bad data): do not roll the schema back. Open a halt for
   the affected scope (Admin → Halt…) and follow `backup-restore.md` to restore into a BRANCH, compare, and copy back
   only what is wrong, through a reviewed migration or the admin path.
5. **Record it**: the deployment ids (from and to), the time, the reason, on the incident record.

## A contract migration went out and the old code needs what it took

That is the case the marker exists to prevent. If it happened anyway: roll FORWARD with an expand migration that puts
the object back (empty, nullable), deploy it, then roll the code back.
