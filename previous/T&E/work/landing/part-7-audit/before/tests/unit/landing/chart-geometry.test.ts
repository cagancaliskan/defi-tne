/* The hero's candlestick chart, as geometry (lib/landing/chart-geometry.ts; the landing rebuild, part 1e, 16 Oct 2026).
   Pinned here: the candles (counted from the end, open = the previous close, high and low only from the series'
   own values, the direction the sign of close − open); which candle holds a day; the price map (low..high at
   86 %..40 % of the band since part 1g, 17 Oct 2026, a flat series at half); the reveal (stick by stick: candle i from 24 ms · i, 160 ms each,
   eased out; nothing before its start; Infinity is "finished"); a candle at progress p (the wick grows from the open
   out to its high and low, the body from the open toward the close — vertical, never sideways); and, on the real
   sample at 1440 and 390, the layout (60 candles of two days / 30 of four, the slot, the body and the wick on whole
   pixels, every shape inside its own column so a frame can repaint one column alone, the last close high, the end
   dot in the right inset), the marks (the consent's day and the match's day on their candles, a triangle under each)
   and their words (inside the band, under everything drawn in their span, never on each other); and, on the stage
   (part 1g: the band is its backdrop, the words centred over it), the highest candle and the end dot under Request
   access at 1440 × 900 and 390 × 844, in both languages. */
import { describe, expect, it } from 'vitest'

import { HERO_SERIES_CODE, sampleConsent, sampleSeries, sampleTicket } from '@/components/landing/hero-tiles/sample-data'
import { dec } from '@/domain/decimal'
import {
  BODY_MIN,
  candleAt,
  candleOfDay,
  candles,
  chartGeometry,
  DAYS_NARROW,
  DAYS_WIDE,
  daysPerCandle,
  END_INSET,
  GROW_MS,
  LABEL_GAP,
  LABEL_SIDE,
  placeLabels,
  PLOT_BOTTOM,
  PLOT_TOP,
  plotTop,
  priceY,
  revealDuration,
  revealProgress,
  STAGGER_MS,
  trianglePoints,
  WIDE_MIN,
  type CandleShape,
  type ChartGeometry,
  type ChartMark,
} from '@/lib/landing/chart-geometry'

const HERO = sampleSeries(HERO_SERIES_CODE)
const SERIES = HERO.history.map((p) => dec(p.value).toNumber())
const DAYS = HERO.history.map((p) => p.day)
/** The sample's two dated events, as app/[locale]/page.tsx reads them. */
const MARKS: ChartMark[] = [
  { kind: 'approved', day: DAYS.indexOf(sampleConsent().signedOn) },
  { kind: 'bought', day: DAYS.indexOf(sampleTicket().matchedAt.slice(0, 10)) },
]

/** A finished candle's lowest painted pixel row (exclusive), canvas px. */
function foot(c: CandleShape, dojiHeight: number): number {
  const { wick, body } = candleAt(c, 1, dojiHeight)
  return Math.max(body.y + body.h, wick ? wick.y + wick.h : 0)
}

describe('candles — the series in buckets, counted from the end', () => {
  it('opens on the previous close, closes on the bucket\'s last value, and its extremes include the open', () => {
    expect(candles([1, 3, 2, 5, 4, 4], 2)).toEqual([
      { index: 0, first: 0, last: 1, open: 1, close: 3, high: 3, low: 1, direction: 'up' },
      { index: 1, first: 2, last: 3, open: 3, close: 5, high: 5, low: 2, direction: 'up' },
      { index: 2, first: 4, last: 5, open: 5, close: 4, high: 5, low: 4, direction: 'down' },
    ])
  })

  it('the last candle closes on the latest value; a short first bucket takes the remainder', () => {
    const c = candles([1, 2, 3, 4, 5], 2)
    expect(c.map((x) => [x.first, x.last])).toEqual([[0, 0], [1, 2], [3, 4]])
    expect(c[0]).toMatchObject({ open: 1, close: 1, direction: 'flat' })
    expect(c.at(-1)!.close).toBe(5)
  })

  it('a doji is flat; nothing from nothing', () => {
    expect(candles([2, 2, 2, 2], 2).map((x) => x.direction)).toEqual(['flat', 'flat'])
    expect(candles([], 2)).toEqual([])
    expect(candles([1, 2], 0)).toEqual([])
  })

  it('every open, close, high and low is a value of the series (no invented wick), and high ≥ body ≥ low', () => {
    for (const days of [DAYS_WIDE, DAYS_NARROW]) {
      for (const c of candles(SERIES, days)) {
        for (const v of [c.open, c.close, c.high, c.low]) expect(SERIES).toContain(v)
        expect(c.high).toBeGreaterThanOrEqual(Math.max(c.open, c.close))
        expect(c.low).toBeLessThanOrEqual(Math.min(c.open, c.close))
      }
    }
  })

  it('the sample: 60 candles of two days, 30 of four, each opening on the one before\'s close', () => {
    const wide = candles(SERIES, DAYS_WIDE)
    expect(wide).toHaveLength(60)
    expect(candles(SERIES, DAYS_NARROW)).toHaveLength(30)
    for (let i = 1; i < wide.length; i++) expect(wide[i]!.open).toBe(wide[i - 1]!.close)
    expect(wide[0]!.open).toBe(SERIES[0])
    expect(wide.at(-1)!.close).toBe(SERIES.at(-1))
  })
})

