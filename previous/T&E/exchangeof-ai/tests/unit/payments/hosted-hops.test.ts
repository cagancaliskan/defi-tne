/* The hosted hops (Round 4 · Part 3 · Stage A, lane L3b): the real adapter's request shapes and answer mappings for
   the payee's onboarding, the payer's method and the payer's own step (adapters/real/payments.ts "the hosted hops"),
   the processor a hop opens at (lib/payments/processor.ts), the pure rules of the payout writer (lib/payments/payee.ts
   `tm4Of`, `sameDestination`), and the doors' refusals that come before anything is read.

   No database and no network: every built request is checked against the ONE allowlist (adapters/shared/http.ts
   `egressRefusal`), and the adapter itself answers AdapterNotBuiltError until stage F without sending anything. */
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({ getPathname: ({ locale, href }: { locale: string; href: string }) => `/${locale}${href}` }))

import { AdapterNotBuiltError, PaymentRequestRefusedError } from '@/adapters/errors'
import {
  createRealPayments,
  ibanRef,
  iyzicoCheckoutFormDetailRequest,
  iyzicoPayeeStatusOf,
  iyzicoSetupSessionOf,
  iyzicoSubMerchantDetailRequest,
  iyzicoSubMerchantRequest,
  stripeAccountLinkRequest,
  stripeAccountRequest,
  stripeActionConfirmRequest,
  stripeActionUrlOf,
  stripeCheckoutSessionRequest,
  stripeCheckoutSetupRequest,
  stripeCreateAccountRequest,
  stripeCreateCustomerRequest,
  stripeMethodStatusOf,
  stripeOwns,
  stripePayeeStatusOf,
  stripePaymentMethodRequest,
  stripeSetupSessionOf,
  withReturnQuery,
  type VendorRequest,
} from '@/adapters/real/payments'
import { egressRefusal } from '@/adapters/shared/http'
import { METHODS_AT, brandOf, payeeProcessorFor, payerProcessorFor } from '@/lib/payments/processor'

const ENV = { APP_ENV: 'staging' }
const allowed = (r: VendorRequest) => egressRefusal(r.vendor, r.method, r.url, ENV)
const form = (r: VendorRequest) => Object.fromEntries(new URLSearchParams(r.body ?? ''))

describe('where a hop opens (lib/payments/processor.ts)', () => {
  it('a payee is paid by iyzico when Turkish, by Stripe Connect otherwise; a payer from Settings goes by its own residency', () => {
    expect(payeeProcessorFor('TR')).toBe('iyzico')
    expect(payeeProcessorFor(' tr ')).toBe('iyzico')
    expect(payeeProcessorFor('US')).toBe('stripe')
    expect(payeeProcessorFor(null)).toBe('stripe')
    expect(payerProcessorFor('TR')).toBe('iyzico')
    expect(payerProcessorFor('GB')).toBe('stripe')
  })

  it('Stripe\'s page takes cards and US bank debit; iyzico\'s stores a card; a bank debit reads "ach"', () => {
    expect(METHODS_AT.stripe).toEqual(['card', 'bank_debit'])
    expect(METHODS_AT.iyzico).toEqual(['card'])
    expect(brandOf('bank_debit', undefined)).toBe('ach')
    expect(brandOf('card', 'Visa')).toBe('visa')
    expect(brandOf('card', null)).toBeNull()
  })
})

