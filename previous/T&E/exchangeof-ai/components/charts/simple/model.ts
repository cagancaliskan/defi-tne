/* The Simple chart's model: everything between a payload and the picture, decided once on the
   server (charts spec §3.2). Pure — no React, no clock (`today` is a parameter), no formatting
   but fmt-v0's — so the unit tests can pin every rule without rendering.

   WHAT IT DECIDES
     · the range: the URL's when it holds ≥ 6 published days, else `defaultRange` (3M, 1Y, All);
       the chips are Simple's three that hold 6 days, plus the URL's own range when it is not one
       of them (a shared Technical link's `6m` is honoured and shows its selected chip);
     · what is plotted: the published days in the range, or — when the window spans more than 18
       months — the last published day of each ISO week (`sampleWeekly`), which the fold says;
     · the geometry in a fixed 1000 × 1000 space the SVG is stretched over, every mark also as a
       0–1 fraction of the plot box for the HTML layer (markers, spans, the scrub);
     · the headline's data per plotted day: the observation (`dayObservation`, the headline's own
       builder, proven equal to lib/index/observations.ts `pointObservation`), and the change
       since the range's first published day at the column's precision;
     · the list-rate comparison for the resting day, under the four conditions of §3.2.5.

   WHAT NEVER HAPPENS: no value is interpolated, carried forward or smoothed; a line breaks only
   at a stored fact (lib/charts/shape.ts `segmentsOf`); the y axis is never forced to zero. */
import { dec } from '@/domain/decimal'
import { epochMsOfIsoZ } from '@/domain/clock/civil'
import type { AppObservation } from '@/lib/fmt/figure'
import { count, display, unitCurrency, withUnit, type Unit } from '@/lib/fmt/fmt-v0'
import { plotLabel, plotTick, plotY, TICK_MARK } from '@/lib/fmt/plot'
import type { DirectionAttr } from '@/lib/fmt/direction'
import {
  availableRanges,
  changeOver,
  defaultRange,
  inWindow,
  kindOf,
  monthsBefore,
  plain,
  publishedOf,
  rangeWindow,
  sampleWeekly,
  segmentsOf,
  stepAt,
  type PointKind,
} from '@/lib/charts/shape'
import { RANGES, SIMPLE_RANGES, type ChartPayload, type ChartView, type FixingPoint, type IsoDate, type IsoZ, type Range, type StepPoint } from '@/lib/charts/types'
import { dayObservation } from '../technical/observation'
import { bandPath, dayIndex, domainOf, niceTicks, scaleLinear, segmentPaths, timeTicks, type TimeTick } from '../paths'
import { fill } from '@/components/figure/labels'
import type { SimpleWords } from './words'

/** The geometry space the SVG draws in; it is stretched to the plot box (`preserveAspectRatio`
 *  none, `non-scaling-stroke`), so it is one constant, not a pixel size. */
export const GEO = 1000

/** Plotted days above this many get no dot each: the line alone (critique 2 A4). */
export const DOTS_UP_TO = 31

/** Windows longer than this many months plot one day per ISO week (§3.2.2). */
export const WEEKLY_OVER_MONTHS = 18

/** One plotted day, as the slider, the headline and the table read it. Everything a client part
 *  needs and nothing more (§7.2): the observation, the day, where it sits, its kind, its
 *  counterparty count (the sample line's {m}) and its change since the range's first day. */
export type ScrubPoint = {
  t: IsoDate
  /** Days since 1970-01-01 (paths.ts `dayIndex`): the slider's PageUp/PageDown week. */
  d: number
  /** 0–1 across the plot box. */
  x: number
  /** 0–1 down the plot box. */
  y: number
  o: AppObservation
  kind: PointKind
  cp: number
  /** The day was restated (index.published_revision): its latest value is drawn, and line 2 says so. */
  revised: boolean
  /** "+$4.80 (+4.2%)" since the range's first published day; null ON that day. */
  delta: string | null
  dir: DirectionAttr | null
}

export type AxisTick = { at: number; label: string }

export type ListRateCompare = { kind: 'below' | 'above' | 'at'; o: AppObservation | null }

export type SimpleModel = {
  range: Range
  chips: { range: Range; current: boolean; word: string }[]
  window: { from: IsoDate; to: IsoDate }
  sampled: boolean
  /** The range's first published day: the headline's "since {date}". */
  base: IsoDate
  points: ScrubPoint[]
  /** The index of the resting day (the latest plotted). */
  resting: number
  kinds: { index: boolean; assessment: boolean }
  y: { ticks: (AxisTick & { edge: boolean; v: number })[]; domain: [number, number] }
  x: { wide: AxisTick[]; phone: AxisTick[] }
  /** In the 1000 × 1000 space. */
  lines: { kind: PointKind; d: string }[]
  band: string[]
  /** HTML markers, 0–1 fractions. `last` is the ring on the resting day. */
  markers: { x: number; y: number; kind: PointKind; last: boolean }[]
  spans: { from: number; to: number; kind: 'suspended' | 'delisted'; date: IsoDate }[]
  breaks: { at: number; t: IsoDate }[]
  /** The SVG's accessible name. */
  title: string
  /** Older days exist than were sent and this range reaches them. */
  truncated: boolean
  listRate: ListRateCompare | null
}

