/* The hero's price chart, as geometry (lib/landing/chart-geometry.ts; the landing rebuild, part 1d, 16 Oct 2026).
   Pinned here: the resampling; the height map (the series' own low..high at 12 %..88 % of the band, a flat series at
   half); the monotone cubic (through every point, never past either neighbour, flat where the series rests); the row
   rhythm (the mark's 3.4 : 1.9, 8 px at a 342 px band and never more); the rows (from the bottom edge up, all one
   thickness, none outside the band); a row's segments (only where the curve clears its top edge, several where it
   dips); the reveal (eased out, clamped); the seed (the Open mark's 9 / 16 / 11 as the bottom three rows, the long
   bar about 180 px); and, on the real sample at 1440 and 390, that the seed's rows run the whole width, the line
   ends high at the end dot, and the frames' slices add up to exactly the finished chart. */
import { describe, expect, it } from 'vitest'

import { HERO_SERIES_CODE, sampleSeries } from '@/components/landing/hero-tiles/sample-data'
import { dec } from '@/domain/decimal'
import {
  chartGeometry,
  CURVE_CEILING,
  CURVE_FLOOR,
  END_INSET,
  heightFractions,
  linePoints,
  MARK,
  markSeed,
  monotoneCurve,
  resample,
  revealClip,
  revealedRects,
  rowMetrics,
  rows,
  rowSegments,
  sliceRects,
  type ChartGeometry,
  type Point,
  type Rect,
} from '@/lib/landing/chart-geometry'

const SERIES = sampleSeries(HERO_SERIES_CODE).history.map((p) => dec(p.value).toNumber())

/** How many times each pixel is covered by `rects`, one array of columns a row of bars (keyed by the row's top
 *  edge; every rect here is one row tall), so a 2160-column canvas costs one typed array a row, not a pixel set. */
function coverage(rects: readonly Rect[]): Map<string, number[]> {
  const out = new Map<string, number[]>()
  for (const r of rects) {
    const key = `${r.y}:${r.h}`
    const row = out.get(key) ?? []
    for (let x = r.x; x < r.x + r.w; x++) row[x] = (row[x] ?? 0) + 1
    out.set(key, row)
  }
  return out
}
/** The covered columns of each row, as "top:height" → sorted column list (each column once). */
function covered(rects: readonly Rect[]): Record<string, number[]> {
  const out: Record<string, number[]> = {}
  for (const [key, row] of coverage(rects)) out[key] = row.flatMap((n, x) => (n ? [x] : []))
  return out
}
/** The most times any one pixel is covered. */
function timesPainted(rects: readonly Rect[]): number {
  let most = 0
  for (const row of coverage(rects).values()) for (const n of row) if (n !== undefined && n > most) most = n
  return most
}

/** A small, seeded series that rises, falls and rests. */
function wobble(n: number): number[] {
  let a = 7
  const next = () => ((a = (a * 1103515245 + 12345) % 2147483648) / 2147483648)
  return Array.from({ length: n }, (_, i) => (i % 9 < 2 ? 5 : 5 + Math.sin(i / 3) * 3 + next()))
}

describe('resample — the series in n points', () => {
  it('averages buckets when n is shorter than the series', () => {
    expect(resample([1, 3, 5, 7], 2)).toEqual([2, 6])
    expect(resample([1, 2, 3, 4, 5, 6], 3)).toEqual([1.5, 3.5, 5.5])
  })

  it('draws a straight line between neighbours when n is longer, and keeps both ends', () => {
    expect(resample([0, 10], 3)).toEqual([0, 5, 10])
    const up = resample([1, 4, 2], 9)
    expect(up).toHaveLength(9)
    expect(up[0]).toBe(1)
    expect(up[8]).toBe(2)
  })

  it('is the series itself when n is its length, and nothing from nothing', () => {
    expect(resample([3, 1, 2], 3)).toEqual([3, 1, 2])
    expect(resample([], 4)).toEqual([])
    expect(resample([1, 2], 0)).toEqual([])
  })
})

describe('heightFractions — low..high at 12 %..88 %', () => {
  it('maps the series\' own low and high to the floor and the ceiling', () => {
    const f = heightFractions([10, 20, 30])
    expect(f[0]).toBeCloseTo(CURVE_FLOOR)
    expect(f[2]).toBeCloseTo(CURVE_CEILING)
    expect(f[1]).toBeCloseTo((CURVE_FLOOR + CURVE_CEILING) / 2)
  })

  it('stands a flat series at half the band', () => {
    expect(heightFractions([4, 4, 4])).toEqual([0.5, 0.5, 0.5])
  })

  it('the sample ends at its high, so the chart ends high', () => {
    const f = heightFractions(SERIES)
    expect(f[f.length - 1]).toBeCloseTo(CURVE_CEILING)
    expect(Math.min(...f)).toBeCloseTo(CURVE_FLOOR)
  })
})

