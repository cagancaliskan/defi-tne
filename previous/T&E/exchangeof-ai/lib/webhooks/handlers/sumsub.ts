/* Sumsub's applicant events → `recordVendorVerdict` and its siblings (Round 4 · Part 3 · Stage A, lane L4; ADR-0017 §3
   decisions 3 and 6; CONNECT LIST rows 12–15).

   THE RULE OF THE REGISTRY: the event names the applicant; what the applicant IS comes from Sumsub, re-fetched through
   the identity adapters (lib/identity/record.ts `refreshVendorRef` → `kyb.poll`, `liveness.result`, `sanctions.result`).
   So a stale or out-of-order event changes nothing a fresh read would not, and running it twice is running it once
   (every door is idempotent). The payload is used for ONE thing — the applicant id — and the inbox nulls it once the
   event is processed (1300's CHECK); a replay reads the id from the event id instead (lib/identity/events.ts).

   THROW TO RETRY. An applicant the app holds nowhere is retried (code `sumsub.applicant_unknown`): the webhook can
   outrun the action that stamps the reference, and eight attempts over hours end in the dead letter and a Sev-3 page,
   which is the right noise for a Sumsub account pointed at the wrong deployment. A vendor that cannot be reached (stage
   A's `AdapterNotBuiltError`, a 5xx) throws its own code and is retried the same way. */
import { applicantIdOf, SUMSUB_REFRESH_TYPES } from '@/lib/identity/events'
import type { RecordDeps, refreshVendorRef } from '@/lib/identity/record'

import type { StoredWebhookEvent, WebhookHandler } from '../registry'

export function sumsubApplicantHandler(deps: RecordDeps & { refresh?: typeof refreshVendorRef } = {}): WebhookHandler {
  // Loaded on first use: the registry is imported by the inbox and the route, which need no identity code to store.
  const refresh: typeof refreshVendorRef = deps.refresh ?? (async (source, id, d) => (await import('@/lib/identity/record')).refreshVendorRef(source, id, d))
  return {
    provider: 'sumsub',
    types: SUMSUB_REFRESH_TYPES,
    async handle(event: StoredWebhookEvent) {
      const applicantId = applicantIdOf(event.eventId, event.payload)
      if (!applicantId) throw Object.assign(new Error('sumsub: the event names no applicant'), { code: 'sumsub.applicant_missing' })
      const done = await refresh('sumsub', applicantId, deps)
      if (done.found === 0) throw Object.assign(new Error('sumsub: no record holds this applicant'), { code: 'sumsub.applicant_unknown' })
    },
  }
}

export const SUMSUB_HANDLERS: readonly WebhookHandler[] = [sumsubApplicantHandler()]
