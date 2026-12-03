/* engine/engine.ts — the one object that talks to Lightweight Charts (spec §1.2, §1.3).

   A plain class, held in a `useRef` by the workspace, created in an effect and destroyed in its
   cleanup (`chart.remove()`), which is safe under Strict Mode's double mount. React never holds a
   chart object in state: props reach the chart only through `render(view)` and the command
   methods, called from effects and handlers. Only components/charts/technical/engine/** imports
   the engine (tests/perimeter/charts-engine-imports.test.ts), and the island reaches this file
   only through its dynamic import.

   `render` RECONCILES: every series the view needs has a stable key; a series whose kind and pane
   still match is updated in place, anything else is removed and re-added, so the time scale and
   the reader's zoom survive a change of indicator. A value becomes a pixel here, through `plotY`,
   and nowhere else. An indicator line or the list rate is split into one series per defined run,
   and again at every bar that follows a BREAK (a stored fact: a methodology change, a suspended
   or de-listed span), because the engine joins the points on either side of a gap — and a line
   across a break or a warm-up would be a line nobody published. A drawdown restarts at 0 on the
   first bar after a break, so it has no empty value there: only the break says where to stop.

   THE TIME AXIS is the model's slot axis: the union of the primary's bars and each compared
   series' bars (C16). The engine's logical index is a SLOT; the legend, the slider and the Table
   speak in the primary's BARS; this file translates between the two (model.slotOfBar,
   model.slots[i].bar) and nowhere else does.

   A run with no point on screen loses its price lines and its fixed range in the engine, so
   what must follow the reader's pan — the end label, the RSI's 30 and 70 — sits on a CARRIER:
   one more series over the same defined values, never drawn (`lineVisible: false`). It holds
   only values the runs hold, so it moves no scale and adds no point. */
import {
  BarSeries,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type ISeriesPrimitive,
  type MouseEventParams,
  type SeriesMarker,
  type SeriesType,
  type Time,
} from 'lightweight-charts'
import { createHLCAreaSeries } from '@tradingview/lwc-plugin-hlc-area-series'
import { plotY, isoOfTime } from '@/lib/fmt/plot'
import { RIGHT_OFFSET } from '@/lib/charts/types'
import type { HandleKey } from '../drawings/geometry'
import type { ChartModel, IndicatorModel } from '../model'
import type { AxisKind } from './format'
import { chartOptions, pricePaneScale } from './options'
import { DrawingsLayer, type DrawScene } from './primitives/drawings'
import { EndLabel, LabelStack } from './primitives/end-label'
import { PriceTag } from './primitives/price-tag'
import { PublishedLine, type PublishedItem } from './primitives/published-line'
import { activityOptions, barOptions, candleOptions, compareLineOptions, derivedLineOptions, histogramOptions, hlcBandOptions, listRateOptions, paneLineOptions, priceIndicatorOptions, primaryLineOptions, thresholdLine } from './series-factories'
import { withAlpha, type Theme } from './theme'

export type EngineCallbacks = {
  /** The slot under the crosshair and the primary's bar there (null on a day only a compared
   *  series published), or both null when the pointer left (the legend rests on the latest). */
  onTrack(slot: number | null, bar: number | null): void
  /** The visible primary bars; `user` is true when the reader panned or zoomed (not a range button). */
  onVisible(range: { from: number; to: number } | null, user: boolean): void
  /** Where each pane sits in the host, for the per-pane legends. */
  onPanes(panes: { top: number; height: number }[]): void
  /** The pointer's price on the price pane (the context menu's "Add horizontal line here"). */
  onPointer(price: number | null): void
}

export type EngineView = {
  model: ChartModel
  theme: Theme
  settings: { grid: boolean; lastValue: boolean; invert: boolean }
  reducedMotion: boolean
  /** uid or code → the end label of each price-pane indicator ("MA 20") and compared series. */
  endLabels: Record<string, string>
  labels: { listRate: string; revised: string; suspended: (date: string) => string; delisted: (date: string) => string }
  /** Rows the legend takes at the top of the price pane (reserved by the scale's top margin). */
  legendRows: number
  /** The legend's measured height in px, when known (a row can wrap); wins over the rows. */
  legendPx?: number
  /** The pane the reader maximised (0 = price); the others fold to a sliver. */
  maximised?: number | null
}

