/* The hero's price chart, as geometry (the landing rebuild, part 1e, 16 Oct 2026: candlesticks). The founder, the same
   day: "the sell / buy thing must be understood via our hero. So something like a cryptocurrency graph may be better
   for our hero", and "the animation of the new graph must be stick by stick from left to right and vertical, not
   horizontal". Pure: numbers in, rectangles and points out; no DOM, no clock, no randomness.
   components/landing/index-chart.tsx paints the result on ONE <canvas> with plain 2D calls (a fillRect a wick, a
   fillRect a body, one path a marker, one arc for the end dot); this file decides where everything goes.

     · THE CANDLES come from the frozen sample's daily index (120 values, oldest first): one candle per DAYS_WIDE days
       on a band at least WIDE_MIN px wide (60 candles), one per DAYS_NARROW below it (30). Buckets are counted from the
       END, so the last candle closes on the latest value (a short first bucket takes any remainder). A candle's open is
       the previous bucket's last close (the first candle opens on its own first value), its close the bucket's last
       value, its high and low the extremes of the bucket's values AND its open — every one a value of the series, so
       no wick is invented, and the body never sticks out past its wick. Its direction is the sign of close − open:
       up, down, or flat (a doji).
     · THE LAYOUT. The candles fill the band from its left edge to END_INSET short of its right edge (the latest close's
       end dot sits in that inset), each in a slot of plotWidth / n: the body BODY_SHARE of the slot (never under
       BODY_MIN px), the wick WICK_SHARE of it (never under WICK_MIN px, and of the body's parity), both centred, on
       whole pixels. The series' own low..high maps to PLOT_BOTTOM..PLOT_TOP of the band's height, so a series that
       ends at its high ends high. A doji is a body DOJI_HEIGHT px tall at its price. No grid, no axis, no guide line:
       only data marks.
     · THE BACKDROP (part 1g, 17 Oct 2026). The band is the hero stage's backdrop, 62svh tall from `md` (50svh below),
       with the words centred over it (components/landing/hero-scene.tsx). The series' high sits at plotTop(width,
       height) of the band: 22 % on a wide, tall band (PLOT_TOP: the latest, highest candles at the right rise into the
       room up to the lede, the text "bending into the visual"), 42 % on a phone or a short band (PLOT_TOP_NARROW: every
       candle under the words). A band is short under SHORT_BAND px — 62 % of a 700 px stage (the audit of 17 Oct 2026,
       rank 7: in the founder's 1000 × 540 pane a green candle struck the never line at 22 %; at 42 % it sits under it).
     · THE MOTION, "stick by stick, vertical". Candle i starts STAGGER_MS · i after the reveal begins and takes GROW_MS,
       eased out (cubic): its wick grows from the open price out to its high and its low, and its body grows from the
       open price toward the close — up for a rise, down for a fall. A candle keeps to its own slot column, so a frame
       repaints only the columns in motion (index-chart.tsx clears a column and draws it again).
     · THE MARKS (the sell / buy story): a dated event of the sample — "Offered", "Bought", "Approved", "Sold" — on the
       candle whose bucket holds its day: a small filled triangle under the candle, pointing up at it. Its word is DOM
       (index-chart.tsx), laid out here by placeLabels(): centred on the candle where it fits, kept inside the band,
       under everything drawn in its own span, and moved down a line where it would touch an earlier word.

   Units. chartGeometry() takes the band in CSS pixels and a `scale` (the canvas's device-pixel ratio) and returns the
   canvas's shapes in canvas pixels; placeLabels() answers in CSS pixels, for the DOM. No figure is drawn from here:
   the values are the frozen sample's index (lib/landing/sample.json — an estimate, never a published price), as
   heights. Held by tests/unit/landing/chart-geometry.test.ts. */

/** From this band width (CSS px) a candle is DAYS_WIDE days; below it, DAYS_NARROW. */
export const WIDE_MIN = 768
export const DAYS_WIDE = 2
export const DAYS_NARROW = 4

/** The series' high and low, as fractions of the band's height from its top edge (part 1g: the band is the stage's
 *  backdrop, so the high keeps under the words — see THE BACKDROP above). */
/* The plot's top on a wide, tall band (>= WIDE_MIN wide, >= SHORT_BAND tall): the series' high rises to 22 % of the
   band — into the band's faded top third, behind and beside the lower text (the founder, 17 Oct: the text should "bend
   into the visual"). The high candles are the latest ones, at the right, where the centred text columns do not reach.
   On a narrow band (a phone) the text spans the whole width, and on a short one (a stage under 700 px) the room fills
   most of the stage's height, so the plot stays lower: PLOT_TOP_NARROW keeps every candle under the never line. */
