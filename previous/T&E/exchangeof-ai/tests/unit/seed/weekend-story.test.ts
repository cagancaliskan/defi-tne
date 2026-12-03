/* Debt register #83 — a seed taken on a weekend tells the Monday story.

   On the real date the seed's "today" is the most recent 09:00 UTC (db/seed/scenario.ts
   `epochAt`). A demo story is written for a working day: the daily FX table has no row for a
   Saturday or a Sunday (adapters/mock/reference.ts falls back to the nearest prior date), the
   usage fixtures are weekend-quiet by construction (scripts/gen-fixtures.ts), and the desk's
   manual weekly readings are dated from the epoch's Monday (db/seed/desk.ts). So:

     · Monday to Friday hold: the epoch is that day's 09:00 UTC (08:59 is still the day before);
     · a Saturday or a Sunday rolls back to the Friday 09:00 UTC before it, and so does a
       Monday before 09:00 (its most recent 09:00 is a Sunday's);
     · the demo clock (MOCK_CLOCK=1) is never rolled — a pinned CLOCK_EPOCH is what was said.

   Pure: `epochAt(env, nowMs)` takes the wall-clock reading as an argument. 2026-10-12 is a Monday. */
import { afterEach, describe, expect, it } from 'vitest'

import { DEFAULT_CLOCK_EPOCH, epoch, epochAt } from '@/db/seed/scenario'

const REAL = { MOCK_CLOCK: undefined, CLOCK_EPOCH: '2026-09-14T09:00:00Z' } as const
const ms = (iso: string) => Date.parse(iso)
const real = (iso: string) => epochAt(REAL, ms(iso)).toISOString()
const HOUR = 3_600_000
const DAY = 24 * HOUR

// 12 Oct 2026 (Mon) … 18 Oct 2026 (Sun); 09:00 and 23:59 of each day.
const WEEK = [
  { day: '2026-10-12', name: 'Monday' },
  { day: '2026-10-13', name: 'Tuesday' },
  { day: '2026-10-14', name: 'Wednesday' },
  { day: '2026-10-15', name: 'Thursday' },
  { day: '2026-10-16', name: 'Friday' },
  { day: '2026-10-17', name: 'Saturday' },
  { day: '2026-10-18', name: 'Sunday' },
] as const

describe('epochAt — every weekday holds', () => {
  for (const { day, name } of WEEK.slice(0, 5)) {
    it(`${name}: from 09:00 UTC to midnight the epoch is that day's 09:00 UTC`, () => {
      for (const time of ['09:00:00.000', '09:00:00.001', '12:30:00.000', '23:59:59.999']) {
        expect(real(`${day}T${time}Z`), `${name} ${time}`).toBe(`${day}T09:00:00.000Z`)
      }
    })
  }

  it('Tuesday to Friday before 09:00 is still the day before, which is a weekday', () => {
    expect(real('2026-10-13T08:59:59.999Z')).toBe('2026-10-12T09:00:00.000Z')
    expect(real('2026-10-14T00:00:00.000Z')).toBe('2026-10-13T09:00:00.000Z')
    expect(real('2026-10-15T03:00:00.000Z')).toBe('2026-10-14T09:00:00.000Z')
    expect(real('2026-10-16T08:00:00.000Z')).toBe('2026-10-15T09:00:00.000Z')
  })
})

describe('epochAt — a weekend rolls back to Friday 09:00 UTC', () => {
  it('Saturday, all day, is the Friday before', () => {
    expect(real('2026-10-17T00:00:00.000Z')).toBe('2026-10-16T09:00:00.000Z')
    expect(real('2026-10-17T08:59:59.999Z')).toBe('2026-10-16T09:00:00.000Z')
    expect(real('2026-10-17T09:00:00.000Z')).toBe('2026-10-16T09:00:00.000Z')
    expect(real('2026-10-17T23:59:59.999Z')).toBe('2026-10-16T09:00:00.000Z')
  })

  it('Sunday, all day, is the Friday before (two days back)', () => {
    expect(real('2026-10-18T00:00:00.000Z')).toBe('2026-10-16T09:00:00.000Z')
    expect(real('2026-10-18T09:00:00.000Z')).toBe('2026-10-16T09:00:00.000Z')
    expect(real('2026-10-18T23:59:59.999Z')).toBe('2026-10-16T09:00:00.000Z')
  })

  it('Monday before 09:00 UTC is still the weekend, so it is the Friday before; at 09:00 it is Monday', () => {
    expect(real('2026-10-19T00:00:00.000Z')).toBe('2026-10-16T09:00:00.000Z')
    expect(real('2026-10-19T08:59:59.999Z')).toBe('2026-10-16T09:00:00.000Z')
    expect(real('2026-10-19T09:00:00.000Z')).toBe('2026-10-19T09:00:00.000Z')
  })

  it('crosses a month and a year the same way', () => {
    // 31 Oct 2026 is a Saturday, 1 Nov a Sunday.
    expect(real('2026-11-01T03:00:00.000Z')).toBe('2026-10-30T09:00:00.000Z')
    // 1 Jan 2028 is a Saturday: the Friday is 31 Dec 2027.
    expect(real('2028-01-01T15:00:00.000Z')).toBe('2027-12-31T09:00:00.000Z')
  })

  it('MOCK_CLOCK=0 behaves as unset', () => {
    expect(epochAt({ MOCK_CLOCK: '0', CLOCK_EPOCH: '2026-09-14T09:00:00Z' }, ms('2026-10-17T12:00:00Z')).toISOString()).toBe('2026-10-16T09:00:00.000Z')
  })
})

