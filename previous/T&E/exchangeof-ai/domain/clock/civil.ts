/* Pure proleptic-Gregorian calendar arithmetic on epoch-day integers. No `new Date()`
   anywhere in this file — ESLint bans it outside lib/clock.ts (Invariant 9), and a
   domain function that built a Date object would be one step from reading the ambient
   clock. Every function here works on `{y,m,d}` triples or epoch-day counts, using the
   days_from_civil / civil_from_days algorithm (Howard Hinnant,
   http://howardhinnant.github.io/date_algorithms.html) — the same well-known public
   algorithm domain/lifecycle/time.ts already carries its own copy of, reimplemented here
   so domain/clock has no dependency on a sibling package.

   `Date.parse` (a static call, not `new Date(...)`) IS legitimate — ESLint's ban targets
   `NewExpression[callee.name='Date']` and `Date.now()` specifically, not `Date.parse`,
   and domain/lifecycle/time.ts already relies on the same distinction. It is used only
   to parse an already-given ISO instant string into milliseconds, never to read the
   ambient clock. */
import { assertIsoDate, assertIsoZ, type IsoDate, type IsoZ } from './types'

export const MS_PER_DAY = 86_400_000
export const MS_PER_HOUR = 3_600_000
export const MS_PER_MINUTE = 60_000

/** Days since the Unix epoch (1970-01-01) for a proleptic-Gregorian calendar date. */
export function daysFromCivil(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y
  const era = Math.floor((yy >= 0 ? yy : yy - 399) / 400)
  const yoe = yy - era * 400 // [0, 399]
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1 // [0, 365]
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy // [0, 146096]
  return era * 146097 + doe - 719468
}

/** Inverse of daysFromCivil: the calendar date for a day count since the Unix epoch. */
export function civilFromDays(z: number): { y: number; m: number; d: number } {
  const zz = z + 719468
  const era = Math.floor((zz >= 0 ? zz : zz - 146096) / 146097)
  const doe = zz - era * 146097 // [0, 146096]
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365) // [0, 399]
  const y = yoe + era * 400
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100)) // [0, 365]
  const mp = Math.floor((5 * doy + 2) / 153) // [0, 11]
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1 // [1, 31]
  const m = mp + (mp < 10 ? 3 : -9) // [1, 12]
  return { y: m <= 2 ? y + 1 : y, m, d }
}

/** 0 = Sunday … 6 = Saturday. Epoch day 0 (1970-01-01) was a Thursday. */
export function weekdayOf(epochDay: number): number {
  return ((epochDay % 7) + 7 + 4) % 7
}

function pad(n: number, width = 2): string {
  return String(n < 0 ? -n : n).padStart(width, '0')
}

export function formatIsoDate(y: number, m: number, d: number): IsoDate {
  return `${pad(y, 4)}-${pad(m)}-${pad(d)}`
}

export function parseIsoDate(iso: IsoDate): { y: number; m: number; d: number } {
  assertIsoDate(iso)
  const parts = iso.split('-').map(Number)
  return { y: parts[0]!, m: parts[1]!, d: parts[2]! }
}

export function epochDayOf(iso: IsoDate): number {
  const { y, m, d } = parseIsoDate(iso)
  return daysFromCivil(y, m, d)
}

export function isoDateOfEpochDay(day: number): IsoDate {
  const { y, m, d } = civilFromDays(day)
  return formatIsoDate(y, m, d)
}

export function addCalendarDays(iso: IsoDate, days: number): IsoDate {
  return isoDateOfEpochDay(epochDayOf(iso) + days)
}

/** `to − from`, in whole calendar days (negative when `to` precedes `from`). */
export function diffCalendarDays(from: IsoDate, to: IsoDate): number {
  return epochDayOf(to) - epochDayOf(from)
}

/** Parses an already-given ISO instant into epoch milliseconds via `Date.parse` — see the
 *  file header for why this one static call is not the banned ambient-clock read. */
export function epochMsOfIsoZ(iso: IsoZ): number {
  assertIsoZ(iso)
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) throw new TypeError(`domain/clock: unparseable instant ${JSON.stringify(iso)}`)
  return ms
}

/** Inverse of epochMsOfIsoZ, built from pure integer arithmetic — never `new Date()`. */
export function isoZOfEpochMs(ms: number): IsoZ {
  const day = Math.floor(ms / MS_PER_DAY)
  let rem = ms - day * MS_PER_DAY
  if (rem < 0) rem += MS_PER_DAY
  const hh = Math.floor(rem / MS_PER_HOUR)
  rem -= hh * MS_PER_HOUR
  const mm = Math.floor(rem / MS_PER_MINUTE)
  rem -= mm * MS_PER_MINUTE
  const ss = Math.floor(rem / 1000)
  const millis = rem - ss * 1000
  const { y, m, d } = civilFromDays(day)
  return `${formatIsoDate(y, m, d)}T${pad(hh)}:${pad(mm)}:${pad(ss)}.${pad(millis, 3)}Z`
}

/** The `YYYY-MM-DD` calendar date an IsoZ instant's UTC clock reads — NOT tenant-local;
 *  use `tenantLocal()` (./timezone) for a local calendar date. */
export function dateOfIsoZ(iso: IsoZ): IsoDate {
  assertIsoZ(iso)
  return iso.slice(0, 10)
}