describe('daysPerCandle and candleOfDay', () => {
  it('two days a candle from 768 px, four below', () => {
    expect(daysPerCandle(WIDE_MIN)).toBe(DAYS_WIDE)
    expect(daysPerCandle(1440)).toBe(2)
    expect(daysPerCandle(WIDE_MIN - 1)).toBe(DAYS_NARROW)
    expect(daysPerCandle(390)).toBe(4)
  })

  it('the candle whose bucket holds the day, counted from the end; −1 off the series', () => {
    expect(candleOfDay(119, 120, 2)).toBe(59)
    expect(candleOfDay(118, 120, 2)).toBe(59)
    expect(candleOfDay(110, 120, 2)).toBe(55)
    expect(candleOfDay(0, 120, 2)).toBe(0)
    expect(candleOfDay(110, 120, 4)).toBe(27)
    expect(candleOfDay(0, 5, 2)).toBe(0)
    expect(candleOfDay(1, 5, 2)).toBe(1)
    for (const day of [-1, 120, 1.5, Number.NaN]) expect(candleOfDay(day, 120, 2)).toBe(-1)
    for (const days of [DAYS_WIDE, DAYS_NARROW]) {
      for (const c of candles(SERIES, days)) for (let d = c.first; d <= c.last; d++) expect(candleOfDay(d, SERIES.length, days)).toBe(c.index)
    }
  })
})

describe('priceY — low..high at 86 %..40 % of the band', () => {
  it('maps the low to the floor, the high to the ceiling, a flat series to half the band', () => {
    expect(priceY(10, 10, 20, 300)).toBeCloseTo(300 * PLOT_BOTTOM)
    expect(priceY(20, 10, 20, 300)).toBeCloseTo(300 * PLOT_TOP)
    expect(priceY(15, 10, 20, 300), 'the middle price halfway between the two').toBeCloseTo((300 * (PLOT_BOTTOM + PLOT_TOP)) / 2)
    expect(priceY(4, 4, 4, 300)).toBe(150)
  })
})

describe('revealProgress — stick by stick, left to right', () => {
  it('nothing before a candle\'s start; then eased out over 160 ms; then settled', () => {
    expect(revealProgress(0, 0)).toBeNull()
    expect(revealProgress(3, 3 * STAGGER_MS)).toBeNull()
    expect(revealProgress(0, GROW_MS / 2)).toBeCloseTo(0.875, 9)
    expect(revealProgress(0, GROW_MS)).toBe(1)
    expect(revealProgress(10, 10 * STAGGER_MS + GROW_MS + 5)).toBe(1)
    for (let t = 8; t < GROW_MS; t += 8) expect(revealProgress(0, t)!).toBeGreaterThan(t / GROW_MS)
  })

  it('a later candle is never ahead of an earlier one', () => {
    for (let t = 0; t < 2000; t += 7) {
      for (let i = 1; i < 60; i++) expect(revealProgress(i, t) ?? 0).toBeLessThanOrEqual(revealProgress(i - 1, t) ?? 0)
    }
  })

  it('Infinity is finished, NaN is not started; the whole reveal is the last start plus its growth', () => {
    expect(revealProgress(59, Number.POSITIVE_INFINITY)).toBe(1)
    expect(revealProgress(0, Number.NaN)).toBeNull()
    expect(revealDuration(60)).toBe(59 * STAGGER_MS + GROW_MS)
    expect(revealDuration(30)).toBe(29 * STAGGER_MS + GROW_MS)
    expect(revealDuration(0)).toBe(0)
  })
})