describe('Stripe: the payee\'s Express onboarding (Account Links)', () => {
  it('an Express account with a MANUAL payout schedule, under its own key; a single-use link back to /back', () => {
    const acct = stripeCreateAccountRequest({ idempotencyKey: 'payee:t1:stripe', tenantId: 't1', country: 'us', email: 'owner@example.com' })
    expect(allowed(acct)).toBeNull()
    expect(acct).toMatchObject({ vendor: 'stripe', method: 'POST', url: 'https://api.stripe.com/v1/accounts', idempotencyKey: 'payee:t1:stripe:account' })
    expect(form(acct)).toMatchObject({
      type: 'express',
      country: 'US',
      email: 'owner@example.com',
      'capabilities[transfers][requested]': 'true',
      'capabilities[card_payments][requested]': 'true',
      'settings[payouts][schedule][interval]': 'manual',
      'metadata[te_tenant]': 't1',
    })

    const link = stripeAccountLinkRequest({ accountRef: 'acct_1', returnUrl: 'https://app.example/en/back/payout-account', refreshUrl: 'https://app.example/en/go/payout-account', type: 'account_onboarding', linkKey: 'k-link' })
    expect(allowed(link)).toBeNull()
    expect(link.idempotencyKey).toBe('k-link')
    expect(form(link)).toEqual({
      account: 'acct_1',
      refresh_url: 'https://app.example/en/go/payout-account',
      return_url: 'https://app.example/en/back/payout-account?outcome=complete&ref=acct_1',
      type: 'account_onboarding',
    })
  })

  it('the account → PayeeStatus: the switch, what is due, and the default BANK account the processor verified', () => {
    expect(allowed(stripeAccountRequest('acct_1'))).toBeNull()
    expect(stripeAccountRequest('acct_1')).toMatchObject({ method: 'GET', url: 'https://api.stripe.com/v1/accounts/acct_1' })
    const status = stripePayeeStatusOf({
      id: 'acct_1',
      country: 'US',
      payouts_enabled: true,
      requirements: { currently_due: ['external_account'], past_due: ['external_account', 'tos_acceptance.date'] },
      external_accounts: {
        data: [
          { object: 'card', id: 'card_1', last4: '4242' },
          { object: 'bank_account', id: 'ba_old', last4: '1111', account_holder_name: 'Northwind Systems Inc', country: 'US', bank_name: 'Old Bank' },
          { object: 'bank_account', id: 'ba_1', last4: '6789', account_holder_name: 'Northwind Systems Inc', country: 'us', bank_name: 'STRIPE TEST BANK', default_for_currency: true },
        ],
      },
    })
    expect(status).toEqual({
      payoutsEnabled: true,
      requirementsDue: ['external_account', 'tos_acceptance.date'],
      externalAccount: { ref: 'ba_1', last4: '6789', holderName: 'Northwind Systems Inc', country: 'US', bankName: 'STRIPE TEST BANK' },
    })
    expect(stripePayeeStatusOf({ payouts_enabled: false })).toEqual({ payoutsEnabled: false, requirementsDue: [], externalAccount: null })
    expect(stripePayeeStatusOf({ external_accounts: { data: [{ object: 'bank_account', id: 'ba_x', last4: '12' }] } }).externalAccount, 'never a half-read account').toBeNull()
  })
})

describe('Stripe: the payer\'s method (Checkout mode=setup, cards and US bank debit)', () => {
  it('a platform Customer, then a setup session that stores the method and charges nothing', () => {
    const cus = stripeCreateCustomerRequest({ idempotencyKey: 'payment_method:r1', tenantId: 't1' })
    expect(allowed(cus)).toBeNull()
    expect(cus).toMatchObject({ url: 'https://api.stripe.com/v1/customers', idempotencyKey: 'payment_method:r1:customer' })

    const setup = stripeCheckoutSetupRequest({ idempotencyKey: 'payment_method:r1', customerRef: 'cus_1', methods: ['card', 'bank_debit', 'card'], returnUrl: 'https://app.example/en/back/payment-method', cancelUrl: 'https://app.example/en/back/payment-method' })
    expect(allowed(setup)).toBeNull()
    expect(setup.idempotencyKey).toBe('payment_method:r1')
    expect(form(setup)).toEqual({
      mode: 'setup',
      currency: 'usd',
      customer: 'cus_1',
      'payment_method_types[0]': 'card',
      'payment_method_types[1]': 'us_bank_account',
      success_url: 'https://app.example/en/back/payment-method?outcome=complete&ref={CHECKOUT_SESSION_ID}',
      cancel_url: 'https://app.example/en/back/payment-method?outcome=cancel',
      'metadata[te_operation]': 'payment_method:r1',
    })
    expect(() => stripeCheckoutSetupRequest({ idempotencyKey: 'k', customerRef: 'cus_1', methods: [], returnUrl: 'x', cancelUrl: 'x' })).toThrow(/at least one/)
  })

  it('the session → its method; the method → its state, kind, brand and last four', () => {
    const read = stripeCheckoutSessionRequest('cs_test_1')
    expect(allowed(read)).toBeNull()
    expect(read.url).toBe('https://api.stripe.com/v1/checkout/sessions/cs_test_1?expand%5B0%5D=setup_intent')
    expect(stripeSetupSessionOf({ status: 'complete', customer: 'cus_1', setup_intent: { id: 'seti_1', payment_method: 'pm_1' } })).toEqual({ state: 'complete', customerRef: 'cus_1', methodRef: 'pm_1' })
    expect(stripeSetupSessionOf({ status: 'complete', customer: 'cus_1', setup_intent: { payment_method: { id: 'pm_2' } } }).methodRef).toBe('pm_2')
    expect(stripeSetupSessionOf({ status: 'open', customer: 'cus_1', setup_intent: 'seti_1' })).toEqual({ state: 'open', customerRef: 'cus_1', methodRef: null })
    expect(stripeSetupSessionOf({ status: 'expired', customer: 'cus_1' }).state).toBe('expired')

    expect(allowed(stripePaymentMethodRequest('pm_1'))).toBeNull()
    expect(stripeMethodStatusOf({ type: 'card', card: { brand: 'visa', last4: '4242' } })).toEqual({ state: 'verified', kind: 'card', brand: 'visa', last4: '4242' })
    expect(stripeMethodStatusOf({ type: 'us_bank_account', us_bank_account: { last4: '6789', bank_name: 'STRIPE TEST BANK' } })).toEqual({ state: 'verified', kind: 'bank_debit', brand: 'ach', last4: '6789' })
    expect(stripeMethodStatusOf({ type: 'us_bank_account', us_bank_account: { last4: '6789', status_details: { blocked: { reason: 'debit_not_authorized' } } } }).state).toBe('failed')
  })
})

