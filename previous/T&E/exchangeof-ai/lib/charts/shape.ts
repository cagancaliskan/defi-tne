/* lib/charts/shape.ts — every shaping step between a payload and a picture (charts spec §2.6).

   Pure: decimal.js through domain/decimal, calendar maths through domain/clock/civil, no clock
   read and no `new Date` — `today` is a parameter, from `clock().today()` on the server. Shared by
   the Simple SVG (server) and the Technical island (client), so both draw the same days, the same
   candles and the same breaks.

   WHAT NEVER HAPPENS HERE: a value is never interpolated, carried forward, seeded or zero-filled.
   An unpublished day is absent, and stays absent. A candle is computed only from days the reader
   was sent, so it cannot contain one they were not. A line breaks only at a stored fact — a
   methodology change, a suspended or de-listed span — never at an unpublished day. Every value
   that leaves is a decimal STRING at full precision; display is fmt-v0's, pixels are plotY's. */
import { dec, type Decimal } from '@/domain/decimal'
import { dateOfIsoZ, daysFromCivil, epochDayOf, epochMsOfIsoZ, formatIsoDate, isoDateOfEpochDay, parseIsoDate, weekdayOf } from '@/domain/clock/civil'
import { DIRECTION_ATTR, directionOf, type DirectionAttr } from '@/lib/fmt/direction'
import { RANGES, type ChartEvent, type ChartSpan, type FixingPoint, type IsoDate, type Range, type StepPoint } from './types'

export { RANGES, SIMPLE_RANGES, type Range, type SimpleRange } from './types'

/** Plan rule 8 / spec C11: fewer published days than this and there is no chart. */
export const MIN_OBSERVATIONS = 6

/** A Decimal as a plain decimal string at full precision (never exponent notation). A machine
 *  value for the maths and the payload — never a displayed figure. */
export function plain(d: Decimal): string {
  // lint-fmt-allow: machine-precision decimal string for shaping; display is fmt-v0's
  return d.toFixed()
}

// ── the one predicate ─────────────────────────────────────────────────────────────────────

/** A published observation: a value and at least one transaction (A5). The readers' WHERE clause
 *  and lib/charts/pick.ts `isObservation` state the same test. */
export function isPublished(p: { v: string | null; n: number }): boolean {
  return p.v !== null && p.n > 0
}

export function observationsOf(points: readonly { v: string | null; n: number }[]): number {
  let n = 0
  for (const p of points) if (isPublished(p)) n++
  return n
}

/** The instant a point's value was last stated (its revision if it has one), in epoch ms: IsoZ
 *  strings with and without milliseconds do not sort as text. */
const statedAt = (p: FixingPoint): number => epochMsOfIsoZ(p.revisedAt ?? p.publishedAt)

/** The published points, ascending by day, one per day. Two rows for one day (a restatement that
 *  arrived beside its original) keep the LATEST statement of the value. */
export function publishedOf(points: readonly FixingPoint[]): FixingPoint[] {
  const ps = points.filter(isPublished)
  let sorted = true
  for (let i = 1; i < ps.length; i++) if (ps[i - 1]!.t >= ps[i]!.t) sorted = false
  if (sorted) return ps
  const byDay = new Map<string, FixingPoint>()
  for (const p of ps) {
    const had = byDay.get(p.t)
    if (!had || statedAt(p) >= statedAt(had)) byDay.set(p.t, p)
  }
  return [...byDay.values()].sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0))
}

export type PointKind = 'index' | 'assessment'

/** An unflagged published day is the index (amber); a flagged one is an assessment (grey). */
export function kindOf(p: { flagged: boolean }): PointKind {
  return p.flagged ? 'assessment' : 'index'
}

/** Log is offered only when every loaded value is above zero (spec §3.3.4): negative prices are
 *  real, and a log scale cannot place them. */
export function allPositive(points: readonly { v: string | null }[]): boolean {
  return points.every((p) => p.v === null || dec(p.v).gt(0))
}

// ── calendar ──────────────────────────────────────────────────────────────────────────────

/** The Monday of the ISO week `iso` falls in — `isoWeekStart`'s formula
 *  (lib/queries/market/activity-weeks.ts), re-stated on domain/clock so client code never imports
 *  lib/queries. tests/unit/charts/shape.test.ts holds the two equal over 800 consecutive days. */
export function isoWeekStartOf(iso: IsoDate): IsoDate {
  const day = epochDayOf(iso)
  return isoDateOfEpochDay(day - ((weekdayOf(day) + 6) % 7))
}

