/* components/charts/technical/model.ts — from payload + workspace state to what is drawn.

   Pure and engine-free (tests/unit/charts/model.test.ts): the engine adapter maps a ChartModel
   onto lightweight-charts series, and the legend, the data window and the tables read the same
   model, so the canvas and the DOM can never disagree about a bar.

   ONE SLOT PER PUBLISHED DAY (C16). A bar is a published day of the primary at Day, a bucket of
   published days at Week and Month (shape.ts `bucketsOf`: first, highest, lowest, last). The
   engine's time axis is the UNION of the primary's slots and each compared series' slots, so a
   day only a compared series published has a slot — where the primary's legend says "No
   publication on this day" (`slots[i].bar === null`) and nothing of the primary is drawn.
   Nothing is interpolated, carried or zero-filled: a day nobody published has no slot. A bar
   carries `brk` when a stored fact (a methodology change, a suspended or de-listed span) lies
   between it and the bar before; the line stops there and every indicator restarts (closesOf).

   VALUES STAY DECIMAL STRINGS. The % and Indexed scales transform them in decimal against a
   FIXED base — the first published day of the last selected range (§2.6); a compared series is
   based on ITS first published day on or after the same date. Indicators are computed on the
   untransformed closes, so a moving average of the price is the same number on every scale; only
   the price-pane copy is re-based for drawing. Spread and Ratio use the days both series
   published, and only those. A string becomes a pixel in the engine adapter, through `plotY`,
   and nowhere else. */
import { dec, type Decimal } from '@/domain/decimal'
import type { InstrumentKind, ProviderKind } from '@/domain/enums'
import { INDICATORS, bollinger, correlation, donchian, drawdown, ema, hv, labelOf, linreg, macd, roc, rsi, sma, stdev, wma, type LabelParts } from '@/domain/indicators'
import { directionOf, DIRECTION_ATTR, type DirectionAttr } from '@/lib/fmt/direction'
import type { Currency, Unit } from '@/lib/fmt/fmt-v0'
import type { IndicatorSpec } from '@/lib/charts/layout-schema'
import {
  allPositive,
  baseOf,
  breaksBetween,
  bucketsOf,
  closesOf,
  inWindow,
  isoWeekStartOf,
  kindOf,
  plain,
  publishedOf,
  ratioOf,
  rangeWindow,
  spreadOf,
  stepAt,
  type Bucket,
  type PointKind,
} from '@/lib/charts/shape'
import { BUCKET_TYPES, type ChartPayload, type ChartType, type CompareMode, type CountPoint, type FixingPoint, type Interval, type IsoDate, type Range, type Scale, type StepPoint } from '@/lib/charts/types'
import { anchorAt, type SlotAxis } from './drawings/geometry'
import type { Anchor } from '@/lib/charts/layout-schema'

export type Bar = {
  /** Bar index, 0-based, ascending (the primary's own bars). */
  i: number
  /** The bar's time: the day at Day, the bucket's first day at Week and Month. */
  t: IsoDate
  /** The last published day in the bar (the day itself at Day): the close. */
  close: FixingPoint
  /** The bucket at Week and Month; null at Day. */
  bucket: Bucket | null
  /** The kind a LINE draws: the close day's. */
  lineKind: PointKind
  /** The kind a CANDLE draws: any assessment day makes the bucket an assessment. */
  candleKind: PointKind
  /** A stored fact lies between this bar and the one before: no line joins them. */
  brk: boolean
  /** The bucket holds today: drawn at 50% and named "in progress". */
  partial: boolean
}

/** One time slot of the engine's axis: the union of every drawn series' bars. */
export type Slot = {
  t: IsoDate
  /** The primary's bar in this slot, or null when only a compared series published here. */
  bar: number | null
  /** The published day a drawing anchored on this slot stores (the close day at Week/Month). */
  day: IsoDate
}

export type IndicatorLineKey = 'value' | 'upper' | 'mid' | 'lower' | 'macd' | 'signal' | 'hist'

