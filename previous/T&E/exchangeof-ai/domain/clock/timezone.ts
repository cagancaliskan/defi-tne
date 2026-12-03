/* Fixed tz-offset table — no `Intl`/`Date` locale APIs anywhere (Invariant 9 bans both
   outside lib/fmt). DST windows follow the LEGISLATED transition rules: the US (2nd
   Sunday March → 1st Sunday November, local 02:00, per the Energy Policy Act of 2005) and
   the EU (last Sunday March → last Sunday October, 01:00 UTC, per EU Directive
   2000/84/EC) — computed from the same civil-calendar arithmetic as the rest of this
   module, not hand-typed per year. `Europe/Istanbul` has carried NO DST since 8 Sep 2016
   (Presidential Decree No. 2016/9154) and stays fixed at UTC+3 year-round; the "DST
   boundary for Istanbul" test the brief asks for asserts exactly that — Istanbul's offset
   does not move on the dates a Berlin/Amsterdam/London/New York offset does.

   `[EST]` note: the transition RULES above are law, not estimates. Only the four TR
   religious-holiday dates in ./holidays.ts are tagged [EST] — this file has none. */
import { addCalendarDays, civilFromDays, daysFromCivil, epochMsOfIsoZ, isoDateOfEpochDay, isoZOfEpochMs, MS_PER_DAY, MS_PER_HOUR, parseIsoDate, weekdayOf } from './civil'
import type { IsoDate, IsoZ, Timezone } from './types'

const BASE_OFFSET_MIN: Record<Timezone, number> = {
  'Europe/Istanbul': 180, // UTC+3, fixed, no DST since 2016
  UTC: 0,
  'America/New_York': -300, // EST, UTC−5
  'America/Chicago': -360, // CST, UTC−6
  'America/Los_Angeles': -480, // PST, UTC−8
  'Europe/London': 0, // GMT
  'Europe/Berlin': 60, // CET, UTC+1
  'Europe/Amsterdam': 60, // CET, UTC+1
}

const DST_OFFSET_MIN: Record<Timezone, number> = {
  'Europe/Istanbul': 180,
  UTC: 0,
  'America/New_York': -240, // EDT, UTC−4
  'America/Chicago': -300, // CDT, UTC−5
  'America/Los_Angeles': -420, // PDT, UTC−7
  'Europe/London': 60, // BST
  'Europe/Berlin': 120, // CEST
  'Europe/Amsterdam': 120, // CEST
}

const OBSERVES_DST = new Set<Timezone>(['America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Europe/Amsterdam'])
const US_STYLE_DST = new Set<Timezone>(['America/New_York', 'America/Chicago', 'America/Los_Angeles'])

function nthSundayEpochDay(year: number, month: number, n: number): number {
  const first = daysFromCivil(year, month, 1)
  const offset = (0 - weekdayOf(first) + 7) % 7 // 0 = Sunday
  return first + offset + (n - 1) * 7
}

function lastSundayEpochDay(year: number, month: number): number {
  const nextMonthFirst = month === 12 ? daysFromCivil(year + 1, 1, 1) : daysFromCivil(year, month + 1, 1)
  const lastDay = nextMonthFirst - 1
  return lastDay - weekdayOf(lastDay)
}

function dstWindowUtcMs(tz: Timezone, year: number): { startMs: number; endMs: number } {
  if (US_STYLE_DST.has(tz)) {
    // The US switches at 02:00 LOCAL in each zone, so the UTC instant differs per zone:
    // spring forward at 02:00 standard time (New York 07:00 UTC, Chicago 08:00, Los Angeles
    // 10:00); fall back at 02:00 daylight time (06:00, 07:00, 09:00 UTC).
    const startDay = nthSundayEpochDay(year, 3, 2) // 2nd Sunday March
    const endDay = nthSundayEpochDay(year, 11, 1) // 1st Sunday November
    const startMs = startDay * MS_PER_DAY + 2 * MS_PER_HOUR - BASE_OFFSET_MIN[tz] * 60_000
    const endMs = endDay * MS_PER_DAY + 2 * MS_PER_HOUR - DST_OFFSET_MIN[tz] * 60_000
    return { startMs, endMs }
  }
  const startDay = lastSundayEpochDay(year, 3) // last Sunday March, 01:00 UTC
  const endDay = lastSundayEpochDay(year, 10) // last Sunday October, 01:00 UTC
  return { startMs: startDay * MS_PER_DAY + 1 * MS_PER_HOUR, endMs: endDay * MS_PER_DAY + 1 * MS_PER_HOUR }
}

function offsetMinutesAt(tz: Timezone, utcMs: number): number {
  if (!OBSERVES_DST.has(tz)) return BASE_OFFSET_MIN[tz]
  const year = civilFromDays(Math.floor(utcMs / MS_PER_DAY)).y
  const { startMs, endMs } = dstWindowUtcMs(tz, year)
  return utcMs >= startMs && utcMs < endMs ? DST_OFFSET_MIN[tz] : BASE_OFFSET_MIN[tz]
}

export interface TenantLocal {
  /** 0–23. */
  localHour: number
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number
  localDate: IsoDate
}

/** `at`'s wall-clock reading in `tz`, with no `Intl` involved. */
export function tenantLocal(at: IsoZ, tz: Timezone): TenantLocal {
  const utcMs = epochMsOfIsoZ(at)
  const localMs = utcMs + offsetMinutesAt(tz, utcMs) * 60_000
  const localDay = Math.floor(localMs / MS_PER_DAY)
  let rem = localMs - localDay * MS_PER_DAY
  if (rem < 0) rem += MS_PER_DAY
  return { localHour: Math.floor(rem / MS_PER_HOUR), weekday: weekdayOf(localDay), localDate: isoDateOfEpochDay(localDay) }
}

/** Local wall-clock `HH:00:00` on `date` in `tz`, converted to a UTC epoch-ms instant.
 *  One correction pass: guess the offset from `BASE_OFFSET_MIN`, resolve the true offset
 *  at that guessed instant, then recompute. This is exact for every caller in this
 *  codebase (08:00 digest, 09:00/18:00 business-hour bounds) because all of them are
 *  hours away from the DST transition instant itself (always 01:00–02:00 local), so a
 *  ±1h guess error never flips which side of the transition the target instant falls on. */
export function localWallClockToUtcMs(date: IsoDate, hour: number, tz: Timezone): number {
  const { y, m, d } = parseIsoDate(date)
  const day = daysFromCivil(y, m, d)
  const guessMs = day * MS_PER_DAY + hour * MS_PER_HOUR - BASE_OFFSET_MIN[tz] * 60_000
  const offset = offsetMinutesAt(tz, guessMs)
  return day * MS_PER_DAY + hour * MS_PER_HOUR - offset * 60_000
}

/** 05 §2.8: the weekly digest fires "Monday 08:00 tenant-local". Returns the next such
 *  instant at or after `from` — same-day when `from` is itself before 08:00 on a Monday,
 *  otherwise the following Monday. */
export function nextMondayEight(tz: Timezone, from: IsoZ): IsoZ {
  const local = tenantLocal(from, tz)
  let daysUntilMonday = (1 - local.weekday + 7) % 7
  if (daysUntilMonday === 0 && local.localHour >= 8) daysUntilMonday = 7
  const targetDate = addCalendarDays(local.localDate, daysUntilMonday)
  return isoZOfEpochMs(localWallClockToUtcMs(targetDate, 8, tz))
}
