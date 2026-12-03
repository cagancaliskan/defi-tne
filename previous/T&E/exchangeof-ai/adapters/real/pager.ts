/* THE REAL PAGER — the `ops.internal_alert` row always; Sev-1 and Sev-2 also to PagerDuty Events v2; and when PagerDuty
   does not take the page, an operator mail to OPS_ALERT_TO (Round 4 · Part 3 · Stage A, lane L2; plan "PART 3",
   "Mail/chat/pager"; ADR-0017 §3 decision 4; CONNECT LIST row 10). `REAL_FACTORIES.PAGER.real` (adapters/index.ts)
   builds it when `ADAPTER_PAGER=real`.

   The row comes first and never depends on the network: a page that cannot leave the building is still on the staff
   register-ops page. A failure to reach PagerDuty is not the caller's failure — the caller (a job that found a break)
   has done its part — so `page` answers with the row's id whatever happens next; when the fallback mail cannot be queued
   either (no OPS_ALERT_TO in a tier that should have one), that is logged by code, and `pnpm env:check` names the gap
   before a deploy (OPS_ALERT_TO is required in production).

   STAGE A: the Events v2 body is built and tested (lib/mail/pager.ts `pagerDutyEvent`); the call is `AdapterNotBuiltError`
   until stage D (F19), when the founder's PagerDuty service exists to prove it (tests/contract/pagerduty/). Until then
   every Sev-1 and Sev-2 under `ADAPTER_PAGER=real` takes the email fallback. The stage-D change is the body of `send`:
   `vendorFetch({ vendor: 'pagerduty', method: 'POST', url: 'https://events.eu.pagerduty.com/v2/enqueue', … })` with
   PAGERDUTY_ROUTING_KEY read there and nowhere else. */
import { AdapterNotBuiltError } from '@/adapters/errors'
import type { InternalPager } from '@/adapters/types'
import { log } from '@/lib/log'
import { queueOperatorMail } from '@/lib/mail/outbox'
import { fallbackMail, pagerDutyEvent, pagesSomeone, recordInternalAlert, type PageAlert } from '@/lib/mail/pager'

type Env = Readonly<Record<string, string | undefined>>

/** The network half — stage D. It takes the Events v2 body it will post (lib/mail/pager.ts `pagerDutyEvent`). */
async function send(body: Record<string, unknown>): Promise<never> {
  void body
  throw new AdapterNotBuiltError('ADAPTER_PAGER', 'real (PagerDuty is connected in stage D)')
}

function codeOf(e: unknown): string {
  const c = (e as { code?: unknown }).code
  return typeof c === 'string' && /^[a-z][a-z0-9_.]{0,63}$/.test(c) ? c : 'pagerduty_failed'
}

export function createRealPager(env: Env = process.env): InternalPager {
  return {
    async page(alert: PageAlert) {
      const { alertId } = await recordInternalAlert(alert)
      if (!pagesSomeone(alert.severity)) return { alertId }
      try {
        // The routing key is a placeholder until stage D reads PAGERDUTY_ROUTING_KEY inside `send`.
        await send(pagerDutyEvent(alert, alertId, ''))
      } catch (e) {
        const why = codeOf(e)
        const to = (env.OPS_ALERT_TO ?? '').trim()
        if (!to) {
          log.error('pager.unreachable_no_fallback', { code: alert.code, why })
          return { alertId }
        }
        const mail = fallbackMail(alert, alertId, why)
        try {
          await queueOperatorMail({ to, subject: mail.subject, body: mail.body, idempotencyKey: `page:${alertId}` })
          log.warn('pager.fallback_mail', { code: alert.code, why })
        } catch {
          // The row is written; a fallback that cannot be queued (database error, a grant missing) is not the caller's failure.
          log.error('pager.fallback_unavailable', { code: alert.code, why })
        }
      }
      return { alertId }
    },
  }
}
