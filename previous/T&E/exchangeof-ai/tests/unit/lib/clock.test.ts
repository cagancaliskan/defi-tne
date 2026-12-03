import { afterEach, describe, expect, it } from 'vitest'
import { calendarDateOf, clock, FixedClock, isoDateOf, OffsetClock, resetClockProvider, setClockProvider, DAY_MS } from '@/lib/clock'

describe('lib/clock', () => {
  afterEach(() => resetClockProvider())

  it('FixedClock pins the instant and rejects non-Z input', () => {
    const c = new FixedClock('2026-09-14T09:00:00Z')
    expect(c.iso()).toBe('2026-09-14T09:00:00.000Z')
    expect(c.today()).toBe('2026-09-14')
    expect(() => new FixedClock('2026-09-14T09:00:00+03:00')).toThrow(/Z/)
  })
  it('the provider can be swapped and restored', () => {
    setClockProvider(() => new FixedClock('2026-10-23T09:00:00Z'))
    expect(clock().today()).toBe('2026-10-23')
    resetClockProvider()
    expect(clock().today()).not.toBe('2026-10-23')
  })
  it('OffsetClock advances', () => {
    const c = new OffsetClock(new FixedClock('2026-09-14T09:00:00Z'), 28 * DAY_MS)
    expect(c.today()).toBe('2026-10-12')
  })
})

/* The date picker's bridge (B1-C0, 26 Sep 2026; A3 §6.1): ISO in, ISO out, through LOCAL days. */
describe('calendarDateOf / isoDateOf', () => {
  it('round-trips a calendar day through a local Date, whatever the zone', () => {
    for (const iso of ['2026-03-01', '2026-12-31', '2024-02-29', '2027-01-10']) {
      const d = calendarDateOf(iso)
      expect(d, iso).toBeDefined()
      expect(d!.getHours(), 'local midnight').toBe(0)
      expect(isoDateOf(d!)).toBe(iso)
    }
    expect(isoDateOf(calendarDateOf('2026-09-14T09:00:00.000Z')!)).toBe('2026-09-14')
  })

  it('answers undefined for what is not a real calendar day', () => {
    for (const bad of ['2026-02-30', '2026-13-01', '14/09/2026', '', null, undefined]) expect(calendarDateOf(bad), String(bad)).toBeUndefined()
  })
})
