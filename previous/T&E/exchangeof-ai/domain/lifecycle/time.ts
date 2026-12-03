/* Pure ISO-8601 date/time arithmetic for the domain layer. No I/O, no ambient clock.

   ESLint bans `new Date(...)` anywhere outside lib/clock.ts / lib/fmt/** (Invariant 9) —
   a domain function that built a Date object would be one step from reading the ambient
   clock. `Date.parse(...)` is a *static* call (not `new Date`), so it is the one place we
   may lean on the platform's ISO-8601 parser; everything else — including turning an
   epoch instant back into a string — is done with explicit calendar math so no `new Date`
   is ever written here.

   Calendar conversion is Howard Hinnant's days_from_civil / civil_from_days: an exact,
   allocation-free proleptic-Gregorian algorithm (http://howardhinnant.github.io/date_algorithms.html).
   `domain/rfq` and `domain/index` reuse these helpers rather than duplicating them, since
   this module (owned alongside them by the same package) needed them first. */

export type IsoDate = string // 'YYYY-MM-DD'
export type IsoZ = string // 'YYYY-MM-DDTHH:mm:ss.sssZ' (seconds/millis optional on input)

const MS_PER_DAY = 86_400_000
const MS_PER_HOUR = 3_600_000
const MS_PER_MINUTE = 60_000

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const ISO_Z_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?Z$/

export function isIsoDate(s: unknown): s is IsoDate {
  return typeof s === 'string' && ISO_DATE_RE.test(s)
}

export function isIsoZ(s: unknown): s is IsoZ {
  return typeof s === 'string' && ISO_Z_RE.test(s)
}

export function assertIsoDate(s: string): asserts s is IsoDate {
  if (!isIsoDate(s)) throw new TypeError(`domain/lifecycle/time: expected YYYY-MM-DD, got ${JSON.stringify(s)}`)
}

export function assertIsoZ(s: string): asserts s is IsoZ {
  if (!isIsoZ(s)) throw new TypeError(`domain/lifecycle/time: expected ISO 8601 ending in Z, got ${JSON.stringify(s)}`)
}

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

const pad = (n: number, width = 2): string => String(n).padStart(width, '0')

/** Epoch ms for an IsoDate at 00:00:00.000Z. */
export function epochOfDate(iso: IsoDate): number {
  assertIsoDate(iso)
  const mm = ISO_DATE_RE.exec(iso)!
  return daysFromCivil(parseInt(mm[1]!, 10), parseInt(mm[2]!, 10), parseInt(mm[3]!, 10)) * MS_PER_DAY
}

/** Epoch ms for an IsoZ instant. Uses `Date.parse` — a static call, not `new Date`. */
export function epochOfZ(iso: IsoZ): number {
  assertIsoZ(iso)
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) throw new TypeError(`domain/lifecycle/time: unparseable instant ${JSON.stringify(iso)}`)
  return ms
}

/** Format an epoch-ms instant as an IsoDate (UTC calendar date). No `new Date`. */
export function dateFromEpoch(ms: number): IsoDate {
  const days = Math.floor(ms / MS_PER_DAY)
  const { y, m, d } = civilFromDays(days)
  return `${pad(y, 4)}-${pad(m)}-${pad(d)}`
}

/** Format an epoch-ms instant as an IsoZ timestamp. No `new Date`. */
export function zFromEpoch(ms: number): IsoZ {
  const days = Math.floor(ms / MS_PER_DAY)
  const { y, m, d } = civilFromDays(days)
  let rem = ms - days * MS_PER_DAY
  if (rem < 0) rem += MS_PER_DAY
  const hh = Math.floor(rem / MS_PER_HOUR)
  rem -= hh * MS_PER_HOUR
  const mi = Math.floor(rem / MS_PER_MINUTE)
  rem -= mi * MS_PER_MINUTE
  const ss = Math.floor(rem / 1000)
  rem -= ss * 1000
  return `${pad(y, 4)}-${pad(m)}-${pad(d)}T${pad(hh)}:${pad(mi)}:${pad(ss)}.${pad(rem, 3)}Z`
}

export function dateOfZ(iso: IsoZ): IsoDate {
  return dateFromEpoch(epochOfZ(iso))
}

export function addDaysToDate(iso: IsoDate, n: number): IsoDate {
  return dateFromEpoch(epochOfDate(iso) + n * MS_PER_DAY)
}

export function addDaysToZ(iso: IsoZ, n: number): IsoZ {
  return zFromEpoch(epochOfZ(iso) + n * MS_PER_DAY)
}

export function addHoursToZ(iso: IsoZ, n: number): IsoZ {
  return zFromEpoch(epochOfZ(iso) + n * MS_PER_HOUR)
}

/** b − a, in whole calendar days (both IsoDate). */
export function diffDays(a: IsoDate, b: IsoDate): number {
  return Math.round((epochOfDate(b) - epochOfDate(a)) / MS_PER_DAY)
}

/** b − a, in fractional hours (both IsoZ instants). */
export function diffHours(a: IsoZ, b: IsoZ): number {
  return (epochOfZ(b) - epochOfZ(a)) / MS_PER_HOUR
}

/** −1 / 0 / 1: a compared to b as instants. */
export function compareZ(a: IsoZ, b: IsoZ): number {
  const d = epochOfZ(a) - epochOfZ(b)
  return d < 0 ? -1 : d > 0 ? 1 : 0
}
