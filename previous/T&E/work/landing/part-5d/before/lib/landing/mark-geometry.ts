/* The chart you met first becomes the mark — the geometry of the closing's set piece (the landing rebuild, part 5,
   17 Oct 2026, lane L5-CLOSE; REDRAWN in part 5b the same day, lane L5B-CLOSE). Pure: numbers in, rectangles out; no
   DOM, no clock, no Math.random. components/landing/closing-mark.tsx paints the result on ONE <canvas> — a fillRect a
   wick, a fillRect a body — and this file decides where every candle is at a given scroll position.

   THE FOUNDER, 17 Oct 2026, of part 5's tape of 144 thin sticks floating in the right column: "the graph you created
   looks independent from the part it belongs, so that makes it look weird, also in the hero section we made this graph
   thing a "candle graph" I think it will be better like that. enhance the design of that". Two orders, both kept here:
   the figure BELONGS to the stage (it is the stage's backdrop, the hero's idiom — components/landing/closing-scene.tsx),
   and it is the hero's CANDLESTICK chart, not a tape.

     · THE FIELD IS THE HERO'S CHART. closingField() runs lib/landing/chart-geometry.ts's chartGeometry() on the SAME
       closes the hero draws (app/[locale]/page.tsx hands both the frozen sample's index), across the canvas's FULL
       width: the hero's days a candle (daysPerCandle: two from 768 px — 60 candles from 120 closes — four below it,
       30), its plot top and bottom (plotTop(width), PLOT_BOTTOM), its slot, body and wick shares, its doji. A candle's
       finished shape is the hero's own candleAt(c, 1): a wick from the high to the low and a body from the open to the
       close. Nothing is invented: same series, same module, same numbers.
     · THE MARK is mark-open.svg's three rectangles in its 16 × 14 box (MARK_BARS: 9, 16 and 11 wide, 3.4 tall, 1.9
       apart), scaled UNIFORMLY. It forms INSIDE the backdrop band, at the RIGHT, standing on the band's foot
       (markLayout): its box is MARK_BOX_SHARE (44 %) of the canvas's width from 768 px, never over MARK_MAX_WIDTH
       (520 px) — below 768 px the content column's width (see the constant); a unit is the smaller of the box over 16
       and the band's height less MARK_ROOM (24 px) over 14; its right edge is the page's content edge (the
       `max-w-7xl px-6` column: CONTENT_MAX, CONTENT_GUTTER) and its bottom bar's foot MARK_FOOT (12 px) above the
       canvas's foot. So the chart gathers into the logo under the right column's air, and the words keep the top left.
     · THE CANDLES ARE THE COLUMNS. The stick count is the candle count, N. The mark is cut into N columns spread over
       the three bars by their widths 9 : 16 : 11 (columnsPerBar: 60 → 15 / 27 / 18, 30 → 7 / 14 / 9), and candle i,
       left to right, takes column i in READING order — the chart's left part becomes the top bar, its middle the long
       middle bar, its right part the bottom bar. A column is a solid slice of its bar on whole pixels, touching its
       neighbours, so the landed candles FUSE into the three solid bars (no gap between columns: the part 5 follow-up's
       lesson, a gap made a barcode).
     · THE INKS are the hero's (components/landing/index-chart.tsx CHART_INKS, read by the painter): a rise `--up`, a
       fall the stage's muted ink `--landing-stage-4`, a doji its faint neutral `--landing-stage-3` — NEVER `--down`,
       never red (the founder, 17 Oct 2026, of the hero: "avoid using red candles") — and the end ink, the stage's white
       `--landing-stage-1`. mixInk() mixes in RGB, from the rgba() lib/ui/oklch.ts makes of a token.
     · THE CHOREOGRAPHY, by p (0 … 1, the share of the closing's track scrolled; closingPhase()):
         FIELD    p < FORM_FROM (0.30): the hero's chart, STILL — revealed once, stick by stick, when the band is
                  reached (the painter's clock: the hero's revealProgress, 24 ms apart, 160 ms each, each candle growing
                  vertically from its open as in the hero); then nothing moves until the reader scrolls. A chart does not
                  breathe: part 5's breath is removed.
         FORMING  FORM_FROM … FORM_TO (0.85): candle by candle — its stagger d follows its slot column, left to right
                  — each candle flies on its own window FORM_SPAN (0.40) long, eased in and out (cubic): its BODY goes
                  from its rect on the chart to its column's rect in the mark in a straight line (x, y, width and height
                  share one progress; no arc, no rotation, nothing scaled as a whole), its WICK shrinks to nothing (its
                  height to 0, centred on the moving body), and its ink goes from the candle's to the stage's white.
         MARK     p > FORM_TO: the mark, white, whole and still — three bars and nothing else.
       Every frame after the reveal is the position for the current p: scrolling back takes the mark apart.

   Units: chartGeometry's — the canvas's own pixels (CSS px × `scale`, the device-pixel ratio capped at MARK_DPR_CAP);
   the mark's bars and columns are on whole canvas pixels; the painter rounds a moving rect's edges. Held by
   tests/unit/landing/mark-geometry.test.ts. */
