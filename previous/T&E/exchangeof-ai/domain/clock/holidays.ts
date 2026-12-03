/* Holiday tables, 2026–2028 (P3e brief). Two very different sources of truth:

   US federal holidays are GENERATED from the codified rules (5 U.S.C. §6103) —
   nth-weekday-of-month, last-Monday-of-May, and the Saturday→Friday / Sunday→Monday
   weekend-observed shift for the fixed-date ones — using the same civil-calendar
   arithmetic as the rest of this module. Nothing here is typed by hand or [EST]: every
   date is computed from a law, the same way `usFederalHolidays(2026)` was cross-checked
   against a reference calendar while writing this file.

   TR holidays split in two. The six fixed national holidays (2429 sayılı Kanun) are
   calendar-fixed — Turkey does NOT shift a holiday that lands on a weekend, unlike the
   US rule above — so they are plain per-year literals. The two religious holidays
   (Ramazan Bayramı, Kurban Bayramı) follow the Hijri LUNAR calendar and are announced
   each year by Diyanet from moon sighting; there is no fixed-rule derivation, and corpus
   docs 09/13 (P3e's cited sections) are silent on the exact Gregorian dates. Per
   COMMON.md rule 4 ("never invent a number the corpus doesn't give; tag estimates
   [EST]"), the four multi-day windows below are estimated from the historically regular
   ~11-day-per-solar-year lunar shift and explicitly tagged `[EST]` — a production
   deployment MUST replace this table from the official Diyanet takvim before each
   holiday arrives. See this package's report, "Corpus numbers tagged [EST]". */
import { civilFromDays, daysFromCivil, weekdayOf } from './civil'
import type { Calendar, IsoDate } from './types'

const YEARS = [2026, 2027, 2028] as const

const MON = 1
const THU = 4

