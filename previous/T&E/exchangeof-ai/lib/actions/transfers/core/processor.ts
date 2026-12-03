/* Every money call is an intent row first (Round 4 · Part 3 · Stage A, lane L3a; plan "PART 3", deviation 4;
   ADR-0017 §3 decision 5; migration 0610 `market.processor_operation`).

   Until Part 3 the collection, the payout and the refund were asked of the processor INSIDE the transaction that
   recorded them, so a payment the processor made and whose transaction then rolled back left nothing on our side. Now a
   money call has three steps, and this file is the middle one and the bookkeeping around it:

     1. INTENT    `writeIntent(tx, …)` — in the business transaction, one row: what is about to be asked, of which
                  processor, under the idempotency key the processor will see. Nothing else moves. The intent waits
                  `INTENT_GRACE_MINUTES` before the reconciler may take it, so the request that wrote it calls first.
     2. CALL      `callOperation(id)` — after the commit, outside any transaction, through the payments adapter (the
                  one network path for a real processor is adapters/shared/http.ts). The processor's answer is written
                  back onto the row: `succeeded` (with the processor's id), `pending` (3-D Secure, processing), `failed`
                  (with a short code). A call that never got an answer (the processor unreachable, the adapter not
                  built yet) leaves the row `sent` and backs it off — asking again by the same key is safe.
     3. COMPLETE  the area's own transaction applies the answer and stamps `completed_at`: core/consent.ts
                  `completeCollect`, core/settlement.ts `completeRelease` and `completeRefund`. A row left open is
                  completed by `processor_sync` (core/processor-sync.ts, every 15 minutes) and by the processor's
                  webhooks (lib/transfers/webhook-handlers.ts), which re-ask the processor rather than trusting a payload.

   WHO A PARTY IS AT THE PROCESSOR (`market.processor_party`, 0610). The payer is a customer with a stored method
   (`PayerRef`); the payee an account (`PayeeRef`). The hosted onboarding and add-method returns write those rows (lane
   L3b). A payment method or payout account recorded BEFORE Part 3 — the typed-card flow, the seeds, the tests' worlds —
   has no processor party; on the MOCK processor it is ADOPTED the first time money moves for it (a deterministic
   customer and account reference, `origin = 'adopted'`, and the mock processor told the same — `adoptParty`). A real
   processor never adopts: a party it has not onboarded is refused (`payer_payment_method_missing`,
   `payee_account_missing`) and the slice waits with `funding_pending`. Orchestrator decision, pending the founder's line.

   Not "use server": called by the Transfers operations, the jobs and the webhook handlers. */
import { createHash } from 'node:crypto'

import { PaymentRequestRefusedError, PayoutRefusedError } from '@/adapters/errors'
import { adapters } from '@/adapters'
import { isMock } from '@/adapters/select'
import type { CollectResult, IsoZ, PayeeRef, PayerRef, PaymentMethodKind, Processor, RefundReason } from '@/adapters/types'
import { dec } from '@/domain/decimal'
import { withSession } from '@/lib/db/withSession'
import { log } from '@/lib/log'
import { one, raw, rows, toIso, type Tx } from '@/lib/queries/transfers/sql'
import { jobActor, systemCtx, type Actor } from '../actor'
import { money6 } from './common'

export type OpKind = 'collect' | 'release' | 'refund'
export type OpState = 'intent' | 'sent' | 'succeeded' | 'pending' | 'failed'

/** What the mock processor is told when it adopts a pre-Part-3 party (adapters/mock/payments-v2.ts `adoptParty`). */
export type AdoptSpec =
  | { side: 'payer'; tenantId: string; processor: Processor; customerRef: string; methodRef: string; last4: string; kind: PaymentMethodKind; brand: string | null }
  | { side: 'payee'; tenantId: string; processor: Processor; accountRef: string; country: string; external: { ref: string; last4: string; holderName: string; country: string; bankName: string } }

export interface CollectRequest {
  payer: PayerRef
  payee: PayeeRef
  /** The business reference every leg carries (`slice:<id>`); the reconciliation joins on it. */
  ref: string
  adopt?: AdoptSpec[]
}
export interface ReleaseRequest {
  paymentId: string
  payee: PayeeRef
  deadline: IsoZ
  adopt?: AdoptSpec[]
}
export interface RefundRequest {
  paymentId: string
  reason: RefundReason
}
export type OpRequest = CollectRequest | ReleaseRequest | RefundRequest

