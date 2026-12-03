/* The chart you met first becomes the mark (lib/landing/mark-geometry.ts; the landing rebuild, part 5, 17 Oct 2026,
   lane L5-CLOSE; REDRAWN in part 5b the same day, lane L5B-CLOSE, after the founder's "the graph you created looks
   independent from the part it belongs … in the hero section we made this graph thing a "candle graph""). Pure
   geometry, no DOM. Pinned here:
     · THE MARK: mark-open.svg's three rectangles in its 16 × 14 box (9, 16 and 11 wide, 3.4 tall, 1.9 apart), scaled
       uniformly, standing in the band at its RIGHT — its right edge the content column's (`max-w-7xl px-6`), its bottom
       bar's foot 12 px above the canvas's foot — 44 % of the width from 768 px (the content column's width below it),
       never over 520 px, never taller than the band less 24 px; on whole canvas pixels at any scale;
     · THE COLUMNS: columnsPerBar — 60 → 15 / 27 / 18, 30 → 7 / 14 / 9, every count summed exactly, never a bar without a
       column from three up; the end columns in reading order, touching, covering each bar exactly;
     · THE FIELD IS THE HERO'S CHART: the start of every flight is chartGeometry's candle on the SAME closes (the frozen
       sample's index, as the page reads it) — the same count (60 from 768 px, 30 below), the same x order, standing
       between the hero's plot top and PLOT_BOTTOM; candle i takes column i (the chart's left → the top bar, its middle →
       the middle bar, its right → the bottom bar); its stagger by its slot column;
     · THE FLIGHT: at p = 0 a candle is the hero's candle (as far as the reveal has grown it; nothing before the reveal);
       its body goes to its column in a straight line, its wick shrinks to nothing centred on the body, its ink goes to
       the end ink; beyond 0.85 every candle is its column, white, whatever the reveal; monotone, and a frame is a pure
       function of p (reversible);
     · THE CHOREOGRAPHY's window (0.30 … 0.85, every flight 0.40), the phases, the inks (the hero's tokens, never
       `--down`), the ink mix in RGB, the DPR cap. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { HERO_SERIES_CODE, sampleSeries } from '@/components/landing/hero-tiles/sample-data'
import { dec } from '@/domain/decimal'
import { candleAt, chartGeometry, daysPerCandle, PLOT_BOTTOM, plotTop, revealProgress } from '@/lib/landing/chart-geometry'

const G = await import('@/lib/landing/mark-geometry')
const { CHART_INKS, DPR_CAP } = await import('@/components/landing/index-chart')

const {
  arrival,
  closingField,
  closingPhase,
  columnsPerBar,
  CONTENT_GUTTER,
  CONTENT_MAX,
  departure,
  easeInOutCubic,
  endColumns,
  FADE_LIFTED,
  flyerAt,
  FORM_FROM,
  FORM_SPAN,
  FORM_TO,
  formProgress,
  MARK_BARS,
  MARK_BOX_SHARE,
  MARK_DPR_CAP,
  MARK_FOOT,
  MARK_HEIGHT,
  MARK_MAX_WIDTH,
  MARK_ROOM,
  MARK_WIDTH,
  markLayout,
  mixInk,
  parseRgba,
  STAGGER_MAX,
} = G

const ROOT = join(__dirname, '..', '..', '..')
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps

/** The closes the hero draws (app/[locale]/page.tsx reads them the same way). */
const VALUES = sampleSeries(HERO_SERIES_CODE).history.map((p) => dec(p.value).toNumber())

/** The bands the page draws (CSS px): 1440 × 900 and × 810, 1024 × 768, 768 × 1024, 1920 × 1080 and 1280 × 640 (the
 *  scroll tree's `max(340px, 50svh)`), and the phone's static band at 390 × 844 (`max(260px, 40svh)`). */
