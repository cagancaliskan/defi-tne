/* The hero's price chart, as geometry (the landing rebuild, part 1d, 16 Oct 2026: the founder's "that is our logo
   looking like a graph … turning that to a graph and animate it"). Pure: numbers in, rectangles and points out; no
   DOM, no clock, no randomness. components/landing/index-chart.tsx draws the result on ONE <canvas> with plain 2D
   calls (a fillRect a bar, one stroked path, one arc); this file decides where everything goes.

     · THE MARK is the Open mark (exchange-of-ai-logo/mark-open.svg, viewBox 16 × 14): three bars at x = 0, widths
       9 / 16 / 11, each 3.4 tall, 1.9 apart. Its thickness : gap is the chart's row rhythm, everywhere.
     · THE ROWS. The area under the curve is horizontal bars in the brand tint, stacked from the band's bottom edge up,
       thickness : gap = 3.4 : 1.9. The thickness follows the band's height (8 px at a 342 px band — 38svh of a 900 px
       screen — never more than 8), so every screen draws about the same number of rows. A row is filled wherever the
       curve is above its top edge (with a little clearance for the line), so a row may have several segments, and the
       rows' ragged right ends trace the curve the way the mark's three bars end at three lengths.
     · THE CURVE is a monotone cubic through the series (Fritsch–Butland tangents: the harmonic mean of the two
       secants, zero at a turn), sampled once a pixel column: it passes through every point and never overshoots
       between two of them. The series' own low..high maps to 12 %..88 % of the band's height, so a series that ends
       at its high ends high. The points run from the left edge to an end inset short of the right edge, where the
       end dot sits; past it the curve holds the last value, so the bars run on to the screen's edge.
     · THE SEED is the mark itself: the band's bottom three rows, left-aligned at its left edge, as long as the mark's
       bars (the long bar 22.5 row thicknesses — 180 px at an 8 px row). Those three rows are under the curve across
       the whole width (the curve never drops below 12 % of the band, and three rows stand lower than that), so in the
       reveal the mark's bars simply run on to the right while every other row grows in from the left edge.
     · THE REVEAL is a sweep: at progress p (eased out, revealClip) every segment is drawn up to x = p · width, the
       seed's three bars never shorter than the mark, and the line drawn to the same x. sliceRects() is the part a
       frame adds between two sweeps, so a frame paints only what is new; the union of the slices is exactly
       revealedRects() at the last sweep.

   Units. rowMetrics() and markSeed()'s band height are CSS pixels; chartGeometry() takes the band in CSS pixels and a
   `scale` (the canvas's device-pixel ratio) and returns everything in canvas pixels, rounded to whole pixels where an
   edge lands, so two bars never share a half-covered pixel. No figure is drawn from here: the values are the frozen
   sample's index (lib/landing/sample.json — an estimate, never a published price), as heights. Held by
   tests/unit/landing/chart-geometry.test.ts. */

/** The Open mark, in its own units (mark-open.svg, viewBox 16 × 14), top bar first. */
export const MARK = { widths: [9, 16, 11], thickness: 3.4, gap: 1.9, width: 16 } as const

/** The curve's low and high, as fractions of the band's height from its bottom edge. */
export const CURVE_FLOOR = 0.12
export const CURVE_CEILING = 0.88

/** A row's thickness at the reference band, in CSS px (8 px at 342 px: 38svh of 900), and its ceiling. */
export const ROW_REFERENCE = { band: 342, thickness: 8 } as const
/** The seed's long bar, in row thicknesses (180 px at an 8 px row). */
export const SEED_LONG = 22.5
/** The index line, the end dot (a diameter) and the room the end dot keeps from the right edge, in CSS px. */
export const LINE_WIDTH = 2
export const END_DOT = 6
export const END_INSET = 16
/** At most one series point every this many CSS px (a longer series is averaged down). */
export const MIN_POINT_STEP = 3