/** Where a point of the host is, in the engine's terms (the drawing tools' input). */
export type ChartPoint = {
  /** Pixels inside the price pane's plot (0,0 = its top-left). */
  x: number
  y: number
  /** 0 = the price pane's plot; 1… = an own pane; -1 = the price scale or the time axis. */
  pane: number
  /** The slot under x, fractional (the engine's logical index). */
  logical: number
  /** The price scale's value at y (the drawn scale), or null off the price pane. */
  drawn: number | null
}

type Def = 'published' | 'candles' | 'bars' | 'line' | 'histogram' | 'hlc'
type Entry = { api: ISeriesApi<SeriesType>; def: Def; primitives: ISeriesPrimitive<Time>[]; priceLines: IPriceLine[] }
export type Want = {
  key: string
  def: Def
  pane: number
  options: Record<string, unknown>
  data: unknown[]
  endLabel?: { text: string; color: string }
  priceTag?: { price: number | null; shown: boolean }
  thresholds?: number[]
}

/** The defined runs of a per-bar value list, as [start, end) pairs. A run also ends before a bar
 *  whose `brk` is set (a stored fact lies between it and the bar before), defined or not. */
export function runs(values: readonly (string | null)[], brk?: readonly boolean[]): [number, number][] {
  const out: [number, number][] = []
  let s = -1
  for (let i = 0; i <= values.length; i++) {
    const on = i < values.length && values[i] !== null
    if (s >= 0 && (!on || !!brk?.[i])) {
      out.push([s, i])
      s = -1
    }
    if (on && s < 0) s = i
  }
  return out
}

/** One line series per defined run of `values` (split at `brk` too), plus — when something must
 *  follow the pan — the invisible carrier over every defined value that holds the end label and
 *  the thresholds. */
export function runWants(
  key: string,
  values: readonly (string | null)[],
  pane: number,
  options: Record<string, unknown>,
  time: (i: number) => Time,
  endLabel?: { text: string; color: string },
  thresholds?: number[],
  brk?: readonly boolean[],
): Want[] {
  const rs = runs(values, brk)
  const out: Want[] = rs.map(([a, b], r): Want => ({ key: `${key}#${r}`, def: 'line', pane, options, data: values.slice(a, b).map((s, q) => ({ time: time(a + q), value: plotY(s!) })) }))
  if (rs.length && (endLabel || thresholds?.length)) {
    const data = values.flatMap((s, i) => (s === null ? [] : [{ time: time(i), value: plotY(s) }]))
    out.push({ key: `${key}~carrier`, def: 'line', pane, options: { ...options, lineVisible: false, crosshairMarkerVisible: false, pointMarkersVisible: false }, data, endLabel, thresholds })
  }
  return out
}

/** One line series per stretch between BREAKS (a stored fact), each joining the defined values
 *  inside it across any missing one — a day one series did not publish is not a break (C16). */
export function breakWants(key: string, values: readonly (string | null)[], brk: readonly boolean[], pane: number, options: Record<string, unknown>, time: (i: number) => Time, endLabel?: { text: string; color: string }): Want[] {
  const out: Want[] = []
  let cur: { time: Time; value: number }[] = []
  let r = 0
  const flush = () => {
    if (cur.length) out.push({ key: `${key}#${r++}`, def: 'line', pane, options, data: cur })
    cur = []
  }
  values.forEach((v, i) => {
    if (brk[i]) flush()
    if (v !== null) cur.push({ time: time(i), value: plotY(v) })
  })
  flush()
  if (out.length && endLabel) {
    const data = values.flatMap((v, i) => (v === null ? [] : [{ time: time(i), value: plotY(v) }]))
    out.push({ key: `${key}~carrier`, def: 'line', pane, options: { ...options, lineVisible: false, crosshairMarkerVisible: false, pointMarkersVisible: false }, data, endLabel })
  }
  return out
}

