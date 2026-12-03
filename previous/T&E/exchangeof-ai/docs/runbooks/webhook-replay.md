# Webhook replay — processing a provider's notice again

For a notice that was received but handled wrongly (a bug fixed since), or one that went to dead letter. Written in Round
4 · Part 3 · Stage A (lane L8, 12 Oct 2026; ADR-0017 §3 decision 3; migration 1300 `ops.webhook_event`; the inbox is
`lib/webhooks/inbox.ts`, the job `webhook_process`).

## How the inbox works

Every verified webhook (Stripe, Sumsub, iyzico, Postmark) is stored once in `ops.webhook_event` — unique by provider and
event id — and processed after the response by its handler, which RE-FETCHES the object from the provider rather than
trusting the payload. The `webhook_process` job (every five minutes) retries a failed one with backoff; after eight
attempts it is dead-lettered and pages Sev-3. Rows are kept 90 days (`lib/jobs/retention.ts`).

## Replay one event (or a handful)

Replaying is safe because handlers are idempotent and re-fetch: running a notice twice converges on the provider's
current state.

1. Find the row: a staff query on `ops.webhook_event` by provider, event type and
   received time. Note its id.
2. As a staff session (or the migrator in a database console on the direct endpoint), mark it unprocessed:
   `UPDATE ops.webhook_event SET processed_at = NULL, outcome = NULL, next_attempt_at = ops.now() WHERE id = '<id>';`
3. Run the job now: `pnpm jobs run webhook_process` (or wait for the next cron run).
4. Check the row's `outcome` and the object it touched.

**Sumsub** payloads are nulled once processed (they name people). A Sumsub replay therefore cannot read its payload: the
handler re-fetches by the applicant id inside the event id (`<type>:<applicantId>:<createdAtMs>`), which is why the event
id keeps it.

## Replay what the provider still holds but we never received

The provider's own redelivery is the tool: Stripe Dashboard → Developers → Webhooks → the endpoint → the event → Resend;
Sumsub and iyzico from their dashboards. A redelivered event with the same id is stored once (ON CONFLICT DO NOTHING) and
processed like any other.

## Never

Never edit a payload to "fix" an event, never insert a row by hand (it would bypass signature verification), and never
replay a whole day without a halt on the scope it touches.