const BANDS = [
  { w: 1440, h: 450 },
  { w: 1440, h: 405 },
  { w: 1024, h: 384 },
  { w: 768, h: 512 },
  { w: 1920, h: 540 },
  { w: 1280, h: 340 },
  { w: 390, h: 337.6 },
] as const

describe('the mark: mark-open.svg at the band\'s bottom right', () => {
  it('is the SVG\'s three rectangles in its 16 × 14 box: 9, 16 and 11 wide, 3.4 tall, 1.9 apart', () => {
    expect([MARK_WIDTH, MARK_HEIGHT]).toEqual([16, 14])
    expect(MARK_BARS).toEqual([
      { x: 0, y: 0, w: 9, h: 3.4 },
      { x: 0, y: 5.3, w: 16, h: 3.4 },
      { x: 0, y: 10.6, w: 11, h: 3.4 },
    ])
    expect(near(MARK_BARS[1]!.y - (MARK_BARS[0]!.y + MARK_BARS[0]!.h), 1.9)).toBe(true)
    expect(near(MARK_BARS[2]!.y - (MARK_BARS[1]!.y + MARK_BARS[1]!.h), 1.9)).toBe(true)
    expect(near(MARK_BARS[2]!.y + MARK_BARS[2]!.h, MARK_HEIGHT)).toBe(true)
  })

  it('its right edge is the content column\'s right edge, its bottom bar stands 12 px above the foot', () => {
    expect([MARK_BOX_SHARE, MARK_MAX_WIDTH, MARK_ROOM, MARK_FOOT, CONTENT_MAX, CONTENT_GUTTER]).toEqual([0.44, 520, 24, 12, 1280, 24])
    for (const { w, h } of [...BANDS, { w: 2560, h: 720 }]) {
      const l = markLayout(w, h)
      const right = (w - Math.min(w, 1280)) / 2 + 24
      expect(near(l.right, right), `${w}: the right inset`).toBe(true)
      expect(near(l.left + l.unit * 16, w - right, 1e-6), `${w}: right-aligned to the content edge`).toBe(true)
      expect(near(l.top + l.unit * 14, h - 12, 1e-6), `${w}: standing 12 px above the foot`).toBe(true)
      const bottom = l.bars[2]!
      expect(Math.abs(bottom.y + bottom.h - (h - 12)), `${w}: the bottom bar's foot`).toBeLessThanOrEqual(0.5)
      expect(Math.abs(l.bars[1]!.x + l.bars[1]!.w - (w - right)), `${w}: the long bar ends at the content edge`).toBeLessThanOrEqual(0.5)
      expect(l.top, `${w}: never taller than the band less 24 px`).toBeGreaterThanOrEqual(12 - 1e-6)
    }
  })

  it('44 % of the width from 768 px, never over 520 px (the content column\'s width below 768); the band\'s height may cap it', () => {
    for (const { w, h } of BANDS) {
      const l = markLayout(w, h)
      const box = w >= 768 ? Math.min(w * 0.44, 520) : Math.min(w - 48, 520)
      expect(near(l.unit, Math.min(box / 16, (h - 24) / 14), 1e-9), `${w} × ${h}`).toBe(true)
    }
    expect(near(markLayout(1440, 900).unit * 16, 520), '1440 × 900: the 520 px cap').toBe(true)
    expect(near(markLayout(1440, 405).unit, (405 - 24) / 14), '1440 × 810: the band\'s height decides').toBe(true)
    expect(near(markLayout(390, 337.6).left, 24, 1e-9), '390: the words\' left edge').toBe(true)
  })

  it('is scaled uniformly and lands on whole canvas pixels, at 1 and at 1.5 device pixels a CSS pixel', () => {
    for (const s of [1, 1.5]) {
      for (const { w, h } of BANDS) {
        const l = markLayout(w, h, s)
        expect([l.width, l.height]).toEqual([Math.round(w * s), Math.round(h * s)])
        for (const [i, b] of l.bars.entries()) {
          for (const v of [b.x, b.y, b.w, b.h]) expect(Number.isInteger(v)).toBe(true)
          const want = MARK_BARS[i]!
          expect(Math.abs(b.w - want.w * l.unit), 'its width').toBeLessThanOrEqual(1)
          expect(Math.abs(b.h - want.h * l.unit), 'its height').toBeLessThanOrEqual(1)
        }
        const css = markLayout(w, h)
        expect(near(l.unit, css.unit * s, 1e-9)).toBe(true)
        expect(l.bars[1]!.y - (l.bars[0]!.y + l.bars[0]!.h), 'the dark gap between bars').toBeGreaterThanOrEqual(Math.floor(1.9 * l.unit) - 1)
      }
    }
  })
})