function axisOf(model: ChartModel): AxisKind {
  if (model.scale === 'pct') return { kind: 'pct' }
  if (model.scale === 'indexed') return { kind: 'indexed' }
  return { kind: 'price', unit: model.unit, decimals: model.decimals }
}

export class ChartEngine {
  private readonly chart: IChartApi
  private readonly entries = new Map<string, Entry>()
  private markers: ISeriesMarkersPluginApi<Time> | null = null
  private model: ChartModel | null = null
  /** The reader is steering the time scale (wheel, drag, pinch, a keyboard pan or zoom): the
   *  next range change is theirs, and the selected range button lets go. A range button or
   *  Reset view clears it. The engine reports range changes on its own schedule (at paint), so
   *  intent is read from the input, never inferred from the numbers. */
  private steering = false
  private lastPaneKey = ''
  private disposed = false
  /** The end labels of each pane, kept apart (primitives/end-label.ts). */
  private readonly labels = new LabelStack()
  /** The reader's drawings, on the primary series (primitives/drawings.ts). */
  private readonly drawings = new DrawingsLayer()
  private scene: DrawScene | null = null
  /** Pane boxes are read after the engine has laid a change out (see measureSoon). */
  private raf: number | null = null
  private readonly resize: ResizeObserver | null

  constructor(
    private readonly host: HTMLElement,
    private readonly cb: EngineCallbacks,
  ) {
    this.chart = createChart(host, { autoSize: true, layout: { attributionLogo: false } })
    for (const type of ['wheel', 'pointerdown', 'touchstart'] as const) host.addEventListener(type, this.steer, { passive: true })
    // A pane's height changes when the host resizes and when the reader drags a pane separator;
    // neither is an engine event, so both re-measure the legends' places.
    host.addEventListener('pointerup', this.measureSoon, { passive: true })
    this.resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(this.measureSoon)
    this.resize?.observe(host)
    this.chart.subscribeCrosshairMove(this.onMove)
    this.chart.timeScale().subscribeVisibleLogicalRangeChange(this.onRange)
    this.chart.timeScale().subscribeSizeChange(this.onSize)
  }

  // ── events ──────────────────────────────────────────────────────────────────────────────

  private readonly onMove = (p: MouseEventParams<Time>) => {
    const model = this.model
    if (!model) return
    if (p.time === undefined || !p.point || p.point.x < 0 || p.point.y < 0) {
      this.cb.onTrack(null, null)
      this.cb.onPointer(null)
      return
    }
    const slot = model.slotByTime.get(isoOfTime(p.time))
    this.cb.onTrack(slot ?? null, slot === undefined ? null : model.slots[slot]!.bar)
    const primary = this.entries.get('primary')
    this.cb.onPointer(primary && (p.paneIndex ?? 0) === 0 ? primary.api.coordinateToPrice(p.point.y) : null)
  }

  private readonly steer = () => {
    this.steering = true
  }

  private readonly onRange = (r: { from: number; to: number } | null) => {
    const model = this.model
    if (!model || !r) {
      this.cb.onVisible(null, false)
      return
    }
    let from = -1
    let to = -1
    for (let s = Math.max(0, Math.ceil(r.from)); s <= Math.min(model.slots.length - 1, Math.floor(r.to)); s++) {
      const bar = model.slots[s]!.bar
      if (bar === null) continue
      if (from < 0) from = bar
      to = bar
    }
    this.cb.onVisible(from >= 0 ? { from, to } : null, this.steering)
    this.measurePanes()
  }

  private readonly onSize = () => this.measurePanes()

  /** Measure the panes once the engine has painted: a pane added or removed in `render` has no
   *  box until then (read at once, a new pane measures 0 × 0 at the top, and its legend lands on
   *  the price pane's). Two frames: the engine lays out in the first. */
  private readonly measureSoon = () => {
    if (this.disposed || this.raf !== null) return
    this.raf = requestAnimationFrame(() => {
      this.raf = requestAnimationFrame(() => {
        this.raf = null
        this.measurePanes()
      })
    })
  }

