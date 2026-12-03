/* Pure geometry for every chart. Returns SVG path data and tick positions; renders
   nothing. The web `<svg>` renderers in this directory and the @react-pdf `<Svg>`
   renderers in lib/report (package J) both call these, so a line on the screen and the
   same line in the PDF are one function.

   Rules: no Date objects — dates are `YYYY-MM-DD` strings and `dayIndex` turns them into
   integers with the civil-days algorithm; no numbers are FORMATTED here — labels come
   from fmt-v0 in the renderer; nothing here reads a clock. */

export type Scale = { (v: number): number; domain: [number, number]; range: [number, number] }

export function scaleLinear(domain: [number, number], range: [number, number]): Scale {
  const [d0, d1] = domain
  const [r0, r1] = range
  const span = d1 - d0 || 1
  const f = ((v: number) => r0 + ((v - d0) / span) * (r1 - r0)) as Scale
  f.domain = domain
  f.range = range
  return f
}

/** Days since 1970-01-01 for a `YYYY-MM-DD` string. Howard Hinnant's days_from_civil —
 *  exact, timezone-free, no Date. */
export function dayIndex(isoDate: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!m) throw new Error(`dayIndex: expected YYYY-MM-DD, got ${JSON.stringify(isoDate)}`)
  let y = +m[1]
  const mo = +m[2]
  const d = +m[3]
  y -= mo <= 2 ? 1 : 0
  const era = Math.floor((y >= 0 ? y : y - 399) / 400)
  const yoe = y - era * 400
  const doy = Math.floor((153 * (mo + (mo > 2 ? -3 : 9)) + 2) / 5) + d - 1
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy
  return era * 146097 + doe - 719468
}

