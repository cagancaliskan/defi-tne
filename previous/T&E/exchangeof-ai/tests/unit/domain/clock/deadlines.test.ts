/* Named clocks — 20 §3: ≤5 bd (via addBusinessDays, tested in business.test.ts), same
   day, ≤10 bd, 28 days, ≤2 bd. Invariant 2: payout is 28 CALENDAR days, never business. */
import { describe, expect, it } from 'vitest'
import { executionWindow, payoutDeadline, printWindow, quoteValidity, transferBy } from '@/domain/clock'

describe('domain/clock payoutDeadline — Invariant 2: +28 calendar days, boundary inclusive', () => {
  it('adds exactly 28×24h, not business days', () => {
    expect(payoutDeadline('2026-01-01T00:00:00.000Z')).toBe('2026-01-29T00:00:00.000Z')
  })
  it('crosses a weekend without skipping (calendar, not business)', () => {
    // 2026-01-01 is a Thursday; +28 calendar days lands on 2026-01-29 regardless of how
    // many weekends/holidays fall in between.
    expect(payoutDeadline('2026-01-01T09:00:00.000Z')).toBe('2026-01-29T09:00:00.000Z')
  })
})

describe('domain/clock quoteValidity — ADR-12: reveal + 48h', () => {
  it('adds exactly 48 hours', () => {
    expect(quoteValidity('2026-06-01T10:00:00.000Z')).toBe('2026-06-03T10:00:00.000Z')
  })
})

describe('domain/clock executionWindow — Invariant 3: consented_at + 10 business days', () => {
  it('skips weekends AND a US federal holiday inside the window', () => {
    // 2026-01-05 is a Monday. Counting 10 business days forward lands on 2026-01-19,
    // but that date is MLK Day (a US federal holiday, itself not a business day), so the
    // 10th business day is actually 2026-01-20.
    expect(executionWindow('2026-01-05T00:00:00.000Z', 'US')).toBe('2026-01-20')
  })
})

describe('domain/clock printWindow — settled_at + 2 business days', () => {
  it('skips a weekend', () => {
    // 2026-01-02 is a Friday; +2 business days skips the weekend, lands Tuesday 01-06.
    expect(printWindow('2026-01-02T00:00:00.000Z', 'US')).toBe('2026-01-06')
  })
})

describe('domain/clock transferBy — 20 §3: expires_on − cycleDays (calendar)', () => {
  it('subtracts calendar days', () => {
    expect(transferBy('2026-06-30', 15)).toBe('2026-06-15')
  })
})
