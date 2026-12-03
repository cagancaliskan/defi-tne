/* The USD issuer: Stripe Invoicing (Round 4 · Part 3 · Stage A, lane L9; ADR-0017 §3 decision 12; CONNECT LIST row 21).

   T&E's US entity invoices every non-TR party (Invariant 7) through Stripe Invoicing with `collection_method =
   send_invoice`: Stripe mails the invoice to the billing address and the party pays it on Stripe's hosted invoice page
   (a page reached by the link in Stripe's own mail — never embedded, never from our browser; ADR-0017 decision 2).
   Stripe Tax computes the tax only when `STRIPE_TAX_ENABLED` is on (domain/fees/tax.ts `us_stripe_tax`); otherwise the
   invoice carries no tax (`us_none`).

   THE CALLS, in order, each a POST with its own Idempotency-Key derived from the invoice's key (`fee:<assessment>:<side>`
   or `desk.fee_invoice:<deal>:<recovered>`), so a retry is the same request at Stripe (keys live 24 h at Stripe; the
   invoice's `metadata[te_invoice_key]` is the durable dedupe, read first):
     0. GET  /v1/invoices/search?query=metadata['te_invoice_key']:'<key>'     — an invoice already made for this key
     1. GET  /v1/customers/search?query=metadata['te_tenant']:'<tenant>'       — the party's Stripe customer, or
        POST /v1/customers                                                     — created once per tenant
     2. POST /v1/invoices          collection_method=send_invoice, auto_advance=false, automatic_tax[enabled]
     3. POST /v1/invoiceitems      one per line, `invoice=<id>`, amount in cents, tax_behavior=exclusive
     4. POST /v1/invoices/<id>/finalize
     5. POST /v1/invoices/<id>/send
   Answer: `in_…` (the provider ref), the invoice `number` Stripe assigned at finalisation, and under Stripe Tax what it
   charged (`total_taxes`, cents). The PDF (`invoice_pdf`) lives on Stripe's file host, which the allowlist does not
   carry yet: `document()` answers the number and no PDF until stage G adds that host with its proof.

   STAGE A. Every request is built and unit-tested (tests/unit/invoicing/stripe.test.ts) and replayed from hand-written
   fixtures (tests/contract/stripe/, source SYNTHETIC); the send is `notBuiltSend` → AdapterNotBuiltError until stage G
   (F23), which swaps ONE line (`STAGE_G_SEND` → `stripeInvoicingFetch`) and records the scenarios against Stripe's test
   mode. First drafts to confirm then: the search query syntax for metadata, `total_taxes` vs the older `tax` field,
   `days_until_due` (a founder term, below), and whether Stripe's file host is added for the PDF. */
import { AdapterNotBuiltError } from '@/adapters/errors'
import { assertKeyMode } from '@/adapters/shared/key-mode'
import { vendorFetch, vendorHttpError } from '@/adapters/shared/http'
import type { InvoiceCustomer, InvoiceDocument, InvoiceIssued, InvoiceLine } from '@/adapters/types'
import { Decimal, dec } from '@/domain/decimal'
import { stripeTaxEnabled } from '@/lib/invoicing/stripe-tax'

type Env = Readonly<Record<string, string | undefined>>

export const STRIPE_API = 'https://api.stripe.com'

/** Days a Stripe invoice gives the party to pay. [FOUNDER INPUT — pending the founder's line, F9] A payment term is a
 *  commercial decision, not a vendor default; 30 is the draft the accountant reviews before stage G. */
export const STRIPE_DAYS_UNTIL_DUE = 30

export type StripeRequest = { method: 'GET' | 'POST'; path: string; form: Record<string, string> | null; idempotencyKey?: string }
export type StripeAnswer = { status: number; json: unknown; requestId: string | null }
export type StripeSend = (req: StripeRequest) => Promise<StripeAnswer>

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' ? (v as Obj) : {})
const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null)

export { stripeTaxEnabled }

/** A decimal amount in the currency's minor unit (cents). Refuses an amount that is not whole cents. Pure. */
export function toMinorUnits(amount: Decimal | string): string {
  const cents = dec(amount).times(100)
  if (!cents.isInteger()) throw new RangeError(`toMinorUnits: ${dec(amount).toString()} is not a whole number of cents`)
  return cents.toDecimalPlaces(0).toString()
}