export interface ProcessorOperation {
  id: string
  kind: OpKind
  idempotencyKey: string
  processor: Processor
  sliceId: string
  settlementId: string | null
  payerTenantId: string
  payeeTenantId: string
  amount: string
  currency: string
  request: OpRequest
  state: OpState
  pendingWhy: 'processing' | 'requires_action' | null
  failureCode: string | null
  processorRef: string | null
  attempts: number
  resultAt: string | null
  completedAt: string | null
}

/** Minutes the request that wrote an intent has to call it before the reconciler may. */
export const INTENT_GRACE_MINUTES = 2
/** Minutes between asks of an operation with no answer yet, by attempt (then the last, repeated). */
export const RETRY_MINUTES = [1, 5, 15, 30, 60, 180] as const

interface OpRow {
  id: string
  kind: OpKind
  idempotency_key: string
  processor: Processor
  slice_id: string
  settlement_id: string | null
  payer_tenant_id: string
  payee_tenant_id: string
  amount: string
  currency: string
  request: unknown
  state: OpState
  pending_why: 'processing' | 'requires_action' | null
  failure_code: string | null
  processor_ref: string | null
  attempts: number
  result_at: string | Date | null
  completed_at: string | Date | null
}

const OP_COLUMNS = raw.raw(
  `id::text as id, kind, idempotency_key, processor, slice_id::text as slice_id, settlement_id::text as settlement_id,
   payer_tenant_id::text as payer_tenant_id, payee_tenant_id::text as payee_tenant_id, amount::text as amount, btrim(currency) as currency,
   request, state, pending_why, failure_code, processor_ref, attempts, result_at, completed_at`,
)

function parseJson<T>(v: unknown): T {
  return (typeof v === 'string' ? JSON.parse(v) : v) as T
}

function toOp(r: OpRow): ProcessorOperation {
  return {
    id: r.id,
    kind: r.kind,
    idempotencyKey: r.idempotency_key,
    processor: r.processor,
    sliceId: r.slice_id,
    settlementId: r.settlement_id,
    payerTenantId: r.payer_tenant_id,
    payeeTenantId: r.payee_tenant_id,
    amount: r.amount,
    currency: r.currency,
    request: parseJson<OpRequest>(r.request),
    state: r.state,
    pendingWhy: r.pending_why,
    failureCode: r.failure_code,
    processorRef: r.processor_ref,
    attempts: typeof r.attempts === 'number' ? r.attempts : parseInt(String(r.attempts), 10),
    resultAt: toIso(r.result_at),
    completedAt: toIso(r.completed_at),
  }
}

/** One operation, optionally locked for the transaction. */
export async function loadOperation(tx: Tx, id: string, lock = false): Promise<ProcessorOperation | null> {
  const r = await one<OpRow>(tx, lock
    ? raw`select ${OP_COLUMNS} from market.processor_operation where id = ${id}::uuid for update`
    : raw`select ${OP_COLUMNS} from market.processor_operation where id = ${id}::uuid`)
  return r ? toOp(r) : null
}

/** The open operation of a kind for a slice (at most one: 0610 `processor_operation_one_open`), or null. */
export async function openOperation(tx: Tx, sliceId: string, kind: OpKind): Promise<ProcessorOperation | null> {
  const r = await one<OpRow>(tx, raw`select ${OP_COLUMNS} from market.processor_operation
                                      where slice_id = ${sliceId}::uuid and kind = ${kind} and completed_at is null`)
  return r ? toOp(r) : null
}

/** The latest operation of a kind for a slice, open or not. */
export async function latestOperation(tx: Tx, sliceId: string, kind: OpKind): Promise<ProcessorOperation | null> {
  const r = await one<OpRow>(tx, raw`select ${OP_COLUMNS} from market.processor_operation
                                      where slice_id = ${sliceId}::uuid and kind = ${kind} order by created_at desc, id desc limit 1`)
  return r ? toOp(r) : null
}