export type IndicatorModel = {
  spec: IndicatorSpec
  parts: LabelParts
  /** 'price'; the own pane's ordinal (1…3) below the price pane; or 'hidden' for an own-pane
   *  indicator that has no pane now — the reader hid it, or it has no value yet (still warming
   *  up, or a correlation with nothing to compare): an empty pane would take a third of the plot
   *  to say nothing, so its row sits in the price legend, saying what it needs, until it has. */
  pane: 'price' | 'hidden' | number
  /** 1…3 on the price pane (ink and dash by slot, spec §3.3.6); 0 in an own pane. */
  slot: 0 | 1 | 2 | 3
  /** Per bar: `values` in the indicator's own terms (price units, RSI, %) — what the legend and
   *  the data window print — and `plot`, what the pane draws: the price-pane copy re-based on the
   *  drawn scale (in decimal), an own pane's values as they are. */
  lines: { key: IndicatorLineKey; values: (string | null)[]; plot: (string | null)[] }[]
  /** True when any bar has a value (false = still warming up: the legend says what it needs). */
  defined: boolean
  /** Correlation only: the compared series it is computed against, or null when there is none
   *  (the legend then says it needs one). */
  with?: string | null
}

/** A compared series (spec §3.3.5): its own bars at the interval, drawn in its provider's
 *  identity hue with a line style by the order it was added. No kind split: its legend prints
 *  the kind word, and amber stays the primary's on the plot. */
export type CompareModel = {
  code: string
  name: string
  instrument: InstrumentKind
  unit: Unit
  currency: Currency | null
  decimals: number
  /** The line-style slot: 1 solid, 2 dotted, 3 sparse dotted. */
  slot: 1 | 2 | 3
  /** The reader has not hidden it. */
  visible: boolean
  bars: Bar[]
  /** Per own bar, on the drawn scale; null where it cannot be drawn (another unit on Auto). */
  plot: (string | null)[]
  /** Its own % / Indexed base, and whether that day differs from the primary's. */
  base: FixingPoint | null
  baseDiffers: boolean
  /** Its own bar by the union slot it sits on. */
  barBySlot: Map<number, number>
  events: ChartPayload<FixingPoint>['events']
}

/** Spread (A − B) or Ratio (A ÷ B) of the primary and the first compared series, on the days both
 *  published (spec §3.3.5), per primary bar: at Week and Month the bar's value is that of the
 *  latest common day inside the bucket. Derived: never amber, never a price. */
export type DerivedModel = { kind: 'spread' | 'ratio'; a: string; b: string; pane: number; values: (string | null)[] }

/** All <provider> transfers per week (C-M2): counts per primary bar at Week. */
export type ActivityModel = { pane: number; provider: ProviderKind; values: (CountPoint | null)[] }

export type EventMarker = { bar: number; kind: 'method'; version: string; t: IsoDate } | { bar: number; kind: 'revision'; t: IsoDate; reason: string | null } | { bar: number; kind: 'suspended' | 'delisted'; t: IsoDate }

export type ChartModel = {
  type: ChartType
  interval: Interval
  /** The scale actually drawn (a refused % / Log falls back to Auto; mixed units force %). */
  scale: Scale
  unit: ChartPayload<FixingPoint>['unit']
  decimals: number
  bars: Bar[]
  /** Bar index by bar time. */
  byTime: Map<IsoDate, number>
  /** The engine's time axis, and the slot of each primary bar. */
  slots: Slot[]
  slotOfBar: number[]
  slotByTime: Map<IsoDate, number>
  /** The same axis as drawings see it (drawings/geometry.ts). */
  axis: SlotAxis
  /** The fixed base of % and Indexed; null when there is none. */
  base: FixingPoint | null
  /** What each bar plots on the price pane, after the scale transform. */
  plot: { v: string; o: string; h: string; l: string; c: string }[]
  /** Candle and bar direction at the column's precision (C4: the second cue is the legend's Δ). */
  direction: DirectionAttr[]
  indicators: IndicatorModel[]
  /** The list-rate step in force at each bar's close day (price pane, transformed), or null. */
  listRate: (string | null)[] | null
  compare: CompareModel[]
  derived: DerivedModel | null
  activity: ActivityModel | null
  /** A compared series is in another unit or currency than the primary. */
  mixedUnits: boolean
  markers: EventMarker[]
  /** Scale options the data allows (the toolbar draws no refused option). */
  allows: { log: boolean; pct: boolean }
}


/** The types drawn from a bucket's first, highest, lowest and last day (their legend prints
 *  O H L C, and a snapped point takes the nearest of the four). */