describe('the columns: one candle, one column', () => {
  it('columnsPerBar: 60 → 15 / 27 / 18; 30 → 7 / 14 / 9', () => {
    expect(columnsPerBar(60)).toEqual([15, 27, 18])
    expect(columnsPerBar(30)).toEqual([7, 14, 9])
  })

  it('every count is spread exactly, by the bars\' widths, the middle bar the widest, never a bar without a column from three up', () => {
    expect(columnsPerBar(0)).toEqual([0, 0, 0])
    for (let n = 3; n <= 240; n++) {
      const c = columnsPerBar(n)
      expect(c[0] + c[1] + c[2], `n ${n}`).toBe(n)
      expect(c.every((x) => x >= 1), `n ${n}`).toBe(true)
      c.forEach((x, b) => expect(Math.abs(x - (n * MARK_BARS[b]!.w) / 36), `n ${n}, bar ${b}`).toBeLessThan(2))
      expect(c[1]).toBeGreaterThanOrEqual(Math.max(c[0], c[2]))
    }
  })

  it('the end columns: in reading order, touching, the bar\'s full height, each bar covered exactly', () => {
    for (const s of [1, 1.5]) {
      for (const { w, h } of BANDS) {
        const l = markLayout(w, h, s)
        for (const n of [60, 30]) {
          const ends = endColumns(l, n)
          expect(ends).toHaveLength(n)
          const per = columnsPerBar(n)
          expect(ends.map((e) => e.bar), 'reading order: the top bar, the middle, the bottom').toEqual([0, 1, 2].flatMap((b) => Array<number>(per[b]!).fill(b)))
          for (const [b, bar] of l.bars.entries()) {
            const own = ends.filter((e) => e.bar === b)
            expect(own.map((e) => e.column)).toEqual(own.map((_, k) => k))
            expect(own[0]!.rect.x, 'from the bar\'s left edge').toBe(bar.x)
            const last = own[own.length - 1]!.rect
            expect(last.x + last.w, 'to its right edge').toBe(bar.x + bar.w)
            for (let k = 1; k < own.length; k++) expect(own[k]!.rect.x, 'touching: no gap, no overlap').toBe(own[k - 1]!.rect.x + own[k - 1]!.rect.w)
            for (const e of own) {
              expect([e.rect.y, e.rect.h]).toEqual([bar.y, bar.h])
              expect(Number.isInteger(e.rect.x) && Number.isInteger(e.rect.w)).toBe(true)
              expect(e.rect.w).toBeGreaterThan(0)
            }
          }
        }
      }
    }
  })
})