describe('candleAt — vertical growth from the open', () => {
  const geo = chartGeometry({ values: [1, 1, 3, 4, 2, 0.5, 0.5, 0.5], width: 800, height: 200 })
  const [, up, down, flat] = geo.candles as [CandleShape, CandleShape, CandleShape, CandleShape]

  it('the sample shapes are what the test needs: an up, a down and a flat candle', () => {
    expect([up.direction, down.direction, flat.direction]).toEqual(['up', 'down', 'flat'])
  })

  it('at the start: a doji-thin line at the open price, no wick', () => {
    for (const c of [up, down]) {
      const s = candleAt(c, 0, geo.dojiHeight)
      expect(s.wick).toBeNull()
      expect(s.body.h).toBe(geo.dojiHeight)
      expect(Math.abs(s.body.y + s.body.h / 2 - c.openY)).toBeLessThanOrEqual(1)
    }
  })

  it('a rise grows upward from the open, a fall downward; the body\'s other edge stays on the open', () => {
    const steps = [0.25, 0.5, 0.75, 1]
    const ups = steps.map((p) => candleAt(up, p, geo.dojiHeight).body)
    for (const b of ups) expect(b.y + b.h).toBe(Math.round(up.openY))
    for (let i = 1; i < ups.length; i++) expect(ups[i]!.y).toBeLessThanOrEqual(ups[i - 1]!.y)
    const downs = steps.map((p) => candleAt(down, p, geo.dojiHeight).body)
    for (const b of downs) expect(b.y).toBe(Math.round(down.openY))
    for (let i = 1; i < downs.length; i++) expect(downs[i]!.y + downs[i]!.h).toBeGreaterThanOrEqual(downs[i - 1]!.y + downs[i - 1]!.h)
  })

  it('finished: the body spans open..close and the wick high..low, the same column, never sideways', () => {
    for (const c of [up, down]) {
      const s = candleAt(c, 1, geo.dojiHeight)
      expect(s.body.y).toBe(Math.round(Math.min(c.openY, c.closeY)))
      expect(s.body.y + s.body.h).toBe(Math.round(Math.max(c.openY, c.closeY)))
      expect(s.wick).toEqual({ x: c.wick.x, y: Math.round(c.highY), w: c.wick.w, h: Math.round(c.lowY) - Math.round(c.highY) })
      for (const p of [0.1, 0.6]) expect(candleAt(c, p, geo.dojiHeight).body).toMatchObject({ x: c.body.x, w: c.body.w })
    }
  })

  it('a doji is a thin body at its price, and a flat bucket has no wick', () => {
    const s = candleAt(flat, 1, geo.dojiHeight)
    expect(s.body.h).toBe(geo.dojiHeight)
    expect(s.wick).toBeNull()
  })
})

/* ── the real sample, at the two screens the founder looks at ─────────────────────────────────────────────── */

const SCREENS = [
  { name: '1440 × 900 (62svh = 558) at 1.5', width: 1440, height: 558, scale: 1.5, n: 60, days: 2, bodyCss: 14 },
  { name: '1440 × 900 at 1', width: 1440, height: 558, scale: 1, n: 60, days: 2, bodyCss: 14 },
  { name: '390 × 844 (50svh = 422) at 1.5', width: 390, height: 422, scale: 1.5, n: 30, days: 4, bodyCss: 11 / 1.5 },
  { name: '390 × 844 at 1', width: 390, height: 422, scale: 1, n: 30, days: 4, bodyCss: 8 },
] as const