import { candleAt, chartGeometry, WIDE_MIN, type CandleShape, type ChartGeometry, type Rect } from '@/lib/landing/chart-geometry'

export type { Rect }

/** mark-open.svg's box (viewBox 0 0 16 14). */
export const MARK_WIDTH = 16
export const MARK_HEIGHT = 14
/** mark-open.svg's three rectangles, top to bottom, in its own units. */
export const MARK_BARS: readonly Rect[] = [
  { x: 0, y: 0, w: 9, h: 3.4 },
  { x: 0, y: 5.3, w: 16, h: 3.4 },
  { x: 0, y: 10.6, w: 11, h: 3.4 },
]

/** The mark's box from WIDE_MIN (768 px): this share of the canvas's width, never over MARK_MAX_WIDTH (CSS px). Below
 *  768 px — a phone, where the closing is the static tree and the band holds the finished mark alone — the box is the
 *  content column's width (the words' measure): 44 % of a 390 px screen made a 172 px mark in the corner of an empty
 *  band, the "independent" look the founder named. */
export const MARK_BOX_SHARE = 0.44
export const MARK_MAX_WIDTH = 520
/** The band's height less this is the most the mark may stand (CSS px): 12 px of air over it, MARK_FOOT under it. */
export const MARK_ROOM = 24
/** The bottom bar's foot stands this far above the canvas's foot (CSS px). */
export const MARK_FOOT = 12
/** The page's content column: `max-w-7xl` (80rem) with `px-6` (CSS px). The mark's right edge is its right edge. */
export const CONTENT_MAX = 1280
export const CONTENT_GUTTER = 24
/** The canvas is never drawn at more device pixels than this a CSS pixel (the hero chart's DPR_CAP). */
export const MARK_DPR_CAP = 1.5

/** The scroll's phases: the field until FORM_FROM, the mark after FORM_TO. */
export const FORM_FROM = 0.3
export const FORM_TO = 0.85
/** Each candle's own flight, as a share of p, and the largest stagger. The flights start between FORM_FROM and
 *  FORM_TO − FORM_SPAN, so the first candle leaves at 0.30 and the last lands at 0.85. */
export const FORM_SPAN = 0.4
export const STAGGER_MAX = 0.25
/** By this p the band's top fade has lifted (app/globals.css, the closing's `.landing-band-fade`): the first column
 *  lands here, at the top of the mark, inside the fade's height. */
export const FADE_LIFTED = FORM_FROM + FORM_SPAN

export type MarkLayout = {
  /** The canvas, canvas px. */
  width: number
  height: number
  /** Canvas px a CSS px. */
  scale: number
  /** One unit of mark-open.svg's box, canvas px. */
  unit: number
  /** The mark's box: its top-left corner, canvas px (the bars are these, rounded). */
  left: number
  top: number
  /** From the mark's right edge to the canvas's, canvas px: the content column's right inset. */
  right: number
  /** The three bars, top to bottom, on whole canvas px. */
  bars: Rect[]
}

/** A candle of the field and the column of the mark it becomes. */
export type Flyer = {
  /** Its index on the chart, left to right — also its place in the mark's reading order. */
  index: number
  /** 0, 1 or 2: the bar it lands in, top to bottom. */
  bar: number
  /** Its column in that bar, left to right. */
  column: number
  /** The hero's candle: its slot, body, wick, prices and direction. */
  candle: CandleShape
  /** Its column of the mark, canvas px. */
  end: Rect
  /** Its stagger, 0 … STAGGER_MAX, by its slot column. */
  d: number
}