describe('monotoneCurve — through every point, never past a neighbour', () => {
  const points: Point[] = wobble(40).map((y, i) => ({ x: i * 7, y }))
  const curve = monotoneCurve(points, 40 * 7)

  it('one sample a column, through every point', () => {
    expect(curve).toHaveLength(280)
    for (const p of points) expect(curve[p.x]).toBeCloseTo(p.y, 9)
  })

  it('stays between each pair of neighbours (no overshoot)', () => {
    for (let k = 0; k < points.length - 1; k++) {
      const lo = Math.min(points[k]!.y, points[k + 1]!.y)
      const hi = Math.max(points[k]!.y, points[k + 1]!.y)
      for (let c = points[k]!.x; c <= points[k + 1]!.x; c++) {
        expect(curve[c]!, `column ${c}`).toBeGreaterThanOrEqual(lo - 1e-9)
        expect(curve[c]!, `column ${c}`).toBeLessThanOrEqual(hi + 1e-9)
      }
    }
  })

  it('is flat where the series rests and monotone where it only rises', () => {
    const rest = monotoneCurve([{ x: 0, y: 2 }, { x: 10, y: 2 }, { x: 20, y: 2 }, { x: 30, y: 5 }], 31)
    for (let c = 0; c <= 20; c++) expect(rest[c]).toBeCloseTo(2, 9)
    const rise = monotoneCurve([{ x: 0, y: 0 }, { x: 5, y: 1 }, { x: 10, y: 9 }, { x: 15, y: 10 }, { x: 20, y: 30 }], 21)
    for (let c = 1; c < rise.length; c++) expect(rise[c]!).toBeGreaterThanOrEqual(rise[c - 1]! - 1e-9)
  })

  it('holds the last value past the last point, and draws nothing from nothing', () => {
    const held = monotoneCurve([{ x: 0, y: 1 }, { x: 4, y: 3 }], 10)
    expect(held.slice(4)).toEqual([3, 3, 3, 3, 3, 3])
    expect(monotoneCurve([], 5)).toEqual([])
    expect(monotoneCurve([{ x: 0, y: 4 }], 3)).toEqual([4, 4, 4])
  })
})

describe('rowMetrics and rows — the mark\'s rhythm, from the bottom edge up', () => {
  it('8 px : 4.5 px at a 342 px band, in the mark\'s 3.4 : 1.9', () => {
    const m = rowMetrics(342)
    expect(m.thickness).toBe(8)
    expect(m.gap).toBeCloseTo(4.47, 2)
    expect(m.thickness / m.gap).toBeCloseTo(MARK.thickness / MARK.gap, 9)
    expect(m.pitch).toBeCloseTo(m.thickness + m.gap, 9)
  })

  it('scales with a shorter band and never grows past 8 px', () => {
    expect(rowMetrics(240).thickness).toBeCloseTo((240 * 8) / 342, 9)
    expect(rowMetrics(900).thickness).toBe(8)
  })

  it('the bottom row touches the band\'s bottom edge; every row is one whole thickness; none leaves the band', () => {
    const m = rowMetrics(342)
    const r = rows(342, m.pitch, m.thickness)
    expect(r[0]!.top + r[0]!.height).toBe(342)
    expect(new Set(r.map((x) => x.height))).toEqual(new Set([8]))
    expect(r.every((x) => x.top >= 0)).toBe(true)
    expect(r.map((x) => x.index)).toEqual(r.map((_, i) => i))
    expect(r).toHaveLength(27)
    for (let i = 1; i < r.length; i++) expect(r[i - 1]!.top - r[i]!.top).toBeGreaterThanOrEqual(12)
  })
})

describe('rowSegments — where a row is under the curve', () => {
  it('several runs where the curve dips below the row, and the clearance keeps the bar off the line', () => {
    const curve = [5, 5, 20, 20, 5, 5, 5, 20]
    expect(rowSegments(curve, 10)).toEqual([{ start: 0, end: 2 }, { start: 4, end: 7 }])
    expect(rowSegments(curve, 10, 6)).toEqual([])
    expect(rowSegments([0, 0, 0], 10)).toEqual([{ start: 0, end: 3 }])
    expect(rowSegments([30, 30], 10)).toEqual([])
  })
})

describe('revealClip — the sweep, eased out', () => {
  it('starts at 0, ends at 1, and is ahead of linear in between', () => {
    expect(revealClip(0)).toBe(0)
    expect(revealClip(1)).toBe(1)
    expect(revealClip(0.5)).toBeCloseTo(0.875, 9)
    for (let p = 0.05; p < 1; p += 0.05) expect(revealClip(p)).toBeGreaterThan(p)
  })

  it('is clamped outside 0 … 1', () => {
    expect(revealClip(-2)).toBe(0)
    expect(revealClip(7)).toBe(1)
    expect(revealClip(Number.NaN)).toBe(0)
  })
})