describe('Stripe: the payer\'s own step (3-D Secure) is a page reached by navigation', () => {
  it('the intent is confirmed again with a return URL and no SDK, on its connected account; the answer is the redirect', () => {
    const r = stripeActionConfirmRequest({ paymentId: 'acct_1/pi_1', returnUrl: 'https://app.example/en/back/payment-action', linkKey: 'k' })
    expect(allowed(r)).toBeNull()
    expect(r).toMatchObject({ url: 'https://api.stripe.com/v1/payment_intents/pi_1/confirm', headers: expect.objectContaining({ 'Stripe-Account': 'acct_1' }), idempotencyKey: 'k' })
    expect(form(r)).toEqual({ return_url: 'https://app.example/en/back/payment-action?ref=acct_1%2Fpi_1', use_stripe_sdk: 'false' })
    expect(stripeActionUrlOf({ next_action: { type: 'redirect_to_url', redirect_to_url: { url: 'https://hooks.stripe.com/3d_secure_2/x' } } })).toBe('https://hooks.stripe.com/3d_secure_2/x')
    expect(stripeActionUrlOf({ status: 'succeeded' })).toBeNull()
  })
})

describe('iyzico: a sub-merchant from an IBAN, and the checkout form\'s stored card', () => {
  it('the IBAN is reduced to a reference and four digits, never kept; a malformed one is refused', () => {
    const a = ibanRef('TR33 0006 1005 1978 6457 8413 26')
    expect(a.last4).toBe('1326')
    expect(a.ref).toMatch(/^iban_[0-9a-f]{24}$/)
    expect(ibanRef('tr330006100519786457841326').ref).toBe(a.ref)
    expect(() => ibanRef('not an iban')).toThrow(PaymentRequestRefusedError)
  })

  it('the sub-merchant is created and read by our external id; the answer\'s IBAN never leaves the mapping', () => {
    const create = iyzicoSubMerchantRequest({ idempotencyKey: 'payee:t1:iyzico', tenantId: 't1', iban: 'TR330006100519786457841326', legalName: 'Anadolu Enerji A.Ş.', email: 'o@example.com', type: 'LIMITED_OR_JOINT_STOCK_COMPANY' }, ENV)
    expect(allowed(create)).toBeNull()
    expect(JSON.parse(create.body as string)).toMatchObject({ conversationId: 'payee:t1:iyzico', subMerchantExternalId: 't1', subMerchantType: 'LIMITED_OR_JOINT_STOCK_COMPANY', legalCompanyTitle: 'Anadolu Enerji A.Ş.', currency: 'TRY' })
    expect(allowed(iyzicoSubMerchantDetailRequest('t1', ENV))).toBeNull()
    const status = iyzicoPayeeStatusOf({ status: 'success', subMerchantKey: 'smk_1', iban: 'TR330006100519786457841326', legalCompanyTitle: 'Anadolu Enerji A.Ş.' })
    expect(status).toEqual({ payoutsEnabled: true, requirementsDue: [], externalAccount: { ref: ibanRef('TR330006100519786457841326').ref, last4: '1326', holderName: 'Anadolu Enerji A.Ş.', country: 'TR', bankName: '' } })
    expect(JSON.stringify(status)).not.toContain('TR330006')
    expect(iyzicoPayeeStatusOf({ status: 'failure' })).toEqual({ payoutsEnabled: false, requirementsDue: ['sub_merchant'], externalAccount: null })
  })

  it('the checkout form\'s detail → the stored card (cardUserKey, cardToken)', () => {
    expect(allowed(iyzicoCheckoutFormDetailRequest('tok_1', ENV))).toBeNull()
    expect(iyzicoSetupSessionOf({ status: 'success', cardUserKey: 'cuk_1', cardToken: 'ct_1' })).toEqual({ state: 'complete', customerRef: 'cuk_1', methodRef: 'ct_1' })
    expect(iyzicoSetupSessionOf({ status: 'failure' })).toEqual({ state: 'open', customerRef: '', methodRef: null })
  })
})