describe('epochAt — for every hour of two years', () => {
  it('is a Monday-to-Friday 09:00:00.000 UTC, never after now, and at most 72 hours before it', () => {
    let weekendSeen = 0
    for (let t = ms('2026-01-01T00:00:00Z'); t < ms('2028-01-01T00:00:00Z'); t += HOUR) {
      const e = epochAt(REAL, t)
      const label = new Date(t).toISOString()
      expect(e.getUTCDay(), label).toBeGreaterThanOrEqual(1)
      expect(e.getUTCDay(), label).toBeLessThanOrEqual(5)
      expect([e.getUTCHours(), e.getUTCMinutes(), e.getUTCSeconds(), e.getUTCMilliseconds()], label).toEqual([9, 0, 0, 0])
      expect(e.getTime(), label).toBeLessThanOrEqual(t)
      expect(t - e.getTime(), label).toBeLessThan(3 * DAY)
      // A weekday morning's epoch is never more than a day behind: only a weekend reaches further back.
      const wall = new Date(t).getUTCDay()
      const wallIsWorkingTime = (wall >= 2 && wall <= 5) || (wall === 1 && new Date(t).getUTCHours() >= 9)
      if (wallIsWorkingTime) expect(t - e.getTime(), label).toBeLessThan(DAY + 9 * HOUR)
      else weekendSeen++
      // Idempotent: a seed dated at its own epoch dates itself to the same epoch.
      expect(epochAt(REAL, e.getTime()).getTime(), label).toBe(e.getTime())
    }
    expect(weekendSeen).toBeGreaterThan(0)
  })

  it('every Monday-to-Friday 09:00 from 2026 to 2027 is its own epoch, exactly', () => {
    let held = 0
    for (let t = ms('2026-01-01T09:00:00Z'); t < ms('2028-01-01T00:00:00Z'); t += DAY) {
      const wall = new Date(t).getUTCDay()
      if (wall === 0 || wall === 6) continue
      expect(epochAt(REAL, t).getTime(), new Date(t).toISOString()).toBe(t)
      held++
    }
    expect(held).toBeGreaterThan(500)
  })
})

describe('epochAt — the demo clock is never rolled', () => {
  it('the default epoch is a Monday and is exactly 2026-09-14T09:00Z', () => {
    expect(new Date(DEFAULT_CLOCK_EPOCH).getUTCDay()).toBe(1)
    expect(epochAt({ MOCK_CLOCK: '1' }, ms('2026-10-17T12:00:00Z')).toISOString()).toBe('2026-09-14T09:00:00.000Z')
  })

  it('a pinned CLOCK_EPOCH on a Saturday or a Sunday stays where it was pinned', () => {
    expect(epochAt({ MOCK_CLOCK: '1', CLOCK_EPOCH: '2026-10-17T09:00:00Z' }, ms('2026-10-19T12:00:00Z')).toISOString()).toBe('2026-10-17T09:00:00.000Z')
    expect(epochAt({ MOCK_CLOCK: '1', CLOCK_EPOCH: '2026-10-18T09:00:00Z' }, ms('2026-10-19T12:00:00Z')).toISOString()).toBe('2026-10-18T09:00:00.000Z')
  })
})

describe('epoch() — on the real date, whatever day the suite runs', () => {
  const saved = { MOCK_CLOCK: process.env.MOCK_CLOCK, CLOCK_EPOCH: process.env.CLOCK_EPOCH }
  afterEach(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  })

  it('is a working day at 09:00 UTC', () => {
    process.env.MOCK_CLOCK = '0'
    const e = epoch()
    expect(e.getUTCDay()).toBeGreaterThanOrEqual(1)
    expect(e.getUTCDay()).toBeLessThanOrEqual(5)
    expect(e.toISOString()).toMatch(/T09:00:00\.000Z$/)
  })
})
