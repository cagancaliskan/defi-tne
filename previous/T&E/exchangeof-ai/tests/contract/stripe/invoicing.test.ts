/* The Stripe Invoicing contract — the USD issuer (Round 4 · Part 3 · Stage A, lane L9; CONNECT LIST row 21; ADR-0017 §3
   decision 12).

   Stage A has no Stripe account (F22/F23), so the fixtures are HAND-WRITTEN from Stripe's public API reference (their
   `source` says SYNTHETIC) and replayed through adapters/shared/http.ts exactly as a recording would be: the allowlist
   applies, nothing reaches the network, an unrecorded request throws. The issuer is built with `stripeInvoicingFetch` —
   the send stage G wires in place of `notBuiltSend` — so what is held here is what stage G switches on:
     · REQUEST SHAPE: Bearer auth, form-encoded bodies, an Idempotency-Key per write derived from the invoice's key,
       send_invoice with automatic tax only when STRIPE_TAX_ENABLED, the amount in cents, the customer found by tenant;
     · MAPPING: finalised → issued with Stripe's number and `stripe:in_…`; Stripe Tax's `total_taxes` → taxCharged;
     · RETRY: an invoice already made for the key is found (metadata) and neither re-created nor mailed twice;
     · ERROR MAPPING: 401 → VendorHttpError (not retryable);
     · REPLAY SAMENESS. */
import { describe, expect, it } from 'vitest'

import { VendorHttpError } from '@/adapters/errors'
import { createStripeIssuer, stripeInvoicingFetch } from '@/adapters/real/invoicing/stripe'
import { dec } from '@/domain/decimal'
import { loadFixture } from '../_harness/fixture'
import { replayFixture } from '../_harness/replay'
import { CONTRACT_CUSTOMER, CONTRACT_INVOICE_KEY } from './scenarios'

const ENV = { APP_ENV: 'staging', STRIPE_SECRET_KEY: 'sk_test_contract' }

async function replay<T>(scenario: string, run: () => Promise<T>) {
  const r = replayFixture(loadFixture('stripe', scenario))
  try {
    const out = await run()
    r.assertAllConsumed()
    return { out, sent: r.sent }
  } finally {
    r.done()
  }
}

const issue = (env: Record<string, string>, amount: string) => {
  const stripe = createStripeIssuer({ env, send: stripeInvoicingFetch(env) })
  return stripe.issue({ idempotencyKey: CONTRACT_INVOICE_KEY, customer: CONTRACT_CUSTOMER, lines: [{ label: 'T&E buyer fee', amount: dec(amount) }], description: 'T&E fee' })
}
const form = (body: string | null) => Object.fromEntries(new URLSearchParams(body ?? ''))

describe('stripe invoicing — the hand-written replay (stage A; recorded in stage G)', () => {
  it('a US party: customer made once per tenant, a send_invoice invoice with one line in cents, finalised, mailed', async () => {
    const run = async () => {
      const out = await issue(ENV, '120.00')
      const doc = await createStripeIssuer({ env: ENV, send: stripeInvoicingFetch(ENV) }).document(out.providerRef)
      return { out, doc }
    }
    const a = await replay('invoice-us', run)
    expect(a.out.out).toEqual({ invoiceId: 'stripe:in_TEcontract1', number: 'TEUS-0001', state: 'issued', providerRef: 'in_TEcontract1', einvoice: null })
    expect(a.out.doc).toMatchObject({ state: 'issued', number: 'TEUS-0001', pdf: null })
    const [search, , customer, invoice, item, finalize, send] = a.sent
    expect(search!.headers.authorization).toBe('Bearer sk_test_contract')
    expect(new URL(search!.url).searchParams.get('query')).toBe(`metadata['te_invoice_key']:'${CONTRACT_INVOICE_KEY}'`)
    expect(form(customer!.body)).toMatchObject({ name: 'Northwind Systems Inc', 'metadata[te_tenant]': CONTRACT_CUSTOMER.tenantId, 'tax_id_data[0][type]': 'us_ein' })
    expect(customer!.headers['idempotency-key']).toBe(`invoice-customer:${CONTRACT_CUSTOMER.tenantId}`)
    expect(form(invoice!.body)).toMatchObject({ customer: 'cus_TEcontract1', collection_method: 'send_invoice', currency: 'usd', auto_advance: 'false', 'automatic_tax[enabled]': 'false', 'metadata[te_invoice_key]': CONTRACT_INVOICE_KEY })
    expect(invoice!.headers['idempotency-key']).toBe(`${CONTRACT_INVOICE_KEY}:invoice`)
    expect(form(item!.body)).toMatchObject({ invoice: 'in_TEcontract1', amount: '12000', currency: 'usd' })
    expect(form(item!.body).tax_behavior).toBeUndefined()
    expect(item!.headers['idempotency-key']).toBe(`${CONTRACT_INVOICE_KEY}:line:0`)
    expect(finalize!.headers['idempotency-key']).toBe(`${CONTRACT_INVOICE_KEY}:finalize`)
    expect(send!.url).toBe('https://api.stripe.com/v1/invoices/in_TEcontract1/send')
    // Replay sameness.
    const b = await replay('invoice-us', run)
    expect(b.out).toEqual(a.out)
  })

  it('a retry finds the invoice by its key: nothing is created and nothing is mailed twice', async () => {
    const { out, sent } = await replay('invoice-found', () => issue(ENV, '120.00'))
    expect(out).toMatchObject({ state: 'issued', number: 'TEUS-0001', providerRef: 'in_TEcontract1' })
    expect(sent).toHaveLength(1)
  })

  it('Stripe Tax on: automatic tax asked, the line is tax-exclusive, and what Stripe charged comes back', async () => {
    const env = { ...ENV, STRIPE_TAX_ENABLED: 'true' }
    const { out, sent } = await replay('invoice-stripe-tax', () => issue(env, '100.00'))
    expect(out.taxCharged?.toString()).toBe('8.88')
    expect(form(sent[2]!.body)['automatic_tax[enabled]']).toBe('true')
    expect(form(sent[3]!.body).tax_behavior).toBe('exclusive')
  })

  it('a refused key is a VendorHttpError that is not retried', async () => {
    const r = replayFixture(loadFixture('stripe', 'invoice-unauthorised'))
    try {
      const e = await issue(ENV, '120.00').catch((x: unknown) => x)
      expect(e).toBeInstanceOf(VendorHttpError)
      expect(e).toMatchObject({ status: 401, retryable: false })
      r.assertAllConsumed()
    } finally {
      r.done()
    }
  })
})
