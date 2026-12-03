/* Holiday tables 2026–2028 — P3e brief. US dates are cross-checked against the codified
   rules (5 U.S.C. §6103); TR religious dates are [EST] (see domain/clock/holidays.ts). */
import { describe, expect, it } from 'vitest'
import { HOLIDAY_TABLE_MAX, HOLIDAY_TABLE_MIN, isHoliday, trFixedHolidays, usFederalHolidays } from '@/domain/clock'

describe('domain/clock usFederalHolidays — computed from 5 U.S.C. §6103, not hand-typed', () => {
  it('2026: the eleven holidays land on the correct, independently-verified dates', () => {
    const dates = usFederalHolidays(2026).map((h) => h.date)
    expect(dates).toEqual([
      '2026-01-01', // New Year's Day, Thursday — no weekend shift
      '2026-01-19', // MLK — 3rd Monday of January
      '2026-02-16', // Washington's Birthday — 3rd Monday of February
      '2026-05-25', // Memorial Day — last Monday of May
      '2026-06-19', // Juneteenth, Friday — no shift
      '2026-07-03', // Independence Day falls Saturday 07-04 — observed Friday 07-03
      '2026-09-07', // Labor Day — 1st Monday of September
      '2026-10-12', // Columbus Day — 2nd Monday of October
      '2026-11-11', // Veterans Day, Wednesday — no shift
      '2026-11-26', // Thanksgiving — 4th Thursday of November
      '2026-12-25', // Christmas, Friday — no shift
    ])
  })
  it('2027: Christmas (Saturday) observed the preceding Friday', () => {
    const christmas = usFederalHolidays(2027).find((h) => h.name === 'Christmas Day')!
    expect(christmas.date).toBe('2027-12-24')
  })
  it("2028: New Year's Day (Saturday) observed 31 Dec 2027 — the weekend-shift crosses a year boundary", () => {
    const newYears = usFederalHolidays(2028).find((h) => h.name === "New Year's Day")!
    expect(newYears.date).toBe('2027-12-31')
    // and that spillover date is a holiday under isHoliday's merged set:
    expect(isHoliday('2027-12-31', 'US')).toBe(true)
  })
})

describe('domain/clock trFixedHolidays — calendar-fixed, never weekend-shifted', () => {
  it('the seven national holidays land on their fixed month/day every year', () => {
    const dates2027 = trFixedHolidays(2027).map((h) => h.date)
    expect(dates2027).toEqual(['2027-01-01', '2027-04-23', '2027-05-01', '2027-05-19', '2027-07-15', '2027-08-30', '2027-10-29'])
  })
})

describe('domain/clock isHoliday', () => {
  it('recognises an [EST] TR religious holiday date', () => {
    expect(isHoliday('2026-05-28', 'TR')).toBe(true) // Kurban Bayramı [EST]
  })
  it('an ordinary weekday is not a holiday in either calendar', () => {
    expect(isHoliday('2026-06-10', 'US')).toBe(false)
    expect(isHoliday('2026-06-10', 'TR')).toBe(false)
  })
  it('refuses a date outside the 2026–2028 table', () => {
    expect(() => isHoliday('2025-12-31', 'US')).toThrow(RangeError)
    expect(() => isHoliday('2029-01-01', 'TR')).toThrow(RangeError)
  })
  it('the table bounds are exactly 2026-01-01..2028-12-31', () => {
    expect(HOLIDAY_TABLE_MIN).toBe('2026-01-01')
    expect(HOLIDAY_TABLE_MAX).toBe('2028-12-31')
  })
})