export function monthStartOf(iso: IsoDate): IsoDate {
  const { y, m } = parseIsoDate(iso)
  return formatIsoDate(y, m, 1)
}

function daysInMonth(y: number, m: number): number {
  const next = m === 12 ? daysFromCivil(y + 1, 1, 1) : daysFromCivil(y, m + 1, 1)
  return next - daysFromCivil(y, m, 1)
}

/** The same day `months` calendar months earlier, clamped to the month's length (31 Mar → 28 Feb). */
export function monthsBefore(iso: IsoDate, months: number): IsoDate {
  const { y, m, d } = parseIsoDate(iso)
  const idx = y * 12 + (m - 1) - months
  const yy = Math.floor(idx / 12)
  const mm = idx - yy * 12 + 1
  return formatIsoDate(yy, mm, Math.min(d, daysInMonth(yy, mm)))
}

function nextPeriodStart(start: IsoDate, grain: 'week' | 'month'): IsoDate {
  if (grain === 'week') return isoDateOfEpochDay(epochDayOf(start) + 7)
  const { y, m } = parseIsoDate(start)
  return m === 12 ? formatIsoDate(y + 1, 1, 1) : formatIsoDate(y, m + 1, 1)
}

// ── ranges ────────────────────────────────────────────────────────────────────────────────

const MONTHS_OF: Record<Exclude<Range, 'ytd' | 'all'>, number> = { '1m': 1, '3m': 3, '6m': 6, '1y': 12, '5y': 60 }

/** The calendar window a range names, inclusive at both ends. `first` is the series' first
 *  published day, which is where "All" starts. */
export function rangeWindow(r: Range, today: IsoDate, first: IsoDate): { from: IsoDate; to: IsoDate } {
  if (r === 'all') return { from: first < today ? first : today, to: today }
  if (r === 'ytd') return { from: formatIsoDate(parseIsoDate(today).y, 1, 1), to: today }
  return { from: monthsBefore(today, MONTHS_OF[r]), to: today }
}

export function inWindow<P extends { t: IsoDate }>(points: readonly P[], w: { from: IsoDate; to: IsoDate }): P[] {
  return points.filter((p) => p.t >= w.from && p.t <= w.to)
}

/** The ranges of `set` that hold at least 6 published days, in `set`'s order; 'all' is always
 *  offered when `set` has it. A range under 6 days is not drawn — no chip, no button (spec §6). */
export function availableRanges(points: readonly FixingPoint[], today: IsoDate, set: readonly Range[] = RANGES): Range[] {
  const ps = publishedOf(points)
  const first = ps[0]?.t ?? today
  return set.filter((r) => r === 'all' || observationsOf(inWindow(ps, rangeWindow(r, today, first))) >= MIN_OBSERVATIONS)
}

/** '3m' when it holds 6 published days, else '1y', else 'all'. */
export function defaultRange(points: readonly FixingPoint[], today: IsoDate): Range {
  const ok = availableRanges(points, today, ['3m', '1y'])
  return ok[0] ?? 'all'
}

/** Simple's "All" over 18 months: the last published day of each ISO week (spec §3.2.2). */
export function sampleWeekly(points: readonly FixingPoint[]): FixingPoint[] {
  const out: FixingPoint[] = []
  let week = ''
  for (const p of publishedOf(points)) {
    const w = isoWeekStartOf(p.t)
    if (w === week) out[out.length - 1] = p
    else out.push(p)
    week = w
  }
  return out
}

// ── breaks and segments ───────────────────────────────────────────────────────────────────

/** A stored fact between two published days `a` (earlier) and `b`: the methodology version
 *  changed, a methodology-change event is dated after a and on or before b, or a suspended or
 *  de-listed span starts or ends there. An unpublished day is never a fact. */
export function breaksBetween(a: { t: IsoDate; mv: string }, b: { t: IsoDate; mv: string }, spans: readonly ChartSpan[], events: readonly ChartEvent[] = []): boolean {
  if (a.mv !== b.mv) return true
  const inGap = (t: IsoDate | null) => t !== null && a.t < t && t <= b.t
  return events.some((e) => e.kind === 'methodology_change' && inGap(e.t)) || spans.some((s) => inGap(s.from) || inGap(s.to))
}

/** A run of published days drawn as one line. Where the kind changes the line is joined, and the
 *  joining step takes the LATER point's kind: the new segment starts with the previous point. At a
 *  break (breaksBetween) the line stops and the next segment starts alone. */
export type Segment = { kind: PointKind; points: FixingPoint[] }

