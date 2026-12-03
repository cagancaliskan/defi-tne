/* The reader's drawings on the price pane (spec §3.3.7): one series primitive on the primary
   series that paints every saved drawing, the one being placed or dragged (the draft), the
   transient Measure, and the selected drawing's handles.

   What it paints comes from drawings/geometry.ts (`shapesOf`), in the price pane's pixels; the
   same shapes are kept for the hit test, so a click selects exactly what is drawn. Anchors are
   days and prices, mapped here through the slot axis and the primary's price scale, so a drawing
   follows every zoom, pan, resize, scale and interval change without being told.

   Inks are `--foreground` and `--muted-foreground` only — never amber, never up or down, no
   colour picker. A note is painted with `fillText`: its text can never become markup. Labels on
   the price scale (a horizontal level's price, a line's two anchors when "Price labels" is on)
   are neutral tags: the ink behind the page's ground, like the crosshair's. */
import type { IChartApi, IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesApi, ISeriesPrimitive, ISeriesPrimitiveAxisView, PrimitiveHoveredItem, SeriesAttachedParameter, SeriesType, Time } from 'lightweight-charts'
import type { Anchor, Drawing } from '@/lib/charts/layout-schema'
import { axisPricesOf, distanceTo, handleAt, handlesOf, logicalOf, measureShapes, shapesOf, type Frame, type Handle, type HandleKey, type Ink, type Shape, type SlotAxis, type Words } from '../../drawings/geometry'
import { withAlpha } from '../theme'

type Target = Parameters<IPrimitivePaneRenderer['draw']>[0]

export type DrawScene = {
  /** The saved drawings to paint (hidden ones and "Hide drawings" already left out). */
  drawings: readonly Drawing[]
  /** A drawing being placed or dragged: drawn in place of the saved one with its id. */
  draft: Drawing | null
  measure: { a: Anchor; b: Anchor } | null
  selected: string | null
  /** Locked ids (their own lock, or "Lock drawings"): selectable, never draggable. */
  locked: ReadonlySet<string>
  axis: SlotAxis
  /** A stored price → the value the price scale draws (the % / Indexed transform), or null. */
  toDrawn: (p: string) => number | null
  inks: { fg: string; muted: string; background: string }
  font: string
  words: Words
  /** The date text a vertical line prints on the time axis when its labels are on. */
  day: (t: string) => string
}

type Cached = { id: string; shapes: Shape[]; handles: Handle[] }

function dashOf(dash: 'solid' | 'dotted', w: number): number[] {
  return dash === 'dotted' ? [Math.max(1, w), Math.max(3, w * 2.5)] : []
}