/** Stripe's search query literal: single quotes and backslashes escaped. Pure. */
function q(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

// ── the requests (pure) ────────────────────────────────────────────────────────────────────────────────────────────

export function stripeInvoiceSearchRequest(key: string): StripeRequest {
  return { method: 'GET', path: `/v1/invoices/search?query=${encodeURIComponent(`metadata['te_invoice_key']:'${q(key)}'`)}`, form: null }
}

export function stripeCustomerSearchRequest(tenantId: string): StripeRequest {
  return { method: 'GET', path: `/v1/customers/search?query=${encodeURIComponent(`metadata['te_tenant']:'${q(tenantId)}'`)}`, form: null }
}

export function stripeCustomerCreateRequest(c: InvoiceCustomer): StripeRequest {
  const form: Record<string, string> = { name: c.name, 'metadata[te_tenant]': c.tenantId, preferred_locales: 'en' }
  if (c.email) form.email = c.email
  if (c.address) {
    const a = c.address
    if (a.line1) form['address[line1]'] = a.line1
    if (a.line2) form['address[line2]'] = a.line2
    if (a.city) form['address[city]'] = a.city
    if (a.postalCode) form['address[postal_code]'] = a.postalCode
    if (a.country) form['address[country]'] = a.country
  } else {
    form['address[country]'] = c.country
  }
  // A US company's EIN rides as Stripe's tax id, so it prints on the invoice.
  if (c.taxIdKind === 'ein' && c.taxId) {
    form['tax_id_data[0][type]'] = 'us_ein'
    form['tax_id_data[0][value]'] = c.taxId
  }
  return { method: 'POST', path: '/v1/customers', form, idempotencyKey: `invoice-customer:${c.tenantId}` }
}

export function stripeInvoiceCreateRequest(r: { customerId: string; key: string; description: string; stripeTax: boolean }): StripeRequest {
  return {
    method: 'POST',
    path: '/v1/invoices',
    form: {
      customer: r.customerId,
      collection_method: 'send_invoice',
      days_until_due: String(STRIPE_DAYS_UNTIL_DUE),
      currency: 'usd',
      auto_advance: 'false',
      pending_invoice_items_behavior: 'exclude',
      'automatic_tax[enabled]': r.stripeTax ? 'true' : 'false',
      description: r.description,
      'metadata[te_invoice_key]': r.key,
    },
    idempotencyKey: `${r.key}:invoice`,
  }
}

export function stripeInvoiceItemRequest(r: { customerId: string; invoiceId: string; line: InvoiceLine; key: string; index: number; stripeTax: boolean }): StripeRequest {
  return {
    method: 'POST',
    path: '/v1/invoiceitems',
    form: {
      customer: r.customerId,
      invoice: r.invoiceId,
      amount: toMinorUnits(r.line.amount),
      currency: 'usd',
      description: r.line.label,
      ...(r.stripeTax ? { tax_behavior: 'exclusive' } : {}),
      'metadata[te_invoice_key]': r.key,
    },
    idempotencyKey: `${r.key}:line:${r.index}`,
  }
}

export function stripeFinalizeRequest(invoiceId: string, key: string): StripeRequest {
  return { method: 'POST', path: `/v1/invoices/${invoiceId}/finalize`, form: { auto_advance: 'false' }, idempotencyKey: `${key}:finalize` }
}

export function stripeSendRequest(invoiceId: string, key: string): StripeRequest {
  return { method: 'POST', path: `/v1/invoices/${invoiceId}/send`, form: {}, idempotencyKey: `${key}:send` }
}

export function stripeInvoiceGetRequest(invoiceId: string): StripeRequest {
  return { method: 'GET', path: `/v1/invoices/${invoiceId}`, form: null }
}

// ── the answers (pure) ─────────────────────────────────────────────────────────────────────────────────────────────

/** The tax Stripe charged on an invoice, in currency units: `total_taxes[].amount` (cents), else the older `tax`. */
export function stripeTaxChargedOf(invoice: unknown): Decimal {
  const o = obj(invoice)
  const totals = Array.isArray(o.total_taxes) ? (o.total_taxes as unknown[]) : null
  if (totals) return totals.reduce<Decimal>((s, t) => s.plus(dec(String(obj(t).amount ?? 0))), new Decimal(0)).div(100)
  return typeof o.tax === 'number' ? dec(String(o.tax)).div(100) : new Decimal(0)
}

export function stripeIssuedOf(invoice: unknown, stripeTax: boolean): InvoiceIssued {
  const o = obj(invoice)
  const id = str(o.id)
  if (!id) throw vendorHttpError('stripe', { status: 502, requestId: null })
  const finalised = o.status === 'open' || o.status === 'paid'
  return {
    invoiceId: `stripe:${id}`,
    number: str(o.number) ?? '',
    state: finalised && str(o.number) ? 'issued' : 'pending',
    providerRef: id,
    einvoice: null,
    ...(stripeTax ? { taxCharged: stripeTaxChargedOf(o) } : {}),
  }
}

export function stripeDocumentOf(invoice: unknown, stripeTax: boolean): InvoiceDocument {
  const o = obj(invoice)
  const state: InvoiceDocument['state'] = o.status === 'open' || o.status === 'paid' ? 'issued' : o.status === 'void' || o.status === 'uncollectible' ? 'failed' : 'pending'
  return {
    state,
    number: str(o.number),
    einvoice: null,
    // invoice_pdf is on Stripe's file host, not in the allowlist until stage G (see the header).
    pdf: null,
    ...(state === 'failed' ? { failureCode: `stripe.invoice_${String(o.status)}` } : {}),
    ...(stripeTax ? { taxCharged: stripeTaxChargedOf(o) } : {}),
  }
}

// ── the send ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** The real send: the one network path, Bearer STRIPE_SECRET_KEY (the key-mode guard first), form-encoded. */
export function stripeInvoicingFetch(env: Env = process.env): StripeSend {
  return async (req) => {
    const key = (env.STRIPE_SECRET_KEY ?? '').trim()
    if (!key) throw new AdapterNotBuiltError('ADAPTER_INVOICING', 'real (STRIPE_SECRET_KEY is not set)')
    assertKeyMode('STRIPE_SECRET_KEY', key, env)
    const res = await vendorFetch({
      vendor: 'stripe',
      method: req.method,
      url: `${STRIPE_API}${req.path}`,
      headers: { authorization: `Bearer ${key}`, ...(req.form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) },
      ...(req.form ? { body: new URLSearchParams(req.form).toString() } : {}),
      ...(req.idempotencyKey ? { idempotencyKey: req.idempotencyKey } : {}),
    })
    let json: unknown = null
    try {
      json = res.bytes.length > 0 ? res.json() : null
    } catch {
      json = null
    }
    return { status: res.status, json, requestId: res.requestId }
  }
}

/** Stage A: refuse before the network. Stage G replaces `STAGE_G_SEND` with `stripeInvoicingFetch`. */
export const notBuiltSend: StripeSend = async () => {
  throw new AdapterNotBuiltError('ADAPTER_INVOICING', 'real (Stripe Invoicing is connected in stage G, F23)')
}
const STAGE_G_SEND: (env: Env) => StripeSend = () => notBuiltSend

// ── the issuer ─────────────────────────────────────────────────────────────────────────────────────────────────────

export type StripeIssuerDeps = { env?: Env; send?: StripeSend }

export function createStripeIssuer(deps: StripeIssuerDeps = {}) {
  const env = deps.env ?? process.env
  const send = deps.send ?? STAGE_G_SEND(env)
  const stripeTax = stripeTaxEnabled(env)

  async function call(req: StripeRequest): Promise<Obj> {
    const res = await send(req)
    if (res.status < 200 || res.status >= 300) throw vendorHttpError('stripe', res)
    return obj(res.json)
  }

  return {
    async issue(req: { idempotencyKey: string; customer: InvoiceCustomer; lines: InvoiceLine[]; description: string }): Promise<InvoiceIssued> {
      const key = req.idempotencyKey
      // 0. An invoice made for this key already (a retry after Stripe answered and we did not record it).
      const found = (await call(stripeInvoiceSearchRequest(key))).data
      let invoice = Array.isArray(found) && found.length > 0 ? obj(found[0]) : null
      if (!invoice) {
        // 1. The party's customer, once per tenant.
        const customers = (await call(stripeCustomerSearchRequest(req.customer.tenantId))).data
        const customerId = str(Array.isArray(customers) && customers.length > 0 ? obj(customers[0]).id : null) ?? str((await call(stripeCustomerCreateRequest(req.customer))).id)
        if (!customerId) throw vendorHttpError('stripe', { status: 502, requestId: null })
        // 2. The draft invoice, 3. its lines.
        invoice = await call(stripeInvoiceCreateRequest({ customerId, key, description: req.description, stripeTax }))
        const invoiceId = str(invoice.id)
        if (!invoiceId) throw vendorHttpError('stripe', { status: 502, requestId: null })
        for (const [index, line] of req.lines.entries()) await call(stripeInvoiceItemRequest({ customerId, invoiceId, line, key, index, stripeTax }))
      }
      const invoiceId = str(invoice.id) as string
      // 4. Finalise (Stripe numbers it and, under Stripe Tax, computes the tax), 5. mail it — both only for a draft:
      //    an invoice found already open was finalised and mailed by the earlier attempt, and is not mailed twice.
      if (invoice.status === 'draft' || invoice.status === undefined) {
        invoice = await call(stripeFinalizeRequest(invoiceId, key))
        await call(stripeSendRequest(invoiceId, key))
      }
      return stripeIssuedOf(invoice, stripeTax)
    },

    async document(providerRef: string): Promise<InvoiceDocument> {
      return stripeDocumentOf(await call(stripeInvoiceGetRequest(providerRef)), stripeTax)
    },

    async status(providerRef: string): Promise<'draft' | 'open' | 'paid' | 'void'> {
      const s = (await call(stripeInvoiceGetRequest(providerRef))).status
      return s === 'paid' ? 'paid' : s === 'open' ? 'open' : s === 'void' || s === 'uncollectible' ? 'void' : 'draft'
    },
  }
}
