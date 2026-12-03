/* The Open mark, as sticks (lib/landing/mark-geometry.ts; the landing rebuild, part 5, 17 Oct 2026, lane L5-CLOSE: the
   closing's set piece, "the market becomes the mark"). Pure geometry, no DOM. Pinned here:
     · THE MARK: mark-open.svg's three rectangles in its 16 × 14 box (9, 16 and 11 wide, 3.4 tall, 1.9 apart), scaled
       uniformly into the canvas — never wider than 720 px, never taller than the canvas — and centred;
     · THE 144 END SLOTS: 36 + 64 + 44 quarter-unit sticks, bar by bar, left to right, each a quarter unit wide less a
       no gap (the landed sticks touch: a solid mark), each the bar's full height, the bars' boxes exactly covered;
     · THE FIELD: deterministic for its seed; every stick standing on the baseline (78 % of the height), FIELD_LOW …
       FIELD_HIGH units tall and never as tall as a bar, breath included; narrower than its end slot, inside the canvas,
       never touching its neighbour on the tape; the tape's places a permutation;
     · THE INKS: 89 muted, 37 faint, 18 green (62 / 26 / 12 %), the green only on a rise, never `--down` (no red), the end
       ink the stage's white; the hero chart's tokens;
     · THE CHOREOGRAPHY: a stick's own progress 0 at 0.30 and 1 at 0.85 for every stagger (the first leaves at 0.30, the
       last lands at 0.85), monotone; at p = 0 every stick is its start slot, beyond 0.85 its end slot, whatever the clock;
       the breath only in the field; the phases field · forming · mark; a frame is a pure function of p (reversible);
     · THE INK MIX in RGB, and the seeded LCG. */
import { describe, expect, it } from 'vitest'

const G = await import('@/lib/landing/mark-geometry')
const { CHART_INKS, DPR_CAP } = await import('@/components/landing/index-chart')

const {
  arrival,
  BREATH,
  breathLife,
  CLOSING_INKS,
  closingPhase,
  departure,
  easeInOutCubic,
  END_INK,
  endSlots,
  FIELD_BASELINE,
  FIELD_HIGH,
  FIELD_LOW,
  FORM_FROM,
  FORM_SPAN,
  FORM_TO,
  formProgress,
  INK_COUNTS,
  lcg,
  MARK_BARS,
  MARK_DPR_CAP,
  MARK_HEIGHT,
  MARK_MAX_WIDTH,
  MARK_WIDTH,
  markLayout,
  markSticks,
  mixInk,
  parseRgba,
  STAGGER_MAX,
  STICK_COUNT,
  STICK_GAP,
  stickAt,
  tape,
  tapeOrder,
} = G

const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps

/** The canvases the page draws: 1440 × 900 (the right column, 56svh), 1440 × 810, a 1920 × 1200 window (the 720 px
 *  cap), and the phone's static tree at 390 × 844 (40svh). */
const CANVASES = [
  { w: 646, h: 504 },
  { w: 646, h: 453.6 },
  { w: 900, h: 520 },
  { w: 358, h: 337.6 },
] as const

describe('the mark: mark-open.svg, scaled uniformly and centred', () => {
  it('is the SVG\'s three rectangles in its 16 × 14 box: 9, 16 and 11 wide, 3.4 tall, 1.9 apart', () => {
    expect(MARK_WIDTH).toBe(16)
    expect(MARK_HEIGHT).toBe(14)
    expect(MARK_BARS).toEqual([
      { x: 0, y: 0, w: 9, h: 3.4 },
      { x: 0, y: 5.3, w: 16, h: 3.4 },
      { x: 0, y: 10.6, w: 11, h: 3.4 },
    ])
    expect(near(MARK_BARS[1]!.y - (MARK_BARS[0]!.y + MARK_BARS[0]!.h), 1.9)).toBe(true)
    expect(near(MARK_BARS[2]!.y - (MARK_BARS[1]!.y + MARK_BARS[1]!.h), 1.9)).toBe(true)
    expect(near(MARK_BARS[2]!.y + MARK_BARS[2]!.h, MARK_HEIGHT), 'the last bar ends at the box\'s foot').toBe(true)
  })

  it('a unit is the box\'s width over 16 (at most 720 px) or the height over 14, whichever is smaller; the mark is centred', () => {
    const tall = markLayout(646, 1000)
    expect(near(tall.unit, 646 / 16)).toBe(true)
    expect(near(tall.left, 0)).toBe(true)
    expect(near(tall.top, (1000 - (646 / 16) * 14) / 2)).toBe(true)

    const short = markLayout(646, 453.6)
    expect(near(short.unit, 453.6 / 14), 'the canvas\'s height decides').toBe(true)
    expect(near(short.top, 0)).toBe(true)
    expect(near(short.left, (646 - short.unit * 16) / 2)).toBe(true)

    const wide = markLayout(2000, 2000)
    expect(near(wide.unit * 16, MARK_MAX_WIDTH), 'never wider than 720 px').toBe(true)
    expect(near(wide.left, (2000 - 720) / 2)).toBe(true)

    for (const { w, h } of CANVASES) {
      const l = markLayout(w, h)
      expect(l.left).toBeGreaterThanOrEqual(-1e-9)
      expect(l.top).toBeGreaterThanOrEqual(-1e-9)
      expect(l.left + l.unit * 16).toBeLessThanOrEqual(w + 1e-9)
      expect(l.top + l.unit * 14).toBeLessThanOrEqual(h + 1e-9)
      l.bars.forEach((b, i) => {
        const s = MARK_BARS[i]!
        expect(near(b.w / b.h, s.w / s.h), 'one uniform scale: no bar is distorted').toBe(true)
      })
    }
  })
})

