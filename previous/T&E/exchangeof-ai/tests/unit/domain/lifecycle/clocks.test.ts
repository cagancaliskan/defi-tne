/* Business-day math (`addBusinessDays`, `businessDaysBetween`) is P3e's `domain/clock`.
   This suite exercises the P3d/P3e agreed interface end to end; it can only run once
   `domain/clock` exists (see the P3d report's "Requests to other packages"). The
   calendar-day/hour functions below it need no such dependency and are asserted with
   exact boundaries regardless. */
import { describe, expect, it } from 'vitest'
import { businessDaysSinceConsent, daysToConsent, executionDeadline, hoursToClose, payoutDeadline, printDeadline, transferBy } from '@/domain/lifecycle/clocks'

describe('domain/lifecycle clocks — calendar-day/hour arithmetic (no business calendar needed)', () => {
  it('transferBy subtracts the consent-cycle day count from expires_on', () => {
    expect(transferBy('2027-06-01', 45)).toBe('2027-04-17')
    expect(transferBy('2026-09-14', 0)).toBe('2026-09-14')
  })

  it('payoutDeadline is exactly 28 calendar days after funds_collected_at (Invariant 2)', () => {
    expect(payoutDeadline('2026-09-14T09:00:00.000Z')).toBe('2026-10-12T09:00:00.000Z')
  })

  it('daysToConsent is the calendar-day gap between sent and consented', () => {
    expect(daysToConsent('2026-09-01T00:00:00.000Z', '2026-09-05T12:00:00.000Z')).toBe(4)
  })

  it('hoursToClose is the fractional wall-clock hours from intake to print', () => {
    expect(hoursToClose('2026-09-14T09:00:00.000Z', '2026-09-14T15:30:00.000Z')).toBe(6.5)
  })
})

describe('domain/lifecycle clocks — business-day arithmetic (depends on domain/clock)', () => {
  it('executionDeadline is consented_at + 10 business days', () => {
    // 2026-09-14 is a Monday; +10 US business days lands 2026-09-28 (two weekends skipped)
    expect(executionDeadline('2026-09-14T09:00:00.000Z', 'US')).toBe('2026-09-28')
  })

  it('printDeadline is settled_at + 2 business days', () => {
    // Friday 2026-09-18 + 2 business days → Tuesday 2026-09-22 (weekend skipped)
    expect(printDeadline('2026-09-18T09:00:00.000Z', 'US')).toBe('2026-09-22')
  })

  it('businessDaysSinceConsent counts only business days elapsed', () => {
    expect(businessDaysSinceConsent('2026-09-14T09:00:00.000Z', '2026-09-21', 'US')).toBe(5)
  })
})
