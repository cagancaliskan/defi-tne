/* domain/fees/tax.ts — the config table every fee invoice's tax comes from (Round 4 · Part 3 · Stage A, lane L9;
   ADR-0017 §3 decision 12; migration 0611 holds the same arithmetic in its CHECKs). Pure: no env, no clock. */
import { describe, expect, it } from 'vitest'

import { dec } from '@/domain/decimal'
import { TAX_REGIMES, TAX_TABLE, invoiceTax, reportedTax, taxRegimeFor, toCents, vatPercent } from '@/domain/fees/tax'

describe('the table', () => {
  it('has one row per regime, each waiting on counsel with its basis named', () => {
    expect(Object.keys(TAX_TABLE).sort()).toEqual([...TAX_REGIMES].sort())
    for (const r of TAX_REGIMES) {
      expect(TAX_TABLE[r].regime).toBe(r)
      expect(TAX_TABLE[r].counsel).toBe('pending')
      expect(TAX_TABLE[r].basis.length).toBeGreaterThan(10)
    }
  })

  it('TR→TR is KDV at the general rate; TR→abroad is zero-rated with GİB code 302; the US entity charges none', () => {
    expect(TAX_TABLE.tr_kdv_standard.rate?.toString()).toBe('0.2')
    expect(TAX_TABLE.tr_kdv_standard.exemptionCode).toBeNull()
    expect(TAX_TABLE.tr_export_exempt.rate?.toString()).toBe('0')
    expect(TAX_TABLE.tr_export_exempt.exemptionCode).toBe('302')
    expect(TAX_TABLE.us_none.rate?.toString()).toBe('0')
    expect(TAX_TABLE.us_stripe_tax.rate).toBeNull()
  })

  it('a zero-rated TR row names its exemption, and only a zero-rated row does (0611 *_fee_invoice_exemption)', () => {
    for (const r of TAX_REGIMES) {
      const row = TAX_TABLE[r]
      if (row.exemptionCode !== null) expect(row.rate?.isZero()).toBe(true)
      if (r.startsWith('tr_') && row.rate?.isZero()) expect(row.exemptionCode).toMatch(/^[0-9]{3}$/)
    }
  })
})

describe('taxRegimeFor', () => {
  it('reads the issuer (Invariant 7), the party, and the Stripe Tax switch for the US entity only', () => {
    expect(taxRegimeFor({ issuer: 'TR', partyResidency: 'TR' })).toBe('tr_kdv_standard')
    expect(taxRegimeFor({ issuer: 'TR', partyResidency: 'DE' })).toBe('tr_export_exempt')
    expect(taxRegimeFor({ issuer: 'TR', partyResidency: 'TR', stripeTax: true })).toBe('tr_kdv_standard')
    expect(taxRegimeFor({ issuer: 'US', partyResidency: 'US' })).toBe('us_none')
    expect(taxRegimeFor({ issuer: 'US', partyResidency: 'GB', stripeTax: true })).toBe('us_stripe_tax')
  })
})

describe('invoiceTax', () => {
  it('KDV on top of the fee: net = the fee to the cent, tax = 20 % of the net to the cent, gross = net + tax', () => {
    const t = invoiceTax('1234.565', 'tr_kdv_standard')
    expect(t.net.toString()).toBe('1234.57')
    expect(t.tax?.toString()).toBe('246.91')
    expect(t.gross?.toString()).toBe('1481.48')
    expect(t.net.plus(t.tax!).eq(t.gross!)).toBe(true)
  })

  it('an export is zero-rated with its code; the US entity charges nothing', () => {
    expect(invoiceTax('500', 'tr_export_exempt')).toMatchObject({ exemptionCode: '302' })
    expect(invoiceTax('500', 'tr_export_exempt').tax?.toString()).toBe('0')
    const us = invoiceTax('99.999', 'us_none')
    expect([us.net.toString(), us.tax?.toString(), us.gross?.toString()]).toEqual(['100', '0', '100'])
  })

  it('under Stripe Tax the tax is Stripe\'s to compute: none yet, and recorded as Stripe reports it', () => {
    const t = invoiceTax('100', 'us_stripe_tax')
    expect([t.tax, t.gross, t.rate]).toEqual([null, null, null])
    const r = reportedTax(t, '8.875')
    expect([r.tax?.toString(), r.gross?.toString(), r.rate?.toString()]).toEqual(['8.88', '108.88', '0.0888'])
  })

  it('refuses a fee that is not positive at the cent', () => {
    expect(() => invoiceTax('0.004', 'us_none')).toThrow(RangeError)
    expect(() => invoiceTax('-1', 'tr_kdv_standard')).toThrow(RangeError)
  })

  it('rounds half up to the cent, and Paraşüt\'s line takes the percentage', () => {
    expect(toCents('0.005').toString()).toBe('0.01')
    expect(toCents(dec('2.344')).toString()).toBe('2.34')
    expect(vatPercent(TAX_TABLE.tr_kdv_standard.rate)).toBe(20)
    expect(vatPercent(TAX_TABLE.tr_export_exempt.rate)).toBe(0)
    expect(vatPercent(null)).toBe(0)
  })
})
