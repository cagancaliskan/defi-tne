/* lib/queries/provider/record.ts's `percentile` — nearest-rank, no interpolation, the
   `daysToConsent` median/p10/p90 the /provider/record page renders. No database: the
   module imports the query layer, whose client opens a pool at import (mirrors
   tests/actions/transfers/actor.test.ts's own guard). */
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), loadClockOverride: async () => null }))
import { percentile } from '@/lib/queries/provider/record'

describe('percentile — nearest-rank, no interpolation', () => {
  it('empty input is null, not NaN or a throw', () => {
    expect(percentile([], 50)).toBeNull()
  })
  it('a single value is every percentile', () => {
    expect(percentile([7], 10)).toBe(7)
    expect(percentile([7], 50)).toBe(7)
    expect(percentile([7], 90)).toBe(7)
  })
  it('median of an odd-length series is the middle value', () => {
    expect(percentile([1, 2, 3, 4, 5], 50)).toBe(3)
  })
  it('p10/p90 bracket the series (nearest-rank, ceiling)', () => {
    const xs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    expect(percentile(xs, 10)).toBe(1)
    expect(percentile(xs, 90)).toBe(9)
  })
  it('rank is always at least 1 — a tiny percentile on a short series never indexes before the array', () => {
    expect(percentile([5, 6], 1)).toBe(5)
  })
})
