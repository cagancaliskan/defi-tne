/* The processors' webhooks → the money operations (Round 4 · Part 3 · Stage A, lane L3a; plan "PART 3", "Webhooks"
   and "Payments"; ADR-0017 §3 decisions 3 and 5; lib/webhooks/registry.ts's contract).

   A processor's event says WHICH money operation changed; what it is now comes from the processor itself. Every handler
   here therefore finds the operation the event names (`market.processor_operation`, by the processor's id for the
   payment, release or refund, or by the operation's own idempotency key that the real adapters send along — Stripe
   `metadata.te_operation`, iyzico `conversationId`) and hands it to the reconciler (`reconcileOperation`, force): the
   processor is RE-ASKED by the same key (a pending payment re-fetched with `paymentStatus`) and the operation completed by
   its area's completer — exactly what `processor_sync` does every 15 minutes, only sooner. An event for an operation
   already completed, or for none we know, changes nothing. Idempotent by construction.

   Two narrower cases, written where they are taken:
     · `account.updated` (Stripe) re-fetches the payee's account (`payeeStatus`) and hands it to lane L3b's one writer
       (lib/payments/payee.ts `applyPayeeStatus`): the processor-verified bank account becomes the trusted destination
       (`compliance.trusted_payout_account`, 0917) when there is none, a different one is a four-eyes change (re-KYB and
       the 24-hour hold follow its apply, 0905) and never written onto the row, and the payouts switch on
       `market.processor_party` — the one the release's `payee_payouts_disabled` blocker reads — is on only while the
       processor pays into the trusted active destination.
     · `charge.dispute.created` OPENS a dispute on the settlement from the authenticated event itself: adding a block only
       ever stops money leaving (the same reasoning as L2's suppression handler). CLOSING one would let money leave, and
       payments v2 has no dispute re-fetch — so a closed dispute pages the desk (Sev-2) and the block stays until a person
       clears it (founder F8 decides who carries a dispute).

   The event-type lists are first drafts against the processors' documentation, to be confirmed with the Stripe test
   account and the iyzico sandbox in stage F (lane L3c records the fixtures). Until then their events are verified and
   stored by the inbox like any other. */
import type { StoredWebhookEvent, WebhookHandler } from '@/lib/webhooks/registry'

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 && v.length <= 255 ? v : null)

/** The Stripe object an event is about (`data.object`). Pure. */
export function stripeObject(payload: Record<string, unknown> | null): Record<string, unknown> | null {
  return obj(obj(payload?.data)?.object)
}

export type OperationRef = { processorRef: string | null; key: string | null }

/** Which operation a Stripe money event names: the object's id (a PaymentIntent, a Payout, a Refund) and the operation key
 *  the real adapter put in its metadata. A refund event names the refund; a charge event names its PaymentIntent. Pure. */
export function stripeOperationRef(eventType: string, payload: Record<string, unknown> | null): OperationRef {
  const o = stripeObject(payload)
  if (!o) return { processorRef: null, key: null }
  const key = str(obj(o.metadata)?.te_operation)
  if (eventType === 'charge.refunded') {
    const refunds = obj(o.refunds)?.data
    const first = Array.isArray(refunds) ? obj(refunds[0]) : null
    return { processorRef: str(first?.id) ?? str(o.payment_intent), key }
  }
  return { processorRef: str(o.id), key }
}

/** Which operation an iyzico notification names: the payment id and the conversation id (the operation's key). Pure. */
export function iyzicoOperationRef(payload: Record<string, unknown> | null): OperationRef {
  return { processorRef: str(payload?.paymentId) ?? str(payload?.iyziPaymentId), key: str(payload?.paymentConversationId) ?? str(payload?.conversationId) }
}

/** Stripe events that move an operation (collect, release, refund). */
export const STRIPE_MONEY_EVENTS = [
  'payment_intent.succeeded', 'payment_intent.payment_failed', 'payment_intent.processing', 'payment_intent.requires_action',
  'payment_intent.canceled', 'payout.paid', 'payout.failed', 'payout.canceled', 'charge.refunded', 'refund.updated', 'refund.failed',
] as const
export const STRIPE_ACCOUNT_EVENTS = ['account.updated'] as const
export const STRIPE_DISPUTE_EVENTS = ['charge.dispute.created', 'charge.dispute.closed'] as const
/** iyzico notifications that move an operation (the hosted checkout form, the direct payment, a refund). */
export const IYZICO_MONEY_EVENTS = ['CHECKOUT_FORM_AUTH', 'PAYMENT_API', 'THREE_DS_AUTH', 'REFUND', 'REFUND_ITEM'] as const

/** Which part of a stored ref the processor's own events name. The real adapter stores ids that carry their account
 *  (adapters/real/payments.ts, "IDS THAT CARRY THEIR ACCOUNT"): Stripe `<acct_…>/<pi_…>`, whose events name the object
 *  (part 2); iyzico `<paymentId>/<paymentTransactionId>`, whose notifications name the payment (part 1). A bare stored
 *  ref (the mock's) matches whole. */
const REF_PART = { stripe: 2, iyzico: 1 } as const

