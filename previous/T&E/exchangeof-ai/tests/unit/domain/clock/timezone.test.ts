/* Tenant-local time, no Intl — P3e brief. docs/design/panel/integrity.md §3.15. */
import { describe, expect, it } from 'vitest'
import { localWallClockToUtcMs, nextMondayEight, tenantLocal, TIMEZONES } from '@/domain/clock'

describe('domain/clock tenantLocal', () => {
  it('Europe/Istanbul is a plain fixed +3, weekday Monday for the plan CLOCK_EPOCH', () => {
    const local = tenantLocal('2026-09-14T09:00:00.000Z', 'Europe/Istanbul')
    expect(local.localHour).toBe(12)
    expect(local.weekday).toBe(1) // Monday
    expect(local.localDate).toBe('2026-09-14')
  })
  it('UTC is always itself', () => {
    const local = tenantLocal('2026-09-14T09:00:00.000Z', 'UTC')
    expect(local.localHour).toBe(9)
  })
  it('America/New_York in EDT (summer): 2026-07-01T13:00:00Z is 09:00 local (UTC−4)', () => {
    expect(tenantLocal('2026-07-01T13:00:00.000Z', 'America/New_York').localHour).toBe(9)
  })
  it('America/New_York in EST (winter): 2026-01-15T13:00:00Z is 08:00 local (UTC−5)', () => {
    expect(tenantLocal('2026-01-15T13:00:00.000Z', 'America/New_York').localHour).toBe(8)
  })
  it('Istanbul does NOT move across the 2026 EU DST transition (2026-03-29, 01:00 UTC) — Berlin does', () => {
    const istBefore = tenantLocal('2026-03-29T00:30:00.000Z', 'Europe/Istanbul')
    const istAfter = tenantLocal('2026-03-29T02:00:00.000Z', 'Europe/Istanbul')
    expect(istBefore.localHour).toBe(3) // 00:30 UTC + 3h
    expect(istAfter.localHour).toBe(5) // 02:00 UTC + 3h — a plain 1.5h step, no jump

    const berlinBefore = tenantLocal('2026-03-29T00:30:00.000Z', 'Europe/Berlin')
    const berlinAfter = tenantLocal('2026-03-29T02:00:00.000Z', 'Europe/Berlin')
    expect(berlinBefore.localHour).toBe(1) // CET, UTC+1
    expect(berlinAfter.localHour).toBe(4) // CEST, UTC+2 — jumped an extra hour across 01:00 UTC
  })
})

describe('domain/clock nextMondayEight — 05 §2.8 "Monday 08:00 tenant-local"', () => {
  it('from a Monday afternoon, schedules the FOLLOWING Monday', () => {
    // 2026-09-14 09:00Z is a Monday, 12:00 Istanbul local (past 08:00).
    expect(nextMondayEight('Europe/Istanbul', '2026-09-14T09:00:00.000Z')).toBe('2026-09-21T05:00:00.000Z')
  })
  it('from a Monday before 08:00 local, schedules the SAME day', () => {
    // 04:00Z is 07:00 Istanbul local, still before 08:00.
    expect(nextMondayEight('Europe/Istanbul', '2026-09-14T04:00:00.000Z')).toBe('2026-09-14T05:00:00.000Z')
  })
  it('from a Wednesday, schedules the coming Monday', () => {
    // 2026-09-16 is a Wednesday.
    expect(nextMondayEight('Europe/Istanbul', '2026-09-16T09:00:00.000Z')).toBe('2026-09-21T05:00:00.000Z')
  })
})

/* America/Chicago and America/Los_Angeles (P5-J report request 5: buyer-01/04, seller-01/04
   and the design partner fell back to UTC). US rule (Energy Policy Act of 2005): 2nd Sunday of
   March → 1st Sunday of November, switching at 02:00 LOCAL — so a different UTC instant per
   zone. 2026: 8 March and 1 November. */