/** Inverse of dayIndex. */
export function fromDayIndex(z: number): string {
  z += 719468
  const era = Math.floor((z >= 0 ? z : z - 146096) / 146097)
  const doe = z - era * 146097
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365)
  const y = yoe + era * 400
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100))
  const mp = Math.floor((5 * doy + 2) / 153)
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1
  const mo = mp + (mp < 10 ? 3 : -9)
  const yy = y + (mo <= 2 ? 1 : 0)
  return `${String(yy).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export function addDays(isoDate: string, days: number): string {
  return fromDayIndex(dayIndex(isoDate) + days)
}

export type Point = { x: number; y: number }

/** `M x0 y0 L x1 y1 …` — a polyline. Gaps (y === null) break the line. */
export function linePath(points: (Point | { x: number; y: null })[], x: Scale, y: Scale): string {
  let d = ''
  let pen = false
  for (const p of points) {
    if (p.y === null) {
      pen = false
      continue
    }
    const px = x(p.x).toFixed(2) // lint-fmt-allow: SVG coordinate, not a figure
    const py = y(p.y).toFixed(2) // lint-fmt-allow: SVG coordinate, not a figure
    d += `${pen ? 'L' : 'M'}${px} ${py}`
    pen = true
  }
  return d
}

/** A closed band between two series (lo/hi), for a forecast envelope. */
export function bandPath(lo: Point[], hi: Point[], x: Scale, y: Scale): string {
  if (!lo.length || !hi.length) return ''
  const top = linePath(hi, x, y)
  const back = [...lo].reverse().map((p) => `L${x(p.x).toFixed(2)} ${y(p.y).toFixed(2)}`).join('') // lint-fmt-allow: SVG coordinates
  return `${top}${back}Z`
}

export type Bar = { x: number; y0: number; y1: number; series: number }

/** Stacked bars: for each x, the series values stack from zero. Returns rects. */
export function stackedBars(rows: { x: number; values: number[] }[]): Bar[] {
  const out: Bar[] = []
  for (const r of rows) {
    let acc = 0
    r.values.forEach((v, i) => {
      out.push({ x: r.x, y0: acc, y1: acc + v, series: i })
      acc += v
    })
  }
  return out
}

/** Nice tick values for a linear domain (1-2-5 steps). */
export function niceTicks([lo, hi]: [number, number], target = 5): number[] {
  const span = hi - lo
  if (span <= 0) return [lo]
  const raw = span / target
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const norm = raw / mag
  const step = (norm < 1.5 ? 1 : norm < 3.5 ? 2 : norm < 7.5 ? 5 : 10) * mag
  const start = Math.ceil(lo / step) * step
  const ticks: number[] = []
  for (let v = start; v <= hi + 1e-9; v += step) ticks.push(Number(v.toPrecision(12))) // lint-fmt-allow: tick arithmetic on axis units, not money
  return ticks
}

/** Band edges from `today` at 30/60/90/180/365 days, as day indices. */
export const BAND_DAYS = [30, 60, 90, 180, 365] as const
export function bandEdges(todayIso: string): { days: (typeof BAND_DAYS)[number]; day: number }[] {
  const t = dayIndex(todayIso)
  return BAND_DAYS.map((days) => ({ days, day: t + days }))
}

/* ── the price chart's geometry (charts spec §3.2.2, lane B; additions only) ─────────────── */

/** A data-driven value domain: the lowest and highest value, each widened by `pad` of the span,
 *  so the line never touches the plot's edges and is NEVER forced to zero (a price is read for
 *  its movement, not its distance from nothing). A flat run is widened by `pad` of its own size
 *  (or by 1 when it is zero), so it draws as a line across the middle. No value → [0, 1]. */
export function domainOf(values: readonly number[], pad = 0.08): [number, number] {
  let lo = Infinity
  let hi = -Infinity
  for (const v of values) {
    if (!Number.isFinite(v)) continue
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  if (lo === Infinity) return [0, 1]
  const span = hi - lo
  const by = span > 0 ? span * pad : Math.abs(hi) > 0 ? Math.abs(hi) * pad : 1
  return [lo - by, hi + by]
}

/** One date tick: a calendar boundary inside the window, and how it is labelled — `year`
 *  (`2026`, every 1 January), `month` (`Sep`) or `day` (`2 Sep`). The labeller is the
 *  renderer's (lib/fmt/plot.ts `plotTick`); nothing here formats. */
export type TimeTick = { t: string; kind: 'year' | 'month' | 'day' }

type TickStep = { unit: 'day' | 'week' | 'month' | 'year'; n: number }
const TICK_STEPS: readonly TickStep[] = [
  { unit: 'day', n: 1 },
  { unit: 'day', n: 2 },
  { unit: 'week', n: 1 },
  // No fortnight: a month boundary reads better than every other Monday, and where a month
  // step fits, a two-week step would only have drawn more ticks.
  { unit: 'month', n: 1 },
  { unit: 'month', n: 2 },
  { unit: 'month', n: 3 },
  { unit: 'month', n: 6 },
  { unit: 'year', n: 1 },
  { unit: 'year', n: 2 },
  { unit: 'year', n: 5 },
  { unit: 'year', n: 10 },
  { unit: 'year', n: 25 },
  { unit: 'year', n: 50 },
]

/** Day index of the first Monday on or after 1970-01-05 is 4: 1970-01-01 was a Thursday. */
const MONDAY_0 = 4

function ticksOf(from: number, to: number, step: TickStep): TimeTick[] {
  const out: TimeTick[] = []
  if (step.unit === 'day' || step.unit === 'week') {
    const every = step.unit === 'day' ? step.n : 7 * step.n
    const origin = step.unit === 'day' ? 0 : MONDAY_0
    let d = from + ((((origin - from) % every) + every) % every)
    for (; d <= to; d += every) {
      const t = fromDayIndex(d)
      out.push({ t, kind: t.endsWith('-01-01') ? 'year' : 'day' })
    }
    return out
  }
  const start = fromDayIndex(from)
  let y = +start.slice(0, 4)
  let m = +start.slice(5, 7)
  // The first boundary on or after `from`: the 1st of this month, or of the next.
  if (+start.slice(8, 10) !== 1) {
    m += 1
    if (m === 13) {
      m = 1
      y += 1
    }
  }
  for (;;) {
    const iso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01`
    const d = dayIndex(iso)
    if (d > to) break
    const aligned = step.unit === 'month' ? (y * 12 + (m - 1)) % step.n === 0 : m === 1 && y % step.n === 0
    if (aligned) out.push({ t: iso, kind: m === 1 ? 'year' : step.unit === 'year' ? 'year' : 'month' })
    m += 1
    if (m === 13) {
      m = 1
      y += 1
    }
  }
  return out
}

/** Calendar ticks for a date window (both ends `YYYY-MM-DD`, inclusive): the finest step — a day,
 *  two days, a week, a month, two, three or six months, a year and up — that puts at
 *  most `max` boundaries inside it. Days and weeks tick on the day (weeks on Mondays), months on
 *  the 1st, years on 1 January; every step is aligned to the calendar, not to the window, so the
 *  ticks do not move when the window does. */
export function timeTicks(from: string, to: string, max = 6): TimeTick[] {
  const a = dayIndex(from)
  const b = dayIndex(to)
  const lo = Math.min(a, b)
  const hi = Math.max(a, b)
  let last: TimeTick[] = []
  for (const step of TICK_STEPS) {
    last = ticksOf(lo, hi, step)
    if (last.length <= Math.max(1, max)) return last
  }
  return last
}

/** Each segment's polyline (`linePath`), keeping whatever else the caller hung on it (its kind).
 *  A segment of one point has an empty path; the renderer draws it as a dot. */
export function segmentPaths<S extends { points: readonly Point[] }>(segments: readonly S[], x: Scale, y: Scale): (S & { d: string })[] {
  return segments.map((s) => ({ ...s, d: s.points.length > 1 ? linePath([...s.points], x, y) : '' }))
}