export function segmentsOf(points: readonly FixingPoint[], spans: readonly ChartSpan[], events: readonly ChartEvent[]): Segment[] {
  const out: Segment[] = []
  let cur: Segment | null = null
  let prev: FixingPoint | null = null
  for (const p of publishedOf(points)) {
    const kind = kindOf(p)
    if (cur && prev && !breaksBetween(prev, p, spans, events)) {
      if (kind === cur.kind) cur.points.push(p)
      else {
        cur = { kind, points: [prev, p] }
        out.push(cur)
      }
    } else {
      cur = { kind, points: [p] }
      out.push(cur)
    }
    prev = p
  }
  return out
}

// ── candles ───────────────────────────────────────────────────────────────────────────────

/** A Week or Month candle, computed from published days only (spec C4). */
export type Bucket = {
  /** The period's first day (Monday, or the 1st); the later part of a period split at a break
   *  (a methodology change, a suspended or de-listed span) takes its first published day. */
  t: IsoDate
  /** First, highest, lowest and last published day. Ties take the most recent day. */
  o: FixingPoint
  h: FixingPoint
  l: FixingPoint
  c: FixingPoint
  /** Published days in the bucket; 1 draws a flat tick. */
  days: number
  /** Any assessment day makes the whole bucket an assessment (grey). */
  kind: PointKind
  /** The bucket's span contains `today`: drawn at 50% and named "in progress". */
  partial: boolean
  mv: string
}

/** ISO-week or calendar-month buckets. An empty period is absent. A period is split at every
 *  break the line stops at (`breaksBetween`: a methodology change, a methodology-change event, a
 *  suspended or de-listed span), so no candle spans two methods or a suspension — its open and
 *  close would be two different series. `spans` and `events` are the payload's. */
export function bucketsOf(points: readonly FixingPoint[], grain: 'week' | 'month', today: IsoDate, spans: readonly ChartSpan[] = [], events: readonly ChartEvent[] = []): Bucket[] {
  const periodOf = grain === 'week' ? isoWeekStartOf : monthStartOf
  const groups: { period: IsoDate; t: IsoDate; days: FixingPoint[] }[] = []
  for (const p of publishedOf(points)) {
    const period = periodOf(p.t)
    const last = groups[groups.length - 1]
    if (last && last.period === period && !breaksBetween(last.days[last.days.length - 1]!, p, spans, events)) last.days.push(p)
    else groups.push({ period, t: last && last.period === period ? p.t : period, days: [p] })
  }
  return groups.map((g, i) => {
    const next = groups[i + 1]
    const end = next && next.period === g.period ? next.t : nextPeriodStart(g.period, grain)
    let h = g.days[0]!
    let l = g.days[0]!
    for (const p of g.days) {
      if (dec(p.v).gte(h.v)) h = p
      if (dec(p.v).lte(l.v)) l = p
    }
    return {
      t: g.t,
      o: g.days[0]!,
      h,
      l,
      c: g.days[g.days.length - 1]!,
      days: g.days.length,
      kind: g.days.some((p) => p.flagged) ? 'assessment' : 'index',
      partial: today >= g.t && today < end,
      mv: g.days[0]!.mv,
    }
  })
}

/**
 * The indicator input (spec §3.3.6): published values at Day, bucket closes at Week and Month.
 * A `null` entry is a RESET, inserted before the first bar after a break — exactly where the
 * line breaks (`breaksBetween` with the same spans AND events): a methodology change, a dated
 * methodology-change event, a suspended or de-listed span. It carries that bar's `t` and is not
 * a bar itself. So `closes.filter((c) => c.v !== null)` is one entry per drawn bar, in order.
 */
export function closesOf(points: readonly FixingPoint[], grain: 'day' | 'week' | 'month', today: IsoDate, spans: readonly ChartSpan[] = [], events: readonly ChartEvent[] = []): { t: IsoDate; v: string | null }[] {
  const bars =
    grain === 'day'
      ? publishedOf(points).map((p) => ({ t: p.t, v: p.v, mv: p.mv, last: p.t }))
      : bucketsOf(points, grain, today, spans, events).map((b) => ({ t: b.t, v: b.c.v, mv: b.mv, last: b.c.t }))
  const out: { t: IsoDate; v: string | null }[] = []
  bars.forEach((b, i) => {
    const a = bars[i - 1]
    if (a && breaksBetween({ t: a.last, mv: a.mv }, { t: b.last, mv: b.mv }, spans, events)) out.push({ t: b.t, v: null })
    out.push({ t: b.t, v: b.v })
  })
  return out
}

// ── change, base, scales ──────────────────────────────────────────────────────────────────

