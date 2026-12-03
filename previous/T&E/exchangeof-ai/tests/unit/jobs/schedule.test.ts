/* lib/jobs/schedule.ts · the 5-field cron matcher (free stack P1, 19 Oct 2026): every expression form the schedule
   uses — `*`, a number, a list, a step on `*` (`/n`) — plus ranges, the rules cron itself keeps (Sunday is 0 or 7; day of month OR
   day of week when both are restricted), what it refuses, and `latestTick`: the most recent tick AT OR BEFORE now,
   on the minute, UTC. 19 October 2026 is a Monday. Pure, no clock, no database. */
import { describe, expect, it } from 'vitest'

import { isoZOfEpochMs } from '@/domain/clock'
import { latestTick, matches, parseCron } from '@/lib/jobs/schedule'

const values = (expr: string, field: 'minute' | 'hour' | 'dom' | 'month' | 'dow') => [...parseCron(expr)[field].values].sort((a, b) => a - b)

describe('parseCron · the forms', () => {
  it('* is every value of the field', () => {
    expect(values('* * * * *', 'minute')).toHaveLength(60)
    expect(values('* * * * *', 'hour')).toHaveLength(24)
    expect(values('* * * * *', 'dom')).toEqual(Array.from({ length: 31 }, (_, i) => i + 1))
    expect(values('* * * * *', 'month')).toEqual(Array.from({ length: 12 }, (_, i) => i + 1))
    expect(values('* * * * *', 'dow')).toEqual([0, 1, 2, 3, 4, 5, 6])
  })

  it('a number is that value alone', () => {
    expect(values('45 2 * * *', 'minute')).toEqual([45])
    expect(values('45 2 * * *', 'hour')).toEqual([2])
    expect(values('0 6 * * 1', 'dow')).toEqual([1])
  })

  it('a list is each of its items', () => {
    expect(values('5,20,35,50 * * * *', 'minute')).toEqual([5, 20, 35, 50])
    expect(values('0 6 1 1,4,7,10 *', 'month')).toEqual([1, 4, 7, 10])
  })

  it('*/n steps from the field\'s first value', () => {
    expect(values('*/15 * * * *', 'minute')).toEqual([0, 15, 30, 45])
    expect(values('*/30 * * * *', 'minute')).toEqual([0, 30])
    expect(values('0 */6 * * *', 'hour')).toEqual([0, 6, 12, 18])
    expect(values('* * */10 * *', 'dom')).toEqual([1, 11, 21, 31])
  })

  it('a range a-b, and a-b/n (no schedule row uses one yet)', () => {
    expect(values('0 9 * * 1-5', 'dow')).toEqual([1, 2, 3, 4, 5])
    expect(values('10-40/10 * * * *', 'minute')).toEqual([10, 20, 30, 40])
    expect(values('0,30 8-9 * * *', 'hour')).toEqual([8, 9])
  })

  it('Sunday is 0 and 7', () => {
    expect(values('0 0 * * 7', 'dow')).toEqual([0])
    expect(values('0 0 * * 0,7', 'dow')).toEqual([0])
    expect(values('0 0 * * 5-7', 'dow')).toEqual([0, 5, 6])
  })

  it('marks a field written from * as unrestricted, and only that', () => {
    const c = parseCron('0 6 1 1,4,7,10 *')
    expect([c.minute.star, c.hour.star, c.dom.star, c.month.star, c.dow.star]).toEqual([false, false, false, false, true])
    expect(parseCron('*/5 * * * *').minute.star).toBe(true)
  })

  it('takes surrounding and repeated spaces', () => {
    expect(values('  0   2 * * *  ', 'hour')).toEqual([2])
  })
})

describe('parseCron · what it refuses', () => {
  it.each([
    ['four fields', '* * * *'],
    ['six fields', '0 * * * * *'],
    ['minute 60', '60 * * * *'],
    ['hour 24', '0 24 * * *'],
    ['day of month 0', '0 0 0 * *'],
    ['day of month 32', '0 0 32 * *'],
    ['month 0', '0 0 * 0 *'],
    ['month 13', '0 0 * 13 *'],
    ['day of week 8', '0 0 * * 8'],
    ['a name', '0 0 * * MON'],
    ['a question mark', '0 0 ? * *'],
    ['a last-day L', '0 0 L * *'],
    ['a step of zero', '*/0 * * * *'],
    ['a step on a single number', '5/10 * * * *'],
    ['two steps', '*/5/2 * * * *'],
    ['a backwards range', '0 0 * * 5-1'],
    ['an empty list item', '0,,30 * * * *'],
    ['a negative number', '-5 * * * *'],
    ['a fraction', '1.5 * * * *'],
  ])('%s: %s', (_why, expr) => {
    expect(() => parseCron(expr)).toThrow(/^cron: /)
  })
})

