/* Pure Gregorian calendar arithmetic on `YYYY-MM-DD` strings. No `Date` object anywhere
   in this file: it is not the ambient clock (Invariant 4 / eslint DATE_AND_INTL) — it does
   no I/O and reads no wall time, it only adds/subtracts whole calendar days on values the
   caller supplies, using the Fliegel & Van Flandern (1968) Julian Day Number algorithm,
   integer arithmetic throughout. `strandLockDate` and `exhaustionDateP50` take a
   `DateMath` so the search can walk calendar dates without touching `new Date()`. */
import type { IsoDate } from './types'

function toJdn(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12)
  const y2 = y + 4800 - a
  const m2 = m + 12 * a - 3
  return d + Math.floor((153 * m2 + 2) / 5) + 365 * y2 + Math.floor(y2 / 4) - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045
}

function fromJdn(jdn: number): { y: number; m: number; d: number } {
  const a = jdn + 32044
  const b = Math.floor((4 * a + 3) / 146097)
  const c = a - Math.floor((146097 * b) / 4)
  const d2 = Math.floor((4 * c + 3) / 1461)
  const e = c - Math.floor((1461 * d2) / 4)
  const m2 = Math.floor((5 * e + 2) / 153)
  const day = e - Math.floor((153 * m2 + 2) / 5) + 1
  const month = m2 + 3 - 12 * Math.floor(m2 / 10)
  const year = 100 * b + d2 - 4800 + Math.floor(m2 / 10)
  return { y: year, m: month, d: day }
}

function parse(iso: IsoDate): { y: number; m: number; d: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) throw new TypeError(`date-math: expected YYYY-MM-DD, got ${JSON.stringify(iso)}`)
  // parseInt, not Number(): domain/ is a money path under lint:fmt's MONEY_PATHS scan and
  // Number( is banned there even though these are calendar digits, never currency.
  return { y: parseInt(m[1], 10), m: parseInt(m[2], 10), d: parseInt(m[3], 10) }
}

function format(y: number, m: number, d: number): IsoDate {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export interface DateMath {
  addDays(iso: IsoDate, days: number): IsoDate
  diffDays(from: IsoDate, to: IsoDate): number
}

export const calendarDateMath: DateMath = {
  addDays(iso, days) {
    const { y, m, d } = parse(iso)
    const next = fromJdn(toJdn(y, m, d) + days)
    return format(next.y, next.m, next.d)
  },
  diffDays(from, to) {
    const a = parse(from)
    const b = parse(to)
    return toJdn(b.y, b.m, b.d) - toJdn(a.y, a.m, a.d)
  },
}
