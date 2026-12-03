import { describe, expect, it } from 'vitest'
import { calendarDateMath } from '@/domain/strand'

describe('calendarDateMath — pure calendar arithmetic, no Date object', () => {
  it('adds days across a month boundary', () => {
    expect(calendarDateMath.addDays('2026-09-14', 1)).toBe('2026-09-15')
    expect(calendarDateMath.addDays('2026-09-14', 180)).toBe('2027-03-13')
  })
  it('subtracts (negative days)', () => {
    expect(calendarDateMath.addDays('2026-09-14', -5)).toBe('2026-09-09')
  })
  it('handles the leap-year boundary correctly (2028 leap, 2027 not)', () => {
    expect(calendarDateMath.addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(calendarDateMath.addDays('2027-02-28', 1)).toBe('2027-03-01')
  })
  it('diffDays is the inverse of addDays and a leap year is 366 days', () => {
    expect(calendarDateMath.diffDays('2026-09-14', '2027-03-13')).toBe(180)
    expect(calendarDateMath.diffDays('2028-01-01', '2029-01-01')).toBe(366)
    expect(calendarDateMath.diffDays('2026-01-01', '2027-01-01')).toBe(365)
  })
  it('rejects a malformed date', () => {
    expect(() => calendarDateMath.addDays('2026-9-14', 1)).toThrow(/YYYY-MM-DD/)
  })
})