describe('the sticks: 144 quarter-unit columns, bar by bar, left to right', () => {
  it('36 + 64 + 44 = 144', () => {
    expect(STICK_COUNT).toBe(144)
    const ends = endSlots(markLayout(646, 504))
    expect(ends).toHaveLength(144)
    expect([0, 1, 2].map((b) => ends.filter((e) => e.bar === b).length)).toEqual([36, 64, 44])
  })

  it('each end slot is a quarter unit wide (STICK_GAP is 0: the landed sticks touch), the bar\'s full height, left to right; the bars covered exactly', () => {
    for (const { w, h } of CANVASES) {
      const l = markLayout(w, h)
      const quarter = l.unit / 4
      const ends = endSlots(l)
      for (const [b, bar] of l.bars.entries()) {
        const own = ends.filter((e) => e.bar === b)
        own.forEach((e, k) => {
          expect(e.column).toBe(k)
          expect(near(e.rect.x, bar.x + k * quarter, 1e-6)).toBe(true)
          expect(near(e.rect.w, quarter - STICK_GAP, 1e-6), `a ${STICK_GAP} px gap at ${w} × ${h}`).toBe(true)
          expect(near(e.rect.y, bar.y)).toBe(true)
          expect(near(e.rect.h, bar.h)).toBe(true)
        })
        const last = own[own.length - 1]!
        expect(near(own[0]!.rect.x, bar.x), 'the first stick starts at the bar\'s left edge').toBe(true)
        expect(near(last.rect.x + last.rect.w + STICK_GAP, bar.x + bar.w, 1e-6), 'the last ends at the bar\'s right edge (less the gap, which is 0)').toBe(true)
      }
    }
  })

  it('a tiny canvas keeps a stick wider than its gap (the gap, 0 today, is capped at 40 % of the quarter)', () => {
    const l = markLayout(64, 56)
    const e = endSlots(l)[0]!
    expect(e.rect.w).toBeGreaterThan(0)
    expect(e.rect.w).toBeGreaterThanOrEqual((l.unit / 4) * 0.6 - 1e-9)
  })
})