export function isBucketType(t: ChartType): boolean {
  return (BUCKET_TYPES as readonly ChartType[]).includes(t)
}

/** Ratio (A ÷ B) prints at 4 dp, on the axis and in the DOM alike: two prices of one unit rarely
 *  differ past the second place. */
export const RATIO_DECIMALS = 4

/** A value on the chosen scale, in decimal (identity, % from the base, or Indexed to 100). */
export function transformer(scale: Scale, base: FixingPoint | null): (v: string) => string {
  if ((scale === 'pct' || scale === 'indexed') && base && dec(base.v).gt(0)) {
    const b: Decimal = dec(base.v)
    return scale === 'pct' ? (v) => plain(dec(v).div(b).minus(1).times(100)) : (v) => plain(dec(v).div(b).times(100))
  }
  return (v) => v
}

/** The inverse: a value on the drawn scale back to a price in the series' unit (a drawing is
 *  stored in prices, so it survives a change of scale). */
export function untransformer(scale: Scale, base: FixingPoint | null): (v: Decimal) => Decimal {
  if ((scale === 'pct' || scale === 'indexed') && base && dec(base.v).gt(0)) {
    const b: Decimal = dec(base.v)
    return scale === 'pct' ? (v) => b.times(v.div(100).plus(1)) : (v) => b.times(v.div(100))
  }
  return (v) => v
}

/** The bars of `points` at `interval`: published days, or Week/Month buckets. */
export function barsOf(p: Pick<ChartPayload<FixingPoint>, 'points' | 'spans' | 'events'>, interval: Interval, today: IsoDate): Bar[] {
  if (interval === 'day') {
    const ps = publishedOf(p.points)
    return ps.map((close, i) => {
      const kind = kindOf(close)
      return { i, t: close.t, close, bucket: null, lineKind: kind, candleKind: kind, brk: i > 0 && breaksBetween(ps[i - 1]!, close, p.spans, p.events), partial: false }
    })
  }
  const bs = bucketsOf(p.points, interval, today, p.spans, p.events)
  return bs.map((b, i) => {
    const prev = bs[i - 1]
    return {
      i,
      t: b.t,
      close: b.c,
      bucket: b,
      lineKind: kindOf(b.c),
      candleKind: b.kind,
      brk: !!prev && breaksBetween({ t: prev.c.t, mv: prev.mv }, { t: b.c.t, mv: b.mv }, p.spans, p.events),
      partial: b.partial,
    }
  })
}

/** Indicator values per bar, from the interval's closes (a null close entry is a reset).
 *  `pair` is the first compared series' close by bar time (correlation only). */