/** The open operation an event names, found by the processor's id or by the operation's key; null when none is open. */
async function findOperation(processor: 'stripe' | 'iyzico', ref: OperationRef): Promise<string | null> {
  if (!ref.processorRef && !ref.key) return null
  const { asStaff, raw, rows } = await import('@/lib/queries/auth/sql')
  const part = REF_PART[processor]
  const found = await asStaff(null, (tx) =>
    rows<{ id: string }>(
      tx,
      raw`select id::text as id from market.processor_operation
           where completed_at is null
             and ((processor = ${processor} and (processor_ref = ${ref.processorRef} or split_part(processor_ref, '/', ${part}::int) = ${ref.processorRef}))
                  or idempotency_key = ${ref.key})
           order by created_at desc limit 1`,
    ),
  )
  return found[0]?.id ?? null
}

async function reconcile(opId: string): Promise<void> {
  const { reconcileOperation } = await import('@/lib/actions/transfers/core/processor-sync')
  const { jobActor } = await import('@/lib/actions/transfers/actor')
  await reconcileOperation(opId, { force: true, actor: jobActor('webhook_process') })
}

export function stripeMoneyHandler(): WebhookHandler {
  return {
    provider: 'stripe',
    types: STRIPE_MONEY_EVENTS,
    async handle(event: StoredWebhookEvent) {
      const opId = await findOperation('stripe', stripeOperationRef(event.eventType, event.payload))
      if (opId) await reconcile(opId)
    },
  }
}

export function stripeAccountHandler(): WebhookHandler {
  return {
    provider: 'stripe',
    types: STRIPE_ACCOUNT_EVENTS,
    async handle(event: StoredWebhookEvent) {
      const accountRef = str(stripeObject(event.payload)?.id)
      if (!accountRef) return
      const { asStaff, raw, rows } = await import('@/lib/queries/auth/sql')
      const party = await asStaff(null, (tx) =>
        rows<{ id: string }>(tx, raw`select id::text as id from market.processor_party where processor = 'stripe' and account_ref = ${accountRef}`),
      )
      if (!party[0]) return
      // Re-fetch: the account's state is the processor's, never the payload's. Then the one writer (lane L3b): the
      // destination, the four-eyes change and the switch. No person is behind a webhook, so a changed bank account is
      // not filed here — payouts stay off and the desk is paged until the owner sends it for approval.
      const { adapters } = await import('@/adapters')
      const status = await (await adapters()).payments.payeeStatus(accountRef)
      const { applyPayeeStatus } = await import('@/lib/payments/payee')
      await applyPayeeStatus(party[0]!.id, status)
    },
  }
}

export function stripeDisputeHandler(): WebhookHandler {
  return {
    provider: 'stripe',
    types: STRIPE_DISPUTE_EVENTS,
    async handle(event: StoredWebhookEvent) {
      const o = stripeObject(event.payload)
      // The event names the bare PaymentIntent; the settlement stores it with its account (`<acct_…>/<pi_…>`).
      const paymentRef = str(o?.payment_intent)
      const disputeRef = str(o?.id)
      if (!paymentRef) return
      const { asStaff, raw, rows } = await import('@/lib/queries/auth/sql')
      if (event.eventType === 'charge.dispute.created') {
        // Adding a block only ever stops money leaving: applied from the authenticated event.
        await asStaff(null, (tx) =>
          tx.execute(raw`update market.settlement
                            set dispute_state = 'open', dispute_ref = ${disputeRef}, dispute_opened_at = coalesce(dispute_opened_at, ops.now())
                          where processor = 'stripe' and (processor_ref = ${paymentRef} or split_part(processor_ref, '/', 2) = ${paymentRef})
                            and (dispute_state is null or dispute_state <> 'open')`),
        )
        return
      }
      const hit = await asStaff(null, (tx) =>
        rows<{ slice_id: string }>(
          tx,
          raw`select slice_id::text as slice_id from market.settlement
               where processor = 'stripe' and (processor_ref = ${paymentRef} or split_part(processor_ref, '/', 2) = ${paymentRef}) and dispute_state = 'open'`,
        ),
      )
      if (!hit[0]) return
      const { adapters } = await import('@/adapters')
      await (await adapters()).pager.page({
        severity: 'sev2',
        code: 'dispute.closed',
        summary: 'the processor closed a dispute; the payout stays held until the desk clears it (founder F8)',
        ref: `slice:${hit[0].slice_id}`,
      })
    },
  }
}

export function iyzicoMoneyHandler(): WebhookHandler {
  return {
    provider: 'iyzico',
    types: IYZICO_MONEY_EVENTS,
    async handle(event: StoredWebhookEvent) {
      const opId = await findOperation('iyzico', iyzicoOperationRef(event.payload))
      if (opId) await reconcile(opId)
    },
  }
}

export const STRIPE_HANDLERS: readonly WebhookHandler[] = [stripeMoneyHandler(), stripeAccountHandler(), stripeDisputeHandler()]
export const IYZICO_HANDLERS: readonly WebhookHandler[] = [iyzicoMoneyHandler()]