describe('the field is the hero\'s chart, on the same closes', () => {
  it('the start slots are chartGeometry\'s candles: the same count (60 from 768 px, 30 below), the same x order, the same shapes', () => {
    expect(VALUES).toHaveLength(120)
    for (const s of [1, 1.5]) {
      for (const { w, h } of BANDS) {
        const f = closingField({ values: VALUES, width: w, height: h, scale: s })
        const hero = chartGeometry({ values: VALUES, width: w, height: h, scale: s })
        expect(f.geo).toEqual(hero)
        expect(f.flyers).toHaveLength(w >= 768 ? 60 : 30)
        expect(daysPerCandle(w)).toBe(w >= 768 ? 2 : 4)
        f.flyers.forEach((x, i) => {
          expect(x.index).toBe(i)
          expect(x.candle).toEqual(hero.candles[i])
          if (i > 0) expect(x.candle.x0, 'left to right').toBeGreaterThanOrEqual(f.flyers[i - 1]!.candle.x1)
        })
        expect(f.flyers[0]!.candle.x0, 'across the full width, from its left edge').toBe(0)
      }
    }
  })

  it('every candle stands between the hero\'s plot top and its PLOT_BOTTOM, with a body and (where the bucket moved) a wick', () => {
    for (const { w, h } of BANDS) {
      const f = closingField({ values: VALUES, width: w, height: h })
      for (const x of f.flyers) {
        const { wick, body } = candleAt(x.candle, 1, f.geo.dojiHeight)
        const top = Math.min(body.y, wick?.y ?? Infinity)
        const foot = Math.max(body.y + body.h, wick ? wick.y + wick.h : 0)
        expect(top, `${w}: candle ${x.index}`).toBeGreaterThanOrEqual(h * plotTop(w) - 1)
        expect(foot, `${w}: candle ${x.index}`).toBeLessThanOrEqual(h * PLOT_BOTTOM + 1)
        expect(body.h).toBeGreaterThan(0)
      }
      expect(f.flyers.some((x) => candleAt(x.candle, 1, f.geo.dojiHeight).wick !== null), 'wicks are drawn').toBe(true)
    }
  })

  it('candle i becomes column i: the chart\'s left part the top bar, its middle the long middle bar, its right part the bottom bar', () => {
    const f = closingField({ values: VALUES, width: 1440, height: 450 })
    expect(f.flyers.map((x) => x.bar)).toEqual([...Array<number>(15).fill(0), ...Array<number>(27).fill(1), ...Array<number>(18).fill(2)])
    expect(f.flyers.map((x) => x.end)).toEqual(endColumns(f.layout, 60).map((e) => e.rect))
    const phone = closingField({ values: VALUES, width: 390, height: 337.6 })
    expect([0, 1, 2].map((b) => phone.flyers.filter((x) => x.bar === b).length)).toEqual([7, 14, 9])
  })

  it('the stagger follows the slot column: 0 for the first candle, STAGGER_MAX for the last, rising left to right', () => {
    const f = closingField({ values: VALUES, width: 1440, height: 450 })
    expect(f.flyers[0]!.d).toBe(0)
    expect(near(f.flyers[59]!.d, STAGGER_MAX)).toBe(true)
    for (let i = 1; i < f.flyers.length; i++) expect(f.flyers[i]!.d).toBeGreaterThan(f.flyers[i - 1]!.d)
  })

  it('an empty series draws nothing', () => {
    expect(closingField({ values: [], width: 1440, height: 450 }).flyers).toEqual([])
  })
})