function indicatorLines(spec: IndicatorSpec, closes: { t: IsoDate; v: string | null }[], bars: readonly Bar[], pair: Map<IsoDate, string> | null): { key: IndicatorLineKey; values: (string | null)[] }[] {
  const barCount = bars.length
  const xs = closes.map((c) => c.v)
  // closes carries one extra null entry per reset; map each defined entry back to its bar.
  const toBar: number[] = []
  let j = 0
  for (const c of closes) toBar.push(c.v === null ? -1 : j++)
  const spread = (out: (string | null)[]): (string | null)[] => {
    const per: (string | null)[] = new Array<string | null>(barCount).fill(null)
    out.forEach((v, q) => {
      const b = toBar[q]!
      if (b >= 0) per[b] = v
    })
    return per
  }
  switch (spec.kind) {
    case 'sma':
      return [{ key: 'value', values: spread(sma(xs, spec.params.length)) }]
    case 'ema':
      return [{ key: 'value', values: spread(ema(xs, spec.params.length)) }]
    case 'bb': {
      const b = bollinger(xs, spec.params.length, spec.params.width)
      return [
        { key: 'mid', values: spread(b.map((r) => r.mid)) },
        { key: 'upper', values: spread(b.map((r) => r.upper)) },
        { key: 'lower', values: spread(b.map((r) => r.lower)) },
      ]
    }
    case 'rsi':
      return [{ key: 'value', values: spread(rsi(xs, spec.params.length)) }]
    case 'macd': {
      const m = macd(xs, spec.params.fast, spec.params.slow, spec.params.signal)
      return [
        { key: 'hist', values: spread(m.map((r) => r.hist)) },
        { key: 'macd', values: spread(m.map((r) => r.macd)) },
        { key: 'signal', values: spread(m.map((r) => r.signal)) },
      ]
    }
    case 'roc':
      return [{ key: 'value', values: spread(roc(xs, spec.params.length)) }]
    case 'wma':
      return [{ key: 'value', values: spread(wma(xs, spec.params.length)) }]
    case 'donchian': {
      const d = donchian(xs, spec.params.length)
      return [
        { key: 'mid', values: spread(d.map((r) => r.mid)) },
        { key: 'upper', values: spread(d.map((r) => r.upper)) },
        { key: 'lower', values: spread(d.map((r) => r.lower)) },
      ]
    }
    case 'stdev':
      return [{ key: 'value', values: spread(stdev(xs, spec.params.length)) }]
    case 'hv':
      return [{ key: 'value', values: spread(hv(xs, spec.params.length)) }]
    case 'linreg': {
      const r = linreg(xs, spec.params.length, spec.params.width)
      return [
        { key: 'mid', values: spread(r.map((x) => x.mid)) },
        { key: 'upper', values: spread(r.map((x) => x.upper)) },
        { key: 'lower', values: spread(r.map((x) => x.lower)) },
      ]
    }
    case 'drawdown':
      return [{ key: 'value', values: spread(drawdown(xs)) }]
    case 'corr': {
      // On the bars BOTH series published (their closes), with the primary's resets kept.
      const px: (string | null)[] = []
      const py: (string | null)[] = []
      const at: number[] = []
      let j = 0
      for (const c of closes) {
        if (c.v === null) {
          if (px.length && px[px.length - 1] !== null) {
            px.push(null)
            py.push(null)
            at.push(-1)
          }
          continue
        }
        const bar = j++
        const y = pair?.get(bars[bar]!.t)
        if (y === undefined) continue
        px.push(c.v)
        py.push(y)
        at.push(bar)
      }
      const per: (string | null)[] = new Array<string | null>(barCount).fill(null)
      correlation(px, py, spec.params.length).forEach((v, q) => {
        if (at[q]! >= 0) per[at[q]!] = v
      })
      return [{ key: 'value', values: per }]
    }
  }
}

/** The bar a dated fact belongs to: the first bar whose close is on or after `t`, else the last. */
function barAtOrAfter(bars: readonly Bar[], t: IsoDate): number {
  const i = bars.findIndex((b) => b.close.t >= t)
  return i >= 0 ? i : bars.length - 1
}

/** Per primary bar, the value of the latest day in `days` (ascending) that falls inside the bar
 *  (the day itself at Day, the bucket's first to last published day otherwise). */
export function perBar(bars: readonly Bar[], days: readonly { t: IsoDate; v: string }[]): (string | null)[] {
  const out: (string | null)[] = []
  let j = 0
  for (const b of bars) {
    const lo = b.bucket ? b.bucket.o.t : b.close.t
    const hi = b.close.t
    while (j < days.length && days[j]!.t <= hi) j++
    const d = days[j - 1]
    out.push(d && d.t >= lo ? d.v : null)
  }
  return out
}

const sameUnit = (a: { unit: Unit; currency: Currency | null }, b: { unit: Unit; currency: Currency | null }) => a.unit === b.unit && a.currency === b.currency

export type ModelInput = {
  primary: ChartPayload<FixingPoint>
  listRate?: ChartPayload<StepPoint> | null
  /** Compared series, in the URL's order (≤ 3). */
  compare?: readonly ChartPayload<FixingPoint>[]
  /** code → its line-style slot (state.ts `assignCompareSlots`); the order added when absent. */
  compareSlots?: Readonly<Record<string, 1 | 2 | 3>>
  activity?: ChartPayload<CountPoint> | null
  today: IsoDate
  state: {
    type: ChartType
    interval: Interval
    scale: Scale
    baseRange: Range
    indicators: readonly IndicatorSpec[]
    overlays: { listRate: boolean; activity?: boolean }
    compareMode?: CompareMode
    hiddenCompare?: readonly string[]
  }
}

