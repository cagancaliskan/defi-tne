/* Business-day arithmetic — 20 §3 clocks, Invariant 3. docs/design/panel/integrity.md §3.15. */
import { describe, expect, it } from 'vitest'
import { addBusinessDays, businessDaysBetween, isBusinessDay } from '@/domain/clock'

describe('domain/clock addBusinessDays — US calendar', () => {
  it('skips a weekend: Friday + 1 business day is Monday', () => {
    // 2026-01-02 is a Friday.
    expect(addBusinessDays('2026-01-02', 1, 'US')).toBe('2026-01-05')
  })
  it('the start date itself is never counted — +0 is a no-op', () => {
    expect(addBusinessDays('2026-01-02', 0, 'US')).toBe('2026-01-02')
  })
  it('skips a US federal holiday: Christmas Day 2026 (Friday) is not a business day', () => {
    // 2026-12-24 Thu -> +1 business day skips 12-25 (Fri, Christmas) and the weekend, lands Monday 12-28.
    expect(addBusinessDays('2026-12-24', 1, 'US')).toBe('2026-12-28')
  })
  it('walks backward for a negative n', () => {
    expect(addBusinessDays('2026-01-05', -1, 'US')).toBe('2026-01-02')
  })
})

describe('domain/clock addBusinessDays — TR calendar', () => {
  it('skips a weekend', () => {
    // 2026-01-02 is a Friday.
    expect(addBusinessDays('2026-01-02', 1, 'TR')).toBe('2026-01-05')
  })
  it('skips a TR fixed national holiday: 2026-04-23 (Thursday)', () => {
    // 2026-04-22 Wed -> +1 skips 04-23 (Thu, holiday), lands 04-24 (Fri).
    expect(addBusinessDays('2026-04-22', 1, 'TR')).toBe('2026-04-24')
  })
  it('skips the [EST] Ramazan Bayramı window in 2026 (03-20..03-22)', () => {
    // 2026-03-19 Thu -> +1 would land 03-20 (Fri, holiday) through 03-22 (Sun) — next
    // business day is 03-23 (Mon).
    expect(addBusinessDays('2026-03-19', 1, 'TR')).toBe('2026-03-23')
  })
})

describe('domain/clock businessDaysBetween', () => {
  it('is zero for equal dates', () => {
    expect(businessDaysBetween('2026-01-05', '2026-01-05', 'US')).toBe(0)
  })
  it('counts only weekdays across a full week', () => {
    // 2026-01-05 (Mon) .. 2026-01-12 (Mon): 5 business days between (Tue..Fri, Mon).
    expect(businessDaysBetween('2026-01-05', '2026-01-12', 'US')).toBe(5)
  })
  it('is negative when b precedes a', () => {
    expect(businessDaysBetween('2026-01-12', '2026-01-05', 'US')).toBe(-5)
  })
})

describe('domain/clock isBusinessDay', () => {
  it('a Saturday is never a business day', () => {
    expect(isBusinessDay('2026-01-03', 'US')).toBe(false) // Saturday
  })
  it('an ordinary Tuesday is a business day in both calendars', () => {
    expect(isBusinessDay('2026-01-06', 'US')).toBe(true)
    expect(isBusinessDay('2026-01-06', 'TR')).toBe(true)
  })
})
