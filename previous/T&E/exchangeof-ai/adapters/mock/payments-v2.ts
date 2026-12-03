/* Payments v2, the mock processor (Round 4 · Part 3 · Stage A, lane L1; migration 1204; adapters/types.ts `Payments`).

   The same promises v1 made (adapters/mock/payments.ts, retired by lane L3a with `PaymentsV1`'s last caller), in the
   shape a real processor answers:

     · the PAYEE has an account at the processor, created by `onboardPayee` and unable to receive a payout until the
       person finishes the processor's hosted onboarding page (the mock hosted page `payout-account`), which writes the
       verified payout account the app trusts;
     · the PAYER adds a method on the processor's hosted page (`addPaymentMethod` → the mock hosted page
       `payment-method`, where the person types four digits), and `setupSessionStatus` names the method it produced;
     · `collect` is off-session on that method, idempotent by key, and its outcome is input-keyed by the method's last
       four digits (rules.ts `collectOutcomeFor`: 3155 → requires_action, 9995 → insufficient_funds, 0002 →
       card_declined; a method ending 0000 never verified, so it cannot be collected on);
     · a `requires_action` payment waits until the payer finishes `actionLink` (the mock hosted page `payment-action`);
     · `release` replaces `payout`: it refuses past the 28-day deadline (Invariant 2, the live demonstration), while the
       payee's payouts are disabled, and on a payment that was never collected; `hold` is gone — a hold is not
       releasing;
     · `balanceTransactions` pages with a cursor and filters by the connected account.

   Ids are deterministic (uuid v5 of the input that produced the row, adapters/mock/db.ts), so a fixture can name a
   payment before it exists. Every timestamp is read back as ISO-Z TEXT formatted in SQL, never a driver Date: under
   the Next runtime the pool hands a timestamptz back as its text (adapters/shared/rate-limit.ts says why).

   The `complete*` methods are the mock vendor's own pages acting — only app/[locale]/dev/mock-hosted calls them, through
   adapters/mock/hosted.ts. */
import { Decimal, dec } from '@/domain/decimal'
import { PaymentRequestRefusedError, PayoutRefusedError } from '@/adapters/errors'
import type { BalanceTx, CollectResult, IsoZ, PayeeStatus, PaymentMethodKind, Payments, Processor } from '@/adapters/types'
import { addDaysToIsoZ, normaliseZ } from '@/adapters/shared/time'
import { mockId, mockSql, money6, nowIso } from './db'
import { mockHostedUrl } from './hosted-url'
import { collectOutcomeFor, holdIsActive, instrumentVerifies, payoutRefusedForDeadline } from './rules'

/** A party the app recorded before Part 3 (a typed card, a typed payout reference, a seed row), adopted by the mock
 *  processor the first time money moves for it (lib/actions/transfers/core/processor.ts `AdoptSpec`, lane L3a). */
export type MockAdoption =
  | { side: 'payer'; tenantId: string; processor: Processor; customerRef: string; methodRef: string; last4: string; kind: PaymentMethodKind; brand: string | null }
  | { side: 'payee'; tenantId: string; processor: Processor; accountRef: string; country: string; external: { ref: string; last4: string; holderName: string; country: string; bankName: string } }

/** The mock processor's own pages, acting. */
export interface MockPaymentsV2 extends Payments {
  completePayeeOnboarding(accountRef: string, account: { holderName: string; last4: string; country: string; bankName: string }): Promise<void>
  completeSetupSession(sessionRef: string, method: { last4: string; kind: PaymentMethodKind; brand?: string }): Promise<{ methodRef: string; state: 'verified' | 'failed' }>
  completePaymentAction(paymentId: string, outcome: 'complete' | 'fail'): Promise<CollectResult>
  /** Round 4 · Part 3 (lane L3a): the mock processor ADOPTS a party recorded before Part 3 — the stored method under the
   *  reference the app already holds (verified unless its last four are 0000, the same input-keyed rule), or the payee's
   *  account with payouts enabled and the app's payout account as its external account. Idempotent; an existing row is
   *  never changed. A real processor has no such door: only the mock is ever told about a party it did not onboard. */
  adoptParty(spec: MockAdoption): Promise<void>
}

