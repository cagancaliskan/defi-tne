/* Invoicing (20 §6; Invariant 7).

   T&E's fee is invoiced SEPARATELY and never netted against a payout — that is a legal
   position (03 §5: no escrow, no spread, no float), not a bookkeeping preference, so the
   invoice lives in its own adapter with its own numbering and its own status.

   The currency rule is a constraint, not a setting: an invoice to a TR-resident party is
   issued by the TR entity in TRY with the USD reference alongside (03 §4; 05 §6; 20 §7).
   The table CHECKs both halves — `(issuer = 'TR') = (currency = 'TRY')` and "a TRY invoice
   carries a usd_ref" — so a caller that gets it wrong fails at the database, not silently.

   Numbers are stable: derived from the idempotency key, so a retry re-issues the same
   invoice number and the golden fixture can pin it.

   ROUND 4 · PART 3 (lane L9; ADR-0017 §3 decision 12). The mock speaks the real issuers' contract:
     · the customer is a NAME and its tax facts (`InvoiceCustomer`), never a tenant id; a TR invoice without a tax
       number, or a company's without its tax office, is refused (`InvoiceCustomerError`) as Paraşüt would refuse it;
     · a line carries its tax (domain/fees/tax.ts) and the stored amount is the gross (net + tax);
     · a TR invoice gets a GİB document like Paraşüt's: e-Fatura when the party gave an e-Fatura alias (the mock's
       stand-in for GİB's registry), else e-Arşiv, with a deterministic ETTN (uuid v5 of the key);
     · `document(invoiceId)` answers the PDF — a one-page PDF that says plainly it is a mock invoice and no tax
       document, so the PDF path (blob store → core.document → the invoice row) runs end to end in dev and tests. */
import type { InvoiceCustomer, InvoiceDocument, Invoicing } from '@/adapters/types'
import { Decimal, dec } from '@/domain/decimal'
import { mockId, mockSql, money6, nowIso } from './db'
import { invoiceNumber } from './rules'
import { InvoiceCurrencyError, InvoiceCustomerError } from '@/adapters/errors'

// Defined in adapters/errors.ts (one class for the mock and the real adapter); re-exported where it always was.
export { InvoiceCurrencyError }

/** The issuer's own refusal of a customer it cannot address (mock and real alike). Pure. */
export function customerRefusal(issuer: 'US' | 'TR', c: InvoiceCustomer): InvoiceCustomerError | null {
  // A UUID is an id, not a name: the defect `invoiceCustomerOf` fixed must never come back through the adapter.
  if (!c.name.trim() || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c.name.trim())) return new InvoiceCustomerError('name')
  if (issuer !== 'TR') return null
  if (!c.taxId || (c.taxIdKind !== 'vkn' && c.taxIdKind !== 'tckn')) return new InvoiceCustomerError('tax_id')
  if (c.taxIdKind === 'vkn' && !c.taxOffice) return new InvoiceCustomerError('tax_office')
  return null
}

