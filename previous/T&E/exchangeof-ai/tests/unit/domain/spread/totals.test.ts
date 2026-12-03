import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { spreadTotals } from '@/domain/spread'

describe('spreadTotals — 05 §2.6: never a point estimate, band inherited from the forward curve', () => {
  it('a committed rate above market at p50 with a band inherited from the market band', () => {
    const out = spreadTotals({
      committedRate: new Decimal(15),
      marketRateP10: new Decimal(8),
      marketRateP50: new Decimal(10),
      marketRateP90: new Decimal(12),
      obligedUnitsRemainingM: new Decimal(100), // 100 M dTok
    })
    expect(out.spreadPerUnitP50.toString()).toBe('5') // 15 - 10
    expect(out.spreadPerUnitP10.toString()).toBe('3') // 15 - 12 (low spread <- high market)
    expect(out.spreadPerUnitP90.toString()).toBe('7') // 15 - 8 (high spread <- low market)
    expect(out.spreadTotalP50.toString()).toBe('500')
    expect(out.spreadTotalP10.toString()).toBe('300')
    expect(out.spreadTotalP90.toString()).toBe('700')
  })
  it('a favourable spread (committed below market) is negative, not clamped to zero', () => {
    const out = spreadTotals({
      committedRate: new Decimal(5),
      marketRateP10: new Decimal(8),
      marketRateP50: new Decimal(10),
      marketRateP90: new Decimal(12),
      obligedUnitsRemainingM: new Decimal(10),
    })
    expect(out.spreadPerUnitP50.toString()).toBe('-5')
    expect(out.spreadTotalP50.toString()).toBe('-50')
  })
})
