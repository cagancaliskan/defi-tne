/* What scripts/record-vendor.ts runs to record the Stripe fixtures. INVOICING scenarios (Round 4 · Part 3 · Stage A,
   lane L9; CONNECT LIST row 21; ADR-0017 §3 decision 12). Lane L3c (stage F) appends the payments scenarios to the same
   map — one SCENARIOS per vendor folder (tests/contract/README.md).

   AN OPERATOR ACT AGAINST STRIPE'S TEST MODE, in stage G (F23), with the staging keys:

     RECORD_VENDOR=1 APP_ENV=staging pnpm tsx scripts/record-vendor.ts stripe <scenario> --source "Stripe test mode, T&E's US account"

   Until then the fixtures beside this file are HAND-WRITTEN (their `source` says SYNTHETIC) from Stripe's public API
   reference and replayed by invoicing.test.ts. The customer is the scenario's own, never a real party. */
import { createStripeIssuer, stripeInvoicingFetch } from '@/adapters/real/invoicing/stripe'
import { dec } from '@/domain/decimal'

export const CONTRACT_INVOICE_KEY = 'fee:00000000-0000-4000-8000-0000000000f1:buyer'
export const CONTRACT_CUSTOMER = {
  tenantId: '00000000-0000-4000-8000-0000000000c1',
  name: 'Northwind Systems Inc',
  kind: 'company' as const,
  country: 'US',
  taxIdKind: 'ein' as const,
  taxId: '12-3456789',
  taxOffice: null,
  einvoiceAlias: null,
  email: 'ap@contract.example',
  address: { line1: '1 Contract Way', line2: null, city: 'New York', postalCode: '10001', country: 'US' },
}

const issue = (amount: string) => async () => {
  const stripe = createStripeIssuer({ send: stripeInvoicingFetch(process.env) })
  const r = await stripe.issue({ idempotencyKey: CONTRACT_INVOICE_KEY, customer: CONTRACT_CUSTOMER, lines: [{ label: 'T&E buyer fee', amount: dec(amount) }], description: `T&E fee · ${CONTRACT_INVOICE_KEY}` })
  await stripe.document(r.providerRef)
}

export const SCENARIOS: Record<string, () => Promise<void>> = {
  'invoice-us': issue('120.00'),
  'invoice-found': issue('120.00'),
  'invoice-stripe-tax': issue('100.00'),
  'invoice-unauthorised': issue('120.00'),
}