/** The move from the first to the last published day of `ps`: the headline badge. null with fewer
 *  than 2 days; `pct` null when the first value is ≤ 0 (a negative price is real, a % of it is
 *  not). `direction` is taken at the precision the diff is printed at (lib/fmt/direction.ts). */
export function changeOver(ps: readonly FixingPoint[], decimals: number): { first: FixingPoint; last: FixingPoint; diff: string; pct: string | null; direction: DirectionAttr } | null {
  const xs = publishedOf(ps)
  if (xs.length < 2) return null
  const first = xs[0]!
  const last = xs[xs.length - 1]!
  const diff = dec(last.v).minus(first.v)
  const base = dec(first.v)
  return { first, last, diff: plain(diff), pct: base.lte(0) ? null : plain(diff.div(base).times(100)), direction: DIRECTION_ATTR[directionOf(diff, decimals)] }
}

/** The first published day on or after `from`: the fixed base of the % and Indexed scales
 *  (spec §2.6). Panning never moves it, so "since {date}" stays true. */
export function baseOf(points: readonly FixingPoint[], from: IsoDate): FixingPoint | null {
  return publishedOf(points).find((p) => p.t >= from) ?? null
}

/** (v / base − 1) × 100, exact in decimal. Empty when base ≤ 0: a % of a non-positive base does
 *  not exist, and the scale is not offered then. */
export function toPercentOf(points: readonly { t: IsoDate; v: string }[], base: string): { t: IsoDate; v: string }[] {
  const b = dec(base)
  if (b.lte(0)) return []
  return points.map((p) => ({ t: p.t, v: plain(dec(p.v).div(b).minus(1).times(100)) }))
}

/** v / base × 100, exact in decimal. Empty when base ≤ 0. */
export function toIndexedOf(points: readonly { t: IsoDate; v: string }[], base: string): { t: IsoDate; v: string }[] {
  const b = dec(base)
  if (b.lte(0)) return []
  return points.map((p) => ({ t: p.t, v: plain(dec(p.v).div(b).times(100)) }))
}

/** A − B on the days BOTH series published, and only those. */
export function spreadOf(a: readonly FixingPoint[], b: readonly FixingPoint[]): { t: IsoDate; v: string }[] {
  const bs = new Map(publishedOf(b).map((p) => [p.t, p.v]))
  const out: { t: IsoDate; v: string }[] = []
  for (const p of publishedOf(a)) {
    const q = bs.get(p.t)
    if (q !== undefined) out.push({ t: p.t, v: plain(dec(p.v).minus(q)) })
  }
  return out
}

/** A ÷ B on the days both series published; a day where B is 0 is absent. */
export function ratioOf(a: readonly FixingPoint[], b: readonly FixingPoint[]): { t: IsoDate; v: string }[] {
  const bs = new Map(publishedOf(b).map((p) => [p.t, p.v]))
  const out: { t: IsoDate; v: string }[] = []
  for (const p of publishedOf(a)) {
    const q = bs.get(p.t)
    if (q !== undefined && !dec(q).isZero()) out.push({ t: p.t, v: plain(dec(p.v).div(q)) })
  }
  return out
}

/** The list-rate step in force on day `t`: `from ≤ t < to` (`to` exclusive, null = open). If two
 *  overlap — the stored exclusion constraint forbids it — the later `from` wins. */
export function stepAt(steps: readonly StepPoint[], t: IsoDate): StepPoint | null {
  let best: StepPoint | null = null
  for (const s of steps) if (s.from <= t && (s.to === null || t < s.to) && (!best || s.from >= best.from)) best = s
  return best
}

export type KeyFacts = { high: FixingPoint; low: FixingPoint; days: number; assessments: number; lastRevision: IsoDate | null }

/** Key facts of a range: the highest and lowest published day (ties → the most recent), days
 *  published, how many were assessments, and the UTC date of the latest restatement. null when the
 *  range holds no published day (a free pan can show an empty stretch). */
export function keyFacts(ps: readonly FixingPoint[]): KeyFacts | null {
  const xs = publishedOf(ps)
  if (xs.length === 0) return null
  let high = xs[0]!
  let low = xs[0]!
  let assessments = 0
  let revised: string | null = null
  for (const p of xs) {
    if (dec(p.v).gte(high.v)) high = p
    if (dec(p.v).lte(low.v)) low = p
    if (p.flagged) assessments++
    if (p.revisedAt !== null && (revised === null || epochMsOfIsoZ(p.revisedAt) > epochMsOfIsoZ(revised))) revised = p.revisedAt
  }
  return { high, low, days: xs.length, assessments, lastRevision: revised === null ? null : dateOfIsoZ(revised) }
}