describe('domain/clock US zones beyond New York', () => {
  it('knows every zone in TIMEZONES, including Chicago and Los Angeles', () => {
    expect(TIMEZONES).toContain('America/Chicago')
    expect(TIMEZONES).toContain('America/Los_Angeles')
    for (const tz of TIMEZONES) expect(Number.isInteger(tenantLocal('2026-09-14T09:00:00.000Z', tz).localHour), tz).toBe(true)
  })

  it('Chicago: CST (UTC−6) in winter, CDT (UTC−5) in summer', () => {
    expect(tenantLocal('2026-01-15T15:00:00.000Z', 'America/Chicago').localHour).toBe(9)
    expect(tenantLocal('2026-07-01T14:00:00.000Z', 'America/Chicago').localHour).toBe(9)
  })

  it('Los Angeles: PST (UTC−8) in winter, PDT (UTC−7) in summer', () => {
    expect(tenantLocal('2026-01-15T17:00:00.000Z', 'America/Los_Angeles').localHour).toBe(9)
    expect(tenantLocal('2026-07-01T16:00:00.000Z', 'America/Los_Angeles').localHour).toBe(9)
  })

  it('springs forward at 02:00 local on 8 March 2026 in each zone — not at New York\'s UTC instant', () => {
    // New York 07:00Z, Chicago 08:00Z, Los Angeles 10:00Z.
    expect(tenantLocal('2026-03-08T06:59:00.000Z', 'America/New_York').localHour).toBe(1)
    expect(tenantLocal('2026-03-08T07:00:00.000Z', 'America/New_York').localHour).toBe(3)
    expect(tenantLocal('2026-03-08T07:59:00.000Z', 'America/Chicago').localHour).toBe(1)
    expect(tenantLocal('2026-03-08T08:00:00.000Z', 'America/Chicago').localHour).toBe(3)
    expect(tenantLocal('2026-03-08T09:59:00.000Z', 'America/Los_Angeles').localHour).toBe(1)
    expect(tenantLocal('2026-03-08T10:00:00.000Z', 'America/Los_Angeles').localHour).toBe(3)
  })

  it('falls back at 02:00 local daylight time on 1 November 2026 in each zone', () => {
    // Chicago 07:00Z (01:59 CDT → 01:00 CST), Los Angeles 09:00Z (01:59 PDT → 01:00 PST).
    expect(tenantLocal('2026-11-01T06:59:00.000Z', 'America/Chicago').localHour).toBe(1)
    expect(tenantLocal('2026-11-01T07:00:00.000Z', 'America/Chicago').localHour).toBe(1)
    expect(tenantLocal('2026-11-01T08:00:00.000Z', 'America/Chicago').localHour).toBe(2)
    expect(tenantLocal('2026-11-01T08:59:00.000Z', 'America/Los_Angeles').localHour).toBe(1)
    expect(tenantLocal('2026-11-01T09:00:00.000Z', 'America/Los_Angeles').localHour).toBe(1)
    expect(tenantLocal('2026-11-01T10:00:00.000Z', 'America/Los_Angeles').localHour).toBe(2)
  })

  it('schedules the Monday 08:00 digest in tenant-local time for both zones, across DST', () => {
    // CLOCK_EPOCH 2026-09-14T09:00Z is a Monday: 04:00 in Chicago, 02:00 in Los Angeles, so today.
    expect(nextMondayEight('America/Chicago', '2026-09-14T09:00:00.000Z')).toBe('2026-09-14T13:00:00.000Z')
    expect(nextMondayEight('America/Los_Angeles', '2026-09-14T09:00:00.000Z')).toBe('2026-09-14T15:00:00.000Z')
    // After the fall-back: Monday 9 November 2026, 08:00 PST = 16:00Z; 08:00 CST = 14:00Z.
    expect(nextMondayEight('America/Los_Angeles', '2026-11-03T12:00:00.000Z')).toBe('2026-11-09T16:00:00.000Z')
    expect(nextMondayEight('America/Chicago', '2026-11-03T12:00:00.000Z')).toBe('2026-11-09T14:00:00.000Z')
    expect(localWallClockToUtcMs('2026-11-09', 8, 'America/Chicago')).toBe(localWallClockToUtcMs('2026-11-09', 14, 'UTC'))
  })
})