  /** Pane boxes relative to the host, for the legends drawn over each pane. */
  measurePanes(): void {
    if (this.disposed) return
    const hostTop = this.host.getBoundingClientRect().top
    const panes = this.chart.panes().map((p) => {
      const el = p.getHTMLElement()
      const box = el?.getBoundingClientRect()
      return box ? { top: box.top - hostTop, height: box.height } : { top: 0, height: p.getHeight() }
    })
    const key = panes.map((p) => `${Math.round(p.top)}:${Math.round(p.height)}`).join('|')
    if (key !== this.lastPaneKey) {
      this.lastPaneKey = key
      this.cb.onPanes(panes)
    }
  }

  // ── render ──────────────────────────────────────────────────────────────────────────────

  render(v: EngineView): void {
    if (this.disposed) return
    const { model, theme } = v
    this.model = model
    this.chart.applyOptions(chartOptions({ theme, settings: v.settings, type: model.type, reducedMotion: v.reducedMotion }))

    const wants = this.wants(v)
    // Every own pane the model numbers must exist (an indicator still warming up has none: the
    // model lists it in the price legend until it has a value), even when what it holds draws
    // nothing on screen — a Spread with no common day, a week with no count: an empty pane holds
    // an invisible series of whitespace on the primary's own times, which adds no slot and no
    // value.
    const ownPanes = new Set<number>([
      ...v.model.indicators.flatMap((i) => (typeof i.pane === 'number' ? [i.pane] : [])),
      ...(v.model.derived ? [v.model.derived.pane] : []),
      ...(v.model.activity ? [v.model.activity.pane] : []),
    ])
    for (const pane of ownPanes) {
      if (wants.some((w) => w.pane === pane)) continue
      wants.push({ key: `pane:${pane}:holder`, def: 'line', pane, options: { lineVisible: false, crosshairMarkerVisible: false, pointMarkersVisible: false, priceLineVisible: false, lastValueVisible: false }, data: v.model.bars.map((b) => ({ time: b.t as Time })) })
    }
    // Placed pane by pane, so a pane index never points past the panes that exist (stable: the
    // order inside a pane — which series lies on top — is the order wanted).
    wants.sort((a, b) => a.pane - b.pane)
    const keys = new Set(wants.map((w) => w.key))
    for (const [k, e] of this.entries) {
      if (!keys.has(k)) this.drop(k, e)
    }
    for (const w of wants) this.place(w, theme)

    // The range area's band lies under the line of its closes: every stretch of it.
    for (const [k, e] of this.entries) if (k.startsWith('band#')) e.api.setSeriesOrder(0)
    // Order the own panes' stretch: the price pane keeps three parts to each extra pane's one;
    // a maximised pane takes nearly all of it, and the others fold to a sliver (kept, not
    // removed, so their series and the reader's zoom survive the restore).
    const panes = this.chart.panes()
    const max = v.maximised !== null && v.maximised !== undefined && v.maximised < panes.length && panes.length > 1 ? v.maximised : null
    panes.forEach((p, i) => p.setStretchFactor(max === null ? (i === 0 ? 3 : 1) : i === max ? 1000 : 1))
    const paneHeight = this.chart.panes()[0]?.getHeight() ?? 0
    this.chart.priceScale('right', 0).applyOptions(pricePaneScale({ log: model.scale === 'log', invert: v.settings.invert, legendRows: v.legendRows, legendPx: v.legendPx, paneHeight }))

    this.renderMarkers(v)
    this.drawings.setScene(this.scene)
    this.measurePanes()
    this.measureSoon()
  }

