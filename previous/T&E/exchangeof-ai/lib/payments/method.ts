/* The payer's payment method, added on the PROCESSOR's own page (Round 4 · Part 3 · Stage A, lane L3b; plan "PART 3",
   "Payments" — "the Buy sheet's card step = hop out to the hosted page and back"; ADR-0017 §3 decisions 2 and 5;
   migration 0503; CONNECT LIST rows 17, 18 and 20).

   THE TRIP (lib/payments/doors.ts is the door, lib/vendor-nav/registry.ts registers it):

     1. `/go/payment-method` — `startPaymentMethod`: the INTENT first (deviation 4): a `market.buyer_payment_method` row
        `state = 'open'`, INACTIVE (0503: an open session is never a method on file), naming the processor and, from a
        Buy sheet, the offer to come back to. Then, outside any transaction, `payments.addPaymentMethod` opens the
        processor's hosted page (Stripe Checkout `mode=setup`, cards and US bank debit; iyzico's checkout form; the mock
        hosted page in dev and e2e) under the key `payment_method:<row id>`, and the row and
        `market.processor_party.customer_ref` learn the session and the customer. The person is sent there (303).
     2. The person adds the method on the processor's page, or cancels.
     3. `/back/payment-method` — `refreshPaymentMethods`: the return URL's `outcome` and `ref` are hints, never the record
        (decision 3). The tenant's open sessions are ASKED: `setupSessionStatus` → the method it produced →
        `paymentMethodStatus` → the row becomes the method: its processor reference, kind, brand, last four digits and
        state (`verified` stamps `verified_at`; `pending` waits; `failed` is the processor's decline), ACTIVE. A lapsed
        session becomes `expired` and stays inactive. Each write is guarded by `state = 'open'`, so two returns (a double
        click, the webhook later) record one method once.

   Every write here is the PLATFORM's (`asStaff`): the buyer's own session holds no grant on the processor columns
   (0023 + 0503), exactly as the old inline verify stamped `verified_at` as the platform. The audit rows are the ones the
   typed flow always wrote — `market_buyer.payment_method.add` and `.verify` — with `via: 'hosted'`.

   This replaces the typed card (four digits and a brand, verified by the mock's own rules) everywhere: the Buy sheet,
   Settings › Payments and the old /market/payment-method page all leave for the processor's page instead. A method
   recorded before Part 3 keeps working on the mock processor (it is adopted at money time, lane L3a). */
import { PaymentRequestRefusedError } from '@/adapters/errors'
import type { AppAdapters } from '@/adapters'
import type { PaymentMethodKind } from '@/adapters/types'
import type { InstrumentKind } from '@/domain/enums'
import type { AppSession } from '@/lib/auth/session'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asStaff, raw, rows, type Tx } from '@/lib/queries/auth/sql'
import type { RoutedProcessor } from '@/lib/transfers/processor-route'

import { METHODS_AT, brandOf } from './processor'

export type PaymentsDeps = { adapters?: () => Promise<Pick<AppAdapters, 'payments'>> }

async function payments(deps: PaymentsDeps) {
  const make = deps.adapters ?? (async () => (await import('@/adapters')).adapters())
  return (await make()).payments
}

/** How long an open session is offered again to the same person before a new one is opened (minutes). Shorter than any
 *  processor's own session life (Stripe Checkout: 24 hours), so a reused session is still alive. */
export const OPEN_SESSION_REUSE_MINUTES = 30

/** The idempotency key the processor sees for one hosted add-method trip: the intent row's id. */
export const setupKey = (rowId: string) => `payment_method:${rowId}`

type OpenRow = { id: string; session_ref: string | null }

