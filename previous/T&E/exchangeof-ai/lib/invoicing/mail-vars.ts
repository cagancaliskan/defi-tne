/* The `fee.invoice_issued` mail's variables (Round 4 · Part 3 · Stage A, lane L9; lib/mail/catalogue.ts, 20 §6 "fee
   invoiced separately"). ADR-19: a catalogue `{value}` placeholder arrives already formatted — the mailer interpolates,
   it never formats — so every figure and every instant goes through lib/fmt/fmt-v0 here, once, before `vars` is built:
   money as `$1,250,000.00` / `TRY 2,490.00` (ADR-06, two decimals — the cent an invoice is written in), instants as
   `26 Aug 2026 14:00 UTC` (rule 4).

   WHEN AN INVOICE IS DUE. The US issuer's Stripe invoice is `send_invoice` with `days_until_due` (adapters/real/invoicing/
   stripe.ts `STRIPE_DAYS_UNTIL_DUE`, a draft of 30 pending the founder's and the accountant's line, F9); the TR issuer's
   Paraşüt invoice carries `due_date` = its issue date. `INVOICE_DUE_DAYS` says the same here, so the mail and the
   invoice agree; tests/unit/invoicing/mail-vars.test.ts pins the two constants together. */
import { addDaysToIsoZ } from '@/adapters/shared/time'
import type { DecimalLike } from '@/domain/decimal'
import { money, stamp, type Currency } from '@/lib/fmt/fmt-v0'

/** Days from the issue to the due date, by issuer (see the header). */
export const INVOICE_DUE_DAYS: Readonly<Record<'US' | 'TR', number>> = { US: 30, TR: 0 }

function invoiceCurrency(c: string): Currency {
  // market.fee_invoice / desk.fee_invoice CHECK: USD or TRY, nothing else (Invariant 7).
  if (c === 'USD' || c === 'TRY') return c
  throw new RangeError(`invoicing/mail-vars: invoice currency must be USD or TRY, got ${JSON.stringify(c)}`)
}

/** The instant an invoice issued at `issuedAtIso` (Z) falls due, in Z. */
export function invoiceDueAt(issuer: 'US' | 'TR', issuedAtIso: string): string {
  return addDaysToIsoZ(issuedAtIso, INVOICE_DUE_DAYS[issuer])
}

/** `fee.invoice_issued` (20 §6): `number` the invoice number the issuer gave, `gross` the decimal string written to the
 *  row's gross (net + tax), `issuedAtIso` the issue instant in Z. */
export function invoiceIssuedVars(input: { number: string; gross: DecimalLike; currency: string; issuer: 'US' | 'TR'; issuedAtIso: string }) {
  const currency = invoiceCurrency(input.currency)
  return {
    invoiceNumber: input.number,
    value: money(input.gross, currency, 2),
    currency,
    dueAt: stamp(invoiceDueAt(input.issuer, input.issuedAtIso)),
  }
}