export function buildModel(input: ModelInput): ChartModel {
  const { primary, today, state } = input
  const compareIn = input.compare ?? []
  const published = publishedOf(primary.points)
  const bars = barsOf(primary, state.interval, today)
  const first = published[0]?.t ?? today
  const window = rangeWindow(state.baseRange, today, first)
  const base = baseOf(published, window.from)
  const allows = { log: allPositive([...published, ...compareIn.flatMap((c) => c.points)]), pct: !!base && dec(base.v).gt(0) }
  const mixedUnits = compareIn.some((c) => !sameUnit(c, primary))
  let scale: Scale = (state.scale === 'log' && !allows.log) || ((state.scale === 'pct' || state.scale === 'indexed') && !allows.pct) ? 'auto' : state.scale
  // Two units on one axis would be a false picture: mixed units are read in % (Indexed is
  // already unit-free and stays).
  if (mixedUnits && (scale === 'auto' || scale === 'log') && allows.pct) scale = 'pct'
  const tf = transformer(scale, base)

  const plot = bars.map((b) => {
    const o = b.bucket ? b.bucket.o.v : b.close.v
    const h = b.bucket ? b.bucket.h.v : b.close.v
    const l = b.bucket ? b.bucket.l.v : b.close.v
    return { v: tf(b.close.v), o: tf(o), h: tf(h), l: tf(l), c: tf(b.close.v) }
  })
  const direction = bars.map((b) => (b.bucket ? DIRECTION_ATTR[directionOf(dec(b.bucket.c.v).minus(b.bucket.o.v), primary.decimals)] : 'flat'))

  // ── compared series ──
  const hidden = new Set(state.hiddenCompare ?? [])
  const compare: CompareModel[] = compareIn.map((c, k) => {
    const cBars = barsOf(c, state.interval, today)
    const cPub = publishedOf(c.points)
    const cBase = baseOf(cPub, window.from)
    const onAxis = scale === 'pct' || scale === 'indexed' ? !!cBase && dec(cBase.v).gt(0) : sameUnit(c, primary)
    const ctf = transformer(scale, cBase)
    return {
      code: c.code,
      name: c.name,
      instrument: c.instrument,
      unit: c.unit,
      currency: c.currency,
      decimals: c.decimals,
      slot: input.compareSlots?.[c.code] ?? (Math.min(k + 1, 3) as 1 | 2 | 3),
      visible: !hidden.has(c.code),
      bars: cBars,
      plot: cBars.map((b) => (onAxis ? ctf(b.close.v) : null)),
      base: cBase,
      baseDiffers: !!cBase && !!base && cBase.t !== base.t,
      barBySlot: new Map(),
      events: c.events,
    }
  })

  // ── the union axis ──
  const at = new Map<IsoDate, { bar: number | null; day: IsoDate }>()
  for (const b of bars) at.set(b.t, { bar: b.i, day: b.close.t })
  for (const c of compare) {
    c.bars.forEach((b, i) => {
      if (c.plot[i] !== null && !at.has(b.t)) at.set(b.t, { bar: null, day: b.close.t })
    })
  }
  const slots: Slot[] = [...at.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([t, v]) => ({ t, ...v }))
  const slotByTime = new Map(slots.map((s, i) => [s.t, i]))
  const slotOfBar = bars.map((b) => slotByTime.get(b.t)!)
  for (const c of compare) c.bars.forEach((b, i) => c.plot[i] !== null && c.barBySlot.set(slotByTime.get(b.t)!, i))

  // ── indicators, then the derived pane, then activity: own panes in that order ──
  const closes = state.indicators.length ? closesOf(primary.points, state.interval, today, primary.spans, primary.events) : []
  // Correlation pairs the primary with the first compared series, bar for bar.
  const firstCmp = compare[0]
  const pair = firstCmp ? new Map(firstCmp.bars.map((b) => [b.t, b.close.v])) : null
  let own = 0
  let slot = 0
  const indicators: IndicatorModel[] = state.indicators.map((spec) => {
    const onPrice = INDICATORS[spec.kind].pane === 'price'
    const lines = indicatorLines(spec, closes, bars, pair).map((l) => ({ ...l, plot: onPrice ? l.values.map((v) => (v === null ? null : tf(v))) : l.values }))
    const defined = lines.some((l) => l.values.some((v) => v !== null))
    const pane: IndicatorModel['pane'] = onPrice ? 'price' : spec.visible && defined ? ++own : 'hidden'
    return {
      spec,
      parts: labelOf(spec.kind, spec.params as never, state.interval),
      pane,
      slot: onPrice ? (Math.min(++slot, 3) as 1 | 2 | 3) : 0,
      lines,
      defined,
      ...(spec.kind === 'corr' ? { with: firstCmp?.code ?? null } : {}),
    }
  })

  let derived: DerivedModel | null = null
  const b0 = compareIn[0]
  if (state.compareMode && state.compareMode !== 'overlay' && b0 && sameUnit(b0, primary)) {
    const days = state.compareMode === 'spread' ? spreadOf(published, publishedOf(b0.points)) : ratioOf(published, publishedOf(b0.points))
    derived = { kind: state.compareMode, a: primary.code, b: b0.code, pane: ++own, values: perBar(bars, days) }
  }

  let activity: ActivityModel | null = null
  const act = input.activity
  if (state.overlays.activity && act && state.interval === 'week') {
    const counts = new Map(act.points.map((p) => [p.t, p]))
    activity = {
      pane: ++own,
      provider: act.provider,
      // One count per ISO week, on the first bar of that week (a week split by a methodology
      // change has two bars; the count is the week's, drawn once).
      values: bars.map((b, i) => {
        const week = isoWeekStartOf(b.t)
        if (i > 0 && isoWeekStartOf(bars[i - 1]!.t) === week) return null
        return counts.get(week) ?? null
      }),
    }
  }

  let listRate: (string | null)[] | null = null
  const lr = input.listRate
  if (state.overlays.listRate && lr && sameUnit(lr, primary)) {
    listRate = bars.map((b) => {
      const s = stepAt(lr.points, b.close.t)
      return s && s.kind !== 'estimate' ? tf(s.v) : null
    })
  }

  const markers: EventMarker[] = []
  if (bars.length) {
    for (const e of primary.events) {
      if (e.t < bars[0]!.close.t && e.kind === 'methodology_change') continue
      if (e.kind === 'methodology_change') markers.push({ bar: barAtOrAfter(bars, e.t), kind: 'method', version: e.version, t: e.t })
      else {
        const at = bars.findIndex((b) => (b.bucket ? b.bucket.o.t <= e.t && e.t <= b.close.t : b.close.t === e.t))
        if (at >= 0) markers.push({ bar: at, kind: 'revision', t: e.t, reason: e.reason })
      }
    }
    // A span marks the first bar after it starts — only when it touches the delivered bars: one
    // that ended before the first bar (the payload holds at most five years; the stored span may
    // be older) or one that starts after the last bar and has already ended is outside the
    // history drawn, and a marker on a real bar would date the wrong day. A span that ends ON the
    // first bar explains why nothing comes before it, and marks it. A span still open after the
    // last bar is the series' present state and marks the last bar.
    const firstDay = bars[0]!.close.t
    const lastDay = bars[bars.length - 1]!.close.t
    for (const s of primary.spans) {
      if (s.to !== null && s.to < firstDay) continue
      if (s.from > lastDay && s.to !== null) continue
      markers.push({ bar: barAtOrAfter(bars, s.from), kind: s.kind, t: s.from })
    }
  }

  return {
    type: state.type,
    interval: state.interval,
    scale,
    unit: primary.unit,
    decimals: primary.decimals,
    bars,
    byTime: new Map(bars.map((b) => [b.t, b.i])),
    slots,
    slotOfBar,
    slotByTime,
    axis: { times: slots.map((s) => s.t), days: slots.map((s) => s.day) },
    base,
    plot,
    direction,
    indicators,
    listRate,
    compare,
    derived,
    activity,
    mixedUnits,
    markers,
    allows,
  }
}