/** Step 1 (the door's): write the intent, open the processor's session, record what it named. Returns the hosted URL. */
export async function startPaymentMethod(
  session: AppSession,
  r: { processor: RoutedProcessor; returnListingId: string | null; returnInstrument?: InstrumentKind | null; backUrl: string },
  deps: PaymentsDeps = {},
): Promise<{ url: string; rowId: string }> {
  const tenantId = session.organizationId as string
  // 0504 (SEAMS item 4): the Ask sheet's way back; one way back per row (an offer's or an instrument's, never both).
  const returnInstrument = r.returnListingId ? null : (r.returnInstrument ?? null)
  const intent = await asStaff(session.userId, async (tx) => {
    // The same trip asked twice (a double click, a re-entry from the processor's "back" link) reuses its open session.
    const open = await rows<OpenRow>(
      tx,
      raw`select id::text as id, session_ref from market.buyer_payment_method
           where tenant_id = ${tenantId}::uuid and state = 'open' and processor = ${r.processor}
             and return_listing_id is not distinct from ${r.returnListingId}::uuid
             and return_instrument is not distinct from ${returnInstrument}::market.instrument_kind
             and added_at > ops.now() - make_interval(mins => ${OPEN_SESSION_REUSE_MINUTES}::int)
           order by added_at desc limit 1`,
    )
    const party = await rows<{ customer_ref: string | null }>(
      tx,
      raw`select customer_ref from market.processor_party where tenant_id = ${tenantId}::uuid and processor = ${r.processor}`,
    )
    if (open[0]) return { id: open[0].id, customerRef: party[0]?.customer_ref ?? null }
    const made = await rows<{ id: string }>(
      tx,
      raw`insert into market.buyer_payment_method (tenant_id, processor, state, active, return_listing_id, return_instrument)
          values (${tenantId}::uuid, ${r.processor}, 'open', false, ${r.returnListingId}::uuid, ${returnInstrument}::market.instrument_kind)
          returning id::text as id`,
    )
    return { id: made[0]!.id, customerRef: party[0]?.customer_ref ?? null }
  })

  // Outside any transaction (deviation 4): the processor is asked after the intent committed.
  const opened = await (await payments(deps)).addPaymentMethod({
    tenantId,
    processor: r.processor,
    ...(intent.customerRef ? { customerRef: intent.customerRef } : {}),
    methods: [...METHODS_AT[r.processor]],
    returnUrl: r.backUrl,
    cancelUrl: r.backUrl,
    idempotencyKey: setupKey(intent.id),
  })

  await asStaff(session.userId, async (tx) => {
    await rows(
      tx,
      raw`update market.buyer_payment_method set session_ref = ${opened.sessionRef}, customer_ref = ${opened.customerRef}
           where id = ${intent.id}::uuid and state = 'open'`,
    )
    await rememberCustomer(tx, tenantId, r.processor, opened.customerRef)
  })
  return { url: opened.hostedUrl, rowId: intent.id }
}

/** The payer's customer at the processor, on the party row the money path reads (0610; lane L3a's contract: "your hosted
 *  returns must write market.processor_party.customer_ref"). An existing customer is never replaced. */
async function rememberCustomer(tx: Tx, tenantId: string, processor: RoutedProcessor, customerRef: string): Promise<void> {
  await rows(
    tx,
    raw`insert into market.processor_party (tenant_id, processor, customer_ref, origin)
        values (${tenantId}::uuid, ${processor}, ${customerRef}, 'onboarded')
        on conflict (tenant_id, processor) do update
          set customer_ref = coalesce(market.processor_party.customer_ref, excluded.customer_ref), updated_at = ops.now()`,
  )
}

export type RecordedMethod = { id: string; state: 'verified' | 'pending' | 'failed' | 'expired' | 'open'; returnListingId: string | null }

type SessionRow = { id: string; processor: RoutedProcessor; session_ref: string; return_listing_id: string | null }

/** Step 3 (the return's, and anyone's who wants the truth): ask the processor about this tenant's open sessions — or
 *  only the one named — and record what each produced. The `ref` a return URL carries is a hint for WHICH session to
 *  ask first; a ref that is not this tenant's open session asks nothing. */