export type SimpleInput = {
  payload: ChartPayload<FixingPoint>
  view: Pick<ChartView, 'range'>
  today: IsoDate
  words: SimpleWords
  /** The p10–p90 band per published day (Index page only, capabilities.band). */
  band?: readonly { t: IsoDate; lo: string; hi: string }[]
  listRate?: ChartPayload<StepPoint> | null
}

const MONTHS: Partial<Record<Range, number>> = { '1m': 1, '3m': 3, '6m': 6 }
const YEARS: Partial<Record<Range, number>> = { '1y': 1, '5y': 5 }

/** A range's chip word: "3M", "1Y", "This year", "All" — the count through fmt-v0. */
export function rangeWord(words: Pick<SimpleWords, 'range'>, r: Range): string {
  if (r === 'ytd') return words.range.ytd
  if (r === 'all') return words.range.all
  const m = MONTHS[r]
  return m !== undefined ? fill(words.range.months, { n: count(m) }) : fill(words.range.years, { n: count(YEARS[r] ?? 0) })
}

/** "+$4.80 (+4.2%)": the signed difference at the column's precision with its unit's MARK only —
 *  the currency, never the rate's denominator (`/PTU-mo`), which the figure beside it already
 *  carries and which would make the badge too wide for a phone (the spec's own sketch) — and the
 *  percentage at 1 dp when the base is above zero. fmt-v0 only. */
export function deltaText(diff: string, pct: string | null, unit: Unit, decimals: number): string {
  const d = withUnit(diff, unitCurrency(unit) ?? unit, decimals, true)
  return pct === null ? d : `${d} (${withUnit(pct, '%', 1, true)})`
}

/** The range the page shows: the URL's when it holds 6 published days, else the default. */
export function simpleRange(published: readonly FixingPoint[], today: IsoDate, asked: Range | null): Range {
  const ok = availableRanges(published, today, RANGES)
  return asked !== null && ok.includes(asked) ? asked : defaultRange(published, today)
}

const round = (v: number) => Math.round(v * 1e5) / 1e5

/** The list-rate comparison for the resting day (§3.2.5): only when a step is in force that day,
 *  in the series' own unit and currency, above zero, and posted or derived — never an estimate.
 *  At 1 dp a zero difference is "At the list rate". */
export function listRateCompare(day: FixingPoint, unit: Unit, currency: ChartPayload<FixingPoint>['currency'], listRate: ChartPayload<StepPoint> | null | undefined): ListRateCompare | null {
  if (!listRate || listRate.unit !== unit || listRate.currency !== currency) return null
  const step = stepAt(listRate.points, day.t)
  if (!step || (step.kind !== 'posted' && step.kind !== 'derived')) return null
  const list = dec(step.v)
  if (!list.gt(0)) return null
  const pct = dec(day.v).minus(list).div(list).times(100)
  if (pct.toDecimalPlaces(1).isZero()) return { kind: 'at', o: null }
  const stated = day.revisedAt ?? day.publishedAt
  const observedAt: IsoZ = epochMsOfIsoZ(step.at) > epochMsOfIsoZ(stated) ? step.at : stated
  const o: AppObservation = { value: plain(pct.abs()), unit: '%', decimals: 1, observedAt, quality: 'derived', sourceKind: 'derived', method: '#corridor' }
  return { kind: pct.lt(0) ? 'below' : 'above', o }
}