export const PLOT_TOP = 0.22
export const PLOT_TOP_NARROW = 0.42
export const PLOT_BOTTOM = 0.86
/** A band under this height (CSS px) is short: from `md` the band is max(380 px, 62svh), so it is under 434 px exactly
 *  when the stage is under 700 px tall (0.62 × 700 = 434). */
export const SHORT_BAND = 434
/** The plot's top for a band `width` × `height` CSS px: wide, tall bands rise into the text's room; narrow or short ones
 *  stay under it. */
export const plotTop = (width: number, height: number): number => (width >= WIDE_MIN && height >= SHORT_BAND ? PLOT_TOP : PLOT_TOP_NARROW)

/** A candle in its slot: the body's share of the slot and its floor, the wick's share and its floor, a doji's height
 *  (CSS px). */
export const BODY_SHARE = 0.6
export const BODY_MIN = 3
export const WICK_SHARE = 0.08
export const WICK_MIN = 1
export const DOJI_HEIGHT = 1

/** The latest close's end dot (a diameter) and the room it keeps at the band's right edge, in CSS px. */
export const END_DOT = 5
export const END_INSET = 12

/** A mark's triangle: its gap under the candle, its height, its half-width (CSS px; never wider than its slot). */
export const MARK_GAP = 4
export const MARK_HEIGHT = 6
export const MARK_HALF = 4

/** A mark's word: its gap under what is drawn above it, its room from the band's sides, the gap between two words. */
export const LABEL_GAP = 4
export const LABEL_SIDE = 4
export const LABEL_SPACE = 6

/** The reveal: candle i starts STAGGER_MS · i after the reveal begins and grows for GROW_MS. */
export const STAGGER_MS = 24
export const GROW_MS = 160

export type Direction = 'up' | 'down' | 'flat'
export type Point = { x: number; y: number }
export type Rect = { x: number; y: number; w: number; h: number }

export type Candle = {
  index: number
  /** The bucket's first and last day, as indices into the series (inclusive). */
  first: number
  last: number
  open: number
  close: number
  high: number
  low: number
  direction: Direction
}

/** A dated event on the chart: `day` is an index into the series, `kind` its word's key. */
export type ChartMark = { day: number; kind: string }

/** A mark's triangle, in canvas px: the apex under the candle, the base `height` below it, `half` either side. */
export type MarkShape = { kind: string; candle: number; apex: Point; half: number; height: number }

export type CandleShape = Candle & {
  /** The candle's slot column, canvas px: [x0, x1). Everything the candle draws stays inside it. */
  x0: number
  x1: number
  /** The slot's centre. */
  cx: number
  body: { x: number; w: number }
  wick: { x: number; w: number }
  openY: number
  closeY: number
  highY: number
  lowY: number
  /** The marks on this candle (an index into `ChartGeometry.marks`), usually none. */
  marks: number[]
}