describe('matches · one minute, UTC, seconds ignored', () => {
  it('a list of minutes', () => {
    expect(matches('5,20,35,50 * * * *', '2026-10-19T09:20:00.000Z')).toBe(true)
    expect(matches('5,20,35,50 * * * *', '2026-10-19T09:20:59.999Z')).toBe(true)
    expect(matches('5,20,35,50 * * * *', '2026-10-19T09:21:00.000Z')).toBe(false)
  })

  it('a weekday: 19 Oct 2026 is a Monday, 18 Oct a Sunday', () => {
    expect(matches('0 6 * * 1', '2026-10-19T06:00:00.000Z')).toBe(true)
    expect(matches('0 6 * * 1', '2026-10-18T06:00:00.000Z')).toBe(false)
    expect(matches('0 6 * * 0', '2026-10-18T06:00:00.000Z')).toBe(true)
    expect(matches('0 6 * * 7', '2026-10-18T06:00:00.000Z')).toBe(true)
  })

  it('day of month AND day of week both restricted: either one (cron\'s rule)', () => {
    // 13th or a Friday. 13 Oct 2026 is a Tuesday; 16 Oct 2026 a Friday; 14 Oct neither.
    expect(matches('0 0 13 * 5', '2026-10-13T00:00:00.000Z')).toBe(true)
    expect(matches('0 0 13 * 5', '2026-10-16T00:00:00.000Z')).toBe(true)
    expect(matches('0 0 13 * 5', '2026-10-14T00:00:00.000Z')).toBe(false)
  })

  it('one of them written from *: both must hold', () => {
    expect(matches('0 0 */2 * 5', '2026-10-16T00:00:00.000Z')).toBe(false) // a Friday, but the 16th is not odd
    expect(matches('0 0 */2 * 5', '2026-10-23T00:00:00.000Z')).toBe(true) // a Friday, the 23rd
  })

  it('refuses an instant that is not ISO with Z', () => {
    expect(() => matches('* * * * *', '2026-10-19 09:00')).toThrow()
  })
})

describe('latestTick · the most recent tick at or before now', () => {
  it('every minute: the minute now is in', () => {
    expect(latestTick('* * * * *', '2026-10-19T09:20:30.123Z')).toBe('2026-10-19T09:20:00.000Z')
  })

  it('a tick exactly at now counts; a moment before, the previous one does', () => {
    expect(latestTick('20 * * * *', '2026-10-19T09:20:00.000Z')).toBe('2026-10-19T09:20:00.000Z')
    expect(latestTick('20 * * * *', '2026-10-19T09:19:59.999Z')).toBe('2026-10-19T08:20:00.000Z')
  })

  it('*/n and lists', () => {
    expect(latestTick('*/30 * * * *', '2026-10-19T09:59:00.000Z')).toBe('2026-10-19T09:30:00.000Z')
    expect(latestTick('*/15 * * * *', '2026-10-19T09:14:59.000Z')).toBe('2026-10-19T09:00:00.000Z')
    expect(latestTick('5,20,35,50 * * * *', '2026-10-19T09:04:00.000Z')).toBe('2026-10-19T08:50:00.000Z')
    expect(latestTick('0 */6 * * *', '2026-10-19T05:59:00.000Z')).toBe('2026-10-19T00:00:00.000Z')
    expect(latestTick('0 */6 * * *', '2026-10-19T06:00:00.000Z')).toBe('2026-10-19T06:00:00.000Z')
  })

  it('daily: before today\'s hour, yesterday\'s', () => {
    expect(latestTick('0 2 * * *', '2026-10-19T01:59:00.000Z')).toBe('2026-10-18T02:00:00.000Z')
    expect(latestTick('0 2 * * *', '2026-10-19T02:00:00.000Z')).toBe('2026-10-19T02:00:00.000Z')
    expect(latestTick('5 0 * * 1', '2026-10-19T00:04:00.000Z')).toBe('2026-10-12T00:05:00.000Z')
  })

  it('weekly: Monday 06:00', () => {
    expect(latestTick('0 6 * * 1', '2026-10-19T05:59:00.000Z')).toBe('2026-10-12T06:00:00.000Z')
    expect(latestTick('0 6 * * 1', '2026-10-19T06:00:00.000Z')).toBe('2026-10-19T06:00:00.000Z')
    expect(latestTick('0 6 * * 1', '2026-10-25T23:59:00.000Z')).toBe('2026-10-19T06:00:00.000Z')
  })

  it('quarterly: the first of January, April, July and October, across a year', () => {
    const q = '0 6 1 1,4,7,10 *'
    expect(latestTick(q, '2026-10-19T09:00:00.000Z')).toBe('2026-10-01T06:00:00.000Z')
    expect(latestTick(q, '2026-10-01T05:59:00.000Z')).toBe('2026-07-01T06:00:00.000Z')
    expect(latestTick(q, '2026-03-15T00:00:00.000Z')).toBe('2026-01-01T06:00:00.000Z')
    expect(latestTick(q, '2026-01-01T05:00:00.000Z')).toBe('2025-10-01T06:00:00.000Z')
  })

  it('29 February: the last leap day', () => {
    expect(latestTick('0 0 29 2 *', '2026-10-19T09:00:00.000Z')).toBe('2024-02-29T00:00:00.000Z')
  })

  it('a day that never comes: null', () => {
    expect(latestTick('0 0 31 2 *', '2026-10-19T09:00:00.000Z')).toBeNull()
    expect(latestTick('0 0 30 2 *', '2026-10-19T09:00:00.000Z')).toBeNull()
  })

  it('accepts a parsed expression too', () => {
    expect(latestTick(parseCron('30 6 * * *'), '2026-10-19T07:00:00.000Z')).toBe('2026-10-19T06:30:00.000Z')
  })

  it('every answer is itself a tick, and no later tick sits between it and now', () => {
    const NOW = '2026-10-19T09:17:42.000Z'
    for (const expr of ['* * * * *', '*/5 * * * *', '10 * * * *', '0 */6 * * *', '50 4 * * *', '0 6 * * 1', '0 6 1 1,4,7,10 *']) {
      const cron = parseCron(expr)
      const tick = latestTick(cron, NOW) as string
      expect(matches(cron, tick), expr).toBe(true)
      for (let t = Date.parse(tick) + 60_000; t <= Date.parse(NOW); t += 60_000) {
        if (matches(cron, isoZOfEpochMs(t))) throw new Error(`${expr}: ${isoZOfEpochMs(t)} is a later tick than ${tick}`)
      }
    }
  })
})