describe('the real adapter until stage F: shapes built, nothing sent', () => {
  it('every hosted hop answers AdapterNotBuiltError — never a network call', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const pay = createRealPayments(ENV)
    const hops: Promise<unknown>[] = [
      pay.onboardPayee({ tenantId: 't1', processor: 'stripe', country: 'US', returnUrl: 'https://app.example/en/back/payout-account', refreshUrl: 'https://app.example/en/go/payout-account', idempotencyKey: 'k' }),
      pay.onboardPayee({ tenantId: 't1', processor: 'stripe', country: 'US', returnUrl: 'https://app.example/en/back/payout-account', refreshUrl: 'https://app.example/en/go/payout-account', idempotencyKey: 'k', accountRef: 'acct_1' }),
      pay.onboardPayee({ tenantId: 't1', processor: 'iyzico', country: 'TR', returnUrl: 'x', refreshUrl: 'x', idempotencyKey: 'k', prefill: { iban: 'TR330006100519786457841326', legalName: 'A' } }),
      pay.payeeStatus('acct_1'),
      pay.payeeStatus('smk_1'),
      pay.addPaymentMethod({ tenantId: 't1', processor: 'stripe', methods: ['card'], returnUrl: 'https://app.example/en/back/payment-method', cancelUrl: 'https://app.example/en/back/payment-method', idempotencyKey: 'k' }),
      pay.addPaymentMethod({ tenantId: 't1', processor: 'iyzico', methods: ['card'], returnUrl: 'x', cancelUrl: 'x', idempotencyKey: 'k' }),
      pay.setupSessionStatus('cs_test_1'),
      pay.setupSessionStatus('tok_1'),
      pay.paymentMethodStatus('pm_1'),
      pay.paymentMethodStatus('ct_1'),
      pay.actionLink({ paymentId: 'acct_1/pi_1', returnUrl: 'https://app.example/en/back/payment-action' }),
      pay.actionLink({ paymentId: 'p1/t1', returnUrl: 'https://app.example/en/back/payment-action' }),
    ]
    for (const h of hops) await expect(h).rejects.toBeInstanceOf(AdapterNotBuiltError)
    // iyzico onboards only from an IBAN the payee gave.
    await expect(pay.onboardPayee({ tenantId: 't1', processor: 'iyzico', country: 'TR', returnUrl: 'x', refreshUrl: 'x', idempotencyKey: 'k' })).rejects.toBeInstanceOf(PaymentRequestRefusedError)
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('a reference names its processor by its own prefix', () => {
    for (const r of ['acct_1', 'cs_test_1', 'pm_1', 'ba_1', 'seti_1']) expect(stripeOwns(r), r).toBe(true)
    for (const r of ['smk_1', 'tok_1', 'ct_1', 'iban_abc']) expect(stripeOwns(r), r).toBe(false)
  })

  it('a return URL keeps its own query and Stripe\'s template stays literal', () => {
    expect(withReturnQuery('https://a.example/en/back/x?k=1', { outcome: 'cancel' })).toBe('https://a.example/en/back/x?k=1&outcome=cancel')
    expect(withReturnQuery('https://a.example/en/back/x', { ref: '{CHECKOUT_SESSION_ID}' })).toBe('https://a.example/en/back/x?ref={CHECKOUT_SESSION_ID}')
  })
})