describe('the field: a tape of sticks standing on one baseline', () => {
  it('is deterministic: the same seed draws the same tape (the server, the browser and every rerun agree)', () => {
    const l = markLayout(646, 504)
    expect(markSticks(l)).toEqual(markSticks(l))
    expect(tape()).toEqual(tape())
    expect(tapeOrder()).toEqual(tapeOrder())
    const a = lcg(7)
    const b = lcg(7)
    const xs = Array.from({ length: 50 }, () => a())
    expect(Array.from({ length: 50 }, () => b())).toEqual(xs)
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true)
    expect(lcg(1)(), 'neighbouring seeds do not agree').not.toBeCloseTo(lcg(2)(), 2)
  })

  it('every stick stands on the baseline (78 % of the height), FIELD_LOW … FIELD_HIGH units tall — never as tall as a bar, breath included', () => {
    expect(FIELD_BASELINE).toBe(0.78)
    expect([FIELD_LOW, FIELD_HIGH]).toEqual([0.6, 2.6])
    expect(FIELD_HIGH * (1 + BREATH), 'the tallest breath stays under a bar').toBeLessThan(3.4)
    for (const { w, h } of CANVASES) {
      const l = markLayout(w, h)
      const baseline = h * FIELD_BASELINE
      for (const s of markSticks(l)) {
        expect(near(s.start.y + s.start.h, baseline, 1e-6), 'standing on the baseline, nothing below it').toBe(true)
        expect(s.start.h / l.unit).toBeGreaterThanOrEqual(FIELD_LOW - 1e-9)
        expect(s.start.h / l.unit).toBeLessThanOrEqual(FIELD_HIGH + 1e-9)
      }
    }
    for (const t of tape()) expect(t.height >= FIELD_LOW && t.height <= FIELD_HIGH).toBe(true)
  })

  it('the tape spans the canvas: one stick a place, narrower than its end slot, never touching its neighbour', () => {
    for (const { w, h } of CANVASES) {
      const sticks = markSticks(markLayout(w, h))
      expect(sticks.map((s) => s.place).sort((a, b) => a - b), 'a permutation of the places').toEqual(Array.from({ length: 144 }, (_, i) => i))
      const byPlace = [...sticks].sort((a, b) => a.place - b.place)
      for (const s of byPlace) {
        expect(s.start.w).toBeLessThanOrEqual(s.end.w + 1e-9)
        expect(s.start.w).toBeGreaterThan(0)
        expect(s.start.x).toBeGreaterThanOrEqual(0)
        expect(s.start.x + s.start.w).toBeLessThanOrEqual(w + 1e-9)
      }
      for (let i = 1; i < byPlace.length; i++) expect(byPlace[i]!.start.x, `${w}: place ${i}`).toBeGreaterThan(byPlace[i - 1]!.start.x + byPlace[i - 1]!.start.w)
      expect(byPlace[0]!.start.x, 'from the left edge').toBeLessThan(w / 144)
      expect(byPlace[143]!.start.x + byPlace[143]!.start.w, 'to the right edge').toBeGreaterThan(w - w / 144)
    }
  })

  it('the tape rises a little to the right, like the hero\'s series', () => {
    const t = tape()
    const mean = (xs: { height: number }[]) => xs.reduce((n, x) => n + x.height, 0) / xs.length
    expect(mean(t.slice(108))).toBeGreaterThan(mean(t.slice(0, 36)))
  })
})