  private wants(v: EngineView): Want[] {
    const { model, theme } = v
    const axis = axisOf(model)
    const out: Want[] = []
    const time = (i: number) => model.bars[i]!.t as Time
    const brk = model.bars.map((b) => b.brk)

    if (model.type === 'candles' || model.type === 'bars') {
      const data = model.bars.map((b, i) => {
        const p = model.plot[i]!
        const dir = model.direction[i]!
        const base = b.candleKind === 'assessment' ? theme.mutedForeground : dir === 'up' ? theme.candleUp : dir === 'down' ? theme.candleDown : theme.flat
        const color = b.partial ? withAlpha(base, 0.5) : base
        return { time: time(i), open: plotY(p.o), high: plotY(p.h), low: plotY(p.l), close: plotY(p.c), color, wickColor: color }
      })
      const last = model.plot[model.plot.length - 1]
      out.push({
        key: 'primary',
        def: model.type,
        pane: 0,
        options: (model.type === 'candles' ? candleOptions({ theme, axis }) : barOptions({ theme, axis })) as Record<string, unknown>,
        data: model.type === 'candles' ? data : data.map(({ wickColor, ...rest }) => (void wickColor, rest)),
        priceTag: { price: last ? plotY(last.c) : null, shown: v.settings.lastValue },
      })
    } else {
      if (model.type === 'hlcArea') {
        // One band per stretch between breaks: a single series would fill across a methodology
        // change or a suspension, a range nobody published.
        const band = model.bars.map((_, i) => ({ time: time(i), high: plotY(model.plot[i]!.h), low: plotY(model.plot[i]!.l), close: plotY(model.plot[i]!.c) }))
        runs(model.bars.map((b) => b.close.v), brk).forEach(([a, b], r) => {
          out.push({ key: `band#${r}`, def: 'hlc', pane: 0, options: hlcBandOptions({ theme, axis }) as Record<string, unknown>, data: band.slice(a, b) })
        })
      }
      const data: PublishedItem[] = model.bars.map((b, i) => ({
        time: time(i),
        value: plotY(model.plot[i]!.v),
        kind: b.lineKind,
        brk: b.brk,
        color: b.lineKind === 'index' ? theme.signal : theme.mutedForeground,
      }))
      // On % and Indexed the scale's last value is a DERIVED number: it takes the neutral tag, never
      // the engine's own label in the series' amber (amber is a published value, §5.2).
      const derivedScale = model.scale === 'pct' || model.scale === 'indexed'
      const last = model.plot[model.plot.length - 1]
      out.push({
        key: 'primary',
        def: 'published',
        pane: 0,
        options: primaryLineOptions({ theme, axis, lastValue: v.settings.lastValue && !derivedScale, step: model.type === 'step', markers: model.type === 'lineMarkers' }) as Record<string, unknown>,
        data,
        ...(derivedScale ? { priceTag: { price: last ? plotY(last.v) : null, shown: v.settings.lastValue } } : {}),
      })
    }

    if (model.listRate) out.push(...runWants('listRate', model.listRate, 0, listRateOptions({ theme, axis }) as Record<string, unknown>, time, { text: v.labels.listRate, color: withAlpha(theme.foreground, 0.7) }))

    // Compared series: their own bars and times; the engine unions them into the axis.
    for (const c of model.compare) {
      const cTime = (i: number) => c.bars[i]!.t as Time
      const options = compareLineOptions({ theme, axis, instrument: c.instrument, slot: c.slot, visible: c.visible }) as Record<string, unknown>
      out.push(...breakWants(`cmp:${c.code}`, c.plot, c.bars.map((b) => b.brk), 0, options, cTime, c.visible ? { text: v.endLabels[`cmp:${c.code}`] ?? c.code, color: theme.identity[c.instrument] } : undefined))
    }

    for (const ind of model.indicators) {
      if (!ind.spec.visible) continue
      out.push(...this.indicatorWants(ind, v, axis))
    }

    if (model.derived) {
      const d = model.derived
      const dAxis: AxisKind = d.kind === 'ratio' ? { kind: 'ratio' } : { kind: 'price', unit: model.unit, decimals: model.decimals }
      out.push(...breakWants(`derived:${d.kind}`, d.values, brk, d.pane, derivedLineOptions({ theme, axis: dAxis }) as Record<string, unknown>, time))
    }
    if (model.activity) {
      const a = model.activity
      const data = a.values.map((c, i) => (c === null ? { time: time(i) } : { time: time(i), value: c.c, color: c.open ? withAlpha(theme.mutedForeground, 0.5) : theme.mutedForeground }))
      out.push({ key: 'activity#0', def: 'histogram', pane: a.pane, options: activityOptions({ theme }) as Record<string, unknown>, data })
    }
    return out
  }