describe('markSeed — the Open mark as the band\'s bottom three rows', () => {
  it('three bars at the left edge, top bar first, 9 : 16 : 11, the long bar 180 px at an 8 px row', () => {
    const seed = markSeed(342)
    expect(seed).toHaveLength(3)
    expect(seed.map((r) => r.x)).toEqual([0, 0, 0])
    expect(seed.map((r) => r.w)).toEqual([101, 180, 124])
    expect(seed.map((r) => r.h)).toEqual([8, 8, 8])
    const m = rowMetrics(342)
    const [r0, r1, r2] = rows(342, m.pitch, m.thickness)
    expect(seed.map((r) => r.y)).toEqual([r2!.top, r1!.top, r0!.top])
  })

  it('scales with the band and the device pixels', () => {
    const phone = markSeed(253)
    expect(phone[1]!.w).toBeGreaterThan(120)
    expect(phone[1]!.w).toBeLessThan(180)
    const sharp = markSeed(342, 1.5)
    expect(sharp[1]!.w).toBe(270)
    expect(sharp[2]!.y + sharp[2]!.h).toBe(Math.round(342 * 1.5))
  })
})

/* ── the real sample, at the two screens the founder looks at ─────────────────────────────────────────────── */

const SCREENS: { name: string; width: number; height: number; scale: number }[] = [
  { name: '1440 × 900 (38svh = 342)', width: 1440, height: 342, scale: 1.5 },
  { name: '390 × 844 (30svh = 253)', width: 390, height: 253, scale: 1.5 },
  { name: 'the 240 px floor at 1', width: 1024, height: 240, scale: 1 },
]

describe.each(SCREENS)('chartGeometry on the sample — $name', ({ width, height, scale }) => {
  const geo: ChartGeometry = chartGeometry({ values: SERIES, width, height, scale })

  it('the canvas is the band at the device-pixel scale, one curve sample a column', () => {
    expect(geo.width).toBe(Math.round(width * scale))
    expect(geo.height).toBe(Math.round(height * scale))
    expect(geo.curve).toHaveLength(geo.width)
    expect(geo.plotEnd).toBe(geo.width - 1 - Math.round(END_INSET * scale))
  })

  it('the line ends high, at the end dot, short of the right edge', () => {
    expect(geo.end.x).toBe(geo.plotEnd)
    expect(geo.end.y).toBeCloseTo(geo.height * (1 - CURVE_CEILING), 6)
    expect(Math.max(...geo.curve)).toBeCloseTo(geo.height * (1 - CURVE_FLOOR), 6)
    expect(geo.end.x + geo.dotRadius * 2).toBeLessThan(geo.width)
    expect(linePoints(geo, 0, geo.width).at(-1)!.x).toBe(geo.plotEnd)
  })

  it('the seed\'s three rows run the whole width, so the mark\'s bars run on to the right edge', () => {
    for (const row of geo.rows.slice(0, 3)) expect(row.segments).toEqual([{ start: 0, end: geo.width }])
    expect(geo.rows.slice(0, 3).map((r) => r.seed)).toEqual([geo.seed[2]!.w, geo.seed[1]!.w, geo.seed[0]!.w])
  })

  it('no bar reaches the line: every filled column clears the row\'s top edge', () => {
    for (const row of geo.rows) for (const seg of row.segments) for (let c = seg.start; c < seg.end; c++) expect(geo.curve[c]! + geo.clearance).toBeLessThanOrEqual(row.top)
  })

  it('before the sweep only the mark is drawn; after it, every segment', () => {
    expect(covered(revealedRects(geo, 0))).toEqual(covered(geo.seed))
    const all = geo.rows.flatMap((r) => r.segments.map((s) => ({ x: s.start, y: r.top, w: s.end - s.start, h: r.height })))
    expect(covered(revealedRects(geo, geo.width))).toEqual(covered(all))
  })

  it('the frames\' slices add up to exactly the finished chart, with no pixel painted twice', () => {
    const steps = [0, 0.03, 0.1, 0.24, 0.5, 0.71, 0.9, 0.97, 1].map((p) => revealClip(p) * geo.width)
    const frames: Rect[] = [...revealedRects(geo, 0)]
    for (let i = 1; i < steps.length; i++) frames.push(...sliceRects(geo, steps[i - 1]!, steps[i]!))
    expect(covered(frames)).toEqual(covered(revealedRects(geo, geo.width)))
    expect(timesPainted(frames), 'each pixel once').toBe(1)
  })
})

describe('chartGeometry — nothing to draw', () => {
  it('an empty series or a box with no size gives no rows and no seed', () => {
    for (const g of [chartGeometry({ values: [], width: 400, height: 300 }), chartGeometry({ values: SERIES, width: 0, height: 300 })]) {
      expect(g.rows).toEqual([])
      expect(g.seed).toEqual([])
      expect(revealedRects(g, 100)).toEqual([])
      expect(linePoints(g, 0, 100)).toEqual([])
    }
  })
})
