/* The `outbox_dispatch` job — every minute (vercel.json); migration 1011 gives it its job-kind slot (Round 4 · Part 3 ·
   Stage A: the seam was lane L0's, the body is lane L2's).

   WHAT IT DOES. lib/mail/dispatch.ts is the engine: claim the due rows of `ops.outbox_message` with FOR UPDATE SKIP
   LOCKED, hold a suppressed address and a commercial mail to a recipient in Türkiye (İYS), open the sealed values in
   memory, send through the mailer adapter's transport, set `sent_at` and null `sealed_vars`; back off a failure, give up
   after eight attempts with a Sev-3 page. The request that queued a mail usually sent it already (`after()`); this job
   sends the rest — a mail queued by a job, a seed or a test, and every retry.

   A JOB THAT CANNOT DO ITS WORK THROWS (debt register #37), so `ops.job_run` records it failed: when the mailer itself
   cannot answer — no switch in a hardened tier, `real` with no transport built yet — the rows keep their back-off and
   the run throws with the adapter's code. A single mail's failure is that row's (`last_error`), not the run's. */
import { dispatchOutbox, type DispatchSummary } from '@/lib/mail/dispatch'

export type OutboxDispatchSummary = DispatchSummary

/** The mailer could not answer at all (adapters/errors.ts codes): the run fails, not only the rows. */
const ADAPTER_CODES = new Set(['adapter_not_built', 'adapter_switch_refused', 'adapter_unavailable'])

export async function outboxDispatch(): Promise<OutboxDispatchSummary> {
  const summary = await dispatchOutbox()
  if (summary.detail.lastError && ADAPTER_CODES.has(summary.detail.lastError) && summary.detail.sent === 0) {
    throw Object.assign(new Error(`outbox_dispatch: the mailer cannot send (${summary.detail.lastError}); ${summary.detail.retried + summary.detail.failed} mail(s) wait`), { code: summary.detail.lastError })
  }
  return summary
}