export type Point = { x: number; y: number }
/** Pixel columns `start` (inclusive) … `end` (exclusive). */
export type Segment = { start: number; end: number }
export type Rect = { x: number; y: number; w: number; h: number }
/** A row of bars: `index` 0 is the bottom row; `top` and `height` in canvas pixels. */
export type Row = { index: number; top: number; height: number }
export type ChartRow = Row & { segments: Segment[]; /** the seed bar's length (rows 0–2), else 0 */ seed: number }

export type ChartGeometry = {
  /** The canvas, in canvas pixels. */
  width: number
  height: number
  scale: number
  /** The row rhythm in CSS px. */
  metrics: { thickness: number; gap: number; pitch: number }
  /** The curve's y (from the top) at every pixel column, 0 … width − 1. */
  curve: number[]
  /** The last series point's column: the line ends here, at the end dot. */
  plotEnd: number
  rows: ChartRow[]
  /** The mark's three bars before the reveal, top bar first (mark-open.svg's order). */
  seed: Rect[]
  end: Point
  lineWidth: number
  dotRadius: number
  clearance: number
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** The series in `n` points, oldest first: the average of each bucket when `n` is shorter than the series, a straight
 *  line between neighbours when it is longer, the series itself when they are equal. */
export function resample(values: readonly number[], n: number): number[] {
  const len = values.length
  if (len === 0 || n <= 0) return []
  if (n === len) return [...values]
  if (n < len) {
    const out: number[] = []
    for (let i = 0; i < n; i++) {
      const start = Math.floor((i * len) / n)
      const end = Math.max(start + 1, Math.floor(((i + 1) * len) / n))
      let sum = 0
      for (let j = start; j < end; j++) sum += values[j]!
      out.push(sum / (end - start))
    }
    return out
  }
  if (len === 1) return Array.from({ length: n }, () => values[0]!)
  return Array.from({ length: n }, (_, i) => {
    const t = (i * (len - 1)) / (n - 1)
    const k = Math.min(len - 2, Math.floor(t))
    return values[k]! + (values[k + 1]! - values[k]!) * (t - k)
  })
}

/** Each value as a height fraction of the band: low..high → CURVE_FLOOR..CURVE_CEILING; a flat series at half. */
export function heightFractions(values: readonly number[]): number[] {
  if (values.length === 0) return []
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  if (hi === lo) return values.map(() => 0.5)
  return values.map((v) => CURVE_FLOOR + ((v - lo) / (hi - lo)) * (CURVE_CEILING - CURVE_FLOOR))
}

/** A monotone cubic through `points` (sorted by x), sampled at x = 0 … columns − 1. Before the first point and after
 *  the last it holds that point's y. Between two points it stays between their two y values (no overshoot). */
export function monotoneCurve(points: readonly Point[], columns: number): number[] {
  const n = points.length
  if (columns <= 0) return []
  if (n === 0) return []
  if (n === 1) return Array.from({ length: columns }, () => points[0]!.y)
  const h: number[] = []
  const d: number[] = []
  for (let k = 0; k < n - 1; k++) {
    const dx = points[k + 1]!.x - points[k]!.x
    h.push(dx)
    d.push(dx > 0 ? (points[k + 1]!.y - points[k]!.y) / dx : 0)
  }
  // Fritsch–Butland: a weighted harmonic mean of the neighbouring secants, zero where the series turns or rests.
  const m: number[] = new Array<number>(n)
  m[0] = d[0]!
  m[n - 1] = d[n - 2]!
  for (let k = 1; k < n - 1; k++) {
    const a = d[k - 1]!
    const b = d[k]!
    if (a === 0 || b === 0 || a > 0 !== b > 0) m[k] = 0
    else {
      const w1 = 2 * h[k]! + h[k - 1]!
      const w2 = h[k]! + 2 * h[k - 1]!
      m[k] = (w1 + w2) / (w1 / a + w2 / b)
    }
  }
  // The end tangents are the end secants; a flat end secant flattens its tangent too.
  if (d[0] === 0) m[0] = 0
  if (d[n - 2] === 0) m[n - 1] = 0

  const out: number[] = new Array<number>(columns)
  let k = 0
  for (let c = 0; c < columns; c++) {
    if (c <= points[0]!.x) {
      out[c] = points[0]!.y
      continue
    }
    if (c >= points[n - 1]!.x) {
      out[c] = points[n - 1]!.y
      continue
    }
    while (k < n - 2 && c > points[k + 1]!.x) k++
    const p0 = points[k]!
    const p1 = points[k + 1]!
    const dx = h[k]!
    if (dx <= 0) {
      out[c] = p1.y
      continue
    }
    const t = (c - p0.x) / dx
    const t2 = t * t
    const t3 = t2 * t
    const y = (2 * t3 - 3 * t2 + 1) * p0.y + (t3 - 2 * t2 + t) * dx * m[k]! + (-2 * t3 + 3 * t2) * p1.y + (t3 - t2) * dx * m[k + 1]!
    // Clamped to the interval's own range: the tangents already keep the curve inside it; this absorbs rounding.
    out[c] = clamp(y, Math.min(p0.y, p1.y), Math.max(p0.y, p1.y))
  }
  return out
}

/** The row rhythm for a band `bandHeight` CSS px tall: thickness : gap = 3.4 : 1.9, the thickness 8 px at the
 *  reference band, scaled with the band below it and never above 8. */
export function rowMetrics(bandHeight: number): { thickness: number; gap: number; pitch: number } {
  const thickness = clamp((bandHeight * ROW_REFERENCE.thickness) / ROW_REFERENCE.band, 1, ROW_REFERENCE.thickness)
  const gap = (thickness * MARK.gap) / MARK.thickness
  return { thickness, gap, pitch: thickness + gap }
}

/** The rows of a band `bandHeight` px tall, from the bottom edge up: row k's bottom edge is k · pitch above the band's
 *  bottom, rounded to a whole pixel; every row is the same whole number of pixels thick; no row leaves the band. */
export function rows(bandHeight: number, pitch: number, thickness: number): Row[] {
  const height = Math.max(1, Math.round(thickness))
  const out: Row[] = []
  if (bandHeight <= 0 || pitch <= 0) return out
  for (let index = 0; ; index++) {
    const bottom = bandHeight - Math.round(index * pitch)
    const top = bottom - height
    if (top < 0) break
    out.push({ index, top, height })
  }
  return out
}

/** Where a row whose top edge is at `top` is under the curve: the runs of columns whose curve y sits at least
 *  `clearance` px above that edge. */
export function rowSegments(curve: readonly number[], top: number, clearance = 0): Segment[] {
  const out: Segment[] = []
  let start = -1
  for (let c = 0; c < curve.length; c++) {
    const under = curve[c]! + clearance <= top
    if (under && start < 0) start = c
    else if (!under && start >= 0) {
      out.push({ start, end: c })
      start = -1
    }
  }
  if (start >= 0) out.push({ start, end: curve.length })
  return out
}

/** How far the sweep has travelled, 0 … 1, at linear progress `progress`: an ease-out (cubic). */
export function revealClip(progress: number): number {
  const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 1)
  return 1 - (1 - p) ** 3
}

