/* The invoicing adapters without a network (Round 4 · Part 3 · Stage A, lane L9; ADR-0017 §3 decision 12; CONNECT LIST
   rows 21, 22): the real adapter refuses before the network until stage G, the request builders are pure, the switch is
   read in one place, and the mock refuses what a real issuer would refuse. The replayed exchanges are in
   tests/contract/{stripe,parasut}. */
import { describe, expect, it, vi } from 'vitest'

// No database in a unit suite: the mock adapter's module opens its handle lazily, and nothing here queries.
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/unit: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/unit: no database in this suite')
  },
  db: {},
  loadClockOverride: async () => undefined,
}))

import { AdapterNotBuiltError, InvoiceCurrencyError, InvoiceCustomerError } from '@/adapters/errors'
import { REAL_FACTORIES } from '@/adapters/index'
import { customerRefusal, minimalPdf } from '@/adapters/mock/invoicing'
import { createRealInvoicing } from '@/adapters/real/invoicing'
import { parasutAliasOf, parasutContactCreateRequest, parasutDocumentOf, parasutSalesInvoiceRequest, parasutTokenRequest } from '@/adapters/real/invoicing/parasut'
import { stripeCustomerCreateRequest, stripeInvoiceItemRequest, stripeTaxChargedOf, toMinorUnits } from '@/adapters/real/invoicing/stripe'
import { dec } from '@/domain/decimal'
import { taxIdentityGap } from '@/lib/invoicing/customer'
import { stripeTaxEnabled } from '@/lib/invoicing/stripe-tax'

const US = {
  tenantId: '00000000-0000-4000-8000-0000000000c1', name: 'Northwind Systems Inc', kind: 'company' as const, country: 'US',
  taxIdKind: null, taxId: null, taxOffice: null, einvoiceAlias: null, email: null, address: null,
}
const TR = { ...US, name: 'Anadolu Enerji A.Ş.', country: 'TR', taxIdKind: 'vkn' as const, taxId: '1234567890', taxOffice: 'Kadıköy' }

describe('the real adapter before stage G', () => {
  it('is registered as REAL_FACTORIES.INVOICING.real', () => {
    expect(typeof REAL_FACTORIES.INVOICING?.real).toBe('function')
  })

  it('refuses before the network, for either issuer, and keeps Invariant 7', async () => {
    const real = createRealInvoicing({ stripe: { env: {} }, parasut: { env: {}, today: () => '2026-10-12' } })
    const line = [{ label: 'fee', amount: dec('10') }]
    await expect(real.issue({ idempotencyKey: 'fee:a:seller', customer: US, lines: line, currency: 'USD', issuer: 'US' })).rejects.toBeInstanceOf(AdapterNotBuiltError)
    await expect(real.issue({ idempotencyKey: 'fee:a:buyer', customer: TR, lines: line, currency: 'TRY', issuer: 'TR', usdRef: dec('1') })).rejects.toBeInstanceOf(AdapterNotBuiltError)
    await expect(real.issue({ idempotencyKey: 'fee:a:x', customer: TR, lines: line, currency: 'USD', issuer: 'TR' })).rejects.toBeInstanceOf(InvoiceCurrencyError)
  })
})

describe('the Stripe requests', () => {
  it('amounts go in cents, and only whole cents', () => {
    expect(toMinorUnits('120')).toBe('12000')
    expect(toMinorUnits(dec('0.01'))).toBe('1')
    expect(() => toMinorUnits('1.005')).toThrow(RangeError)
  })

  it('a customer is made once per tenant (its idempotency key) with its EIN as a tax id; never a tenant id as its name', () => {
    const r = stripeCustomerCreateRequest({ ...US, taxIdKind: 'ein', taxId: '12-3456789' })
    expect(r.idempotencyKey).toBe(`invoice-customer:${US.tenantId}`)
    expect(r.form).toMatchObject({ name: US.name, 'tax_id_data[0][type]': 'us_ein', 'address[country]': 'US' })
  })

  it('a line is tax-exclusive only under Stripe Tax', () => {
    const line = { label: 'fee', amount: dec('5') }
    expect(stripeInvoiceItemRequest({ customerId: 'cus_1', invoiceId: 'in_1', line, key: 'k', index: 2, stripeTax: true })).toMatchObject({ idempotencyKey: 'k:line:2', form: { amount: '500', tax_behavior: 'exclusive' } })
    expect(stripeInvoiceItemRequest({ customerId: 'cus_1', invoiceId: 'in_1', line, key: 'k', index: 0, stripeTax: false }).form?.tax_behavior).toBeUndefined()
  })

  it('reads what Stripe charged from total_taxes, else the older tax field', () => {
    expect(stripeTaxChargedOf({ total_taxes: [{ amount: 500 }, { amount: 388 }] }).toString()).toBe('8.88')
    expect(stripeTaxChargedOf({ tax: 120 }).toString()).toBe('1.2')
    expect(stripeTaxChargedOf({}).toString()).toBe('0')
  })

  it('STRIPE_TAX_ENABLED is read in one place: an empty value is off', () => {
    expect(stripeTaxEnabled({ STRIPE_TAX_ENABLED: '' })).toBe(false)
    expect(stripeTaxEnabled({})).toBe(false)
    expect(stripeTaxEnabled({ STRIPE_TAX_ENABLED: ' TRUE ' })).toBe(true)
    expect(stripeTaxEnabled({ STRIPE_TAX_ENABLED: '1' })).toBe(true)
    expect(stripeTaxEnabled({ STRIPE_TAX_ENABLED: 'no' })).toBe(false)
  })
})