/** How many operations of a kind a slice has had — the attempt number in the next key. */
async function attemptsOf(tx: Tx, sliceId: string, kind: OpKind): Promise<number> {
  const r = await one<{ n: number }>(tx, raw`select count(*)::int as n from market.processor_operation where slice_id = ${sliceId}::uuid and kind = ${kind}`)
  return r?.n ?? 0
}

export interface IntentSpec {
  kind: OpKind
  processor: Processor
  sliceId: string
  settlementId?: string | null
  payerTenantId: string
  payeeTenantId: string
  amount: string
  currency: string
  request: OpRequest
  createdBy: string | null
  /** The key the processor sees. Absent: `<kind>:<settlement or slice>:<attempt>`. */
  idempotencyKey?: string
}

/**
 * Step 1, inside the caller's transaction: the intent row. If an operation of this kind is already open for the slice,
 * that one is returned (a retry re-asks it, never starts a second); otherwise a new row under the next attempt's key.
 */
export async function writeIntent(tx: Tx, spec: IntentSpec): Promise<ProcessorOperation> {
  // The slice's operations are serialised by the slice row, which every caller holds FOR UPDATE already.
  const open = await openOperation(tx, spec.sliceId, spec.kind)
  if (open) return open
  const subject = spec.settlementId ?? spec.sliceId
  const key = spec.idempotencyKey ?? `${spec.kind}:${subject}:${(await attemptsOf(tx, spec.sliceId, spec.kind)) + 1}`
  const amount = dec(spec.amount).abs()
  const inserted = await one<OpRow>(
    tx,
    raw`insert into market.processor_operation (kind, idempotency_key, processor, slice_id, settlement_id, payer_tenant_id, payee_tenant_id,
                                                amount, currency, request, created_by, next_attempt_at)
        values (${spec.kind}, ${key}, ${spec.processor}, ${spec.sliceId}::uuid, ${spec.settlementId ?? null}::uuid,
                ${spec.payerTenantId}::uuid, ${spec.payeeTenantId}::uuid, ${money6(amount)}::numeric, ${spec.currency},
                ${JSON.stringify(spec.request)}::jsonb, ${spec.createdBy}::uuid, ops.now() + make_interval(mins => ${INTENT_GRACE_MINUTES}))
        on conflict (idempotency_key) do nothing
        returning ${OP_COLUMNS}`,
  )
  if (inserted) return toOp(inserted)
  // The same key was written before (a replayed request): that row is the operation.
  const again = await one<OpRow>(tx, raw`select ${OP_COLUMNS} from market.processor_operation where idempotency_key = ${key}`)
  if (!again) throw new Error(`processor_operation ${key} neither inserted nor found`)
  return toOp(again)
}

/* ── who a party is at the processor ────────────────────────────────────────────────────────────────────────────── */

/** The mock processor's stand-in references for an adopted party: deterministic, so adopting twice is adopting once. */
export function adoptedCustomerRef(tenantId: string): string {
  return `cus_adopted_${createHash('sha256').update(`customer:${tenantId}`).digest('hex').slice(0, 24)}`
}
export function adoptedAccountRef(tenantId: string): string {
  return `acct_adopted_${createHash('sha256').update(`account:${tenantId}`).digest('hex').slice(0, 24)}`
}

/** Whether the payments adapter answers from the mock processor in this process (adoption happens only there). */
export function paymentsOnMock(): boolean {
  return isMock('PAYMENTS')
}

export type PayerResolution = { ok: true; ref: PayerRef; adopt: AdoptSpec | null } | { ok: false; code: 'payer_payment_method_missing' }
export type PayeeResolution =
  | { ok: true; ref: PayeeRef; payoutsEnabled: boolean; adopt: AdoptSpec | null }
  | { ok: false; code: 'payee_account_missing' }

/** The payer's customer and stored method at `processor` — the method of the PAYING tenant, whatever side of the trade
 *  it is on (a negative price makes the seller the payer). Inside the caller's transaction; adoption writes the party
 *  row there and returns what the mock must be told after the commit. */