export type ChartGeometry = {
  /** The canvas, in canvas pixels. */
  width: number
  height: number
  scale: number
  /** Days a candle, and the slot's width in canvas px. */
  days: number
  slot: number
  /** Where the candles end and the end dot's inset begins, canvas px. */
  plotWidth: number
  /** A doji's height, and the floor of every body, canvas px. */
  dojiHeight: number
  candles: CandleShape[]
  /** One entry a mark, in the caller's order: its triangle, or null when its day is outside the series. */
  marks: (MarkShape | null)[]
  /** The latest close's end dot. */
  end: { x: number; y: number; r: number }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Days a candle for a band `bandWidth` CSS px wide. */
export function daysPerCandle(bandWidth: number): number {
  return bandWidth >= WIDE_MIN ? DAYS_WIDE : DAYS_NARROW
}

/** The series (oldest first) as candles of `days` days, counted from the end. */
export function candles(values: readonly number[], days: number): Candle[] {
  const len = values.length
  if (len === 0 || days < 1) return []
  const n = Math.ceil(len / days)
  const out: Candle[] = []
  let previous: number | null = null
  for (let i = 0; i < n; i++) {
    const last = len - 1 - (n - 1 - i) * days
    const first = Math.max(0, last - days + 1)
    const open: number = previous ?? values[first]!
    const close = values[last]!
    let high = open
    let low = open
    for (let d = first; d <= last; d++) {
      high = Math.max(high, values[d]!)
      low = Math.min(low, values[d]!)
    }
    out.push({ index: i, first, last, open, close, high, low, direction: close > open ? 'up' : close < open ? 'down' : 'flat' })
    previous = close
  }
  return out
}

/** The candle whose bucket holds day `day` of a series `length` long, or −1 outside the series. */
export function candleOfDay(day: number, length: number, days: number): number {
  if (!Number.isInteger(day) || day < 0 || day >= length || days < 1) return -1
  const n = Math.ceil(length / days)
  return n - 1 - Math.floor((length - 1 - day) / days)
}

/** A price as a y in a band `height` tall: the series' low..high at PLOT_BOTTOM..PLOT_TOP; a flat series at half. */
export function priceY(value: number, low: number, high: number, height: number, top: number = PLOT_TOP): number {
  if (high === low) return height / 2
  return height * (PLOT_BOTTOM - ((value - low) / (high - low)) * (PLOT_BOTTOM - top))
}

const EMPTY = { days: 0, slot: 0, plotWidth: 0, dojiHeight: 0, candles: [], end: { x: 0, y: 0, r: 0 } }

/** Everything the canvas draws, for the series `values` (oldest first) and its `marks`, in a band `width` × `height`
 *  CSS px at `scale`. */
export function chartGeometry({
  values,
  width,
  height,
  scale = 1,
  marks = [],
}: {
  values: readonly number[]
  width: number
  height: number
  scale?: number
  marks?: readonly ChartMark[]
}): ChartGeometry {
  const s = scale > 0 ? scale : 1
  const W = Math.max(0, Math.round(width * s))
  const H = Math.max(0, Math.round(height * s))
  if (W < 2 || H < 2 || values.length === 0) return { width: W, height: H, scale: s, ...EMPTY, marks: marks.map(() => null) }

  const days = daysPerCandle(width)
  const list = candles(values, days)
  const n = list.length
  const plotWidth = Math.max(n, W - Math.round(END_INSET * s))
  const slot = plotWidth / n
  const bodyW = Math.max(Math.round(BODY_MIN * s), Math.round(slot * BODY_SHARE))
  const wickW = Math.max(Math.round(WICK_MIN * s), Math.round(slot * WICK_SHARE))
  const dojiHeight = Math.max(1, Math.round(DOJI_HEIGHT * s))
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const top = plotTop(width, height)
  const y = (v: number) => priceY(v, lo, hi, H, top)

  const shapes: CandleShape[] = list.map((c) => {
    const x0 = Math.round(c.index * slot)
    const x1 = Math.round((c.index + 1) * slot)
    const cx = (x0 + x1) / 2
    const bw = Math.min(bodyW, x1 - x0)
    const bx = Math.round(cx - bw / 2)
    // A wick of the body's parity sits exactly in its middle (a 2 px wick in an 8 px body, not a 1 px one off by half).
    const ww = Math.min(bw, (bw - wickW) % 2 === 0 ? wickW : wickW + 1)
    return {
      ...c,
      x0,
      x1,
      cx,
      body: { x: bx, w: bw },
      wick: { x: bx + Math.floor((bw - ww) / 2), w: ww },
      openY: y(c.open),
      closeY: y(c.close),
      highY: y(c.high),
      lowY: y(c.low),
      marks: [],
    }
  })

  const half = Math.max(1, Math.min(Math.round(MARK_HALF * s), Math.floor(slot * 0.45)))
  const markShapes = marks.map((m, i): MarkShape | null => {
    const k = candleOfDay(m.day, values.length, days)
    const c = shapes[k]
    if (!c) return null
    c.marks.push(i)
    return { kind: m.kind, candle: k, apex: { x: c.cx, y: Math.round(Math.max(c.lowY, candleBottom(c, dojiHeight)) + MARK_GAP * s) }, half, height: Math.round(MARK_HEIGHT * s) }
  })

  const last = shapes[n - 1]!
  return {
    width: W,
    height: H,
    scale: s,
    days,
    slot,
    plotWidth,
    dojiHeight,
    candles: shapes,
    marks: markShapes,
    end: { x: plotWidth + (W - plotWidth) / 2, y: last.closeY, r: (END_DOT / 2) * s },
  }
}

/** The lowest pixel row a finished candle paints (its body's or its wick's foot), canvas px. */
function candleBottom(c: CandleShape, dojiHeight: number): number {
  const done = candleAt(c, 1, dojiHeight)
  return Math.max(done.body.y + done.body.h, done.wick ? done.wick.y + done.wick.h : 0)
}

/** How far candle `index` has grown, 0 … 1 (eased out, cubic), `elapsed` ms into the reveal (Infinity: the reveal is
 *  over, every candle at 1); null before it starts. */
export function revealProgress(index: number, elapsed: number): number | null {
  const t = (elapsed - index * STAGGER_MS) / GROW_MS
  if (Number.isNaN(t) || t <= 0) return null
  const p = Math.min(1, t)
  return 1 - (1 - p) ** 3
}

/** The whole reveal, in ms, for `n` candles: the last one's start plus its growth. */
export function revealDuration(n: number): number {
  return n > 0 ? (n - 1) * STAGGER_MS + GROW_MS : 0
}

/** Candle `c` at progress `p` (0 … 1), canvas px: the wick from the open out to p of the way to its high and its low
 *  (null while it has no height — a flat bucket has no wick), the body from the open p of the way to the close, never
 *  thinner than `dojiHeight` (a doji is that thin line at its price). */
export function candleAt(c: CandleShape, p: number, dojiHeight: number): { wick: Rect | null; body: Rect } {
  const t = clamp(Number.isFinite(p) ? p : 0, 0, 1)
  const top = Math.round(c.openY + (c.highY - c.openY) * t)
  const foot = Math.round(c.openY + (c.lowY - c.openY) * t)
  const wick = foot > top ? { x: c.wick.x, y: top, w: c.wick.w, h: foot - top } : null
  const reach = c.openY + (c.closeY - c.openY) * t
  const y0 = Math.round(Math.min(c.openY, reach))
  const y1 = Math.round(Math.max(c.openY, reach))
  const body = y1 - y0 >= dojiHeight ? { x: c.body.x, y: y0, w: c.body.w, h: y1 - y0 } : { x: c.body.x, y: Math.round(reach - dojiHeight / 2), w: c.body.w, h: dojiHeight }
  return { wick, body }
}

/** A mark's triangle as three points, canvas px: the apex, then the base's right and left corners. */
export function trianglePoints(m: MarkShape): [Point, Point, Point] {
  return [m.apex, { x: m.apex.x + m.half, y: m.apex.y + m.height }, { x: m.apex.x - m.half, y: m.apex.y + m.height }]
}

export type LabelSize = { width: number; height: number }
export type LabelPlace = { left: number; top: number }

/** Where each mark's word goes, CSS px from the band's top-left corner (one entry a mark, null for a mark off the
 *  series). A word is centred on its candle where it fits, kept LABEL_SIDE inside the band's sides, set LABEL_GAP under
 *  the lowest thing drawn in its own span (candles, triangles, the end dot), and, taken in time order, moved down past
 *  any earlier word it would touch — so two words never overlap each other or a candle. */
export function placeLabels(geo: ChartGeometry, sizes: readonly LabelSize[]): (LabelPlace | null)[] {
  const s = geo.scale
  const bandWidth = geo.width / s
  const placed: (LabelPlace & LabelSize)[] = []
  const out: (LabelPlace | null)[] = geo.marks.map(() => null)
  const order = geo.marks.map((m, i) => ({ m, i })).filter((x): x is { m: MarkShape; i: number } => x.m !== null && sizes[x.i] !== undefined)
  order.sort((a, b) => a.m.candle - b.m.candle || a.i - b.i)
  for (const { m, i } of order) {
    const { width, height } = sizes[i]!
    const left = clamp(m.apex.x / s - width / 2, LABEL_SIDE, Math.max(LABEL_SIDE, bandWidth - LABEL_SIDE - width))
    const right = left + width
    let floor = 0
    for (const c of geo.candles) {
      if (c.x1 / s <= left || c.x0 / s >= right) continue
      floor = Math.max(floor, candleBottom(c, geo.dojiHeight) / s)
      for (const k of c.marks) {
        const t = geo.marks[k]
        if (t) floor = Math.max(floor, (t.apex.y + t.height) / s)
      }
    }
    if (geo.end.r > 0 && (geo.end.x + geo.end.r) / s > left && (geo.end.x - geo.end.r) / s < right) floor = Math.max(floor, (geo.end.y + geo.end.r) / s)
    let top = floor + LABEL_GAP
    for (let moved = true; moved; ) {
      moved = false
      for (const q of placed) {
        const across = left < q.left + q.width + LABEL_SPACE && q.left < right + LABEL_SPACE
        const down = top < q.top + q.height && q.top < top + height
        if (across && down) {
          top = q.top + q.height
          moved = true
        }
      }
    }
    placed.push({ left, top, width, height })
    out[i] = { left, top }
  }
  return out
}
