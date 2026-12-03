/* The `fee.invoice_issued` mail's variables (Round 4 · Part 3 · Stage A, lane L9) — ADR-19: formatted through fmt-v0,
   never a raw `${currency} ${amount}` string or a raw ISO instant; the due date agrees with the issuer's own terms. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { STRIPE_DAYS_UNTIL_DUE } from '@/adapters/real/invoicing/stripe'
import { INVOICE_DUE_DAYS, invoiceDueAt, invoiceIssuedVars } from '@/lib/invoicing/mail-vars'

const root = fileURLToPath(new URL('../../../', import.meta.url))

describe('invoiceIssuedVars', () => {
  it('formats a USD gross and the due instant through fmt-v0; a Stripe invoice is due in STRIPE_DAYS_UNTIL_DUE days', () => {
    expect(invoiceIssuedVars({ number: 'TE-US-0001', gross: '100.000000', currency: 'USD', issuer: 'US', issuedAtIso: '2026-10-12T09:00:00.000Z' })).toEqual({
      invoiceNumber: 'TE-US-0001',
      value: '$100.00',
      currency: 'USD',
      dueAt: '11 Nov 2026 09:00 UTC',
    })
    expect(INVOICE_DUE_DAYS.US).toBe(STRIPE_DAYS_UNTIL_DUE)
  })

  it('renders TRY as the ISO code (ADR-06); a Paraşüt invoice is due on its issue date', () => {
    const v = invoiceIssuedVars({ number: 'TE-TR-0001', gross: '2490.000000', currency: 'TRY', issuer: 'TR', issuedAtIso: '2026-10-12T09:00:00.000Z' })
    expect(v.value).toBe('TRY 2,490.00')
    expect(v.dueAt).toBe('12 Oct 2026 09:00 UTC')
    expect(invoiceDueAt('TR', '2026-10-12T09:00:00.000Z')).toBe('2026-10-12T09:00:00.000Z')
  })

  it('refuses a currency the invoice CHECK does not allow, and a non-Z instant', () => {
    expect(() => invoiceIssuedVars({ number: 'x', gross: '1', currency: 'EUR', issuer: 'US', issuedAtIso: '2026-10-12T09:00:00.000Z' })).toThrow(RangeError)
    expect(() => invoiceIssuedVars({ number: 'x', gross: '1', currency: 'USD', issuer: 'US', issuedAtIso: '2026-10-12 09:00:00' })).toThrow()
  })

  it('the engine builds the vars through the helper, under the row\'s own outbox key', () => {
    const c = readFileSync(`${root}lib/invoicing/issue.ts`, 'utf8')
    expect(c).toMatch(/template: 'fee\.invoice_issued'/)
    expect(c).toMatch(/vars:\s*invoiceIssuedVars\(/)
    expect(c).toMatch(/idempotencyKey: `fee\.invoice_issued:\$\{table\}:\$\{id\}`/)
  })
})