export async function resolvePayer(tx: Tx, tenantId: string, processor: Processor, opts: { mock?: boolean } = {}): Promise<PayerResolution> {
  const method = await one<{ ref: string; last4: string | null; brand: string | null }>(
    tx,
    // Lane L3b (0503): a method the processor holds is used only for money that routes to that processor; a method
    // recorded before Part 3 (`processor` NULL) is the mock's to adopt, for either route.
    raw`select processor_ref as ref, last4, brand from market.buyer_payment_method
         where tenant_id = ${tenantId}::uuid and active and verified_at is not null and processor_ref is not null
           and (processor is null or processor = ${processor})
         order by added_at desc limit 1`,
  )
  if (!method) return { ok: false, code: 'payer_payment_method_missing' }
  const party = await one<{ customer_ref: string | null }>(
    tx,
    raw`select customer_ref from market.processor_party where tenant_id = ${tenantId}::uuid and processor = ${processor}`,
  )
  if (party?.customer_ref) {
    const mock = opts.mock ?? paymentsOnMock()
    const adopt = mock ? payerAdoption(tenantId, processor, party.customer_ref, method) : null
    return { ok: true, ref: { processor, customerRef: party.customer_ref, methodRef: method.ref }, adopt }
  }
  if (!(opts.mock ?? paymentsOnMock())) return { ok: false, code: 'payer_payment_method_missing' }
  const customerRef = adoptedCustomerRef(tenantId)
  await rows(
    tx,
    raw`insert into market.processor_party (tenant_id, processor, customer_ref, origin)
        values (${tenantId}::uuid, ${processor}, ${customerRef}, 'adopted')
        on conflict (tenant_id, processor) do update set customer_ref = coalesce(market.processor_party.customer_ref, excluded.customer_ref),
                                                          updated_at = ops.now()`,
  )
  return { ok: true, ref: { processor, customerRef, methodRef: method.ref }, adopt: payerAdoption(tenantId, processor, customerRef, method) }
}

function payerAdoption(tenantId: string, processor: Processor, customerRef: string, method: { ref: string; last4: string | null; brand: string | null }): AdoptSpec {
  const last4 = method.last4 && /^[0-9]{4}$/.test(method.last4) ? method.last4 : '4242'
  const kind: PaymentMethodKind = method.brand === 'ach' ? 'bank_debit' : 'card'
  return { side: 'payer', tenantId, processor, customerRef, methodRef: method.ref, last4, kind, brand: method.brand }
}

/** The payee's account at `processor`. The payee must ALSO have an active payout account on file (08 §6, SEC-007: the
 *  destination's own hold decides), whichever processor it is paid through. */
export async function resolvePayee(tx: Tx, tenantId: string, processor: Processor, opts: { mock?: boolean } = {}): Promise<PayeeResolution> {
  const dest = await one<{ ref: string; holder: string | null; country: string | null }>(
    tx,
    raw`select processor_external_account_ref as ref, account_holder_name as holder, btrim(bank_jurisdiction) as country
          from compliance.trusted_payout_account
         where tenant_id = ${tenantId}::uuid and active order by added_at desc limit 1`,
  )
  if (!dest) return { ok: false, code: 'payee_account_missing' }
  const party = await one<{ account_ref: string | null; payouts_enabled: boolean }>(
    tx,
    raw`select account_ref, payouts_enabled from market.processor_party where tenant_id = ${tenantId}::uuid and processor = ${processor}`,
  )
  const mock = opts.mock ?? paymentsOnMock()
  if (party?.account_ref) {
    return { ok: true, ref: { processor, accountRef: party.account_ref }, payoutsEnabled: party.payouts_enabled, adopt: mock ? payeeAdoption(tenantId, processor, party.account_ref, dest) : null }
  }
  if (!mock) return { ok: false, code: 'payee_account_missing' }
  const accountRef = adoptedAccountRef(tenantId)
  await rows(
    tx,
    raw`insert into market.processor_party (tenant_id, processor, account_ref, payouts_enabled, origin, status_checked_at)
        values (${tenantId}::uuid, ${processor}, ${accountRef}, true, 'adopted', ops.now())
        on conflict (tenant_id, processor) do update
          set account_ref = coalesce(market.processor_party.account_ref, excluded.account_ref),
              payouts_enabled = case when market.processor_party.account_ref is null then true else market.processor_party.payouts_enabled end,
              status_checked_at = coalesce(market.processor_party.status_checked_at, ops.now()),
              updated_at = ops.now()`,
  )
  return { ok: true, ref: { processor, accountRef }, payoutsEnabled: true, adopt: payeeAdoption(tenantId, processor, accountRef, dest) }
}