export function simpleModel(input: SimpleInput): SimpleModel {
  const { payload: p, today, words } = input
  const published = publishedOf(p.points)
  if (published.length === 0) throw new Error('charts/simple: a Simple chart needs published days (SeriesChart draws <ChartThin> below six)')
  const range = simpleRange(published, today, input.view.range)
  const w = rangeWindow(range, today, published[0]!.t)
  const inRange = inWindow(published, w)
  const days = inRange.length ? inRange : published.slice(-1)
  const sampled = w.from < monthsBefore(w.to, WEEKLY_OVER_MONTHS)
  const plotted = sampled ? sampleWeekly(days) : days
  const base = days[0]!
  const latest = plotted[plotted.length - 1]!

  // The chips: Simple's three that hold six days, and the URL's own range if it is another.
  const offered = availableRanges(published, today, SIMPLE_RANGES) as Range[]
  const chipSet = offered.includes(range) ? offered : RANGES.filter((r) => offered.includes(r) || r === range)
  const chips = chipSet.map((r) => ({ range: r, current: r === range, word: rangeWord(words, r) }))

  // The band, per plotted day that has both ends.
  const bandBy = new Map((input.band ?? []).map((b) => [b.t, b]))
  const bandDays = plotted.map((d) => bandBy.get(d.t) ?? null)

  // Scales: calendar time across the window; values across their own padded span.
  const x0 = dayIndex(w.from)
  const x1 = dayIndex(w.to)
  const values = plotted.map((d) => plotY(d.v))
  for (const b of bandDays) if (b) values.push(plotY(b.lo), plotY(b.hi))
  const domain = domainOf(values)
  const x = scaleLinear([x0, x1 > x0 ? x1 : x0 + 1], [0, GEO])
  const y = scaleLinear(domain, [GEO, 0])
  const fx = (t: IsoDate) => round(x(dayIndex(t)) / GEO)
  const fy = (v: number) => round(y(v) / GEO)

  const points: ScrubPoint[] = plotted.map((d) => {
    const change = d.t === base.t ? null : changeOver([base, d], p.decimals)
    return {
      t: d.t,
      d: dayIndex(d.t),
      x: fx(d.t),
      y: fy(plotY(d.v)),
      o: dayObservation(d, p.unit, p.decimals, words.nTransactions),
      kind: kindOf(d),
      cp: d.cp,
      revised: d.revisedAt !== null,
      delta: change ? deltaText(change.diff, change.pct, p.unit, p.decimals) : null,
      dir: change ? change.direction : null,
    }
  })

  const segments = segmentsOf(plotted, p.spans, p.events)
  const segs = segments.map((s) => ({ kind: s.kind, points: s.points.map((d) => ({ x: dayIndex(d.t), y: plotY(d.v) })) }))
  const lines = segmentPaths(segs, x, y)
    .filter((s) => s.d)
    .map((s) => ({ kind: s.kind, d: s.d }))

  const band: string[] = []
  let run: { t: IsoDate; lo: string; hi: string }[] = []
  const flush = () => {
    if (run.length > 1) band.push(bandPath(run.map((b) => ({ x: dayIndex(b.t), y: plotY(b.lo) })), run.map((b) => ({ x: dayIndex(b.t), y: plotY(b.hi) })), x, y))
    run = []
  }
  for (const b of bandDays) {
    if (b) run.push(b)
    else flush()
  }
  flush()

  // Markers: a ring on the resting day; a dot on every day when there are few; a dot on a day
  // that is a segment by itself (a one-day run is never blank).
  const lone = new Set(segments.filter((s) => s.points.length === 1).map((s) => s.points[0]!.t))
  const markers = points
    .filter((pt, i) => i === points.length - 1 || plotted.length <= DOTS_UP_TO || lone.has(pt.t))
    .map((pt) => ({ x: pt.x, y: pt.y, kind: pt.kind, last: pt === points[points.length - 1] }))

  const clampT = (t: IsoDate) => (t < w.from ? w.from : t > w.to ? w.to : t)
  const spans = p.spans
    .filter((s) => s.from <= w.to && (s.to === null || s.to >= w.from))
    .map((s) => ({ from: fx(clampT(s.from)), to: fx(clampT(s.to ?? w.to)), kind: s.kind, date: s.from }))

  const breaks = p.events.filter((e) => e.kind === 'methodology_change' && e.t > w.from && e.t <= w.to).map((e) => ({ at: fx(e.t), t: e.t }))

  const yTicks = niceTicks(domain, 4).filter((v) => v >= domain[0] && v <= domain[1])
  const yt = yTicks.map((v, i) => ({ v, at: fy(v), label: plotLabel(v, p.unit, p.decimals), edge: i === 0 || i === yTicks.length - 1 }))
  const tick = (tt: TimeTick): AxisTick => ({ at: fx(tt.t), label: plotTick(tt.t, tt.kind === 'year' ? TICK_MARK.Year : tt.kind === 'month' ? TICK_MARK.Month : TICK_MARK.DayOfMonth) })

  const title = fill(words.ariaSummary, {
    name: p.name,
    range: rangeWord(words, range),
    first: display(dayObservation(base, p.unit, p.decimals, words.nTransactions)),
    last: display(points[points.length - 1]!.o),
  })

  return {
    range,
    chips,
    window: w,
    sampled,
    base: base.t,
    points,
    resting: points.length - 1,
    kinds: { index: plotted.some((d) => !d.flagged), assessment: plotted.some((d) => d.flagged) },
    y: { ticks: yt, domain },
    x: { wide: timeTicks(w.from, w.to, 6).map(tick), phone: timeTicks(w.from, w.to, 3).map(tick) },
    lines,
    band,
    markers,
    spans,
    breaks,
    title,
    truncated: p.truncated && w.from <= published[0]!.t,
    listRate: listRateCompare(latest, p.unit, p.currency, input.listRate),
  }
}