/** The mark's three bars as the band's bottom three rows, left-aligned at x = 0, top bar first (9, 16, 11), for a band
 *  `bandHeight` CSS px tall drawn at `scale` canvas pixels a CSS pixel. */
export function markSeed(bandHeight: number, scale = 1): Rect[] {
  const m = rowMetrics(bandHeight)
  const H = Math.round(bandHeight * scale)
  const bottom3 = rows(H, m.pitch * scale, m.thickness * scale).slice(0, 3)
  if (bottom3.length < 3) return []
  const long = m.thickness * SEED_LONG * scale
  // rows() counts from the bottom; the mark reads from the top: row 2 is the 9, row 1 the 16, row 0 the 11.
  return [2, 1, 0].map((r, i) => {
    const row = bottom3[r]!
    return { x: 0, y: row.top, w: Math.round((long * MARK.widths[i]!) / MARK.width), h: row.height }
  })
}

const EMPTY: Omit<ChartGeometry, 'width' | 'height' | 'scale' | 'metrics'> = {
  curve: [],
  plotEnd: 0,
  rows: [],
  seed: [],
  end: { x: 0, y: 0 },
  lineWidth: 0,
  dotRadius: 0,
  clearance: 0,
}

/** Everything the canvas draws, for the series `values` (oldest first) in a band `width` × `height` CSS px at `scale`. */
export function chartGeometry({ values, width, height, scale = 1 }: { values: readonly number[]; width: number; height: number; scale?: number }): ChartGeometry {
  const s = scale > 0 ? scale : 1
  const W = Math.max(0, Math.round(width * s))
  const H = Math.max(0, Math.round(height * s))
  const metrics = rowMetrics(height)
  if (W < 2 || H < 2 || values.length === 0) return { width: W, height: H, scale: s, metrics, ...EMPTY }

  const plotEnd = Math.max(1, W - 1 - Math.round(END_INSET * s))
  const n = Math.min(values.length, Math.max(2, Math.floor(plotEnd / (MIN_POINT_STEP * s)) + 1))
  const fractions = heightFractions(resample(values, n))
  const points: Point[] = fractions.map((f, i) => ({ x: fractions.length > 1 ? (i * plotEnd) / (fractions.length - 1) : 0, y: H - f * H }))
  const curve = monotoneCurve(points, W)

  const lineWidth = LINE_WIDTH * s
  const clearance = Math.round(lineWidth / 2 + s)
  const seed = markSeed(height, s)
  const seedByRow = [seed[2]?.w ?? 0, seed[1]?.w ?? 0, seed[0]?.w ?? 0]
  const chartRows: ChartRow[] = rows(H, metrics.pitch * s, metrics.thickness * s).map((r) => ({
    ...r,
    segments: rowSegments(curve, r.top, clearance),
    seed: r.index < 3 ? seedByRow[r.index]! : 0,
  }))

  return {
    width: W,
    height: H,
    scale: s,
    metrics,
    curve,
    plotEnd,
    rows: chartRows,
    seed,
    end: { x: plotEnd, y: curve[plotEnd]! },
    lineWidth,
    dotRadius: (END_DOT / 2) * s,
    clearance,
  }
}

