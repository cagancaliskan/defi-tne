import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { calendarDateMath, exhaustionDateP50, strandLockDate } from '@/domain/strand'
import { loadForecastFixture } from './fixtures'

const TODAY = '2026-09-14'
const ENDS_ON = '2027-03-13' // 180 days out (calendarDateMath.diffDays asserted below)

describe('strandLockDate', () => {
  it('the horizon between today and endsOn is exactly 180 days (sanity for the fixtures below)', () => {
    expect(calendarDateMath.diffDays(TODAY, ENDS_ON)).toBe(180)
  })

  it('refuses (null) below 28 days of history', () => {
    const { daily } = loadForecastFixture('decaying')
    const r = strandLockDate(daily.slice(-20), new Decimal(60000), ENDS_ON, TODAY, calendarDateMath)
    expect(r).toBeNull()
  })

  it('null when endsOn is not after today', () => {
    const { daily } = loadForecastFixture('decaying')
    expect(strandLockDate(daily, new Decimal(60000), TODAY, TODAY, calendarDateMath)).toBeNull()
    expect(strandLockDate(daily, new Decimal(60000), '2026-09-01', TODAY, calendarDateMath)).toBeNull()
  })

  it('a decaying commitment: pinned lock dates at several remaining amounts', () => {
    const { daily } = loadForecastFixture('decaying')
    // remaining below the central path never crosses p_strand > 0.95 even at expiry.
    expect(strandLockDate(daily, new Decimal(40000), ENDS_ON, TODAY, calendarDateMath)).toBeNull()
    expect(strandLockDate(daily, new Decimal(45000), ENDS_ON, TODAY, calendarDateMath)).toBe('2027-03-05')
    expect(strandLockDate(daily, new Decimal(50000), ENDS_ON, TODAY, calendarDateMath)).toBe('2027-02-19')
    expect(strandLockDate(daily, new Decimal(60000), ENDS_ON, TODAY, calendarDateMath)).toBe('2027-01-02')
    // remaining large enough relative to total expected consumption over the whole
    // horizon that it is already certain to strand on day zero.
    expect(strandLockDate(daily, new Decimal(80000), ENDS_ON, TODAY, calendarDateMath)).toBe(TODAY)
    expect(strandLockDate(daily, new Decimal(100000), ENDS_ON, TODAY, calendarDateMath)).toBe(TODAY)
  })

  it('monotonic in remaining: a bigger surplus locks the same day or earlier, never later', () => {
    const { daily } = loadForecastFixture('decaying')
    const amounts = [45000, 50000, 60000, 80000, 100000]
    const offsets = amounts.map((amt) => {
      const d = strandLockDate(daily, new Decimal(amt), ENDS_ON, TODAY, calendarDateMath)
      return d === null ? Number.POSITIVE_INFINITY : calendarDateMath.diffDays(TODAY, d)
    })
    for (let i = 1; i < offsets.length; i++) {
      expect(offsets[i]).toBeLessThanOrEqual(offsets[i - 1])
    }
  })
})

describe('exhaustionDateP50', () => {
  it('refuses (null) below 28 days of history', () => {
    const { daily } = loadForecastFixture('decaying')
    expect(exhaustionDateP50(daily.slice(-20), new Decimal(45000), TODAY, calendarDateMath)).toBeNull()
  })

  it('pinned: the first date the p50 central path reaches remaining=45000', () => {
    const { daily } = loadForecastFixture('decaying')
    expect(exhaustionDateP50(daily, new Decimal(45000), TODAY, calendarDateMath)).toBe('2027-05-30')
  })

  it('null when the central path never reaches remaining within the cap', () => {
    const { daily } = loadForecastFixture('decaying')
    expect(exhaustionDateP50(daily, new Decimal(100000), TODAY, calendarDateMath)).toBeNull()
  })
})