/** The bar indices a calendar window covers, or null when it holds none. */
export function windowBars(bars: readonly Bar[], w: { from: IsoDate; to: IsoDate }): { from: number; to: number } | null {
  let from = -1
  let to = -1
  for (const b of bars) {
    if (b.close.t < w.from || (b.bucket ? b.bucket.o.t : b.close.t) > w.to) continue
    if (from < 0) from = b.i
    to = b.i
  }
  return from < 0 ? null : { from, to }
}

/** The primary bars inside a slot range (inclusive), or null when none is. */
export function barsInSlots(model: Pick<ChartModel, 'slots'>, from: number, to: number): { from: number; to: number } | null {
  let a = -1
  let b = -1
  for (let s = Math.max(0, from); s <= Math.min(model.slots.length - 1, to); s++) {
    const bar = model.slots[s]!.bar
    if (bar === null) continue
    if (a < 0) a = bar
    b = bar
  }
  return a < 0 ? null : { from: a, to: b }
}

/** The published days behind bars `from…to` (inclusive), ascending: the Table's rows. */
export function daysOf(model: Pick<ChartModel, 'bars'>, points: readonly FixingPoint[], from: number, to: number): FixingPoint[] {
  const a = model.bars[Math.max(0, from)]
  const b = model.bars[Math.min(model.bars.length - 1, to)]
  if (!a || !b) return []
  return inWindow(publishedOf(points), { from: a.bucket ? a.bucket.o.t : a.close.t, to: b.close.t })
}