export type ClosingField = { geo: ChartGeometry; layout: MarkLayout; flyers: Flyer[] }

export type ClosingPhase = 'field' | 'forming' | 'mark'

export const clamp01 = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x)
/** a → b at t; exact at both ends, so a landed candle is exactly its column. */
const lerp = (a: number, b: number, t: number): number => (t <= 0 ? a : t >= 1 ? b : a + (b - a) * t)
const lerpRect = (a: Rect, b: Rect, t: number): Rect => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) })

/** An in-out cubic. */
export function easeInOutCubic(t: number): number {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}

/** The mark in a canvas `width` × `height` CSS px at `scale`, in canvas px: right-aligned to the content column and
 *  standing MARK_FOOT above the foot (see the header). */
export function markLayout(width: number, height: number, scale = 1): MarkLayout {
  const s = scale > 0 ? scale : 1
  const w = Math.max(0, width)
  const h = Math.max(0, height)
  const right = (w - Math.min(w, CONTENT_MAX)) / 2 + CONTENT_GUTTER
  const column = Math.max(0, w - 2 * right)
  const box = Math.min(w >= WIDE_MIN ? w * MARK_BOX_SHARE : column, MARK_MAX_WIDTH)
  const unit = Math.max(0, Math.min(box / MARK_WIDTH, (h - MARK_ROOM) / MARK_HEIGHT))
  const left = w - right - unit * MARK_WIDTH
  const top = h - MARK_FOOT - unit * MARK_HEIGHT
  const px = (v: number) => Math.round(v * s)
  return {
    width: px(w),
    height: px(h),
    scale: s,
    unit: unit * s,
    left: left * s,
    top: top * s,
    right: right * s,
    bars: MARK_BARS.map((b) => {
      const x0 = px(left + b.x * unit)
      const y0 = px(top + b.y * unit)
      return { x: x0, y: y0, w: px(left + (b.x + b.w) * unit) - x0, h: px(top + (b.y + b.h) * unit) - y0 }
    }),
  }
}

/** How many of `n` columns each bar takes, by its width (9 : 16 : 11): each bar its whole share, then the columns left
 *  over to the bars widest first — the long middle bar, then the bottom, then the top — and, from three columns up,
 *  never a bar without one. 60 → 15 / 27 / 18; 30 → 7 / 14 / 9. */
export function columnsPerBar(n: number): [number, number, number] {
  const count = Math.max(0, Math.floor(Number.isFinite(n) ? n : 0))
  const total = MARK_BARS.reduce((a, b) => a + b.w, 0)
  const out = MARK_BARS.map((b) => Math.floor((count * b.w) / total))
  const widest = [0, 1, 2].sort((a, b) => MARK_BARS[b]!.w - MARK_BARS[a]!.w || a - b)
  for (let k = 0, left = count - out.reduce((a, b) => a + b, 0); left > 0; k++, left--) out[widest[k % widest.length]!]! += 1
  if (count >= MARK_BARS.length) {
    for (let b = 0; b < out.length; b++) {
      if (out[b]! > 0) continue
      const most = out.indexOf(Math.max(...out))
      out[most]! -= 1
      out[b] = 1
    }
  }
  return [out[0]!, out[1]!, out[2]!]
}

/** The mark cut into `n` columns, in reading order (the top bar left to right, then the middle, then the bottom): each
 *  a solid slice of its bar on whole canvas px, touching its neighbours, the bars covered exactly. */
export function endColumns(layout: MarkLayout, n: number): { bar: number; column: number; rect: Rect }[] {
  const per = columnsPerBar(n)
  return layout.bars.flatMap((b, bar) => {
    const c = per[bar]!
    return Array.from({ length: c }, (_, column) => {
      const x0 = b.x + Math.round((b.w * column) / c)
      const x1 = b.x + Math.round((b.w * (column + 1)) / c)
      return { bar, column, rect: { x: x0, y: b.y, w: x1 - x0, h: b.h } }
    })
  })
}

/** The closing's band: the hero's chart of `values` across a canvas `width` × `height` CSS px at `scale`, the mark in
 *  it, and each candle with the column it becomes and its stagger (by its slot column, left to right). */