describe('the flight: the body to its column, the wick to nothing, the ink to white', () => {
  const f = closingField({ values: VALUES, width: 1440, height: 450 })
  const doji = f.geo.dojiHeight
  const withWick = f.flyers.filter((x) => candleAt(x.candle, 1, doji).wick !== null)

  it('in the field, before the reveal, nothing; as the reveal grows it, the hero\'s candle exactly', () => {
    for (const x of f.flyers) {
      expect(flyerAt(x, 0, null, doji)).toEqual({ wick: null, body: null, mix: 0 })
      for (const r of [0.25, 0.5, 1]) {
        const want = candleAt(x.candle, r, doji)
        expect(flyerAt(x, 0, r, doji)).toEqual({ wick: want.wick, body: want.body, mix: 0 })
        expect(flyerAt(x, FORM_FROM - 0.01, r, doji).body, 'the field holds still until 0.30').toEqual(want.body)
      }
    }
    // The hero's reveal: candle i starts 24 ms · i in, grows 160 ms.
    expect(revealProgress(0, 0)).toBeNull()
    expect(revealProgress(3, 3 * 24 + 160)).toBe(1)
  })

  it('beyond 0.85 every candle is its column, white, wick gone — whatever the reveal', () => {
    for (const x of f.flyers) {
      for (const p of [FORM_TO, 0.9, 1]) {
        for (const r of [null, 0.3, 1]) expect(flyerAt(x, p, r, doji)).toEqual({ wick: null, body: x.end, mix: 1 })
      }
    }
  })

  it('the body goes to its column in a straight line: x, y, width and height share one eased progress', () => {
    for (const x of f.flyers) {
      const start = candleAt(x.candle, 1, doji).body
      for (const p of [0.35, 0.5, 0.62, 0.75, 0.8]) {
        const at = flyerAt(x, p, 1, doji)
        const e = easeInOutCubic(formProgress(p, x.d))
        expect(at.mix).toBe(e)
        if (e <= 0 || e >= 1) continue
        const keys = ['x', 'y', 'w', 'h'] as const
        for (const k of keys) {
          const span = x.end[k] - start[k]
          if (Math.abs(span) < 1e-6) continue
          expect(near((at.body![k] - start[k]) / span, e, 1e-9), `candle ${x.index} ${k} at ${p}`).toBe(true)
        }
      }
    }
  })

  it('the wick shrinks to nothing, centred on the moving body and never wider than it', () => {
    expect(withWick.length).toBeGreaterThan(0)
    for (const x of withWick) {
      const start = candleAt(x.candle, 1, doji).wick!
      let last = Infinity
      for (let i = 0; i <= 40; i++) {
        const p = departure(x.d) + ((arrival(x.d) - departure(x.d)) * i) / 40
        const at = flyerAt(x, p, 1, doji)
        const e = at.mix
        if (e >= 1) {
          expect(at.wick, 'at q = 1 the wick is gone').toBeNull()
          continue
        }
        expect(near(at.wick!.h, start.h * (1 - e), 1e-9), `candle ${x.index}: height × (1 − e)`).toBe(true)
        expect(at.wick!.h).toBeLessThanOrEqual(last + 1e-9)
        last = at.wick!.h
        expect(near(at.wick!.x + at.wick!.w / 2, at.body!.x + at.body!.w / 2, 1e-9), 'its x follows the body').toBe(true)
        expect(at.wick!.w).toBeLessThanOrEqual(at.body!.w + 1e-9)
      }
      expect(flyerAt(x, arrival(x.d), 1, doji).wick).toBeNull()
    }
  })

  it('the ink goes from the candle\'s to the end ink with the same progress: 0 on the chart, 1 in the mark', () => {
    for (const x of f.flyers) {
      expect(flyerAt(x, departure(x.d), 1, doji).mix).toBe(0)
      expect(flyerAt(x, arrival(x.d), 1, doji).mix).toBe(1)
    }
  })

  it('a frame is a pure function of p: scrolled forward and back, the same frame — the mark comes apart', () => {
    const frame = (p: number) => f.flyers.map((x) => flyerAt(x, p, 1, doji))
    const way = [0, 0.3, 0.4, 0.5, 0.6, 0.7, 0.85, 1]
    expect([...way].reverse().map(frame).reverse()).toEqual(way.map(frame))
    expect(frame(0).some((x) => x.mix > 0), 'at the top nothing is white').toBe(false)
    expect(frame(1).every((x) => x.mix === 1 && x.wick === null), 'at the end, all white columns').toBe(true)
  })
})