/** The change a legend shows at bar i: this bar's close against the previous bar's close, never
 *  across a break (the two are not the same series then). */
export function barChange(model: Pick<ChartModel, 'bars' | 'decimals'>, i: number): { diff: string; pct: string | null; direction: DirectionAttr } | null {
  const b = model.bars[i]
  const a = model.bars[i - 1]
  if (!b || !a || b.brk) return null
  const diff = dec(b.close.v).minus(a.close.v)
  const was = dec(a.close.v)
  return { diff: plain(diff), pct: was.lte(0) ? null : plain(diff.div(was).times(100)), direction: DIRECTION_ATTR[directionOf(diff, model.decimals)] }
}

/** Where the legend and the data window stand: the tracked slot, or the latest when nothing is
 *  tracked. `bar` is the primary's bar there (null on a day only a compared series published). */
export function trackedAt(model: Pick<ChartModel, 'slots' | 'bars' | 'slotOfBar'>, slot: number | null): { slot: number; bar: number | null } {
  if (slot !== null && model.slots[slot]) return { slot, bar: model.slots[slot]!.bar }
  const bar = model.bars.length - 1
  return { slot: bar >= 0 ? model.slotOfBar[bar]! : Math.max(0, model.slots.length - 1), bar: bar >= 0 ? bar : null }
}

/** A compared series' bar to show at a slot: its own bar there, or — at rest — its latest. */
export function compareBarAt(c: Pick<CompareModel, 'barBySlot' | 'bars'>, slot: number, resting: boolean): number | null {
  const here = c.barBySlot.get(slot)
  if (here !== undefined) return here
  return resting && c.bars.length ? c.bars.length - 1 : null
}

/** The price a snapped anchor takes on primary bar `bar`: the published value it draws — the close
 *  in the line types, the nearest of open, high, low and close for candles and bars. */
export function snapPrice(model: Pick<ChartModel, 'bars' | 'type'>, bar: number, raw: Decimal): string {
  const b = model.bars[bar]!
  if (isBucketType(model.type) && b.bucket) {
    const vs = [b.bucket.o.v, b.bucket.h.v, b.bucket.l.v, b.bucket.c.v]
    return vs.reduce((best, v) => (dec(v).minus(raw).abs().lt(dec(best).minus(raw).abs()) ? v : best))
  }
  return b.close.v
}

/** A point of the price pane → a drawing anchor: its slot's day (or the last day and `dx` in the
 *  right margin) and its price in the series' unit — the drawn value taken back through the
 *  scale (`untf`) and kept at two places past the column's precision, or, with Snap on over a
 *  bar the primary published, that bar's published value. */
export function anchorOfPoint(model: Pick<ChartModel, 'bars' | 'type' | 'slots' | 'axis' | 'decimals'>, untf: (v: Decimal) => Decimal, p: { logical: number; drawn: number | null }, snap: boolean): Anchor | null {
  if (p.drawn === null || !Number.isFinite(p.drawn) || model.slots.length === 0) return null
  const raw = untf(dec(p.drawn))
  let price = plain(raw.toDecimalPlaces(model.decimals + 2))
  const s = Math.round(p.logical)
  if (snap && s >= 0 && s < model.slots.length) {
    const bar = model.slots[s]!.bar
    if (bar !== null) price = snapPrice(model, bar, raw)
  }
  return anchorAt(model.axis, p.logical, price)
}