describe.each(SCREENS)('chartGeometry on the sample — $name', ({ width, height, scale, n, days, bodyCss }) => {
  const geo: ChartGeometry = chartGeometry({ values: SERIES, width, height, scale, marks: MARKS })

  it('the canvas is the band at the device-pixel scale; the candles fill it but for the end dot\'s inset', () => {
    expect(geo.width).toBe(Math.round(width * scale))
    expect(geo.height).toBe(Math.round(height * scale))
    expect(geo.days).toBe(days)
    expect(geo.candles).toHaveLength(n)
    expect(geo.plotWidth).toBe(geo.width - Math.round(END_INSET * scale))
    expect(geo.slot).toBeCloseTo(geo.plotWidth / n, 9)
  })

  it('the body is 60 % of the slot (at least 3 px), the wick centred in it, on whole pixels', () => {
    for (const c of geo.candles) {
      expect(c.body.w / scale).toBeCloseTo(bodyCss, 6)
      expect(c.body.w).toBeGreaterThanOrEqual(Math.round(BODY_MIN * scale))
      expect(Number.isInteger(c.body.x) && Number.isInteger(c.wick.x)).toBe(true)
      expect(c.wick.w).toBeGreaterThanOrEqual(1)
      expect(c.wick.x - c.body.x).toBe(c.body.x + c.body.w - (c.wick.x + c.wick.w))
    }
  })

  it('every candle keeps to its own column, so a frame can clear and repaint one column alone', () => {
    expect(geo.candles[0]!.x0).toBe(0)
    expect(geo.candles.at(-1)!.x1).toBe(geo.plotWidth)
    for (let i = 1; i < geo.candles.length; i++) expect(geo.candles[i]!.x0).toBe(geo.candles[i - 1]!.x1)
    for (const c of geo.candles) {
      expect(c.body.x).toBeGreaterThanOrEqual(c.x0)
      expect(c.body.x + c.body.w).toBeLessThanOrEqual(c.x1)
      for (const k of c.marks) for (const p of trianglePoints(geo.marks[k]!)) expect(p.x >= c.x0 && p.x <= c.x1).toBe(true)
    }
    expect(geo.end.x - geo.end.r).toBeGreaterThanOrEqual(geo.plotWidth)
    expect(geo.end.x + geo.end.r).toBeLessThanOrEqual(geo.width)
  })

  it('the low sits at 86 % of the band, the high at the band\'s plot top (22 % wide, 42 % narrow), and the last candle closes there: the chart ends high', () => {
    const top = plotTop(geo.width / (geo.scale ?? 1))
    expect(Math.max(...geo.candles.map((c) => c.lowY))).toBeCloseTo(geo.height * PLOT_BOTTOM, 6)
    expect(Math.min(...geo.candles.map((c) => c.highY))).toBeCloseTo(geo.height * top, 6)
    expect(geo.candles.at(-1)!.closeY).toBeCloseTo(geo.height * top, 6)
    expect(geo.end.y).toBe(geo.candles.at(-1)!.closeY)
    for (const c of geo.candles) expect(foot(c, geo.dojiHeight)).toBeLessThanOrEqual(geo.height)
  })

  it('the marks: the consent\'s day and the match\'s day, on the candles that hold them, a triangle under each', () => {
    expect(MARKS.map((m) => m.day)).toEqual([110, 118])
    const [approved, bought] = geo.marks
    expect(approved).toMatchObject({ kind: 'approved', candle: candleOfDay(110, 120, days) })
    expect(bought).toMatchObject({ kind: 'bought', candle: n - 1 })
    for (const m of [approved!, bought!]) {
      const c = geo.candles[m.candle]!
      expect(c.marks).toContain(geo.marks.indexOf(m))
      expect(m.apex.x).toBe(c.cx)
      expect(m.apex.y).toBeGreaterThan(foot(c, geo.dojiHeight))
      expect(m.apex.y + m.height).toBeLessThan(geo.height)
    }
  })

  it('the words: inside the band, under everything drawn in their span, never on each other', () => {
    const sizes = [{ width: 56, height: 16 }, { width: 44, height: 16 }]
    const places = placeLabels(geo, sizes)
    const boxes = places.map((p, i) => ({ ...p!, ...sizes[i]! }))
    for (const b of boxes) {
      expect(b.left).toBeGreaterThanOrEqual(LABEL_SIDE)
      expect(b.left + b.width).toBeLessThanOrEqual(width - LABEL_SIDE + 1e-9)
      expect(b.top + b.height).toBeLessThan(height)
      for (const c of geo.candles) {
        if (c.x1 / scale <= b.left || c.x0 / scale >= b.left + b.width) continue
        expect(b.top).toBeGreaterThanOrEqual(foot(c, geo.dojiHeight) / scale + LABEL_GAP - 1e-9)
        for (const k of c.marks) expect(b.top).toBeGreaterThanOrEqual((geo.marks[k]!.apex.y + geo.marks[k]!.height) / scale + LABEL_GAP - 1e-9)
      }
    }
    const [a, b] = boxes as [(typeof boxes)[0], (typeof boxes)[0]]
    const across = a.left < b.left + b.width && b.left < a.left + a.width
    const down = a.top < b.top + b.height && b.top < a.top + a.height
    expect(across && down, 'the two words overlap').toBe(false)
  })
})

/* ── the stage (part 1g): the band is the backdrop, the words centred over it ───────────────────────────────── */

/* The room, from its classes and the type roles (app/globals.css): the h1 at litSize() with a 1.04 line, one line at
   1440 (96 px) and two at 390 (44 px; 39.8 px in Turkish, whose longest word caps it); the lede `text-headline`
   (24 px a line), one line but two in Turkish at 390; Request access 44 px (`h-11`); the never line `text-footnote`
   (18 px a line), one line at 1440 and two at 390; `gap-6` between them; the block centred between `pt-16` and `pb-16`,
   so on the stage's middle. The line counts are the part 1e screenshots' (work/landing/part-1e/shots), with the lede
   one sentence since part 1f. The band: 62svh from md (never under 380 px), 50svh below (never under 280 px), at the
   stage's foot. */