  private indicatorWants(ind: IndicatorModel, v: EngineView, priceAxis: AxisKind): Want[] {
    const { model, theme } = v
    const out: Want[] = []
    const time = (i: number) => model.bars[i]!.t as Time
    const brk = model.bars.map((b) => b.brk)
    const line = (key: string, values: readonly (string | null)[], pane: number, options: Record<string, unknown>, endLabel?: string, thresholds?: number[]) => {
      out.push(...runWants(key, values, pane, options, time, endLabel ? { text: endLabel, color: options.color as string } : undefined, thresholds, brk))
    }
    const uid = ind.spec.uid
    const width = ind.spec.width
    if (ind.pane === 'price') {
      const slot = ind.slot === 0 ? 1 : ind.slot
      for (const l of ind.lines) {
        const band = l.key === 'upper' || l.key === 'lower'
        line(`ind:${uid}:${l.key}`, l.plot, 0, priceIndicatorOptions({ theme, axis: priceAxis, slot, width, band }) as Record<string, unknown>, l.key === 'value' || l.key === 'mid' ? v.endLabels[uid] : undefined)
      }
      return out
    }
    if (ind.pane === 'hidden') return out
    const pane = ind.pane
    const unitAxis: AxisKind = { kind: 'price', unit: model.unit, decimals: model.decimals }
    for (const l of ind.lines) {
      const key = `ind:${uid}:${l.key}`
      if (ind.spec.kind === 'rsi') line(key, l.plot, pane, paneLineOptions({ theme, axis: { kind: 'rsi' }, width, fixedRange: { min: 0, max: 100 } }) as Record<string, unknown>, undefined, [30, 70])
      else if (ind.spec.kind === 'roc' || ind.spec.kind === 'drawdown') line(key, l.plot, pane, paneLineOptions({ theme, axis: { kind: 'pct' }, width }) as Record<string, unknown>)
      else if (ind.spec.kind === 'hv') line(key, l.plot, pane, paneLineOptions({ theme, axis: { kind: 'pct2' }, width }) as Record<string, unknown>)
      else if (ind.spec.kind === 'corr') line(key, l.plot, pane, paneLineOptions({ theme, axis: { kind: 'corr' }, width, fixedRange: { min: -1, max: 1 } }) as Record<string, unknown>, undefined, [0])
      else if (l.key === 'hist') {
        const data = l.plot.map((s, i) => (s === null ? { time: time(i) } : { time: time(i), value: plotY(s) }))
        out.push({ key: `${key}#0`, def: 'histogram', pane, options: histogramOptions({ theme, axis: unitAxis }) as Record<string, unknown>, data })
      } else line(key, l.plot, pane, paneLineOptions({ theme, axis: unitAxis, width, muted: l.key === 'signal' }) as Record<string, unknown>)
    }
    return out
  }

  private add(w: Want): ISeriesApi<SeriesType> {
    const c = this.chart
    switch (w.def) {
      // `options` was built by the factory for exactly this kind (series-factories.ts); the
      // reconciler carries it untyped, so it is handed back to the engine as the kind's own.
      case 'published':
        return c.addCustomSeries(new PublishedLine(), w.options as never, w.pane) as unknown as ISeriesApi<SeriesType>
      case 'candles':
        return c.addSeries(CandlestickSeries, w.options as never, w.pane) as unknown as ISeriesApi<SeriesType>
      case 'bars':
        return c.addSeries(BarSeries, w.options as never, w.pane) as unknown as ISeriesApi<SeriesType>
      case 'histogram':
        return c.addSeries(HistogramSeries, w.options as never, w.pane) as unknown as ISeriesApi<SeriesType>
      case 'line':
        return c.addSeries(LineSeries, w.options as never, w.pane) as unknown as ISeriesApi<SeriesType>
      case 'hlc':
        return createHLCAreaSeries(c, w.options as never, w.pane) as unknown as ISeriesApi<SeriesType>
    }
  }