function payeeAdoption(tenantId: string, processor: Processor, accountRef: string, dest: { ref: string; holder: string | null; country: string | null }): AdoptSpec {
  const digits = dest.ref.replace(/[^0-9]/g, '')
  const last4 = (digits.length >= 4 ? digits.slice(-4) : `${digits}0000`.slice(0, 4))
  const country = (dest.country ?? 'US').toUpperCase()
  return {
    side: 'payee',
    tenantId,
    processor,
    accountRef,
    country,
    external: { ref: dest.ref, last4, holderName: dest.holder ?? '', country, bankName: 'Adopted bank account' },
  }
}

/* ── step 2: the call ────────────────────────────────────────────────────────────────────────────────────────────── */

/** The mock processor's adoption door (adapters/mock/payments-v2.ts). Structural: product code never imports a mock. */
interface AdoptingProcessor {
  adoptParty(spec: AdoptSpec): Promise<void>
}

function adoptingProcessor(p: unknown): AdoptingProcessor | null {
  const f = (p as { adoptParty?: unknown } | null)?.adoptParty
  return typeof f === 'function' ? (p as AdoptingProcessor) : null
}

export type CallOutcome =
  | { state: 'succeeded'; op: ProcessorOperation }
  | { state: 'pending'; op: ProcessorOperation }
  | { state: 'failed'; op: ProcessorOperation; code: string }
  /** No answer from the processor (unreachable, the adapter not built, a switch refused): the row stays `sent`. */
  | { state: 'unanswered'; op: ProcessorOperation; code: string }
  /** Already answered before this call (a replay): nothing was asked. */
  | { state: 'answered'; op: ProcessorOperation }

const errCode = (e: unknown): string => {
  const c = (e as { code?: unknown } | null)?.code
  return typeof c === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(c) ? c : 'processor_error'
}

type Answer =
  | { state: 'succeeded'; ref: string; at: IsoZ | null }
  | { state: 'pending'; ref: string; why: 'processing' | 'requires_action' }
  | { state: 'failed'; code: string; ref?: string | null }

function answerOfCollect(r: CollectResult): Answer {
  if (r.state === 'collected') return { state: 'succeeded', ref: r.paymentId, at: toIso(r.collectedAt) }
  if (r.state === 'pending') return { state: 'pending', ref: r.paymentId, why: r.why }
  return { state: 'failed', code: r.code }
}

/**
 * Step 2, after the commit: ask the processor, record its answer. `force` takes the row now whatever its
 * `next_attempt_at` (the request that wrote the intent); the reconciler passes false and only takes a row that is due.
 * Never throws for a processor's answer or silence — the row records it — only for a database failure.
 */
export async function callOperation(opId: string, opts: { force?: boolean; actor?: Actor } = {}): Promise<CallOutcome> {
  const ctx = systemCtx(opts.actor ?? jobActor('processor_sync'))
  const claimed = await withSession(ctx, async (tx) => {
    const op = await loadOperation(tx, opId, true)
    if (!op) throw new Error(`processor_operation ${opId} not found`)
    if (op.completedAt || op.state === 'succeeded' || op.state === 'failed') return { op, take: false }
    const due = await one<{ due: boolean }>(tx, raw`select next_attempt_at <= ops.now() as due from market.processor_operation where id = ${opId}::uuid`)
    if (!opts.force && !due?.due) return { op, take: false }
    const minutes = RETRY_MINUTES[Math.min(op.attempts, RETRY_MINUTES.length - 1)]
    const r = await one<OpRow>(
      tx,
      raw`update market.processor_operation
             set state = case when state = 'pending' then 'pending' else 'sent' end,
                 attempts = attempts + 1, last_attempt_at = ops.now(),
                 next_attempt_at = ops.now() + make_interval(mins => ${minutes})
           where id = ${opId}::uuid
       returning ${OP_COLUMNS}`,
    )
    return { op: toOp(r as OpRow), take: true }
  })
  if (!claimed.take) return { state: 'answered', op: claimed.op }
  const op = claimed.op

  let answer: Answer
  try {
    answer = await ask(op)
  } catch (e) {
    if (e instanceof PayoutRefusedError || e instanceof PaymentRequestRefusedError) {
      answer = { state: 'failed', code: e.code }
    } else {
      const code = errCode(e)
      log.warn('transfers.processor.unanswered', { opId: op.id, kind: op.kind, key: op.idempotencyKey, code, error: e })
      return { state: 'unanswered', op, code }
    }
  }
  const recorded = await recordAnswer(op.id, answer, ctx)
  if (answer.state === 'failed') return { state: 'failed', op: recorded, code: answer.code }
  return { state: answer.state, op: recorded }
}