const Z = (col: string) => `to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`

/** Refs read like a processor's: a prefix and an opaque id (the uuid v5 without dashes). */
const ref = (prefix: string, kind: string, key: string) => `${prefix}_${mockId(kind, key).replace(/-/g, '')}`

const LINK_TTL_DAYS = 1
const PAGE = 100

interface PaymentRow {
  id: string
  ref: string
  amount: string
  currency: string
  state: string
  collect_state: 'collected' | 'pending' | 'failed'
  pending_why: 'processing' | 'requires_action' | null
  failure_code: string | null
  collected_at_z: string
  hold_until_z: string | null
  payout_id: string | null
  paid_at_z: string | null
  release_state: 'released' | 'pending' | null
  payee_account: string | null
  refund_id: string | null
}

function resultOf(row: PaymentRow): CollectResult {
  if (row.collect_state === 'collected') return { state: 'collected', paymentId: row.id, collectedAt: row.collected_at_z }
  if (row.collect_state === 'pending') return { state: 'pending', paymentId: row.id, why: row.pending_why ?? 'processing' }
  return { state: 'failed', code: (row.failure_code ?? 'processor_error') as Extract<CollectResult, { state: 'failed' }>['code'] }
}

export function createMockPaymentsV2(): MockPaymentsV2 {
  const sql = () => mockSql()

  async function load(paymentId: string): Promise<PaymentRow | null> {
    const rows = await sql().unsafe<PaymentRow[]>(
      `SELECT id::text AS id, ref, amount::text AS amount, currency, state::text AS state, collect_state, pending_why, failure_code,
              ${Z('collected_at')} AS collected_at_z, ${Z('hold_until')} AS hold_until_z, payout_id::text AS payout_id,
              ${Z('paid_at')} AS paid_at_z, release_state, payee_account, refund_id::text AS refund_id
         FROM mock.payment WHERE id = $1`,
      [paymentId],
    )
    return rows[0] ?? null
  }

  async function recordTx(paymentId: string, kind: BalanceTx['kind'], amount: string, currency: string, at: IsoZ, txRef: string, accountRef: string | null): Promise<void> {
    await sql()`
      INSERT INTO mock.balance_tx (id, payment_id, kind, amount, currency, at, ref, account_ref)
      VALUES (${mockId('balance_tx', `${paymentId}:${kind}:${txRef}`)}, ${paymentId}, ${kind}, ${amount}, ${currency}, ${at}::timestamptz, ${txRef}, ${accountRef})
      ON CONFLICT (id) DO NOTHING
    `
  }

  async function payee(accountRef: string): Promise<{ payouts_enabled: boolean; requirements_due: string[]; external_account: unknown } | null> {
    const rows = await sql()<{ payouts_enabled: boolean; requirements_due: string[]; external_account: unknown }[]>`
      SELECT payouts_enabled, requirements_due, external_account FROM mock.payee_account WHERE account_ref = ${accountRef}
    `
    return rows[0] ?? null
  }

  async function method(methodRef: string): Promise<{ state: 'verified' | 'pending' | 'failed'; kind: PaymentMethodKind; brand: string | null; last4: string; customer_ref: string } | null> {
    const rows = await sql()<{ state: 'verified' | 'pending' | 'failed'; kind: PaymentMethodKind; brand: string | null; last4: string; customer_ref: string }[]>`
      SELECT state, kind, brand, last4, customer_ref FROM mock.payment_method WHERE method_ref = ${methodRef}
    `
    return rows[0] ?? null
  }

  const parseJson = <T>(v: unknown): T | null => (v === null || v === undefined ? null : typeof v === 'string' ? (JSON.parse(v) as T) : (v as T))

  return {
    async adoptParty(spec) {
      if (spec.side === 'payer') {
        if (!/^[0-9]{4}$/.test(spec.last4)) throw new PaymentRequestRefusedError('unknown_method', 'the last four digits are four digits')
        await sql()`
          INSERT INTO mock.payment_method (method_ref, customer_ref, tenant_id, processor, kind, brand, last4, state)
          VALUES (${spec.methodRef}, ${spec.customerRef}, ${spec.tenantId}::uuid, ${spec.processor}, ${spec.kind},
                  ${spec.brand ?? (spec.kind === 'card' ? 'visa' : null)}, ${spec.last4}, ${instrumentVerifies(spec.last4) ? 'verified' : 'failed'})
          ON CONFLICT (method_ref) DO NOTHING
        `
        return
      }
      await sql()`
        INSERT INTO mock.payee_account (account_ref, idempotency_key, tenant_id, processor, country, payouts_enabled, requirements_due,
                                        external_account, onboarded_at)
        VALUES (${spec.accountRef}, ${`adopt:${spec.accountRef}`}, ${spec.tenantId}::uuid, ${spec.processor}, ${spec.country.toUpperCase().slice(0, 2)},
                true, '{}', ${JSON.stringify(spec.external)}::jsonb, ${nowIso()}::timestamptz)
        ON CONFLICT (account_ref) DO NOTHING
      `
    },

    async onboardPayee(r) {
      const accountRef = ref('acct', 'payee_account', r.idempotencyKey)
      const rows = await sql()<{ account_ref: string; payouts_enabled: boolean }[]>`
        INSERT INTO mock.payee_account (account_ref, idempotency_key, tenant_id, processor, country, legal_name)
        VALUES (${accountRef}, ${r.idempotencyKey}, ${r.tenantId}::uuid, ${r.processor}, ${r.country.toUpperCase()}, ${r.prefill?.legalName ?? null})
        ON CONFLICT (idempotency_key) DO UPDATE SET account_ref = mock.payee_account.account_ref
        RETURNING account_ref, payouts_enabled
      `
      const row = rows[0]!
      // Onboarding finished and nothing asked for the account by name: nothing is due, no page. Asked for by name
      // (`accountRef`, the way a real processor issues an account-UPDATE link for an existing account — Stripe's
      // Account Link `type: account_update`), the page opens again so the person can change the bank account (lane
      // L3b: a different account is then the app's four-eyes change, never written onto the row).
      if (row.payouts_enabled && r.accountRef !== row.account_ref) return { accountRef: row.account_ref, hostedUrl: null, expiresAt: null }
      return {
        accountRef: row.account_ref,
        hostedUrl: mockHostedUrl('payout-account', row.account_ref, r.returnUrl),
        expiresAt: addDaysToIsoZ(normaliseZ(nowIso()), LINK_TTL_DAYS),
      }
    },

    async payeeStatus(accountRef): Promise<PayeeStatus> {
      const row = await payee(accountRef)
      if (!row) throw new PaymentRequestRefusedError('unknown_payee', `no payee account ${accountRef} at the processor`)
      const ext = parseJson<PayeeStatus['externalAccount']>(row.external_account)
      return { payoutsEnabled: row.payouts_enabled, requirementsDue: row.requirements_due, externalAccount: ext }
    },

    async completePayeeOnboarding(accountRef, account) {
      const ext = { ref: ref('ba', 'bank_account', `${accountRef}:${account.last4}`), last4: account.last4, holderName: account.holderName, country: account.country.toUpperCase(), bankName: account.bankName }
      const done = await sql()`
        UPDATE mock.payee_account
           SET payouts_enabled = true, requirements_due = '{}', external_account = ${JSON.stringify(ext)}::jsonb,
               onboarded_at = ${nowIso()}::timestamptz
         WHERE account_ref = ${accountRef}
      `
      if (done.count === 0) throw new PaymentRequestRefusedError('unknown_payee', `no payee account ${accountRef} at the processor`)
    },

    async addPaymentMethod(r) {
      const customerRef = r.customerRef ?? ref('cus', 'customer', `${r.processor}:${r.tenantId}`)
      const sessionRef = ref('ss', 'setup_session', r.idempotencyKey)
      await sql()`
        INSERT INTO mock.setup_session (session_ref, idempotency_key, customer_ref, tenant_id, processor, methods, return_url, cancel_url)
        VALUES (${sessionRef}, ${r.idempotencyKey}, ${customerRef}, ${r.tenantId}::uuid, ${r.processor}, ${r.methods}::text[], ${r.returnUrl}, ${r.cancelUrl})
        ON CONFLICT (idempotency_key) DO NOTHING
      `
      return { customerRef, sessionRef, hostedUrl: mockHostedUrl('payment-method', sessionRef, r.returnUrl) }
    },

    async completeSetupSession(sessionRef, m) {
      if (!/^[0-9]{4}$/.test(m.last4)) throw new PaymentRequestRefusedError('unknown_method', 'the last four digits are four digits')
      const rows = await sql()<{ customer_ref: string; tenant_id: string; processor: Processor; state: string; method_ref: string | null }[]>`
        SELECT customer_ref, tenant_id::text AS tenant_id, processor, state, method_ref FROM mock.setup_session WHERE session_ref = ${sessionRef}
      `
      const s = rows[0]
      if (!s) throw new PaymentRequestRefusedError('unknown_method', `no setup session ${sessionRef}`)
      if (s.state === 'complete' && s.method_ref) {
        const existing = await method(s.method_ref)
        return { methodRef: s.method_ref, state: existing?.state === 'failed' ? 'failed' : 'verified' }
      }
      const methodRef = ref('pm', 'payment_method', `${sessionRef}:${m.last4}`)
      const state = instrumentVerifies(m.last4) ? 'verified' : 'failed'
      // The method first, then the session that names it (the session's FK and its complete-has-method CHECK).
      await sql()`
        INSERT INTO mock.payment_method (method_ref, customer_ref, tenant_id, processor, kind, brand, last4, state)
        VALUES (${methodRef}, ${s.customer_ref}, ${s.tenant_id}::uuid, ${s.processor}, ${m.kind}, ${m.brand ?? (m.kind === 'card' ? 'visa' : null)}, ${m.last4}, ${state})
        ON CONFLICT (method_ref) DO NOTHING
      `
      await sql()`
        UPDATE mock.setup_session SET state = 'complete', method_ref = ${methodRef}, completed_at = ${nowIso()}::timestamptz
         WHERE session_ref = ${sessionRef}
      `
      return { methodRef, state }
    },

    async setupSessionStatus(sessionRef) {
      const rows = await sql()<{ state: 'open' | 'complete' | 'expired'; customer_ref: string; method_ref: string | null }[]>`
        SELECT state, customer_ref, method_ref FROM mock.setup_session WHERE session_ref = ${sessionRef}
      `
      const s = rows[0]
      if (!s) throw new PaymentRequestRefusedError('unknown_method', `no setup session ${sessionRef}`)
      return { state: s.state, customerRef: s.customer_ref, methodRef: s.method_ref }
    },

    async paymentMethodStatus(methodRef) {
      const m = await method(methodRef)
      if (!m) throw new PaymentRequestRefusedError('unknown_method', `no payment method ${methodRef}`)
      return { state: m.state, kind: m.kind, ...(m.brand ? { brand: m.brand } : {}), last4: m.last4 }
    },

    async collect(r) {
      const paymentId = mockId('payment', r.idempotencyKey)
      const replay = await load(paymentId)
      if (replay) return resultOf(replay)
      if (!dec(r.amount).gt(0)) throw new PaymentRequestRefusedError('amount_not_positive', 'collect refused: the amount is not positive')
      const m = await method(r.payer.methodRef)
      if (!m || m.customer_ref !== r.payer.customerRef) throw new PaymentRequestRefusedError('unknown_method', `no method ${r.payer.methodRef} for customer ${r.payer.customerRef}`)
      if (m.state !== 'verified') throw new PaymentRequestRefusedError('method_not_verified', `method ${r.payer.methodRef} is ${m.state}`)
      if (!(await payee(r.payee.accountRef))) throw new PaymentRequestRefusedError('unknown_payee', `no payee account ${r.payee.accountRef}`)

      const outcome = collectOutcomeFor(m.last4)
      const collectState = outcome === 'collected' ? 'collected' : outcome === 'requires_action' ? 'pending' : 'failed'
      const at = nowIso()
      const amount = money6(r.amount)
      await sql()`
        INSERT INTO mock.payment (id, idempotency_key, buyer_account, amount, currency, ref, state, collected_at,
                                  collect_state, pending_why, failure_code, processor, payer_customer, payer_method, payee_account)
        VALUES (${paymentId}, ${r.idempotencyKey}, ${r.payer.customerRef}, ${amount}, ${r.currency}, ${r.ref}, 'collected', ${at}::timestamptz,
                ${collectState}, ${outcome === 'requires_action' ? 'requires_action' : null},
                ${collectState === 'failed' ? outcome : null}, ${r.payer.processor}, ${r.payer.customerRef}, ${r.payer.methodRef}, ${r.payee.accountRef})
        ON CONFLICT (idempotency_key) DO NOTHING
      `
      if (collectState === 'collected') await recordTx(paymentId, 'collect', amount, r.currency, at, r.ref, r.payee.accountRef)
      const row = await load(paymentId)
      return resultOf(row!)
    },

    async paymentStatus(paymentId) {
      const row = await load(paymentId)
      if (!row) throw new PaymentRequestRefusedError('unknown_payment', `no payment ${paymentId}`)
      return resultOf(row)
    },

    async actionLink(r) {
      const row = await load(r.paymentId)
      if (!row) throw new PaymentRequestRefusedError('unknown_payment', `no payment ${r.paymentId}`)
      return { url: mockHostedUrl('payment-action', r.paymentId, r.returnUrl), expiresAt: addDaysToIsoZ(normaliseZ(nowIso()), LINK_TTL_DAYS) }
    },

    async completePaymentAction(paymentId, outcome) {
      const row = await load(paymentId)
      if (!row) throw new PaymentRequestRefusedError('unknown_payment', `no payment ${paymentId}`)
      if (row.collect_state !== 'pending') return resultOf(row)
      const at = nowIso()
      if (outcome === 'complete') {
        await sql()`
          UPDATE mock.payment SET collect_state = 'collected', pending_why = NULL, collected_at = ${at}::timestamptz
           WHERE id = ${paymentId} AND collect_state = 'pending'
        `
        await recordTx(paymentId, 'collect', row.amount, row.currency, at, row.ref, row.payee_account)
      } else {
        await sql()`
          UPDATE mock.payment SET collect_state = 'failed', pending_why = NULL, failure_code = 'authentication_required'
           WHERE id = ${paymentId} AND collect_state = 'pending'
        `
      }
      return resultOf((await load(paymentId))!)
    },

    async release(r) {
      const at = nowIso()
      const p = await load(r.paymentId)
      if (!p) throw new PayoutRefusedError('unknown_payment', `release refused: no payment ${r.paymentId}`)
      if (p.refund_id) throw new PayoutRefusedError('refunded', `release refused: payment ${r.paymentId} was refunded`)
      // Idempotent: a released payment replays its release.
      if (p.payout_id && p.paid_at_z) return { releaseId: p.payout_id, at: p.paid_at_z, state: p.release_state ?? 'released' }
      if (p.collect_state !== 'collected') throw new PayoutRefusedError('not_collected', `release refused: payment ${r.paymentId} is ${p.collect_state}`)
      // Invariant 2. This refusal is the demonstration, not an error path to be smoothed.
      if (payoutRefusedForDeadline(r.deadline, at)) {
        throw new PayoutRefusedError('past_deadline', `release refused: the 28-day payout deadline (${normaliseZ(r.deadline)}) has passed at ${normaliseZ(at)} — 03 §5 / 20 §3, Invariant 2`)
      }
      if (holdIsActive(p.hold_until_z, at)) throw new PayoutRefusedError('hold_active', `release refused: a hold is active until ${p.hold_until_z}`)
      const account = await payee(r.payee.accountRef)
      if (!account || !account.payouts_enabled) throw new PayoutRefusedError('payee_payouts_disabled', `release refused: payouts are not enabled on ${r.payee.accountRef}`)
      const releaseId = mockId('release', r.idempotencyKey)
      const amount = money6(r.amount)
      await sql()`
        UPDATE mock.payment
           SET state = 'paid_out', payout_id = ${releaseId}::uuid, paid_at = ${at}::timestamptz, release_state = 'released',
               seller_account = ${r.payee.accountRef}, payee_account = ${r.payee.accountRef}, deadline = ${normaliseZ(r.deadline)}::timestamptz
         WHERE id = ${r.paymentId} AND payout_id IS NULL
      `
      // The recon joins the legs on the slice's business ref, never on a processor id.
      await recordTx(r.paymentId, 'payout', amount, r.currency, at, p.ref, r.payee.accountRef)
      return { releaseId, at, state: 'released' }
    },

    async refund(r) {
      const p = await load(r.paymentId)
      if (!p) throw new PaymentRequestRefusedError('unknown_payment', `refund refused: no payment ${r.paymentId}`)
      const full = new Decimal(p.amount)
      const amount = r.amount === undefined ? full : dec(r.amount)
      if (!amount.gt(0) || amount.gt(full)) throw new PaymentRequestRefusedError('refund_exceeds_payment', 'refund refused: the amount is not within the payment')
      const at = nowIso()
      const fallbackId = mockId('refund', r.idempotencyKey)
      const rows = await sql()<{ refund_id: string; refund_amount: string }[]>`
        UPDATE mock.payment
           SET state = 'refunded',
               refund_id = coalesce(refund_id, ${fallbackId}::uuid),
               refunded_at = coalesce(refunded_at, ${at}::timestamptz),
               refund_reason = coalesce(refund_reason, ${r.reason}),
               refund_amount = coalesce(refund_amount, ${money6(amount)})
         WHERE id = ${r.paymentId}
        RETURNING refund_id::text AS refund_id, refund_amount::text AS refund_amount
      `
      const row = rows[0]!
      if (p.collect_state === 'collected') await recordTx(r.paymentId, 'refund', row.refund_amount, p.currency, at, `${p.ref}:${r.reason}`, p.payee_account)
      return { refundId: row.refund_id, state: 'refunded' }
    },

    async balanceTransactions(r) {
      let afterAt = '0001-01-01T00:00:00.000Z'
      let afterId = '00000000-0000-0000-0000-000000000000'
      if (r.cursor) {
        const [a, i] = Buffer.from(r.cursor, 'base64url').toString('utf8').split('|')
        if (a && i) {
          afterAt = a
          afterId = i
        }
      }
      const rows = await sql().unsafe<{ id: string; kind: BalanceTx['kind']; amount: string; currency: string; at_z: string; ref: string; account_ref: string | null }[]>(
        `SELECT id::text AS id, kind, amount::text AS amount, currency, ${Z('at')} AS at_z, ref, account_ref
           FROM mock.balance_tx
          WHERE at >= $1::timestamptz AND at <= $2::timestamptz
            AND (at, id) > ($3::timestamptz, $4::uuid)
            AND ($5::text IS NULL OR account_ref = $5::text)
          ORDER BY at, id
          LIMIT ${PAGE + 1}`,
        [normaliseZ(r.from), normaliseZ(r.to), afterAt, afterId, r.accountRef ?? null],
      )
      const page = rows.slice(0, PAGE)
      const last = page[page.length - 1]
      const nextCursor = rows.length > PAGE && last ? Buffer.from(`${last.at_z}|${last.id}`, 'utf8').toString('base64url') : null
      return {
        txns: page.map((t) => ({ id: t.id, kind: t.kind, amount: dec(t.amount), currency: t.currency, at: t.at_z, ref: t.ref, ...(t.account_ref ? { accountRef: t.account_ref } : {}) })),
        nextCursor,
      }
    },
  }
}
