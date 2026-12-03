import { describe, expect, it } from 'vitest'
import { UnreviewedRowError, uncommencedSchedule } from '@/domain/lease'
import type { UncommencedRow } from '@/domain/lease'

function row(over: Partial<UncommencedRow> = {}): UncommencedRow {
  return { reviewedBy: 'user-1', notYetCommenced: true, expectedCommencement: '2027-01-01', committedUndiscounted: 1000, ...over }
}

describe('uncommencedSchedule — 05 §2.7: nothing exports unreviewed', () => {
  it('returns only the not-yet-commenced, reviewed rows', () => {
    const rows = [row(), { ...row(), notYetCommenced: false }]
    const out = uncommencedSchedule(rows)
    expect(out).toHaveLength(1)
  })

  it('refuses (throws) the whole export when a not-yet-commenced row lacks reviewedBy', () => {
    const rows = [row(), row({ reviewedBy: null })]
    expect(() => uncommencedSchedule(rows)).toThrow(UnreviewedRowError)
  })

  it('a reviewedBy=null row that is NOT not-yet-commenced does not block the export', () => {
    const rows = [row(), { ...row({ reviewedBy: null }), notYetCommenced: false }]
    expect(() => uncommencedSchedule(rows)).not.toThrow()
    expect(uncommencedSchedule(rows)).toHaveLength(1)
  })

  it('an empty schedule exports cleanly', () => {
    expect(uncommencedSchedule([])).toEqual([])
  })
})
