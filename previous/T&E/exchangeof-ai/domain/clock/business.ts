/* Business-day and business-hour arithmetic. `addBusinessDays`/`businessDaysBetween` are
   the P3d/P3e agreed interface — domain/lifecycle/clocks.ts already imports both by this
   exact signature from `@/domain/clock`:

     addBusinessDays(date: IsoDate, n: number, calendar: 'TR' | 'US'): IsoDate
     businessDaysBetween(a: IsoDate, b: IsoDate, calendar: 'TR' | 'US'): number

   `businessHoursBetween` backs the 08 §2.4 four-business-hour amber-hold SLA: business
   hours are 09:00–18:00 local `[EST]` (08 §2.4 states the SLA in hours but not the
   business-day window itself; nine-to-six is the ordinary reading and is tagged
   accordingly — see this package's report). */
import { addCalendarDays, diffCalendarDays, epochDayOf, MS_PER_HOUR, weekdayOf } from './civil'
import { isHoliday } from './holidays'
import { localWallClockToUtcMs, tenantLocal } from './timezone'
import type { Calendar, IsoDate, IsoZ, Timezone } from './types'
import { epochMsOfIsoZ } from './civil'

/** [EST]: 08 §2.4 names a four-*hour* SLA but not the business-day window it counts
 *  against; 09:00–18:00 local is the ordinary business day and is used here. */
export const BUSINESS_HOUR_START = 9
export const BUSINESS_HOUR_END = 18

export function isBusinessDay(date: IsoDate, calendar: Calendar): boolean {
  const wd = weekdayOf(epochDayOf(date))
  if (wd === 0 || wd === 6) return false
  return !isHoliday(date, calendar)
}

/** Adds `n` business days to `date` (weekends and `calendar`'s holidays skipped). The
 *  start date itself is never counted — `addBusinessDays(d, 0, cal) === d` — matching
 *  ordinary "N business days from now" semantics (the deadline lands on the Nth business
 *  day AFTER `date`, not counting `date` even when `date` itself is a business day).
 *  `n` may be negative to walk backward. */
export function addBusinessDays(date: IsoDate, n: number, calendar: Calendar): IsoDate {
  const step = n >= 0 ? 1 : -1
  let remaining = Math.abs(n)
  let cursor = date
  while (remaining > 0) {
    cursor = addCalendarDays(cursor, step)
    if (isBusinessDay(cursor, calendar)) remaining -= 1
  }
  return cursor
}

/** Business days strictly between `a` (exclusive) and `b` (inclusive), signed: positive
 *  when `b` is after `a`, negative when before, zero when equal. */
export function businessDaysBetween(a: IsoDate, b: IsoDate, calendar: Calendar): number {
  const diff = diffCalendarDays(a, b)
  if (diff === 0) return 0
  const dir = diff > 0 ? 1 : -1
  let cursor = a
  let count = 0
  for (let i = 0; i < Math.abs(diff); i++) {
    cursor = addCalendarDays(cursor, dir)
    if (isBusinessDay(cursor, calendar)) count += 1
  }
  return dir * count
}

/** Elapsed business hours (09:00–18:00 local, weekdays minus `calendar`'s holidays)
 *  between two instants — the 08 §2.4 four-business-hour amber-hold review clock. Walks
 *  each tenant-local calendar day the interval touches and sums its overlap with that
 *  day's business window; zero for a non-positive interval. */
export function businessHoursBetween(from: IsoZ, to: IsoZ, tz: Timezone, calendar: Calendar): number {
  const fromMs = epochMsOfIsoZ(from)
  const toMs = epochMsOfIsoZ(to)
  if (toMs <= fromMs) return 0

  const fromLocal = tenantLocal(from, tz)
  const toLocal = tenantLocal(to, tz)

  let totalMs = 0
  let cursorDate = fromLocal.localDate
  for (;;) {
    if (isBusinessDay(cursorDate, calendar)) {
      const dayStartMs = localWallClockToUtcMs(cursorDate, BUSINESS_HOUR_START, tz)
      const dayEndMs = localWallClockToUtcMs(cursorDate, BUSINESS_HOUR_END, tz)
      const overlapStart = Math.max(fromMs, dayStartMs)
      const overlapEnd = Math.min(toMs, dayEndMs)
      if (overlapEnd > overlapStart) totalMs += overlapEnd - overlapStart
    }
    if (cursorDate === toLocal.localDate) break
    cursorDate = addCalendarDays(cursorDate, 1)
  }
  return totalMs / MS_PER_HOUR
}