export function createMockInvoicing(): Invoicing {
  return {
    async issue(req) {
      if ((req.issuer === 'TR') !== (req.currency === 'TRY')) {
        throw new InvoiceCurrencyError(
          `invoice refused: issuer ${req.issuer} with currency ${req.currency} — a TR-resident party is invoiced in TRY by the TR entity (03 §4; Invariant 7)`,
        )
      }
      if (req.currency === 'TRY' && req.usdRef === undefined) {
        throw new InvoiceCurrencyError('invoice refused: a TRY invoice must carry the USD reference (05 §6; Invariant 7)')
      }
      const refusal = customerRefusal(req.issuer, req.customer)
      if (refusal) throw refusal

      const invoiceId = mockId('invoice', req.idempotencyKey)
      const number = invoiceNumber(req.issuer, req.idempotencyKey)
      const total = req.lines.reduce((sum, l) => sum.plus(dec(l.amount)).plus(l.taxAmount ? dec(l.taxAmount) : 0), new Decimal(0))
      // The GİB document kind rides on the stored lines (the mock has no column for it): `document()` reads it back.
      const edoc = req.issuer === 'TR' ? (req.customer.einvoiceAlias ? 'e_fatura' : 'e_arsiv') : null
      const lines = req.lines.map((l) => ({
        ...(edoc ? { edoc } : {}),
        label: l.label,
        amount: money6(l.amount),
        ...(l.taxRate !== undefined ? { taxRate: dec(l.taxRate).toString() } : {}),
        ...(l.taxAmount !== undefined ? { taxAmount: money6(l.taxAmount) } : {}),
        ...(l.exemptionCode ? { exemptionCode: l.exemptionCode } : {}),
      }))

      const rows = await mockSql()<{ id: string; number: string }[]>`
        INSERT INTO mock.invoice (id, idempotency_key, number, customer, lines, amount, currency, issuer, usd_ref, status, issued_at)
        VALUES (${invoiceId}, ${req.idempotencyKey}, ${number}, ${req.customer.name}, ${JSON.stringify(lines)}::jsonb,
                ${money6(total)}, ${req.currency}, ${req.issuer},
                ${req.usdRef === undefined ? null : money6(req.usdRef)}, 'open', ${nowIso()}::timestamptz)
        ON CONFLICT (idempotency_key) DO UPDATE SET customer = mock.invoice.customer
        RETURNING id, number
      `
      return {
        invoiceId: rows[0].id,
        number: rows[0].number,
        state: 'issued',
        providerRef: rows[0].id,
        einvoice: edoc ? { kind: edoc, ettn: mockId('invoice_ettn', req.idempotencyKey) } : null,
        // Stripe Tax on the mock computes nothing: a zero charge, recorded as such.
        ...(req.taxRegime === 'us_stripe_tax' ? { taxCharged: new Decimal(0) } : {}),
      }
    },

    async document(invoiceId): Promise<InvoiceDocument> {
      const rows = await mockSql()<{ number: string; customer: string; amount: string; currency: string; issuer: string; idempotency_key: string; edoc: string | null; issued_at: string }[]>`
        SELECT number, customer, amount::text AS amount, btrim(currency) AS currency, btrim(issuer) AS issuer, idempotency_key,
               lines->0->>'edoc' AS edoc,
               to_char(issued_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS issued_at
          FROM mock.invoice WHERE id = ${invoiceId}
      `
      const r = rows[0]
      if (!r) return { state: 'failed', number: null, einvoice: null, pdf: null, failureCode: 'invoice_unknown' }
      return {
        state: 'issued',
        number: r.number,
        einvoice: r.edoc === 'e_fatura' || r.edoc === 'e_arsiv' ? { kind: r.edoc, ettn: mockId('invoice_ettn', r.idempotency_key) } : null,
        pdf: {
          mime: 'application/pdf',
          bytes: minimalPdf([
            'MOCK INVOICE - NOT A TAX DOCUMENT',
            `Number ${r.number}`,
            `Issuer ${r.issuer === 'TR' ? 'T&E TR entity' : 'T&E US entity'}`,
            `Customer ${r.customer}`,
            `Total ${r.amount} ${r.currency}`,
            `Issued ${r.issued_at}`,
          ]),
        },
      }
    },

    async status(invoiceId) {
      const rows = await mockSql()<{ status: 'draft' | 'open' | 'paid' | 'void' }[]>`
        SELECT status FROM mock.invoice WHERE id = ${invoiceId}
      `
      return rows[0]?.status ?? 'draft'
    },
  }
}

/** A one-page PDF of plain text lines (Helvetica, ASCII; anything else is folded to ASCII or '?'). Pure and
 *  deterministic: the same lines are the same bytes, so the blob store's content address is stable. */
export function minimalPdf(lines: readonly string[]): Uint8Array {
  const ascii = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/ı/g, 'i')
      .replace(/[^\x20-\x7e]/g, '?')
      .replace(/([\\()])/g, '\\$1')
  const text = lines.map((l, i) => `BT /F1 11 Tf 56 ${770 - i * 18} Td (${ascii(l)}) Tj ET`).join('\n')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((o, i) => {
    offsets.push(out.length)
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return new TextEncoder().encode(out)
}
