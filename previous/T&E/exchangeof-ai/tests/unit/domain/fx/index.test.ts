/* 05 §6; 03 §4; 20 §7; plan Invariant 7. */
import { describe, expect, it } from 'vitest'
import {
  invoiceCurrencyForParty,
  requireUsdRef,
  settlementBook,
  settlementCurrency,
  usdRef,
  type FxRateRow,
} from '@/domain/fx'

const usdTry: FxRateRow = { id: 'fx-1', base: 'USD', quote: 'TRY', rateDate: '2026-09-14', rate: '41.5' }

describe('domain/fx — jurisdiction pair → book/currency (plan Invariant 7)', () => {
  it('TR-TR settles TRY in the try_domestic book', () => {
    expect(settlementCurrency('TR-TR')).toBe('TRY')
    expect(settlementBook('TR-TR')).toBe('try_domestic')
  })
  it('TR-GB settles USD in the usd_cross_border book', () => {
    expect(settlementCurrency('TR-GB')).toBe('USD')
    expect(settlementBook('TR-GB')).toBe('usd_cross_border')
  })
  it('any non-TR-TR pair settles USD cross-border, e.g. US-DE', () => {
    expect(settlementCurrency('US-DE')).toBe('USD')
    expect(settlementBook('US-DE')).toBe('usd_cross_border')
  })
})

describe('domain/fx — invoiceCurrencyForParty (03 §4; 20 §7)', () => {
  it('a TR-resident party is invoiced in TRY', () => {
    expect(invoiceCurrencyForParty('TR')).toBe('TRY')
  })
  it('every other residency is invoiced in USD', () => {
    expect(invoiceCurrencyForParty('US')).toBe('USD')
    expect(invoiceCurrencyForParty('GB')).toBe('USD')
  })
})

describe('domain/fx — requireUsdRef', () => {
  it('true for anything but USD', () => {
    expect(requireUsdRef('TRY')).toBe(true)
    expect(requireUsdRef('USD')).toBe(false)
  })
})

describe('domain/fx — usdRef (05 §6: a dated reference, never an obligation)', () => {
  it('USD passes through with no rate cited', () => {
    const r = usdRef('1000', 'USD')
    expect(r.usdRef.toFixed(2)).toBe('1000.00')
    expect(r.fxRateId).toBeNull()
    expect(r.rateDate).toBeNull()
  })
  it('a non-USD amount converts using the given fx_rate row and carries its rate date', () => {
    const r = usdRef('41500', 'TRY', usdTry)
    expect(r.usdRef.toFixed(2)).toBe('1000.00') // 41500 TRY ÷ 41.5 = 1000 USD
    expect(r.fxRateId).toBe('fx-1')
    expect(r.rateDate).toBe('2026-09-14')
  })
  it('the base/USD direction also converts correctly', () => {
    const eurUsd: FxRateRow = { id: 'fx-2', base: 'EUR', quote: 'USD', rateDate: '2026-09-14', rate: '1.08' }
    const r = usdRef('100', 'EUR', eurUsd)
    expect(r.usdRef.toFixed(2)).toBe('108.00')
  })
  it('refuses a non-USD currency with no fx_rate row', () => {
    expect(() => usdRef('100', 'TRY')).toThrow(/no fx_rate row/)
  })
  it('refuses a mismatched fx_rate row', () => {
    expect(() => usdRef('100', 'GBP', usdTry)).toThrow(/does not price/)
  })
})
