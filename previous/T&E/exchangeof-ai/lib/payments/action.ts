/* The payer's own step for a payment the bank wants to authenticate (Round 4 · Part 3 · Stage A, lane L3b; plan "PART 3",
   "Payments": "`authentication_required` → pending + actionLink by mail and a Home row"; ADR-0017 §3 decisions 2 and 5).

   A collection asked off-session (lane L3a, lib/actions/transfers/core/consent.ts) can come back `pending` with
   `requires_action`: 3-D Secure, or a bank's own confirmation. The collect operation stays open
   (`market.processor_operation`, kind `collect`, state `pending`, `pending_why = 'requires_action'`, `processor_ref` =
   the payment id) and the slice waits with `funding_pending` — which is the buyer's Home row ("funding",
   lib/queries/inbox.ts) and the transfer sheet's next step. The sheet's button is a plain anchor to
   `/go/payment-action?id=<slice id>`:

     · GO (`goPaymentAction`): the slice must be the session organisation's to pay, the seat must buy for it
       (`quote.accept`, the verb the retry uses), and its collect must be waiting on exactly this; then
       `payments.actionLink` names the processor's page (Stripe's `redirect_to_url`; the mock hosted page in dev and e2e)
       and the person is sent there.
     · BACK (`backPaymentAction`): the return's `ref` (the payment id) is a hint. The operation is RE-ASKED through lane
       L3a's reconciler (`reconcileOperation`, force) — the processor's `paymentStatus`, then the area's own completer
       (`completeCollect`): collected → consented and funded; failed → the slice's funding stays pending with the
       failure recorded. The person lands on that transfer's sheet. Without a session nothing is asked: the webhook
       and `processor_sync` will.
     · THE MAIL AND THE HOME ROW (plan "Payments": "`authentication_required` → pending + actionLink by mail and a Home
       row"). `noticePaymentAction` tells the payer organisation's buying seats (`buyHolders`, the people who hold
       `quote.accept` for it) once per operation — `payment.action_required`, keyed `payment_action:<op>:<person>`, so
       every reconcile that finds the collection still waiting queues nothing twice. The link is the app's own door,
       never the processor's page (which expires, and must be asked for by a signed-in seat). `completeCollect`
       (lib/actions/transfers/core/consent.ts) calls it when it records `payment_requires_action`. The Home row is the
       existing `funding` row (lib/queries/inbox.ts): `listMyMatches` (lib/queries/market-buyer/matches.ts, staff-shaped)
       reads the same fact as `requiresAction`, and the row then says "Confirm with your bank" instead of "Retry
       payment"; `pendingActionSliceIds` is that fact on its own, for a test or a page that has no match list. */
import type { AppAdapters } from '@/adapters'
import type { AppSession } from '@/lib/auth/session'
import { log } from '@/lib/log'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'
import { goHref } from '@/lib/routes'

export type ActionDeps = { adapters?: () => Promise<Pick<AppAdapters, 'payments'>> }

/** The mail id and the idempotency key of one person's notice of one operation. Pure. */
export const PAYMENT_ACTION_MAIL = 'payment.action_required'
export const paymentActionMailKey = (opId: string, userId: string) => `payment_action:${opId}:${userId}`

/** The link the mail carries: the app's own door for the slice, under the app's origin, in the reader's locale. Pure. */
export function paymentActionMailUrl(origin: string, locale: 'en' | 'tr', sliceId: string): string {
  return `${origin.replace(/\/+$/, '')}/${locale}${goHref('payment-action', sliceId)}`
}

export type PendingAction = { opId: string; sliceId: string; paymentId: string }

/** Whether the transfer sheet offers the payer's funding step (confirm with the bank, or retry): the reader buys, and the
 *  slice waits at `consent_requested` with `funding_pending` — it reaches `consented` only once the funds are collected
 *  (0606), and `retryFunding` refuses any other state. `consented` is accepted too, so a step is never hidden. Pure. */
export function payerFundingStep(state: string, fundingPending: boolean, side: string): boolean {
  return fundingPending && side === 'buying' && (state === 'consent_requested' || state === 'consented')
}

/** The open collect on `sliceId` that waits for its payer's own step, if `payerTenantId` is that payer. Read as the
 *  platform: no tenant holds a grant on `market.processor_operation` (0610). */
export async function pendingPaymentAction(sliceId: string, payerTenantId: string, userId: string | null = null): Promise<PendingAction | null> {
  const found = await asStaff(userId, (tx) =>
    rows<{ id: string; slice_id: string; processor_ref: string }>(
      tx,
      raw`select id::text as id, slice_id::text as slice_id, processor_ref from market.processor_operation
           where kind = 'collect' and slice_id = ${sliceId}::uuid and payer_tenant_id = ${payerTenantId}::uuid
             and completed_at is null and state = 'pending' and pending_why = 'requires_action' and processor_ref is not null
           order by created_at desc limit 1`,
    ),
  )
  const f = found[0]
  return f ? { opId: f.id, sliceId: f.slice_id, paymentId: f.processor_ref } : null
}

