/* The real invoicing adapter (Round 4 · Part 3 · Stage A, lane L9; ADR-0017 §3 decision 12; CONNECT LIST rows 21, 22).

   `ADAPTER_INVOICING=real` builds this through REAL_FACTORIES.INVOICING.real (adapters/index.ts). It routes by issuer —
   Invariant 7 already chose it from the party's residency — to the US issuer (Stripe Invoicing, ./stripe.ts) or the TR
   issuer (Paraşüt, ./parasut.ts). Both talk only through adapters/shared/http.ts, and both refuse with
   AdapterNotBuiltError until stage G (F23) swaps their one send line; the request shapes and answer mappings are built
   and tested now.

   Ids: the invoice id is `<issuer>:<provider ref>` (`stripe:in_…`, `parasut:123`), so `document()` and `status()`
   know where to ask; the provider ref alone is what the invoice row stores. */
import { InvoiceCurrencyError } from '@/adapters/errors'
import type { InvoiceDocument, Invoicing } from '@/adapters/types'
import { clock } from '@/lib/clock'
import { createParasutIssuer, type ParasutIssuerDeps } from './parasut'
import { createStripeIssuer, type StripeIssuerDeps } from './stripe'

export type RealInvoicingDeps = { stripe?: StripeIssuerDeps; parasut?: ParasutIssuerDeps }

export function createRealInvoicing(deps: RealInvoicingDeps = {}): Invoicing {
  const stripe = createStripeIssuer(deps.stripe ?? {})
  const parasut = createParasutIssuer({ today: () => clock().today(), ...(deps.parasut ?? {}) })

  const route = (invoiceId: string): { issuer: 'stripe' | 'parasut'; ref: string } => {
    const m = /^(stripe|parasut):(.+)$/.exec(invoiceId)
    if (!m) throw new RangeError(`invoicing: '${invoiceId}' is not an invoice id this adapter issued`)
    return { issuer: m[1] as 'stripe' | 'parasut', ref: m[2] }
  }

  return {
    async issue(req) {
      if ((req.issuer === 'TR') !== (req.currency === 'TRY')) {
        throw new InvoiceCurrencyError(`invoice refused: issuer ${req.issuer} with currency ${req.currency} (03 §4; Invariant 7)`)
      }
      const description = `T&E fee · ${req.idempotencyKey}`
      const common = { idempotencyKey: req.idempotencyKey, customer: req.customer, lines: req.lines, description }
      return req.issuer === 'TR' ? parasut.issue(common) : stripe.issue(common)
    },
    async document(invoiceId): Promise<InvoiceDocument> {
      const r = route(invoiceId)
      return r.issuer === 'stripe' ? stripe.document(r.ref) : parasut.document(r.ref)
    },
    async status(invoiceId) {
      const r = route(invoiceId)
      // Paraşüt's collection is the TR entity's bookkeeping, not ours to read here: an issued invoice is open.
      return r.issuer === 'stripe' ? stripe.status(r.ref) : 'open'
    },
  }
}