  private place(w: Want, theme: Theme): void {
    let e = this.entries.get(w.key)
    if (e && (e.def !== w.def || e.api.getPane().paneIndex() !== w.pane)) {
      this.drop(w.key, e)
      e = undefined
    }
    if (!e) {
      // A pane index past the last pane appends one; keep the panes dense.
      const panes = this.chart.panes().length
      const api = this.add({ ...w, pane: Math.min(w.pane, panes) })
      e = { api, def: w.def, primitives: [], priceLines: [] }
      this.entries.set(w.key, e)
      if (w.key === 'primary') {
        this.markers = null
        api.attachPrimitive(this.drawings)
      }
    } else {
      e.api.applyOptions(w.options as never)
    }
    e.api.setData(w.data as never)

    for (const p of e.primitives) e.api.detachPrimitive(p)
    e.primitives = []
    if (w.endLabel) {
      const label = new EndLabel(w.endLabel.text, w.endLabel.color, theme.sans, this.labels)
      e.api.attachPrimitive(label)
      e.primitives.push(label)
    }
    if (w.priceTag) {
      const tag = new PriceTag(w.priceTag.price, theme.foreground, theme.background, w.priceTag.shown)
      e.api.attachPrimitive(tag)
      e.primitives.push(tag)
    }
    for (const l of e.priceLines) e.api.removePriceLine(l)
    e.priceLines = (w.thresholds ?? []).map((p) => e!.api.createPriceLine(thresholdLine(p, theme)))
  }

  private drop(key: string, e: Entry): void {
    for (const p of e.primitives) e.api.detachPrimitive(p)
    if (key === 'primary') {
      this.markers?.detach()
      this.markers = null
      e.api.detachPrimitive(this.drawings)
    }
    this.chart.removeSeries(e.api)
    this.entries.delete(key)
  }

  private renderMarkers(v: EngineView): void {
    const primary = this.entries.get('primary')
    if (!primary) return
    const { model, theme } = v
    const ms: SeriesMarker<Time>[] = model.markers.map((m): SeriesMarker<Time> => {
      const time = model.bars[m.bar]!.t as Time
      switch (m.kind) {
        case 'method':
          return { time, position: 'aboveBar', shape: 'square', color: theme.foreground, text: m.version, size: 1 }
        case 'revision':
          return { time, position: 'aboveBar', shape: 'circle', color: theme.mutedForeground, text: v.labels.revised, size: 0.5 }
        case 'suspended':
          return { time, position: 'belowBar', shape: 'square', color: theme.mutedForeground, text: v.labels.suspended(m.t), size: 0.5 }
        case 'delisted':
          return { time, position: 'belowBar', shape: 'square', color: theme.mutedForeground, text: v.labels.delisted(m.t), size: 0.5 }
      }
    })
    ms.sort((a, b) => (String(a.time) < String(b.time) ? -1 : String(a.time) > String(b.time) ? 1 : 0))
    if (this.markers) this.markers.setMarkers(ms)
    else this.markers = createSeriesMarkers(primary.api, ms)
  }

  // ── drawings ────────────────────────────────────────────────────────────────────────────

  /** The drawings to paint (and the draft and measure); repaints at once. */
  setScene(scene: DrawScene | null): void {
    this.scene = scene
    this.drawings.setScene(scene)
  }

  /** A client point → where it is on the chart. The price pane is the host's top pane; its plot
   *  ends where the price scale begins. */
  pick(clientX: number, clientY: number): ChartPoint | null {
    if (this.disposed || !this.model) return null
    const box = this.host.getBoundingClientRect()
    const x = clientX - box.left
    const y = clientY - box.top
    const panes = this.chart.panes()
    const width = this.chart.timeScale().width()
    let top = 0
    let pane = -1
    for (let i = 0; i < panes.length; i++) {
      const h = panes[i]!.getHeight()
      if (y >= top && y < top + h) {
        pane = i
        break
      }
      top += h + 1
    }
    if (x < 0 || x > width) pane = -1
    const primary = this.entries.get('primary')
    const logical = (this.chart.timeScale().coordinateToLogical(x) as number | null) ?? 0
    return { x, y, pane, logical, drawn: pane === 0 && primary ? primary.api.coordinateToPrice(y) : null }
  }