export class DrawingsLayer implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null
  private series: ISeriesApi<SeriesType> | null = null
  private requestUpdate: (() => void) | null = null
  private scene: DrawScene | null = null
  private cache: Cached[] = []
  private measureCache: Shape[] = []
  private priceViews: ISeriesPrimitiveAxisView[] = []
  private timeViews: ISeriesPrimitiveAxisView[] = []
  private readonly view: IPrimitivePaneView

  constructor() {
    const renderer: IPrimitivePaneRenderer = { draw: (target: Target) => this.draw(target) }
    this.view = { renderer: () => renderer, zOrder: () => 'top' }
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart as IChartApi
    this.series = param.series
    this.requestUpdate = param.requestUpdate
  }

  detached(): void {
    this.chart = null
    this.series = null
    this.requestUpdate = null
  }

  setScene(scene: DrawScene | null): void {
    this.scene = scene
    this.updateAllViews()
    this.requestUpdate?.()
  }

  /** The drawings as painted: the draft in place of its saved self. */
  private painted(): Drawing[] {
    const s = this.scene
    if (!s) return []
    const out = s.draft ? s.drawings.filter((d) => d.id !== s.draft!.id) : [...s.drawings]
    if (s.draft) out.push(s.draft)
    return out
  }

  /** Where days and prices sit right now, in the price pane's media pixels. */
  private frame(): Frame | null {
    const chart = this.chart
    const series = this.series
    const s = this.scene
    if (!chart || !series || !s || s.axis.times.length === 0) return null
    const ts = chart.timeScale()
    const pane = chart.panes()[0]
    return {
      x: (a) => ts.logicalToCoordinate(logicalOf(s.axis, a) as never) as number | null,
      y: (p) => {
        const v = s.toDrawn(p)
        return v === null ? null : (series.priceToCoordinate(v) as number | null)
      },
      width: ts.width(),
      height: pane ? pane.getHeight() : 0,
    }
  }

  updateAllViews(): void {
    const s = this.scene
    const f = this.frame()
    this.cache = []
    this.measureCache = []
    if (!s || !f) {
      this.priceViews = []
      this.timeViews = []
      return
    }
    for (const d of this.painted()) {
      const shapes = shapesOf(d, f, s.words)
      if (shapes.length) this.cache.push({ id: d.id, shapes, handles: d.id === s.selected || d.id === s.draft?.id ? handlesOf(d, f) : [] })
    }
    if (s.measure) this.measureCache = measureShapes(s.measure, f)

    const inkOf = (ink: Ink) => (ink === 'fg' ? s.inks.fg : s.inks.muted)
    const series = this.series!
    this.priceViews = this.painted().flatMap((d) =>
      axisPricesOf(d).flatMap((p) => {
        const v = s.toDrawn(p)
        const y = v === null ? null : series.priceToCoordinate(v)
        if (y === null) return []
        const text = s.words.price(p)
        const back = inkOf(d.style.ink)
        return [{ coordinate: () => y, text: () => text, textColor: () => s.inks.background, backColor: () => back, visible: () => true, tickVisible: () => true }]
      }),
    )
    this.timeViews = this.painted().flatMap((d) => {
      if (d.kind !== 'vline' || !d.style.labels) return []
      const x = f.x({ t: d.t })
      if (x === null) return []
      const text = s.day(d.t)
      const back = inkOf(d.style.ink)
      return [{ coordinate: () => x, text: () => text, textColor: () => s.inks.background, backColor: () => back, visible: () => true, tickVisible: () => true }]
    })
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [this.view]
  }

  priceAxisViews(): readonly ISeriesPrimitiveAxisView[] {
    return this.priceViews
  }

  timeAxisViews(): readonly ISeriesPrimitiveAxisView[] {
    return this.timeViews
  }

  private draw(target: Target): void {
    const s = this.scene
    if (!s) return
    target.useMediaCoordinateSpace(({ context: ctx }) => {
      const inkOf = (ink: Ink) => (ink === 'fg' ? s.inks.fg : s.inks.muted)
      const paint = (shapes: readonly Shape[]) => {
        for (const sh of shapes) {
          switch (sh.k) {
            case 'seg':
              ctx.strokeStyle = inkOf(sh.s.ink)
              ctx.lineWidth = sh.s.w
              ctx.setLineDash(dashOf(sh.s.dash, sh.s.w))
              ctx.beginPath()
              ctx.moveTo(sh.a.x, sh.a.y)
              ctx.lineTo(sh.b.x, sh.b.y)
              ctx.stroke()
              break
            case 'box':
              if (sh.fill > 0) {
                ctx.fillStyle = withAlpha(inkOf(sh.s.ink), sh.fill)
                ctx.fillRect(sh.x, sh.y, sh.w, sh.h)
              }
              ctx.strokeStyle = inkOf(sh.s.ink)
              ctx.lineWidth = sh.s.w
              ctx.setLineDash(dashOf(sh.s.dash, sh.s.w))
              ctx.strokeRect(sh.x, sh.y, sh.w, sh.h)
              break
            case 'head': {
              const ang = Math.atan2(sh.at.y - sh.from.y, sh.at.x - sh.from.x)
              const len = 7 + sh.s.w * 2
              ctx.strokeStyle = inkOf(sh.s.ink)
              ctx.lineWidth = sh.s.w
              ctx.setLineDash([])
              ctx.beginPath()
              ctx.moveTo(sh.at.x - len * Math.cos(ang - 0.45), sh.at.y - len * Math.sin(ang - 0.45))
              ctx.lineTo(sh.at.x, sh.at.y)
              ctx.lineTo(sh.at.x - len * Math.cos(ang + 0.45), sh.at.y - len * Math.sin(ang + 0.45))
              ctx.stroke()
              break
            }
            case 'dot':
              ctx.fillStyle = inkOf(sh.ink)
              ctx.beginPath()
              ctx.arc(sh.at.x, sh.at.y, sh.r, 0, Math.PI * 2)
              ctx.fill()
              break
            case 'text': {
              ctx.font = `12px ${s.font}`
              ctx.fillStyle = inkOf(sh.ink)
              ctx.textAlign = sh.align
              ctx.textBaseline = sh.base === 'top' ? 'top' : sh.base === 'bottom' ? 'bottom' : 'middle'
              const lines = sh.maxW ? wrap(ctx, sh.text, sh.maxW) : [sh.text]
              const lh = 16
              const top = sh.base === 'bottom' ? sh.at.y - (lines.length - 1) * lh : sh.at.y
              lines.forEach((line, i) => ctx.fillText(line, sh.at.x, top + i * lh))
              break
            }
          }
        }
      }
      for (const c of this.cache) paint(c.shapes)
      paint(this.measureCache)
      ctx.setLineDash([])
      for (const c of this.cache) {
        for (const h of c.handles) {
          ctx.beginPath()
          ctx.arc(h.at.x, h.at.y, 4, 0, Math.PI * 2)
          ctx.fillStyle = s.inks.background
          ctx.fill()
          ctx.lineWidth = 1.5
          ctx.strokeStyle = s.inks.fg
          ctx.stroke()
        }
      }
    })
  }

  /** The drawing (and handle) under a point of the price pane: the selected drawing's handles
   *  first, then the nearest drawing within reach. */
  hit(x: number, y: number): { id: string; handle: HandleKey | null } | null {
    const p = { x, y }
    const s = this.scene
    if (!s) return null
    const sel = this.cache.find((c) => c.id === s.selected)
    if (sel) {
      const key = handleAt(sel.handles, p)
      if (key) return { id: sel.id, handle: key }
    }
    let best: { id: string; d: number } | null = null
    for (let i = this.cache.length - 1; i >= 0; i--) {
      const c = this.cache[i]!
      const d = distanceTo(c.shapes, p)
      if (d !== null && (!best || d < best.d)) best = { id: c.id, d }
    }
    return best ? { id: best.id, handle: null } : null
  }

  /** The engine's own hit test: the pointer's cursor over a drawing (a move cursor, or a pointer
   *  over a locked one). */
  hitTest(x: number, y: number): PrimitiveHoveredItem | null {
    const got = this.hit(x, y)
    if (!got || !this.scene) return null
    const locked = this.scene.locked.has(got.id)
    return { externalId: got.id, zOrder: 'top', cursorStyle: locked ? 'pointer' : got.handle ? 'crosshair' : 'move', hitTestPriority: got.handle ? 2 : 1 }
  }
}

/** A note's words wrapped to `max` px (a word longer than the line is broken by characters). */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width <= max) {
      line = next
      continue
    }
    if (line) out.push(line)
    if (ctx.measureText(word).width <= max) line = word
    else {
      let part = ''
      for (const ch of word) {
        if (ctx.measureText(part + ch).width > max && part) {
          out.push(part)
          part = ch
        } else part += ch
      }
      line = part
    }
  }
  if (line) out.push(line)
  return out.slice(0, 12)
}
