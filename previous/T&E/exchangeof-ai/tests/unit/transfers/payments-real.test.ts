/* adapters/real/payments.ts — the request shapes of the real money calls (Round 4 · Part 3 · Stage A, lane L3a; the
   network is stage F's, lane L3c). Pure: every request is on a route adapters/shared/http.ts allows, carries the
   operation's key, moves whole cents only, and never names a key; every call answers AdapterNotBuiltError until stage F. */
import { describe, expect, it } from 'vitest'

import { AdapterNotBuiltError } from '@/adapters/errors'
import { createRealPayments, iyzicoCollectRequest, iyzicoRefundRequest, iyzicoReleaseRequest, joinRef, minorUnits, splitRef, stripeCloneMethodRequest, stripeCollectRequest, stripeForm, stripeRefundRequest, stripeReleaseRequest, type VendorRequest } from '@/adapters/real/payments'
import { egressRefusal } from '@/adapters/shared/http'
import { dec } from '@/domain/decimal'

const payer = { processor: 'stripe' as const, customerRef: 'cus_1', methodRef: 'pm_1' }
const payee = { processor: 'stripe' as const, accountRef: 'acct_9' }
const ENV = { IYZICO_BASE_URL: 'https://sandbox-api.iyzipay.com', APP_ENV: 'staging' }

const allowed = (r: VendorRequest) => egressRefusal(r.vendor, r.method, r.url, ENV)

describe('amounts', () => {
  it('minor units are whole cents, never rounded', () => {
    expect(minorUnits(dec('6000.00'), 'USD')).toBe('600000')
    expect(minorUnits('12.5', 'TRY')).toBe('1250')
    expect(() => minorUnits('0.005', 'USD')).toThrow(/whole number of cents/)
    expect(() => minorUnits('0', 'USD')).toThrow(/positive/)
    expect(() => minorUnits('1', 'EUR')).toThrow(/no minor unit/)
  })

  it('Stripe form encoding brackets nested keys', () => {
    expect(stripeForm({ a: '1', metadata: { te_operation: 'collect:x:1' }, skip: undefined })).toBe('a=1&metadata%5Bte_operation%5D=collect%3Ax%3A1')
  })

  it('ids carry their account', () => {
    expect(splitRef(joinRef('acct_9', 'pi_3'))).toEqual({ account: 'acct_9', object: 'pi_3' })
    expect(() => splitRef('pi_3')).toThrow()
  })
})

describe('Stripe Connect: a direct charge on the payee account', () => {
  it('collect clones the method then confirms an off-session PaymentIntent on the connected account, keyed', () => {
    const clone = stripeCloneMethodRequest({ idempotencyKey: 'collect:s:1', payer, payee })
    expect(clone.headers['Stripe-Account']).toBe('acct_9')
    expect(clone.idempotencyKey).toBe('collect:s:1:pm')
    const pi = stripeCollectRequest({ idempotencyKey: 'collect:s:1', payee, clonedMethodRef: 'pm_clone', amount: '6000', currency: 'USD', ref: 'slice:s' })
    expect(pi.url).toBe('https://api.stripe.com/v1/payment_intents')
    expect(pi.body).toContain('amount=600000')
    expect(pi.body).toContain('off_session=true')
    expect(pi.body).toContain('confirm=true')
    expect(pi.body).toContain(encodeURIComponent('metadata[te_operation]') + '=' + encodeURIComponent('collect:s:1'))
    expect(pi.body).not.toMatch(/application_fee/)
    expect(pi.idempotencyKey).toBe('collect:s:1')
    for (const r of [clone, pi]) expect(allowed(r)).toBeNull()
  })

  it('release is a manual payout of the whole amount; a refund names the payment on its account', () => {
    const payout = stripeReleaseRequest({ idempotencyKey: 'release:t:1', paymentId: 'acct_9/pi_3', payee, amount: '6000', currency: 'USD' })
    expect(payout.url).toBe('https://api.stripe.com/v1/payouts')
    expect(payout.body).toContain('amount=600000')
    const refund = stripeRefundRequest({ idempotencyKey: 'refund:t:1', paymentId: 'acct_9/pi_3', reason: 'expired' })
    expect(refund.headers['Stripe-Account']).toBe('acct_9')
    expect(refund.body).toContain('payment_intent=pi_3')
    expect(refund.body).not.toContain('amount=')
    for (const r of [payout, refund]) expect(allowed(r)).toBeNull()
  })
})

describe('iyzico marketplace: one item per sub-merchant, approved to release', () => {
  it('collect charges the stored card for the sub-merchant at the full price, no commission', () => {
    const r = iyzicoCollectRequest({ idempotencyKey: 'collect:s:1', payer: { ...payer, processor: 'iyzico' }, payee: { processor: 'iyzico', accountRef: 'sm_1' }, amount: '4000', currency: 'TRY', ref: 'slice:s' }, ENV)
    const body = JSON.parse(r.body as string)
    expect(body.conversationId).toBe('collect:s:1')
    expect(body.price).toBe('4000.00')
    expect(body.basketItems[0]).toMatchObject({ subMerchantKey: 'sm_1', subMerchantPrice: '4000.00', price: '4000.00' })
    expect(allowed(r)).toBeNull()
  })

  it('release approves the item; a full refund cancels the payment, a partial one refunds the item', () => {
    expect(allowed(iyzicoReleaseRequest({ idempotencyKey: 'release:t:1', paymentId: '111/222' }, ENV))).toBeNull()
    const cancel = iyzicoRefundRequest({ idempotencyKey: 'refund:t:1', paymentId: '111/222', currency: 'TRY' }, ENV)
    expect(cancel.url.endsWith('/payment/cancel')).toBe(true)
    expect(JSON.parse(cancel.body as string).paymentId).toBe('111')
    const part = iyzicoRefundRequest({ idempotencyKey: 'refund:t:2', paymentId: '111/222', amount: '10', currency: 'TRY' }, ENV)
    expect(JSON.parse(part.body as string)).toMatchObject({ paymentTransactionId: '222', price: '10.00' })
    for (const r of [cancel, part]) expect(allowed(r)).toBeNull()
  })
})

describe('stage A: no network', () => {
  it('every call answers AdapterNotBuiltError naming the switch', async () => {
    const p = createRealPayments(ENV)
    const calls = [
      p.collect({ idempotencyKey: 'k', payer, payee, amount: dec('1'), currency: 'USD', ref: 'slice:x', offSession: true }),
      p.release({ idempotencyKey: 'k', paymentId: 'acct_9/pi_1', payee, amount: dec('1'), currency: 'USD', deadline: '2026-10-01T00:00:00.000Z' }),
      p.refund({ idempotencyKey: 'k', paymentId: 'acct_9/pi_1', reason: 'expired' }),
      p.paymentStatus('acct_9/pi_1'),
      p.balanceTransactions({ from: '2026-09-01T00:00:00.000Z', to: '2026-09-02T00:00:00.000Z' }),
      p.payeeStatus('acct_9'),
    ]
    for (const c of calls) await expect(c).rejects.toBeInstanceOf(AdapterNotBuiltError)
  })
})