  /** The drawing under a point of the price pane (pixels from `pick`). */
  hitDrawing(x: number, y: number): { id: string; handle: HandleKey | null } | null {
    return this.drawings.hit(x, y)
  }

  // ── commands ────────────────────────────────────────────────────────────────────────────

  /** Show primary bars `from…to`, with the right margin (a range button, Reset view). */
  showBars(from: number, to: number): void {
    const model = this.model
    if (this.disposed || !model || model.bars.length === 0) return
    const a = model.slotOfBar[Math.max(0, from)] ?? 0
    const b = model.slotOfBar[Math.min(model.bars.length - 1, to)] ?? model.slots.length - 1
    this.steering = false
    this.chart.timeScale().setVisibleLogicalRange({ from: a - 0.5, to: b + RIGHT_OFFSET })
  }

  /** The crosshair on primary bar i (keyboard stepping); the view follows when it is off screen. */
  trackTo(i: number): void {
    const model = this.model
    const primary = this.entries.get('primary')
    if (!model || !primary || !model.bars[i]) return
    const slot = model.slotOfBar[i]!
    const ts = this.chart.timeScale()
    const r = ts.getVisibleLogicalRange()
    if (r && (slot < r.from || slot > r.to - RIGHT_OFFSET)) {
      const width = r.to - r.from
      const to = Math.min(model.slots.length - 1 + RIGHT_OFFSET, Math.max(slot + width / 2, width - 0.5))
      this.steering = true
      ts.setVisibleLogicalRange({ from: to - width, to })
    }
    this.chart.setCrosshairPosition(plotY(model.plot[i]!.c), model.bars[i]!.t as Time, primary.api)
    // Neither call fires the engine's crosshairMove (checked in the browser on 5.2.1), so the
    // legend and the data window are told here, exactly as a pointer would tell them.
    this.cb.onTrack(slot, i)
  }

  clearTrack(): void {
    this.chart.clearCrosshairPosition()
    this.cb.onTrack(null, null)
  }

  /** The primary bars on screen, as the engine sees them. */
  visible(): { from: number; to: number } | null {
    const r = this.chart.timeScale().getVisibleLogicalRange()
    const model = this.model
    if (!r || !model) return null
    let from = -1
    let to = -1
    for (let s = Math.max(0, Math.ceil(r.from)); s <= Math.min(model.slots.length - 1, Math.floor(r.to)); s++) {
      const bar = model.slots[s]!.bar
      if (bar === null) continue
      if (from < 0) from = bar
      to = bar
    }
    return from >= 0 ? { from, to } : null
  }

  /** Zoom around the right edge (factor > 1 zooms in). */
  zoom(factor: number): void {
    const ts = this.chart.timeScale()
    const r = ts.getVisibleLogicalRange()
    if (!r) return
    const width = Math.max(5, (r.to - r.from) / factor)
    this.steering = true
    ts.setVisibleLogicalRange({ from: r.to - width, to: r.to })
  }

  /** Pan by a fraction of the visible width (negative = back in time). */
  pan(fraction: number): void {
    const ts = this.chart.timeScale()
    const r = ts.getVisibleLogicalRange()
    if (!r) return
    const d = (r.to - r.from) * fraction
    this.steering = true
    ts.setVisibleLogicalRange({ from: r.from + d, to: r.to + d })
  }

  /** The chart as it is drawn, for Save image and Copy image (the stamp is composited by the caller). */
  screenshot(): HTMLCanvasElement {
    return this.chart.takeScreenshot(true, false)
  }

  destroy(): void {
    if (this.disposed) return
    this.disposed = true
    if (this.raf !== null) cancelAnimationFrame(this.raf)
    this.resize?.disconnect()
    this.host.removeEventListener('pointerup', this.measureSoon)
    for (const type of ['wheel', 'pointerdown', 'touchstart'] as const) this.host.removeEventListener(type, this.steer)
    this.chart.unsubscribeCrosshairMove(this.onMove)
    this.chart.timeScale().unsubscribeVisibleLogicalRangeChange(this.onRange)
    this.chart.timeScale().unsubscribeSizeChange(this.onSize)
    this.chart.remove()
    this.entries.clear()
  }
}