/** The slices of `payerTenantId` whose collection waits for the payer's own step — the Home row's fact. Read as the
 *  platform (0610: no tenant grant on `market.processor_operation`). */
export async function pendingActionSliceIds(payerTenantId: string, userId: string | null = null): Promise<string[]> {
  const found = await asStaff(userId, (tx) =>
    rows<{ slice_id: string }>(
      tx,
      raw`select distinct slice_id::text as slice_id from market.processor_operation
           where kind = 'collect' and payer_tenant_id = ${payerTenantId}::uuid
             and completed_at is null and state = 'pending' and pending_why = 'requires_action' and processor_ref is not null`,
    ),
  )
  return found.map((f) => f.slice_id)
}

export type NoticeDeps = { adapters?: () => Promise<Pick<AppAdapters, 'mailer'>>; origin?: string }

/** Tell the payer's buying seats that the bank wants the collection `opId` confirmed — once per person per operation.
 *  Never throws: the collection is recorded whatever the mail does. Returns how many were queued. */
export async function noticePaymentAction(opId: string, deps: NoticeDeps = {}): Promise<number> {
  try {
    const found = await asStaff(null, (tx) =>
      rows<{ slice_id: string; payer_tenant_id: string; instrument: string }>(
        tx,
        raw`select o.slice_id::text as slice_id, o.payer_tenant_id::text as payer_tenant_id, ir.instrument::text as instrument
               from market.processor_operation o
               join market.slice s on s.id = o.slice_id
               join market.listing l on l.id = s.listing_id
               join market.instrument_rule ir on ir.id = l.instrument_rule_id
              where o.id = ${opId}::uuid and o.kind = 'collect' and o.completed_at is null
                and o.state = 'pending' and o.pending_why = 'requires_action' and o.processor_ref is not null`,
      ),
    )
    const op = found[0]
    if (!op) return 0
    const { buyHolders, instrumentName } = await import('@/lib/actions/transfers/core/buyer-confirmation')
    const people = await asStaff(null, (tx) => buyHolders(tx, op.payer_tenant_id))
    if (people.length === 0) return 0
    const origin = deps.origin ?? (await import('@/lib/auth/server')).appUrl()
    const a = await (deps.adapters ?? (async () => (await import('@/adapters')).adapters()))()
    let queued = 0
    for (const p of people) {
      try {
        await a.mailer.send({
          to: p.email,
          template: PAYMENT_ACTION_MAIL,
          locale: p.locale,
          vars: { name: p.name, instrument: instrumentName(op.instrument, p.locale), url: paymentActionMailUrl(origin, p.locale, op.slice_id) },
          idempotencyKey: paymentActionMailKey(opId, p.userId),
        })
        queued++
      } catch (e) {
        log.error('payments.action.mail_failed', { opId, error: e instanceof Error ? e.name : 'unknown' })
      }
    }
    return queued
  } catch (e) {
    log.error('payments.action.notice_failed', { opId, error: e instanceof Error ? e.name : 'unknown' })
    return 0
  }
}

/** The processor's page for the payer's step, or why not. */
export async function startPaymentAction(session: AppSession, sliceId: string, backUrl: string, deps: ActionDeps = {}): Promise<{ url: string } | { refused: string }> {
  const pending = await pendingPaymentAction(sliceId, session.organizationId as string, session.userId)
  if (!pending) return { refused: 'payment_not_pending' }
  const make = deps.adapters ?? (async () => (await import('@/adapters')).adapters())
  const link = await (await make()).payments.actionLink({ paymentId: pending.paymentId, returnUrl: backUrl })
  return { url: link.url }
}

/** The return: re-ask the operation the person just acted on, and name the transfer to land on. */
export async function finishPaymentAction(session: AppSession, paymentRef: string | null): Promise<string | null> {
  const tenantId = session.organizationId
  if (!tenantId) return null
  const found = await asStaff(session.userId, (tx) =>
    rows<{ id: string; slice_id: string }>(
      tx,
      raw`select id::text as id, slice_id::text as slice_id from market.processor_operation
           where kind = 'collect' and payer_tenant_id = ${tenantId}::uuid and completed_at is null
             and state = 'pending' and pending_why = 'requires_action'
             and (${paymentRef}::text is null or processor_ref = ${paymentRef})
           order by created_at desc limit 1`,
    ),
  )
  const op = found[0]
  if (!op) return null
  try {
    const { reconcileOperation } = await import('@/lib/actions/transfers/core/processor-sync')
    const { actorFromSession } = await import('@/lib/actions/transfers/actor')
    await reconcileOperation(op.id, { force: true, actor: actorFromSession(session) })
  } catch (e) {
    // The webhook and processor_sync will ask again; the person still lands on the transfer.
    log.warn('payments.action.reconcile_failed', { error: e instanceof Error ? e.name : 'unknown' })
  }
  return op.slice_id
}