async function ask(op: ProcessorOperation): Promise<Answer> {
  const a = await adapters()
  const amount = dec(op.amount)
  if (op.kind === 'collect') {
    const req = op.request as CollectRequest
    // A pending payment is re-fetched, never asked again (the payer may be in the middle of 3-D Secure).
    if (op.state === 'pending' && op.processorRef) return answerOfCollect(await a.payments.paymentStatus(op.processorRef))
    await adopt(req.adopt)
    return answerOfCollect(
      await a.payments.collect({ idempotencyKey: op.idempotencyKey, payer: req.payer, payee: req.payee, amount, currency: op.currency, ref: req.ref, offSession: true }),
    )
  }
  if (op.kind === 'release') {
    const req = op.request as ReleaseRequest
    await adopt(req.adopt)
    const r = await a.payments.release({ idempotencyKey: op.idempotencyKey, paymentId: req.paymentId, payee: req.payee, amount, currency: op.currency, deadline: req.deadline })
    // `pending` is a payout in transit: the money has left the processor's hold on our instruction.
    return { state: 'succeeded', ref: r.releaseId, at: toIso(r.at) }
  }
  const req = op.request as RefundRequest
  const r = await a.payments.refund({ idempotencyKey: op.idempotencyKey, paymentId: req.paymentId, reason: req.reason })
  return { state: 'succeeded', ref: r.refundId, at: null }
}

async function adopt(specs: AdoptSpec[] | undefined): Promise<void> {
  if (!specs?.length || !paymentsOnMock()) return
  const door = adoptingProcessor((await adapters()).payments)
  if (!door) return
  for (const s of specs) await door.adoptParty(s)
}

async function recordAnswer(opId: string, answer: Answer, ctx: ReturnType<typeof systemCtx>): Promise<ProcessorOperation> {
  return withSession(ctx, async (tx) => {
    const r =
      answer.state === 'succeeded'
        ? await one<OpRow>(
            tx,
            raw`update market.processor_operation
                   set state = 'succeeded', pending_why = null, failure_code = null, processor_ref = ${answer.ref},
                       result_at = coalesce(${answer.at}::timestamptz, ops.now())
                 where id = ${opId}::uuid and completed_at is null
             returning ${OP_COLUMNS}`,
          )
        : answer.state === 'pending'
          ? await one<OpRow>(
              tx,
              raw`update market.processor_operation
                     set state = 'pending', pending_why = ${answer.why}, failure_code = null, processor_ref = ${answer.ref}
                   where id = ${opId}::uuid and completed_at is null
               returning ${OP_COLUMNS}`,
            )
          : await one<OpRow>(
              tx,
              raw`update market.processor_operation
                     set state = 'failed', pending_why = null, failure_code = ${answer.code}, result_at = ops.now(),
                         processor_ref = coalesce(processor_ref, ${answer.ref ?? null})
                   where id = ${opId}::uuid and completed_at is null
               returning ${OP_COLUMNS}`,
            )
    if (r) return toOp(r)
    const now = await loadOperation(tx, opId)
    if (!now) throw new Error(`processor_operation ${opId} vanished`)
    return now
  })
}

/** Step 3's last write, inside the completer's transaction: the operation is done. */
export async function markCompleted(tx: Tx, opId: string): Promise<void> {
  await rows(tx, raw`update market.processor_operation set completed_at = ops.now() where id = ${opId}::uuid and completed_at is null`)
}

/** An operation answered `succeeded` again from outside (the reconciler's or a webhook's re-fetch of a pending payment). */
export async function recordRefetched(opId: string, r: CollectResult, actor?: Actor): Promise<ProcessorOperation> {
  return recordAnswer(opId, answerOfCollect(r), systemCtx(actor ?? jobActor('processor_sync')))
}