describe('the choreography: field, forming, mark — by p, candle by candle', () => {
  const ds = [0, 0.05, 0.1, 0.125, 0.2, STAGGER_MAX]

  it('a candle\'s own progress is 0 at 0.30 and 1 at 0.85 for every stagger; the first leaves at 0.30, the last lands at 0.85', () => {
    expect([FORM_FROM, FORM_TO, FORM_SPAN, STAGGER_MAX]).toEqual([0.3, 0.85, 0.4, 0.25])
    for (const d of ds) {
      expect(formProgress(FORM_FROM, d)).toBe(0)
      expect(formProgress(0, d)).toBe(0)
      expect(formProgress(FORM_TO, d)).toBe(1)
      expect(formProgress(1, d)).toBe(1)
      expect(near(arrival(d) - departure(d), FORM_SPAN, 1e-12)).toBe(true)
    }
    expect(departure(0)).toBe(FORM_FROM)
    expect(arrival(STAGGER_MAX)).toBe(FORM_TO)
    expect(near(arrival(0), 0.7, 1e-12)).toBe(true)
    expect(near(departure(STAGGER_MAX), 0.45, 1e-12)).toBe(true)
    expect(near(FADE_LIFTED, arrival(0), 1e-12), 'the band\'s fade has lifted when the first column lands').toBe(true)
  })

  it('monotone in p, and later for a later stagger', () => {
    for (const d of ds) {
      let last = -1
      for (let i = 0; i <= 200; i++) {
        const q = formProgress(i / 200, d)
        expect(q).toBeGreaterThanOrEqual(last)
        last = q
      }
    }
    for (let i = 0; i <= 100; i++) expect(formProgress(i / 100, 0)).toBeGreaterThanOrEqual(formProgress(i / 100, STAGGER_MAX))
    let e = -1
    for (let i = 0; i <= 100; i++) {
      const v = easeInOutCubic(i / 100)
      expect(v).toBeGreaterThanOrEqual(e)
      e = v
    }
    expect([easeInOutCubic(0), easeInOutCubic(0.5), easeInOutCubic(1)]).toEqual([0, 0.5, 1])
  })

  it('the phases: field under 0.30, forming to 0.85, then the mark', () => {
    expect([0, 0.29, 0.3, 0.6, 0.85, 0.86, 1].map(closingPhase)).toEqual(['field', 'field', 'forming', 'forming', 'forming', 'mark', 'mark'])
  })
})

describe('the inks: the hero chart\'s, never red; white at the end', () => {
  it('the painter reads CHART_INKS — a rise --up, a fall the muted ink, a doji the faint neutral, the end the stage\'s white — and never --down', () => {
    expect(CHART_INKS).toEqual({ up: '--up', down: '--landing-stage-4', flat: '--landing-stage-3', ink: '--landing-stage-1' })
    /** The file's code, its comments blanked (a rule quoted in prose is not a hit). */
    const code = (...path: string[]) =>
      readFileSync(join(ROOT, ...path), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
    const src = code('components', 'landing', 'closing-mark.tsx')
    expect(src).toMatch(/import \{ CHART_INKS \} from '@\/components\/landing\/index-chart'/)
    expect(src).not.toMatch(/--down|--destructive/)
    expect(code('lib', 'landing', 'mark-geometry.ts')).not.toMatch(/--down|Math\.random|Date\.now|new Date/)
  })

  it('mixes in RGB from the rgba() lib/ui/oklch.ts writes', () => {
    expect(parseRgba('rgba(161,161,161,1)')).toEqual([161, 161, 161, 1])
    expect(parseRgba('rgb(0, 223, 115)')).toEqual([0, 223, 115, 1])
    expect(parseRgba('oklch(0.5 0 0)'), 'anything else is not read').toBeNull()
    const from = [0, 223, 115, 1] as const
    const to = [250, 250, 250, 1] as const
    expect(mixInk(from, to, 0)).toBe('rgba(0,223,115,1)')
    expect(mixInk(from, to, 1)).toBe('rgba(250,250,250,1)')
    expect(mixInk(from, to, 0.5)).toBe('rgba(125,237,183,1)')
    expect(mixInk(from, to, 2), 'clamped').toBe('rgba(250,250,250,1)')
  })

  it('the canvas is drawn at no more than 1.5 device pixels a CSS pixel, as the hero chart', () => {
    expect(MARK_DPR_CAP).toBe(DPR_CAP)
  })
})