describe('the inks: greens and greys by the tape\'s direction, never red; white at the end', () => {
  it('89 muted, 37 faint, 18 green — 62 / 26 / 12 % of 144', () => {
    expect(INK_COUNTS).toEqual({ muted: 89, faint: 37, up: 18 })
    const t = tape()
    for (const ink of ['muted', 'faint', 'up'] as const) expect(t.filter((x) => x.ink === ink).length, ink).toBe(INK_COUNTS[ink])
    const sticks = markSticks(markLayout(646, 504))
    for (const ink of ['muted', 'faint', 'up'] as const) expect(sticks.filter((s) => s.ink === ink).length, ink).toBe(INK_COUNTS[ink])
  })

  it('green only where the tape rises over the stick to its left; the faint grey on the smallest moves', () => {
    const t = tape()
    const move = (j: number) => (j === 0 ? 0 : t[j]!.height - t[j - 1]!.height)
    const ups = t.flatMap((x, j) => (x.ink === 'up' ? [move(j)] : []))
    expect(ups.every((m) => m > 0), 'every green stick is a rise').toBe(true)
    const faint = t.flatMap((x, j) => (x.ink === 'faint' ? [Math.abs(move(j))] : []))
    const muted = t.flatMap((x, j) => (x.ink === 'muted' ? [Math.abs(move(j))] : []))
    expect(Math.max(...faint)).toBeLessThanOrEqual(Math.min(...muted))
  })

  it('the tokens are the hero chart\'s: a rise --up, the calm its doji ink, the rest its muted ink; NO --down; the end the stage\'s white', () => {
    expect(CLOSING_INKS).toEqual({ muted: '--landing-stage-4', faint: '--landing-stage-3', up: '--up' })
    expect(CLOSING_INKS.up).toBe(CHART_INKS.up)
    expect(CLOSING_INKS.muted).toBe(CHART_INKS.down)
    expect(CLOSING_INKS.faint).toBe(CHART_INKS.flat)
    expect(Object.values(CLOSING_INKS)).not.toContain('--down')
    expect(END_INK).toBe('--landing-stage-1')
    expect(END_INK).toBe(CHART_INKS.ink)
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

describe('the choreography: field, forming, mark — by p, stick by stick, reversible', () => {
  const ds = [0, 0.05, 0.1, 0.125, 0.2, STAGGER_MAX]

  it('a stick\'s own progress is 0 at 0.30 and 1 at 0.85 for every stagger; the first leaves at 0.30, the last lands at 0.85', () => {
    expect([FORM_FROM, FORM_TO, FORM_SPAN, STAGGER_MAX]).toEqual([0.3, 0.85, 0.4, 0.25])
    for (const d of ds) {
      expect(formProgress(FORM_FROM, d), `d ${d}`).toBe(0)
      expect(formProgress(0, d)).toBe(0)
      expect(formProgress(FORM_TO, d), `d ${d}`).toBe(1)
      expect(formProgress(1, d)).toBe(1)
    }
    expect(departure(0)).toBe(FORM_FROM)
    expect(arrival(STAGGER_MAX)).toBe(FORM_TO)
    for (const d of ds) expect(near(arrival(d) - departure(d), FORM_SPAN, 1e-12), `a flight is ${FORM_SPAN} of the track`).toBe(true)
    expect(formProgress(arrival(0), 0), 'the first stick lands at 0.70').toBe(1)
    expect(near(arrival(0), 0.7, 1e-12)).toBe(true)
    expect(formProgress(departure(STAGGER_MAX), STAGGER_MAX), 'the last leaves at 0.45').toBe(0)
    expect(near(departure(STAGGER_MAX), 0.45, 1e-12)).toBe(true)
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

  it('the stagger is within 0 … 0.25 and leans left to right: the bars grow from their left edge', () => {
    const sticks = markSticks(markLayout(646, 504))
    for (const s of sticks) expect(s.d >= 0 && s.d <= STAGGER_MAX).toBe(true)
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
    const bar2 = sticks.filter((s) => s.bar === 1)
    expect(mean(bar2.slice(0, 16).map((s) => s.d))).toBeLessThan(mean(bar2.slice(48).map((s) => s.d)))
    for (const s of sticks) expect(s.d).toBeGreaterThanOrEqual(0.75 * STAGGER_MAX * (s.column / 63) - 1e-12)
  })

  it('at p = 0 every stick is its start slot (breathing), beyond 0.85 its end slot, white, whatever the clock', () => {
    const sticks = markSticks(markLayout(646, 504))
    for (const s of sticks) {
      const at0 = stickAt(s, 0, 0)
      expect(at0.mix).toBe(0)
      expect(at0.rect.x).toBe(s.start.x)
      expect(at0.rect.w).toBe(s.start.w)
      expect(near(at0.rect.y + at0.rect.h, s.start.y + s.start.h, 1e-9), 'the breath grows from the baseline').toBe(true)
      expect(Math.abs(at0.rect.h / s.start.h - 1)).toBeLessThanOrEqual(BREATH + 1e-12)
      for (const p of [FORM_TO, 0.9, 1]) {
        for (const now of [0, 1234, 98765]) {
          const at = stickAt(s, p, now)
          expect(at.mix).toBe(1)
          expect(at.rect).toEqual(s.end)
        }
      }
    }
  })

  it('the field breathes ±8 % over four seconds, only in the field: from 0.30 a frame does not depend on the clock', () => {
    expect([breathLife(0), breathLife(0.2), breathLife(0.25), breathLife(0.3), breathLife(0.6)]).toEqual([1, 1, expect.closeTo(0.5, 9), 0, 0])
    const s = markSticks(markLayout(646, 504))[17]!
    const hs = Array.from({ length: 41 }, (_, i) => stickAt(s, 0, i * 100).rect.h / s.start.h)
    expect(Math.max(...hs) - Math.min(...hs), 'it breathes').toBeGreaterThan(0.1)
    expect(near(stickAt(s, 0, 0).rect.h, stickAt(s, 0, 4000).rect.h, 1e-9), 'a four-second loop').toBe(true)
    for (const p of [0.3, 0.42, 0.6, 0.8]) expect(stickAt(s, p, 0), `p ${p}`).toEqual(stickAt(s, p, 3210))
  })

  it('a frame is a pure function of p: scrolled forward and back, the same frame — the mark comes apart', () => {
    const sticks = markSticks(markLayout(646, 504))
    const frame = (p: number) => sticks.map((s) => stickAt(s, p, 500))
    const way = [0, 0.3, 0.4, 0.5, 0.6, 0.7, 0.85, 1]
    const there = way.map(frame)
    const back = [...way].reverse().map(frame).reverse()
    expect(back).toEqual(there)
    expect(frame(0).some((f) => f.mix > 0), 'at the top nothing is white').toBe(false)
  })

  it('the sticks move in straight lines: x, y, width and height share one eased progress', () => {
    const s = markSticks(markLayout(646, 504))[40]!
    for (const p of [0.35, 0.5, 0.65]) {
      const { rect, mix } = stickAt(s, p, 0)
      const t = mix
      if (t <= 0 || t >= 1) continue
      expect(near((rect.x - s.start.x) / (s.end.x - s.start.x), t, 1e-9)).toBe(true)
      expect(near((rect.w - s.start.w) / (s.end.w - s.start.w), t, 1e-9)).toBe(true)
    }
  })

  it('the phases: field under 0.30, forming to 0.85, then the mark', () => {
    expect([0, 0.29, 0.3, 0.6, 0.85, 0.86, 1].map(closingPhase)).toEqual(['field', 'field', 'forming', 'forming', 'forming', 'mark', 'mark'])
  })
})