export function closingField({ values, width, height, scale = 1 }: { values: readonly number[]; width: number; height: number; scale?: number }): ClosingField {
  const geo = chartGeometry({ values, width, height, scale })
  const layout = markLayout(width, height, scale)
  const n = geo.candles.length
  const ends = endColumns(layout, n)
  const flyers = geo.candles.map((candle, i): Flyer => {
    const end = ends[i]!
    return { index: i, bar: end.bar, column: end.column, candle, end: end.rect, d: n > 1 ? (STAGGER_MAX * i) / (n - 1) : 0 }
  })
  return { geo, layout, flyers }
}

/** The room the stagger moves a flight in: FORM_TO − FORM_FROM − FORM_SPAN (0.15). */
const SLACK = FORM_TO - FORM_FROM - FORM_SPAN

/** When a candle of stagger `d` leaves the chart (p): FORM_FROM for d = 0, 0.45 for STAGGER_MAX. */
export const departure = (d: number): number => FORM_FROM + clamp01(d / STAGGER_MAX) * SLACK
/** When it lands (p): 0.70 for d = 0, FORM_TO for STAGGER_MAX — written from FORM_TO, so the last one lands exactly
 *  there. A flight is FORM_SPAN long. */
export const arrival = (d: number): number => FORM_TO - (1 - clamp01(d / STAGGER_MAX)) * SLACK

/** A candle's own progress, 0 … 1 (linear; the flight eases it): 0 until it leaves, 1 once it has landed. */
export function formProgress(p: number, d: number): number {
  const from = departure(d)
  return clamp01((p - from) / (arrival(d) - from))
}

/** The phase the scroll is in. */
export function closingPhase(p: number): ClosingPhase {
  return p < FORM_FROM ? 'field' : p <= FORM_TO ? 'forming' : 'mark'
}

/** What a candle paints at p: its wick (null once it has none), its body (null while it is neither revealed nor
 *  flying), and how far its ink has gone from the candle's to the end ink (0 … 1). `reveal` is the hero's reveal
 *  progress of this candle (revealProgress: null before it starts, 1 once grown); `dojiHeight` the chart's. */
export function flyerAt(f: Flyer, p: number, reveal: number | null, dojiHeight: number): { wick: Rect | null; body: Rect | null; mix: number } {
  const e = easeInOutCubic(formProgress(p, f.d))
  if (reveal === null && e <= 0) return { wick: null, body: null, mix: 0 }
  // On the chart: the hero's candle as far as the reveal has grown it (not yet started: a doji at its open).
  const start = candleAt(f.candle, reveal ?? 0, dojiHeight)
  if (e <= 0) return { wick: start.wick, body: start.body, mix: 0 }
  if (e >= 1) return { wick: null, body: { ...f.end }, mix: 1 }
  const body = lerpRect(start.body, f.end, e)
  if (!start.wick) return { wick: null, body, mix: e }
  // The wick shrinks to nothing, centred on the moving body: its height and its reach past the body's middle by 1 − e.
  const k = 1 - e
  const h = start.wick.h * k
  const reach = start.wick.y + start.wick.h / 2 - (start.body.y + start.body.h / 2)
  const cy = body.y + body.h / 2 + reach * k
  const w = Math.min(start.wick.w, body.w)
  return { wick: { x: body.x + (body.w - w) / 2, y: cy - h / 2, w, h }, body, mix: e }
}

export type Rgba = readonly [number, number, number, number]

/** `rgba(r,g,b,a)` or `rgb(r, g, b)` (what lib/ui/oklch.ts writes, or a browser resolves) → its four numbers. */
export function parseRgba(value: string): Rgba | null {
  const m = /^\s*rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)\s*$/i.exec(value)
  if (!m) return null
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])]
}

/** `from` → `to` at t, mixed in RGB, as an rgba() string. */
export function mixInk(from: Rgba, to: Rgba, t: number): string {
  const k = clamp01(t)
  const c = (i: number) => Math.round(lerp(from[i]!, to[i]!, k))
  const alpha = Math.round(lerp(from[3], to[3], k) * 1000) / 1000
  return `rgba(${c(0)},${c(1)},${c(2)},${alpha})`
}