function fmt(y: number, m: number, d: number): IsoDate {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function isoOfEpoch(day: number): IsoDate {
  const { y, m, d } = civilFromDays(day)
  return fmt(y, m, d)
}

/** The `n`-th `weekday` of `month`/`year` (n=1 → first occurrence). */
function nthWeekdayOfMonth(year: number, month: number, weekday: number, n: number): IsoDate {
  const first = daysFromCivil(year, month, 1)
  const offset = (weekday - weekdayOf(first) + 7) % 7
  return isoOfEpoch(first + offset + (n - 1) * 7)
}

/** The LAST `weekday` of `month`/`year` (Memorial Day: last Monday of May). */
function lastWeekdayOfMonth(year: number, month: number, weekday: number): IsoDate {
  const nextMonthFirst = month === 12 ? daysFromCivil(year + 1, 1, 1) : daysFromCivil(year, month + 1, 1)
  const lastDay = nextMonthFirst - 1
  const back = (weekdayOf(lastDay) - weekday + 7) % 7
  return isoOfEpoch(lastDay - back)
}

/** 5 U.S.C. §6103(b): a holiday that falls on Saturday is observed the preceding Friday;
 *  one that falls on Sunday is observed the following Monday. Pure epoch-day arithmetic,
 *  so a shift correctly crosses a month or year boundary (New Year's Day 2028 falls on a
 *  Saturday and is federally observed Friday 31 Dec 2027 — this function returns exactly
 *  that when called with year=2028, and the date lands in the merged holiday set either
 *  way since `isHoliday` does not bucket by the year argument that produced an entry). */
function observedFixed(year: number, month: number, day: number): IsoDate {
  const epoch = daysFromCivil(year, month, day)
  const wd = weekdayOf(epoch)
  const shift = wd === 6 ? -1 : wd === 0 ? 1 : 0
  return isoOfEpoch(epoch + shift)
}

export interface Holiday {
  date: IsoDate
  name: string
}

/** The eleven federal holidays for `year`, weekend-observed shift applied. */
export function usFederalHolidays(year: number): Holiday[] {
  return [
    { date: observedFixed(year, 1, 1), name: "New Year's Day" },
    { date: nthWeekdayOfMonth(year, 1, MON, 3), name: 'Birthday of Martin Luther King, Jr.' },
    { date: nthWeekdayOfMonth(year, 2, MON, 3), name: "Washington's Birthday" },
    { date: lastWeekdayOfMonth(year, 5, MON), name: 'Memorial Day' },
    { date: observedFixed(year, 6, 19), name: 'Juneteenth National Independence Day' },
    { date: observedFixed(year, 7, 4), name: 'Independence Day' },
    { date: nthWeekdayOfMonth(year, 9, MON, 1), name: 'Labor Day' },
    { date: nthWeekdayOfMonth(year, 10, MON, 2), name: 'Columbus Day' },
    { date: observedFixed(year, 11, 11), name: 'Veterans Day' },
    { date: nthWeekdayOfMonth(year, 11, THU, 4), name: 'Thanksgiving Day' },
    { date: observedFixed(year, 12, 25), name: 'Christmas Day' },
  ]
}

/** Turkey's six fixed-date national holidays. NOT weekend-observed — a date that lands on
 *  a Saturday or Sunday is simply absorbed by the weekend and does not move. */
export function trFixedHolidays(year: number): Holiday[] {
  return [
    { date: fmt(year, 1, 1), name: 'Yılbaşı' },
    { date: fmt(year, 4, 23), name: 'Ulusal Egemenlik ve Çocuk Bayramı' },
    { date: fmt(year, 5, 1), name: 'Emek ve Dayanışma Günü' },
    { date: fmt(year, 5, 19), name: "Atatürk'ü Anma, Gençlik ve Spor Bayramı" },
    { date: fmt(year, 7, 15), name: 'Demokrasi ve Millî Birlik Günü' },
    { date: fmt(year, 8, 30), name: 'Zafer Bayramı' },
    { date: fmt(year, 10, 29), name: 'Cumhuriyet Bayramı' },
  ]
}

/** [EST] — see file header. Ramazan Bayramı / Kurban Bayramı, 2026–2028, estimated from
 *  the lunar-year shift; replace from the official Diyanet takvim before each date. */
export const TR_RELIGIOUS_HOLIDAYS_EST: Holiday[] = [
  { date: '2026-03-20', name: 'Ramazan Bayramı (1. gün) [EST]' },
  { date: '2026-03-21', name: 'Ramazan Bayramı (2. gün) [EST]' },
  { date: '2026-03-22', name: 'Ramazan Bayramı (3. gün) [EST]' },
  { date: '2026-05-27', name: 'Kurban Bayramı (1. gün) [EST]' },
  { date: '2026-05-28', name: 'Kurban Bayramı (2. gün) [EST]' },
  { date: '2026-05-29', name: 'Kurban Bayramı (3. gün) [EST]' },
  { date: '2026-05-30', name: 'Kurban Bayramı (4. gün) [EST]' },
  { date: '2027-03-09', name: 'Ramazan Bayramı (1. gün) [EST]' },
  { date: '2027-03-10', name: 'Ramazan Bayramı (2. gün) [EST]' },
  { date: '2027-03-11', name: 'Ramazan Bayramı (3. gün) [EST]' },
  { date: '2027-05-16', name: 'Kurban Bayramı (1. gün) [EST]' },
  { date: '2027-05-17', name: 'Kurban Bayramı (2. gün) [EST]' },
  { date: '2027-05-18', name: 'Kurban Bayramı (3. gün) [EST]' },
  { date: '2027-05-19', name: 'Kurban Bayramı (4. gün) [EST]' },
  { date: '2028-02-26', name: 'Ramazan Bayramı (1. gün) [EST]' },
  { date: '2028-02-27', name: 'Ramazan Bayramı (2. gün) [EST]' },
  { date: '2028-02-28', name: 'Ramazan Bayramı (3. gün) [EST]' },
  { date: '2028-05-04', name: 'Kurban Bayramı (1. gün) [EST]' },
  { date: '2028-05-05', name: 'Kurban Bayramı (2. gün) [EST]' },
  { date: '2028-05-06', name: 'Kurban Bayramı (3. gün) [EST]' },
  { date: '2028-05-07', name: 'Kurban Bayramı (4. gün) [EST]' },
]

function buildHolidaySet(calendar: Calendar): ReadonlySet<IsoDate> {
  const dates: IsoDate[] = []
  if (calendar === 'US') {
    for (const y of YEARS) for (const h of usFederalHolidays(y)) dates.push(h.date)
  } else {
    for (const y of YEARS) for (const h of trFixedHolidays(y)) dates.push(h.date)
    for (const h of TR_RELIGIOUS_HOLIDAYS_EST) dates.push(h.date)
  }
  return new Set(dates)
}

const HOLIDAY_SETS: Record<Calendar, ReadonlySet<IsoDate>> = { US: buildHolidaySet('US'), TR: buildHolidaySet('TR') }

export const HOLIDAY_TABLE_MIN: IsoDate = `${YEARS[0]}-01-01`
export const HOLIDAY_TABLE_MAX: IsoDate = `${YEARS[YEARS.length - 1]}-12-31`

/** Throws outside 2026–2028 — this module holds no data beyond what the brief asked for
 *  (COMMON.md rule 4); callers walking a wider range should extend the table first. */
export function isHoliday(date: IsoDate, calendar: Calendar): boolean {
  if (date < HOLIDAY_TABLE_MIN || date > HOLIDAY_TABLE_MAX) {
    throw new RangeError(`domain/clock: holiday table only covers ${HOLIDAY_TABLE_MIN}..${HOLIDAY_TABLE_MAX}, got ${JSON.stringify(date)}`)
  }
  return HOLIDAY_SETS[calendar].has(date)
}