const STAGES = [
  { name: '1440 × 900, English', vw: 1440, vh: 900, h1: 96 * 1.04, lede: 24, never: 18 },
  { name: '1440 × 900, Turkish', vw: 1440, vh: 900, h1: 96 * 1.04, lede: 24, never: 18 },
  { name: '390 × 844, English', vw: 390, vh: 844, h1: 2 * 44 * 1.04, lede: 24, never: 36 },
  { name: '390 × 844, Turkish', vw: 390, vh: 844, h1: 2 * (358 / 9) * 1.04, lede: 48, never: 36 },
] as const

describe.each(STAGES)('the stage — $name: the highest candle and the end dot sit under Request access', ({ vw, vh, h1, lede, never }) => {
  const block = h1 + lede + 44 + never + 3 * 24
  const ctaBottom = vh / 2 + block / 2 - never - 24
  const band = vw >= WIDE_MIN ? Math.max(380, vh * 0.62) : Math.max(280, vh * 0.5)
  const bandTop = vh - band
  const geo = chartGeometry({ values: SERIES, width: vw, height: band, scale: 1, marks: MARKS })
  const highest = Math.min(...geo.candles.map((c) => {
    const { wick, body } = candleAt(c, 1, geo.dojiHeight)
    return Math.min(body.y, wick ? wick.y : Number.POSITIVE_INFINITY)
  }))

  it('the band reaches above Request access: the room\'s lower part stands on it', () => {
    expect(bandTop).toBeLessThan(ctaBottom)
  })

  // Since part 1g the chart is the stage's backdrop and the text "bends into" it (the founder, 17 Oct): on a WIDE
  // band the latest, highest candles — at the right, outside the centred text columns — rise into the room up to the
  // lede; under the text columns (the middle half of the width) every candle stays below Request access. On a phone the
  // text spans the whole width, so every candle stays under Request access.
  const h1Bottom = vh / 2 - block / 2 + h1
  const wide = vw >= WIDE_MIN
  const centre = (c: (typeof geo.candles)[number]) => c.cx >= vw * 0.25 && c.cx <= vw * 0.75
  const topOf = (c: (typeof geo.candles)[number]) => {
    const { wick, body } = candleAt(c, 1, geo.dojiHeight)
    return Math.min(body.y, wick ? wick.y : Number.POSITIVE_INFINITY)
  }

  it(wide ? 'under the text columns no candle reaches above Request access; the rising right side never reaches the h1' : 'no candle and not the end dot reach above Request access\'s bottom edge', () => {
    if (wide) {
      for (const c of geo.candles.filter(centre)) expect(bandTop + topOf(c)).toBeGreaterThan(ctaBottom)
      expect(bandTop + highest, 'the highest candle stays below the h1').toBeGreaterThan(h1Bottom)
      expect(bandTop + highest, 'and rises into the room (above Request access): the blend').toBeLessThan(ctaBottom)
    } else {
      expect(bandTop + highest).toBeGreaterThan(ctaBottom)
      expect(bandTop + geo.end.y - geo.end.r).toBeGreaterThan(ctaBottom)
    }
  })

  it('the series\' high is the highest candle: at the band\'s plot top', () => {
    expect(Math.abs(highest - band * plotTop(vw))).toBeLessThanOrEqual(0.5)
  })
})

describe('placeLabels — centred where it fits', () => {
  it('a word with room is centred on its candle', () => {
    const geo = chartGeometry({ values: SERIES, width: 1440, height: 342, marks: [{ kind: 'approved', day: 60 }] })
    const [at] = placeLabels(geo, [{ width: 50, height: 16 }])
    expect(at!.left + 25).toBeCloseTo(geo.candles[30]!.cx, 6)
  })
})

describe('chartGeometry — nothing to draw', () => {
  it('an empty series or a box with no size gives no candles; a mark off the series has no triangle and no word', () => {
    for (const g of [chartGeometry({ values: [], width: 400, height: 300, marks: MARKS }), chartGeometry({ values: SERIES, width: 0, height: 300, marks: MARKS })]) {
      expect(g.candles).toEqual([])
      expect(g.marks).toEqual([null, null])
      expect(placeLabels(g, [{ width: 40, height: 16 }, { width: 40, height: 16 }])).toEqual([null, null])
    }
    const off = chartGeometry({ values: SERIES, width: 1440, height: 342, marks: [{ kind: 'sold', day: -1 }, { kind: 'offered', day: 400 }] })
    expect(off.marks).toEqual([null, null])
    expect(off.candles.every((c) => c.marks.length === 0)).toBe(true)
  })
})
