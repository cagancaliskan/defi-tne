# Incident — something is wrong in production

For anything that stops people trading, moves money wrongly, or may have exposed personal data. Written in Round 4 ·
Part 3 · Stage A (lane L8, 12 Oct 2026; plan "PART 3": "incident (KVKK 72 h)"). The roles below are hats, not people:
in a small team one person may wear all of them, but each step is still done.

## First fifteen minutes

1. **Say it out loud.** Open an incident record (time in UTC, who noticed, what they saw). Severity: Sev-1 money or
   personal data at risk or the venue down; Sev-2 a function down for everyone; Sev-3 degraded or one customer.
2. **Stop the harm, not the investigation.** The halt is the brake: Admin → "Halt…" for the narrowest scope that stops
   it (`secret_reads` for a credential worry, a market scope for trading). A halt is audited and reversible. For a
   suspected key compromise also see `kms-kill-switch.md`.
3. **Look**: `/api/health` (database, migration head, adapter modes), Sentry (server errors, redacted), the log drain,
   the Vercel deployment list (did a deploy just happen? then `rollback.md`).

## Personal data (KVKK 72 hours)

If personal data may have been disclosed, altered or lost, the clock starts when we become aware of it: the KVKK Board
must be notified within **72 hours**, and the people affected as soon as reasonably possible. The incident record keeps,
from the first hour: what data, whose (how many people, which organisations), since when, how it was found, and what was
done. Counsel (F31) drafts the notification; the founder sends it. Do not contact affected people or post anything
before counsel has seen it — but do not let the 72 hours pass waiting for certainty either: a notification can be
completed later.

## Money

If a payment, payout or refund went wrong: halt the payments scope; do not retry by hand; the processor's dashboard is the
record of what actually moved, and `lib/jobs/recon.ts` (money recon) compares it with the ledger. Fixes go through the
two-person paths (four-eyes), never a direct database write.

## Afterwards (within five working days)

A written review: timeline, cause, what stopped it, what changes (a test, a check, a runbook line). Close the halt only
when the cause is fixed. Note any CONNECT LIST row or debt row the incident touched.
