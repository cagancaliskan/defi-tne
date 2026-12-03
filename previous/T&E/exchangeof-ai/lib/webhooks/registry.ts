/* THE WEBHOOK HANDLERS, ONE PER (PROVIDER, EVENT TYPE) (Round 4 · Part 3 · Stage A, lane L2; plan "PART 3",
   "Webhooks": "handlers in each area via `lib/webhooks/registry.ts`, idempotent, re-fetch the object"; ADR-0017 §3
   decision 3).

   A handler is the area's, registered here by the lane that owns the area (payments L3a/L3c: Stripe and iyzico;
   identity L4: Sumsub; mail L2: Postmark). Its contract:

     · IDEMPOTENT. The inbox runs a handler at least once: after the response, again from the five-minute job if the
       first run did not finish, again after a replay from the runbook. Twice must change nothing the first did not.
     · RE-FETCH THE OBJECT. The payload says WHICH object changed; what it is now comes from the provider, through the
       area's adapter (`payments.paymentStatus`, `kyb.poll`, `mailer.suppressionOf` …). A verified payload can still be
       stale (events arrive out of order) — the object's own state cannot. The one narrow exception is written where it
       is taken (handlers/postmark.ts: adding a suppression only ever stops mail).
     · THROW TO RETRY. A handler that cannot finish throws; the inbox backs off, retries, and after eight attempts
       dead-letters the event and pages Sev-3. Its error's `code` (a short word) is what the row keeps — never a message.

   An event type nobody registered is stored and marked processed with outcome `ignored`; a replay (the webhook-replay
   runbook: `processed_at` back to NULL) runs it again once its handler lands. */
import type { WebhookProvider } from './verify/types'
import { POSTMARK_HANDLERS } from './handlers/postmark'
import { SUMSUB_HANDLERS } from './handlers/sumsub'
// Payments (lane L3a): Stripe and iyzico money, account and dispute events → the money operations' reconciler.
import { IYZICO_HANDLERS, STRIPE_HANDLERS } from '@/lib/transfers/webhook-handlers'

/** One stored event as a handler receives it. `payload` is null for a Sumsub or Postmark event already processed once. */
export type StoredWebhookEvent = {
  id: string
  provider: WebhookProvider
  eventId: string
  eventType: string
  scope: 'platform' | 'connect' | null
  payload: Record<string, unknown> | null
  attempts: number
}

export interface WebhookHandler {
  provider: WebhookProvider
  /** The provider's event types this handler takes (exact strings). */
  types: readonly string[]
  /** Idempotent; re-fetches the object; throws to be retried. */
  handle(event: StoredWebhookEvent): Promise<void>
}

/** Every handler, by area. A lane appends its own, in the same change as its adapter's re-fetch. */
export const WEBHOOK_HANDLERS: readonly WebhookHandler[] = [...POSTMARK_HANDLERS, ...SUMSUB_HANDLERS, ...STRIPE_HANDLERS, ...IYZICO_HANDLERS]

/** The handler for a provider's event type, or null (the event is then `ignored`). */
export function handlerFor(provider: WebhookProvider, eventType: string, handlers: readonly WebhookHandler[] = WEBHOOK_HANDLERS): WebhookHandler | null {
  return handlers.find((h) => h.provider === provider && h.types.includes(eventType)) ?? null
}