/** Where a row's visible bars end at sweep `x`: the sweep, never short of the seed bar, on a whole pixel. */
const reachOf = (row: ChartRow, x: number) => Math.round(Math.max(x, row.seed))

/** The bars drawn at sweep `x` (canvas px): every segment up to x, the seed's three bars never shorter than the mark. */
export function revealedRects(geo: ChartGeometry, x: number): Rect[] {
  const out: Rect[] = []
  for (const row of geo.rows) {
    const reach = reachOf(row, x)
    for (const seg of row.segments) {
      const end = Math.min(seg.end, reach)
      if (end > seg.start) out.push({ x: seg.start, y: row.top, w: end - seg.start, h: row.height })
    }
  }
  return out
}

/** The bars a frame adds when the sweep moves from `from` to `to`: revealedRects(to) less revealedRects(from). */
export function sliceRects(geo: ChartGeometry, from: number, to: number): Rect[] {
  const out: Rect[] = []
  if (to <= from) return out
  for (const row of geo.rows) {
    const a = reachOf(row, from)
    const b = reachOf(row, to)
    if (b <= a) continue
    for (const seg of row.segments) {
      const x0 = clamp(a, seg.start, seg.end)
      const x1 = clamp(b, seg.start, seg.end)
      if (x1 > x0) out.push({ x: x0, y: row.top, w: x1 - x0, h: row.height })
    }
  }
  return out
}

/** The index line's points from column `from` to column `to` (canvas px), never past the end dot. */
export function linePoints(geo: ChartGeometry, from: number, to: number): Point[] {
  if (geo.curve.length === 0) return []
  const a = clamp(Math.floor(from), 0, geo.plotEnd)
  const b = clamp(Math.ceil(to), 0, geo.plotEnd)
  const out: Point[] = []
  for (let c = a; c <= b; c++) out.push({ x: c, y: geo.curve[c]! })
  return out
}
