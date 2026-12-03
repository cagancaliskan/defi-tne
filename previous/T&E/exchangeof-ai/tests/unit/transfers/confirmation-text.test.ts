/* The exact words of the buyer's confirmation (founder decision 4; lib/transfers/confirmation-
   text.ts): one source for the page and the action, hashed as shown, no digit in any line. */
import { describe, expect, it } from 'vitest'

import { BUYER_CONFIRMATION_TEXT_VERSION, confirmationSha256, confirmationText } from '@/lib/transfers/confirmation-text'

const facts = { org: 'Lakeshore Analytics Ltd', billingMoves: false, priceBelowZero: false }

describe('confirmationText', () => {
  it('is v1, in the order title · body · deadline · tick, the organisation named', () => {
    const t = confirmationText('en', facts)
    expect(t.version).toBe(BUYER_CONFIRMATION_TEXT_VERSION)
    expect(t.version).toBe('v1')
    expect(t.lines).toHaveLength(4)
    expect(t.lines[0]).toBe('Confirm the price and units')
    expect(t.lines[1]).toContain('Lakeshore Analytics Ltd agrees to buy the units above at the price above.')
    expect(t.lines[3]).toBe('I confirm the price and units for Lakeshore Analytics Ltd.')
    for (const l of t.lines) expect(l).not.toContain('{org}')
  })
  it('hashes deterministically, per locale; the hash is of the lines as shown', () => {
    const a = confirmationText('en', facts)
    expect(confirmationText('en', facts).sha256).toBe(a.sha256)
    expect(a.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(a.sha256).toBe(confirmationSha256(a.lines))
    const tr = confirmationText('tr', facts)
    expect(tr.locale).toBe('tr')
    expect(tr.sha256).not.toBe(a.sha256)
    expect(confirmationText('en', { ...facts, org: 'Another Ltd' }).sha256).not.toBe(a.sha256)
  })
  it('carries the billing sentence only when the provider’s billing moves to the buyer', () => {
    expect(confirmationText('en', facts).lines.some((l) => l.includes('billing'))).toBe(false)
    const withBilling = confirmationText('en', { ...facts, billingMoves: true })
    expect(withBilling.lines).toHaveLength(5)
    expect(withBilling.lines[2]).toBe("The provider's billing for these units moves to Lakeshore Analytics Ltd from the transfer on.")
  })
  it('says the buyer is paid when the price is below zero', () => {
    const t = confirmationText('en', { ...facts, priceBelowZero: true })
    expect(t.lines[1]).toContain('which is below zero')
    expect(t.lines[1]).toContain('Lakeshore Analytics Ltd is paid the total above')
  })
  it('has no digit in any line, in either locale, in any variant', () => {
    for (const locale of ['en', 'tr'] as const) {
      for (const billingMoves of [true, false]) {
        for (const priceBelowZero of [true, false]) {
          for (const l of confirmationText(locale, { org: 'Org', billingMoves, priceBelowZero }).lines) expect(l, `${locale}: ${l}`).not.toMatch(/\d/)
        }
      }
    }
  })
})
