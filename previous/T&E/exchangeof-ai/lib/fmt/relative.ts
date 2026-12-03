/* Relative dates — "in 16 days", "3 months ago" (ui-rules §3: "Dates are relative first,
   absolute in `title`"; plan v4.1 §1.4).

   NO FOURTH DAY-DIFFERENCE (22 Sep 2026). The distance is `diffCalendarDays`
   (domain/clock/civil.ts:79) over the two UTC civil dates — the one implementation the
   lifecycle clocks and the alert digest already share. It is civil days, not elapsed
   milliseconds / 86 400 000: 00:01Z and 23:59Z on the same date are "today", and a pair that
   straddles a DST change is unaffected because nothing here is local time.

   `nowIso` is a parameter, never read here. The caller passes `clock().iso()` (lib/clock.ts
   is the only clock, CLAUDE.md rule 4); a relative string computed from the wall clock would
   drift from every other date on a page whose clock `pnpm clock advance` has moved.

   THE BUCKETS NEED NO SINGULAR. 1 and −1 are "tomorrow"/"yesterday"; the day buckets start at
   2; the month bucket starts at 60 days (value ≥ 2); the year bucket at 730 (value ≥ 2). So
   every `{value}` template in `common.relative` is a plural and neither locale needs ICU
   plural rules. The month is 30 days and the year 365 — a relative string is an orientation,
   the absolute date is in `title` and on the detail page. */
import { dateOfIsoZ, diffCalendarDays } from '@/domain/clock/civil'
import { isIsoDate, type IsoDate } from '@/domain/clock/types'

/** The message keys under `common.relative`. */
export type RelativeKey = 'today' | 'tomorrow' | 'yesterday' | 'inDays' | 'daysAgo' | 'inMonths' | 'monthsAgo' | 'inYears' | 'yearsAgo'

/** The `common.relative` block as the caller passes it, via `t.raw('relative')`. */
export type RelativeLabels = Record<RelativeKey, string>

/** An instant (`…Z`) or a date (`YYYY-MM-DD`) to its UTC civil date. A deadline column is
 *  often a date, not an instant; both are accepted so a caller never invents a midnight. */
export function civilDateOf(iso: string): IsoDate {
  return isIsoDate(iso) ? iso : dateOfIsoZ(iso)
}

/** `iso − now`, in whole UTC calendar days: positive in the future, negative in the past. */
export function relativeDays(iso: string, nowIso: string): number {
  return diffCalendarDays(civilDateOf(nowIso), civilDateOf(iso))
}

/** The message key and its `{value}` (a non-negative integer, unformatted) for a distance
 *  in days. `value` is 0 for the three keys that carry no placeholder. */
export function bucket(n: number): { key: RelativeKey; value: number } {
  if (!Number.isInteger(n)) throw new RangeError(`fmt/relative: a day distance is an integer, got ${n}`)
  const a = Math.abs(n)
  const future = n > 0
  if (a === 0) return { key: 'today', value: 0 }
  if (a === 1) return { key: future ? 'tomorrow' : 'yesterday', value: 0 }
  if (a < 60) return { key: future ? 'inDays' : 'daysAgo', value: a }
  if (a < 730) return { key: future ? 'inMonths' : 'monthsAgo', value: Math.floor(a / 30) }
  return { key: future ? 'inYears' : 'yearsAgo', value: Math.floor(a / 365) }
}
