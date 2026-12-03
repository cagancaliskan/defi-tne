/* The buyer's confirmation, pure (founder decision 4, D4; founder answer Q-F5; 0606).
   The deadline in the buyer's calendar, the lapse instant, the three reminders after the first
   notice (one business day left, four hours, one hour — each once, never a burst), and the three
   guard mirrors with the reason code the database raises for the same condition. */
import { describe, expect, it, vi } from 'vitest'

// No database in the unit config: lib/actions/lifecycle/guards imports the query layer.
vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), loadClockOverride: async () => null }))
import {
  calendarForResidency,
  CONFIRMATION_REMINDERS,
  CONFIRMATION_WINDOW_BUSINESS_DAYS,
  confirmationDueOn,
  confirmationLapsed,
  confirmationReminderDue,
} from '@/domain/lifecycle/clocks'
import { BUYER_CONFIRMATION_STATES, DECLINE_REASONS } from '@/domain/lifecycle/buyer-confirmation'
import { gConsentRequested, gSliceExpired, gWithdrawnFromMatched } from '@/domain/lifecycle/guards'
import { firstFailure, GUARD_REASON } from '@/lib/actions/lifecycle/guards'
import { REASON_RULES } from '@/lib/actions/lifecycle/types'

describe('the window (Q-F5: two business days)', () => {
  it('is two business days', () => {
    expect(CONFIRMATION_WINDOW_BUSINESS_DAYS).toBe(2)
  })
  it('a TR resident counts in the TR calendar, everyone else in the US one', () => {
    expect(calendarForResidency('TR')).toBe('TR')
    expect(calendarForResidency(' tr ')).toBe('TR')
    expect(calendarForResidency('GB')).toBe('US')
    expect(calendarForResidency(null)).toBe('US')
  })
  it('skips the weekend: a Friday match is due the Tuesday', () => {
    expect(confirmationDueOn('2026-09-25T10:00:00.000Z', 'US')).toBe('2026-09-29')
    expect(confirmationDueOn('2026-09-25T10:00:00.000Z', 'TR')).toBe('2026-09-29')
  })
  it('skips a US holiday (Thanksgiving, 26 Nov 2026) for a US-calendar buyer only', () => {
    expect(confirmationDueOn('2026-11-25T09:00:00.000Z', 'US')).toBe('2026-11-30')
    expect(confirmationDueOn('2026-11-25T09:00:00.000Z', 'TR')).toBe('2026-11-27')
  })
  it('skips a TR holiday (Republic Day, 29 Oct 2026) for a TR buyer only', () => {
    expect(confirmationDueOn('2026-10-27T09:00:00.000Z', 'TR')).toBe('2026-10-30')
    expect(confirmationDueOn('2026-10-27T09:00:00.000Z', 'US')).toBe('2026-10-29')
  })
  it('counts from the match UTC date, the database floor’s own', () => {
    // 23:30 UTC on a Monday is still Monday for the floor: due Wednesday.
    expect(confirmationDueOn('2026-09-28T23:30:00.000Z', 'US')).toBe('2026-09-30')
  })
  it('lapses at the deadline instant, not a millisecond before', () => {
    const due = '2026-09-29T21:00:00.000Z'
    expect(confirmationLapsed(due, '2026-09-29T20:59:59.999Z')).toBe(false)
    expect(confirmationLapsed(due, '2026-09-29T21:00:00.000Z')).toBe(true)
    expect(confirmationLapsed(due, '2026-09-30T08:00:00.000Z')).toBe(true)
  })
})

describe('the three reminders after the first notice (Q-F5)', () => {
  const due = '2026-09-29T21:00:00.000Z' // the end of Tuesday in Istanbul
  it('are one business day, four hours and one hour before the deadline', () => {
    expect(CONFIRMATION_REMINDERS.map((r) => [r.stage, r.hoursBefore])).toEqual([['day', 24], ['hours4', 4], ['hour1', 1]])
  })
  it('none before the last business day begins', () => {
    expect(confirmationReminderDue(due, '2026-09-28T20:59:59.000Z')).toBeNull()
  })
  it('one business day left from the last day’s start', () => {
    expect(confirmationReminderDue(due, '2026-09-28T21:00:00.000Z')).toBe('day')
    expect(confirmationReminderDue(due, '2026-09-29T16:59:00.000Z')).toBe('day')
  })
  it('four hours, then one hour, before the deadline', () => {
    expect(confirmationReminderDue(due, '2026-09-29T17:00:00.000Z')).toBe('hours4')
    expect(confirmationReminderDue(due, '2026-09-29T19:59:00.000Z')).toBe('hours4')
    expect(confirmationReminderDue(due, '2026-09-29T20:00:00.000Z')).toBe('hour1')
  })
  it('a run that missed two stages sends only the latest one — never a burst', () => {
    expect(confirmationReminderDue(due, '2026-09-29T20:30:00.000Z')).toBe('hour1')
  })
  it('none once the window has closed (the lapse takes over)', () => {
    expect(confirmationReminderDue(due, '2026-09-29T21:00:00.000Z')).toBeNull()
  })
})

describe('the guard mirrors (0606 §6)', () => {
  const now = '2026-09-28T10:00:00.000Z'
  const poll = { polledAt: '2026-09-28T09:00:00.000Z', ok: true }
  it('g_consent_requested waits for a confirmation the buyer asked for, and only then', () => {
    for (const s of BUYER_CONFIRMATION_STATES) {
      const r = gConsentRequested({ now, attestationPoll: poll, consentRequestSent: true, buyerConfirmation: s })
      expect(r.find((g) => g.guard === 'g_consent_requested.buyer_confirmed')?.passed, s).toBe(s === 'confirmed')
    }
    expect(gConsentRequested({ now, attestationPoll: poll, consentRequestSent: true }).every((g) => g.passed)).toBe(true)
    expect(gConsentRequested({ now, attestationPoll: poll, consentRequestSent: true, buyerConfirmation: null }).every((g) => g.passed)).toBe(true)
  })
  it('the refusal reads as the database’s own code', () => {
    const r = gConsentRequested({ now, attestationPoll: poll, consentRequestSent: true, buyerConfirmation: 'pending' })
    expect(firstFailure(r)?.code).toBe('buyer_confirmation_pending')
    expect(GUARD_REASON['g_consent_requested.buyer_confirmed']).toBe('buyer_confirmation_pending')
    expect(REASON_RULES).toHaveProperty('buyer_confirmation_pending')
  })
  it('g_withdrawn_from_matched: a buyer that declined withdraws at no one’s cost; the seller’s rule is unchanged', () => {
    expect(gWithdrawnFromMatched({ buyerDocumentedCostsPaid: false, buyerDeclined: true })[0].passed).toBe(true)
    expect(gWithdrawnFromMatched({ buyerDocumentedCostsPaid: false })[0].passed).toBe(false)
    expect(firstFailure(gWithdrawnFromMatched({ buyerDocumentedCostsPaid: false }))?.code).toBe('buyer_costs_undocumented')
  })
  it('g_slice_expired: a closed confirmation window expires a matched slice before transfer_by', () => {
    expect(gSliceExpired({ today: '2026-10-01', transferBy: '2026-12-01', confirmationLapsed: true })[0].passed).toBe(true)
    expect(gSliceExpired({ today: '2026-10-01', transferBy: '2026-12-01' })[0].passed).toBe(false)
  })
  it('the decline reasons are four codes, never free text', () => {
    expect([...DECLINE_REASONS]).toEqual(['price', 'units', 'timing', 'other'])
  })
})
