/* Pure calendar-date arithmetic on `YYYY-MM-DD` strings — no `Date`, which ESLint bans
   everywhere outside `lib/clock.ts`/`lib/fmt/**` (Invariant 9): a domain module has no
   business reading the ambient clock, and it has no business needing to. ISO date strings
   sort lexicographically, so "future" and "range" comparisons are plain string comparison. */

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

/** True iff `iso` is `YYYY-MM-DD` AND names a real calendar day (rejects 2026-02-30). */
export function isValidCalendarDate(iso: string): boolean {
  const m = DATE_RE.exec(iso)
  if (!m) return false
  const y = +m[1]
  const mo = +m[2]
  const d = +m[3]
  if (mo < 1 || mo > 12) return false
  const maxDay = mo === 2 && isLeapYear(y) ? 29 : DAYS_IN_MONTH[mo - 1]
  return d >= 1 && d <= maxDay
}

/** `YYYY-MM-DD` + 1 calendar day. `iso` must already be a valid calendar date. */
export function nextDay(iso: string): string {
  const m = DATE_RE.exec(iso)
  if (!m) throw new RangeError(`dateset: not a calendar date: ${JSON.stringify(iso)}`)
  let y = +m[1]
  let mo = +m[2]
  let d = +m[3]
  const maxDay = mo === 2 && isLeapYear(y) ? 29 : DAYS_IN_MONTH[mo - 1]
  d += 1
  if (d > maxDay) {
    d = 1
    mo += 1
    if (mo > 12) {
      mo = 1
      y += 1
    }
  }
  return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export interface DateGap {
  from: string
  to: string
}

/** Every calendar day missing from `present` between its own min and max, grouped into
 *  contiguous ranges. Fewer than two distinct dates yields no gaps (nothing to be
 *  contiguous with). */
export function enumerateGaps(present: readonly string[]): DateGap[] {
  const dates = [...new Set(present)].sort()
  if (dates.length < 2) return []
  const have = new Set(dates)
  const last = dates[dates.length - 1]
  const stop = nextDay(last)
  const gaps: DateGap[] = []
  let runStart: string | null = null
  for (let cursor = dates[0]; cursor !== stop; cursor = nextDay(cursor)) {
    if (have.has(cursor)) {
      if (runStart !== null) {
        gaps.push({ from: runStart, to: prevOf(cursor) })
        runStart = null
      }
    } else if (runStart === null) {
      runStart = cursor
    }
  }
  // `last` is always present (it defines the range), so any open run closed above; this
  // is unreachable in practice and only guards against a future change to the loop bound.
  if (runStart !== null) gaps.push({ from: runStart, to: prevOf(stop) })
  return gaps
}

// internal: cursor is always the first *present* day after a run, or `last`'s successor —
// either way one day back from cursor is the run's true end.
function prevOf(iso: string): string {
  const m = DATE_RE.exec(iso)
  if (!m) throw new RangeError(`dateset: not a calendar date: ${JSON.stringify(iso)}`)
  let y = +m[1]
  let mo = +m[2]
  let d = +m[3]
  d -= 1
  if (d < 1) {
    mo -= 1
    if (mo < 1) {
      mo = 12
      y -= 1
    }
    d = mo === 2 && isLeapYear(y) ? 29 : DAYS_IN_MONTH[mo - 1]
  }
  return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}
