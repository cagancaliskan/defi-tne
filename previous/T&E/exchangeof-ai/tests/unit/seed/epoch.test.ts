/* Round 3, plan "make it real" Part 4a — the seed's epoch (db/seed/scenario.ts).

     · demo clock (MOCK_CLOCK=1): CLOCK_EPOCH, 2026-09-14T09:00Z when unset — the tests and the
       e2e run keep the fixture they were written against;
     · real date (MOCK_CLOCK unset or 0): the most recent 09:00 UTC at or before now — 09:00:00
       is "this morning", 08:59 is still yesterday's — a Saturday or a Sunday rolls back to
       Friday 09:00 (#83, pinned in weekend-story.test.ts) — and one reading per process, so a
       seed that straddles 09:00 cannot date half its rows a day apart.

   Pure: `epochAt(env, nowMs)` takes the wall-clock reading as an argument. */
import { afterEach, describe, expect, it } from 'vitest'

import { SystemClock } from '@/lib/clock'
import { DEFAULT_CLOCK_EPOCH, epoch, epochAt, fromEpoch } from '@/db/seed/scenario'

const ms = (iso: string) => Date.parse(iso)
const at = (env: Record<string, string | undefined>, iso: string) => epochAt(env, ms(iso)).toISOString()

describe('epochAt — the demo clock', () => {
  it('is CLOCK_EPOCH, whatever the wall clock says', () => {
    expect(at({ MOCK_CLOCK: '1', CLOCK_EPOCH: '2027-01-04T09:00:00Z' }, '2026-10-09T20:00:00Z')).toBe('2027-01-04T09:00:00.000Z')
  })

  it('defaults to 2026-09-14T09:00Z', () => {
    expect(DEFAULT_CLOCK_EPOCH).toBe('2026-09-14T09:00:00Z')
    expect(at({ MOCK_CLOCK: '1' }, '2026-10-09T20:00:00Z')).toBe('2026-09-14T09:00:00.000Z')
  })

  it('refuses an epoch that is not an instant', () => {
    expect(() => epochAt({ MOCK_CLOCK: '1', CLOCK_EPOCH: 'monday' }, 0)).toThrow(/CLOCK_EPOCH is not an instant/)
  })
})

describe('epochAt — the real date', () => {
  for (const MOCK_CLOCK of [undefined, '0']) {
    const env = { MOCK_CLOCK, CLOCK_EPOCH: '2026-09-14T09:00:00Z' }

    it(`MOCK_CLOCK=${MOCK_CLOCK ?? 'unset'}: later in the day is this morning's 09:00 UTC, CLOCK_EPOCH ignored`, () => {
      expect(at(env, '2026-10-09T20:15:00Z')).toBe('2026-10-09T09:00:00.000Z')
      expect(at(env, '2026-10-09T23:59:59.999Z')).toBe('2026-10-09T09:00:00.000Z')
    })

    it(`MOCK_CLOCK=${MOCK_CLOCK ?? 'unset'}: 09:00:00 exactly is this morning`, () => {
      expect(at(env, '2026-10-09T09:00:00.000Z')).toBe('2026-10-09T09:00:00.000Z')
    })

    it(`MOCK_CLOCK=${MOCK_CLOCK ?? 'unset'}: 08:59 is still yesterday's 09:00`, () => {
      expect(at(env, '2026-10-09T08:59:00Z')).toBe('2026-10-08T09:00:00.000Z')
      expect(at(env, '2026-10-09T08:59:59.999Z')).toBe('2026-10-08T09:00:00.000Z')
      expect(at(env, '2026-10-09T00:00:00Z')).toBe('2026-10-08T09:00:00.000Z')
    })

    it(`MOCK_CLOCK=${MOCK_CLOCK ?? 'unset'}: crosses a month and a year`, () => {
      // 31 Oct 2026 is a Saturday, so a seed taken on 1 Nov rolls on to Friday 30 Oct (#83, weekend-story.test.ts).
      expect(at(env, '2026-10-30T20:00:00Z')).toBe('2026-10-30T09:00:00.000Z')
      expect(at(env, '2026-11-02T03:00:00Z')).toBe('2026-10-30T09:00:00.000Z')
      expect(at(env, '2026-11-03T03:00:00Z')).toBe('2026-11-02T09:00:00.000Z')
      expect(at(env, '2027-01-01T08:00:00Z')).toBe('2026-12-31T09:00:00.000Z')
    })
  }
})

describe('epoch() — read once per process on the real date', () => {
  const saved = { MOCK_CLOCK: process.env.MOCK_CLOCK, CLOCK_EPOCH: process.env.CLOCK_EPOCH }
  afterEach(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  })

  it('pins the demo epoch under MOCK_CLOCK=1', () => {
    process.env.MOCK_CLOCK = '1'
    process.env.CLOCK_EPOCH = '2026-09-14T09:00:00Z'
    expect(epoch().toISOString()).toBe('2026-09-14T09:00:00.000Z')
    expect(fromEpoch(1, 2).toISOString()).toBe('2026-09-15T11:00:00.000Z')
  })

  it('is a 09:00 UTC at or before the wall clock, and the same instant on every call', () => {
    process.env.MOCK_CLOCK = '0'
    const first = epoch()
    const wall = new SystemClock().now().getTime()
    expect(first.toISOString()).toMatch(/T09:00:00\.000Z$/)
    expect(first.getTime()).toBeLessThanOrEqual(wall)
    // A day on a weekday; up to three on a weekend, which rolls back to Friday (#83).
    expect(wall - first.getTime()).toBeLessThan(3 * 86_400_000)
    expect(epoch().getTime()).toBe(first.getTime())
    expect(fromEpoch(0).getTime()).toBe(first.getTime())
  })
})