describe('the Paraşüt requests', () => {
  it('the token needs every PARASUT_* credential name, and says which is missing', () => {
    expect(() => parasutTokenRequest({})).toThrow(AdapterNotBuiltError)
    expect(() => parasutTokenRequest({})).toThrow(/PARASUT_CLIENT_ID/)
  })

  it('a contact needs the tax number, and a company its tax office', () => {
    expect(() => parasutContactCreateRequest('1', { ...TR, taxOffice: null })).toThrow(InvoiceCustomerError)
    expect(() => parasutContactCreateRequest('1', { ...TR, taxId: null })).toThrow(InvoiceCustomerError)
    expect((parasutContactCreateRequest('1', TR).json as { data: { attributes: Record<string, unknown> } }).data.attributes).toMatchObject({ contact_type: 'company', tax_office: 'Kadıköy' })
  })

  it('a zero-rated line carries GİB\'s exemption code; a KDV line its percentage', () => {
    const r = parasutSalesInvoiceRequest({
      co: '1', contactId: '2', key: 'k', description: 'd', issueDate: '2026-10-12',
      lines: [{ label: 'a', amount: dec('10'), taxRate: dec('0.20'), taxAmount: dec('2') }, { label: 'b', amount: dec('10'), taxRate: dec('0'), taxAmount: dec('0'), exemptionCode: '302' }],
    })
    const details = (r.json as { data: { relationships: { details: { data: { attributes: Record<string, unknown> }[] } } } }).data.relationships.details.data
    expect(details[0]!.attributes).toMatchObject({ vat_rate: 20 })
    expect(details[1]!.attributes).toMatchObject({ vat_rate: 0, vat_exemption_reason_code: '302' })
  })

  it('reads the registry alias and the document state', () => {
    expect(parasutAliasOf({ data: [] })).toBeNull()
    expect(parasutAliasOf({ data: [{ attributes: { e_invoice_address: 'urn:mail:x@y' } }] })).toBe('urn:mail:x@y')
    expect(parasutDocumentOf({ data: { attributes: {} }, included: [] }).state).toBe('pending')
    expect(parasutDocumentOf({ data: { attributes: {} }, included: [{ type: 'e_invoices', attributes: { status: 'error' } }] })).toMatchObject({ state: 'failed', failureCode: 'parasut.edocument_error' })
  })
})

describe('the customer the issuers refuse (mock and app alike)', () => {
  it('a TR party without a tax number, a company without its tax office, a name that is an id', () => {
    expect(customerRefusal('TR', { ...TR, taxId: null })?.missing).toBe('tax_id')
    expect(customerRefusal('TR', { ...TR, taxOffice: null })?.missing).toBe('tax_office')
    expect(customerRefusal('TR', { ...TR, taxIdKind: 'tckn', taxId: '10000000146', taxOffice: null })).toBeNull()
    expect(customerRefusal('US', { ...US, name: US.tenantId })?.missing).toBe('name')
    expect(customerRefusal('US', US)).toBeNull()
    expect(taxIdentityGap('TR', { ...TR, taxOffice: null })).toBe('tax_office')
    expect(taxIdentityGap('US', US)).toBeNull()
    expect(taxIdentityGap('TR', null)).toBe('name')
  })

  it('the mock PDF is a deterministic one-page PDF with ASCII text', () => {
    const a = minimalPdf(['MOCK INVOICE', 'Customer Anadolu Enerji A.Ş.'])
    const text = new TextDecoder().decode(a)
    expect(text.startsWith('%PDF-1.4')).toBe(true)
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true)
    expect(text).toContain('(Customer Anadolu Enerji A.S.)')
    expect(Buffer.from(minimalPdf(['MOCK INVOICE', 'Customer Anadolu Enerji A.Ş.'])).equals(Buffer.from(a))).toBe(true)
  })
})