export async function refreshPaymentMethods(
  tenantId: string,
  actor: { userId: string | null; role?: string | null; ip?: string | null },
  opts: { sessionRef?: string | null } = {},
  deps: PaymentsDeps = {},
): Promise<RecordedMethod[]> {
  const open = await asStaff(actor.userId, (tx) =>
    rows<SessionRow>(
      tx,
      raw`select id::text as id, processor, session_ref, return_listing_id::text as return_listing_id
            from market.buyer_payment_method
           where tenant_id = ${tenantId}::uuid and state = 'open' and session_ref is not null
             and (${opts.sessionRef ?? null}::text is null or session_ref = ${opts.sessionRef ?? null})
           order by added_at desc limit 10`,
    ),
  )
  const pay = open.length > 0 ? await payments(deps) : null
  const out: RecordedMethod[] = []
  for (const row of open) {
    try {
      out.push(await recordOne(tenantId, actor, row, pay!))
    } catch (e) {
      // The processor will be asked again on the next return; the person still lands where they were going.
      if (!(e instanceof PaymentRequestRefusedError)) throw e
      log.warn('payments.method.refresh_refused', { code: e.code })
      out.push({ id: row.id, state: 'open', returnListingId: row.return_listing_id })
    }
  }
  return out
}

async function recordOne(
  tenantId: string,
  actor: { userId: string | null; role?: string | null; ip?: string | null },
  row: SessionRow,
  pay: Awaited<ReturnType<typeof payments>>,
): Promise<RecordedMethod> {
  const s = await pay.setupSessionStatus(row.session_ref)
  if (s.state === 'open') return { id: row.id, state: 'open', returnListingId: row.return_listing_id }
  if (s.state === 'expired' || !s.methodRef) {
    await asStaff(actor.userId, (tx) =>
      rows(tx, raw`update market.buyer_payment_method set state = 'expired' where id = ${row.id}::uuid and state = 'open'`),
    )
    return { id: row.id, state: 'expired', returnListingId: row.return_listing_id }
  }
  const m = await pay.paymentMethodStatus(s.methodRef)
  const kind: PaymentMethodKind = m.kind
  const brand = brandOf(kind, m.brand)
  const last4 = m.last4 && /^[0-9]{4}$/.test(m.last4) ? m.last4 : null
  const written = await asStaff(actor.userId, async (tx) => {
    const done = await rows<{ id: string }>(
      tx,
      raw`update market.buyer_payment_method
             set processor_ref = ${s.methodRef}, customer_ref = ${s.customerRef || null}, kind = ${kind}, brand = ${brand}, last4 = ${last4},
                 state = ${m.state}, verified_at = case when ${m.state} = 'verified' then ops.now() else null end, active = true
           where id = ${row.id}::uuid and state = 'open'
          returning id::text as id`,
    )
    if (done[0] && s.customerRef) await rememberCustomer(tx, tenantId, row.processor, s.customerRef)
    return done.length > 0
  })
  // A second return found the row already recorded: nothing new to say.
  if (!written) return { id: row.id, state: m.state, returnListingId: row.return_listing_id }

  const base = { tenantId, actorUserId: actor.userId, actorRole: actor.role ?? null, ip: actor.ip ?? null, resource: `buyer_payment_method:${row.id}` }
  await writeAudit({ ...base, action: 'market_buyer.payment_method.add', meta: { via: 'hosted', processor: row.processor, kind, brand, last4 } })
  await writeAudit({
    ...base,
    action: 'market_buyer.payment_method.verify',
    meta: m.state === 'verified' ? { via: 'hosted' } : { via: 'hosted', outcome: m.state === 'failed' ? 'verification_failed' : 'verification_pending' },
  })
  return { id: row.id, state: m.state, returnListingId: row.return_listing_id }
}

/** The processor's word on a method already on file (the "Verify" button on a `pending` method — a bank debit waiting
 *  for its micro-deposits). A method the processor does not know (a pre-Part-3 typed card) is `unknown`. */
export async function methodVerdict(processorRef: string, deps: PaymentsDeps = {}): Promise<'verified' | 'pending' | 'failed' | 'unknown'> {
  try {
    return (await (await payments(deps)).paymentMethodStatus(processorRef)).state
  } catch (e) {
    if (e instanceof PaymentRequestRefusedError) return 'unknown'
    throw e
  }
}
