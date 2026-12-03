/* The `webhook_process` job — every five minutes (vercel.json); migration 1012 gives it its job-kind slot (Round 4 ·
   Part 3 · Stage A: the seam was lane L0's, the body is lane L2's).

   WHAT IT DOES. lib/webhooks/inbox.ts is the engine: the rows of `ops.webhook_event` the route's `after()` did not
   finish (a crash, a handler that threw, a provider whose object could not be re-fetched) are claimed with FOR UPDATE
   SKIP LOCKED and run through their area's handler (lib/webhooks/registry.ts); a failure backs off, and the eighth is
   dead-lettered with a Sev-3 page. A handler's failure is that event's (`last_error`), not the run's; a database
   failure throws, so `ops.job_run` records the run failed (debt register #37). */
import { processWebhookEvents, type WebhookRunSummary } from '@/lib/webhooks/inbox'

export type WebhookProcessSummary = WebhookRunSummary

export async function webhookProcess(): Promise<WebhookProcessSummary> {
  return processWebhookEvents()
}
