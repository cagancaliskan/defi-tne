/* The closing's matrix — the chart that writes the name (lib/landing/closing-matrix.ts, painted by
   components/landing/closing-matrix.tsx; the landing rebuild, part 5f, 17 Oct 2026, lane L5F-CLOSE). The founder, of
   part 5e's pixel field: "make it automatically repeating animation which represents the trading graphs but writing
   exchangeof.ai with themselves" — and no pointer response.

   Held:
     · THE GRID: the step is clamp(width / 170, 4, 9), the cell two thirds of it; the columns and rows at 390, 768,
       1000, 1280, 1440 and 1920 px (their bands), never over 14 000 cells (coarsened past it); the lockup's x-height
       nine cells from 1000 to 1440;
     · THE LOCKUP: the source file (same origin, 400 × 49, the header's own paths inside a 40-unit margin); `fitLockup`
       contains and centres it; `coverageFromRgba` is luminance × alpha; `maskFromCoverage` lights a cell at 0.5 and
       lists each column's lit rows bottom-up;
     · THE WALK: seeded and deterministic, starting mid-band, never more than one cell a column, held to
       [2, rows − 2], pulled back toward the middle, its UP flag the sign of its move;
     · THE TIMELINE: CHART 5 000 → WRITE 1 600 → HOLD 3 500 → DISSOLVE 1 200, cycleMs 11 300, phaseAt periodic and
       monotone within a cycle; the left-to-right stagger;
     · THE PAIRING: a 3-cell bar into a 2-cell letter column — two cells travel and one shrinks; a short bar — the
       spare letter cells grow; t = 0 is the chart and t = 1 the lockup, the ink going to white with the move;
     · THE INKS: `--up`, `--landing-stage-4` (body), `--landing-stage-3` (cap), `--landing-stage-1` (white) — never a
       red or `--down` token;
     · THE PAINTER (its source): a client component with ONE requestAnimationFrame loop gated by an
       IntersectionObserver and `visibilitychange`, clocked by the frames' own timestamps (no ambient clock), no pointer,
       touch or scroll listener, no `motion`, its canvas in an `aria-hidden` box with no role and no chart attribute. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import * as m from '@/lib/landing/closing-matrix'

const ROOT = join(__dirname, '..', '..', '..')
/** A source file with its comments blanked. */
const source = (...path: string[]) =>
  readFileSync(join(ROOT, ...path), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')

/** The band a window gets: `max(300px, 52svh)` below md, `max(340px, 56svh)` from it. */
const bandOf = (width: number, height: number) => (width >= 768 ? Math.max(340, height * 0.56) : Math.max(300, height * 0.52))

describe('the grid: 170 columns across the band, between 4 and 9 px, never over 14 000 cells', () => {
  it('the step follows the band\'s width, the cell is two thirds of it and the gap the rest', () => {
    expect([m.MATRIX_COLUMNS, m.STEP_MIN, m.STEP_MAX, m.MAX_CELLS, m.DPR_CAP]).toEqual([170, 4, 9, 14_000, 1.5])
    expect(m.matrixStep(1440)).toBeCloseTo(8.4706, 4)
    expect(m.matrixStep(1000)).toBeCloseTo(5.8824, 4)
    expect(m.matrixStep(1530)).toBe(9)
    expect(m.matrixStep(2560)).toBe(9)
    expect(m.matrixStep(680)).toBe(4)
    expect(m.matrixStep(390)).toBe(4)
    expect(m.matrixStep(0)).toBe(4)
    for (const w of [390, 768, 1000, 1280, 1440, 1920]) {
      const g = m.matrixGrid(w, 400)
      expect(g.cell, `${w}`).toBeCloseTo((g.step * 2) / 3, 9)
      expect(g.cell + g.gap, `${w}: the cell and the gap add up to the step`).toBeCloseTo(g.step, 9)
    }
  })

  it('the arithmetic at six windows — columns, rows, cells and the lockup\'s x-height', () => {
    const table: [number, number, number, number, number, number, number][] = [
      // window, step (to the thousandth), cols, rows, cells, x-height (cells, to the hundredth)
      [1920, 1080, 9.176, 210, 66, 13_860, 11.17],
      [1440, 900, 8.471, 170, 60, 10_200, 9.04],
      [1280, 800, 7.529, 170, 60, 10_200, 9.04],
      [1000, 540, 5.882, 170, 58, 9_860, 9.04],
      [768, 1024, 5.666, 136, 102, 13_872, 7.24],
      [390, 844, 4, 98, 110, 10_780, 5.21],
    ]
    for (const [w, vh, step, cols, rows, cells, xh] of table) {
      const g = m.matrixGrid(w, bandOf(w, vh))
      const fit = m.fitLockup(g.cols, g.rows)
      expect([Math.round(g.step * 1000) / 1000, g.cols, g.rows, g.cols * g.rows, Math.round(m.LOCKUP_X_HEIGHT * fit.scale * 100) / 100], `${w} × ${vh}`).toEqual([step, cols, rows, cells, xh])
      expect(g.cols * g.rows, `${w}: within the frame's budget`).toBeLessThanOrEqual(m.MAX_CELLS)
      if (w >= 1000 && w <= 1440) expect(m.LOCKUP_X_HEIGHT * fit.scale, `${w}: the letters read`).toBeGreaterThanOrEqual(9)
    }
  })

  it('over 14 000 cells the step coarsens until the grid fits; a column count of exactly 170 stays 170', () => {
    // 1920 × 1080 at step 9 is 214 × 68 = 14 552: coarsened.
    expect(Math.ceil(1920 / 9) * Math.ceil(604.8 / 9)).toBeGreaterThan(m.MAX_CELLS)
    for (const [w, h] of [[1920, 604.8], [2560, 806.4], [768, 573.44], [3840, 1200], [600, 2000]] as const) {
      const g = m.matrixGrid(w, h)
      expect(g.cols * g.rows, `${w} × ${h}`).toBeLessThanOrEqual(m.MAX_CELLS)
      expect(g.step, `${w} × ${h}: only ever coarser`).toBeGreaterThanOrEqual(m.matrixStep(w))
    }
    expect(m.matrixGrid(1000, 340).cols, '1000 / (1000 / 170) is 170, not 171').toBe(170)
    expect(m.matrixGrid(0, 0)).toMatchObject({ cols: 1, rows: 1 })
  })
})

describe('the lockup: the source, its fit, and its cells', () => {
  it('the source is the header\'s white lockup with a 40-unit margin each side: same origin, 400 × 49, a viewBox', () => {
    expect(m.LOCKUP_SRC).toBe('/brand/lockup-open-field.svg')
    expect(m.LOCKUP_SRC.startsWith('/') && !m.LOCKUP_SRC.startsWith('//'), 'same origin').toBe(true)
    expect(m.LOCKUP_SIZE).toEqual({ width: 400, height: 49 })
    expect(m.LOCKUP_X_HEIGHT).toBe(21.28)
    const file = join(ROOT, 'public', ...m.LOCKUP_SRC.split('/').filter(Boolean))
    expect(existsSync(file)).toBe(true)
    const svg = readFileSync(file, 'utf8')
    const root = /<svg\b[^>]*>/.exec(svg)![0]
    expect(root).toContain('width="400"')
    expect(root).toContain('height="49"')
    expect(root).toContain('viewBox="0 0 400 49"')
    expect([...new Set([...svg.matchAll(/fill="(#[0-9A-Fa-f]{6})"/g)].map((x) => x[1]!.toUpperCase()))], 'white on transparent: full coverage').toEqual(['#FAFAFA'])
    const paths = (s: string) => [...s.matchAll(/<path d="([^"]+)"/g)].map((x) => x[1])
    expect(paths(svg), 'the header\'s own paths').toEqual(paths(readFileSync(join(ROOT, 'public', 'brand', 'lockup-open-white.svg'), 'utf8')))
    expect(svg).toContain('<g transform="translate(40 0)">')
  })

  it('fitLockup contains and centres it: across the width on the band, the lockup itself 80 % of it', () => {
    const band = m.fitLockup(170, 58)
    expect(band.scale).toBeCloseTo(170 / 400, 9)
    expect(band.x).toBeCloseTo(0, 9)
    expect(band.width).toBeCloseTo(170, 9)
    expect(band.height).toBeCloseTo(20.825, 6)
    expect(band.y).toBeCloseTo((58 - 20.825) / 2, 6)
    expect((320 * band.scale) / 170, 'the lockup between its margins').toBeCloseTo(0.8, 9)
    // A grid more than 400 / 49 times as wide as tall: fitted by its height, centred across.
    const flat = m.fitLockup(400, 20)
    expect(flat.scale).toBeCloseTo(20 / 49, 9)
    expect(flat.y).toBeCloseTo(0, 9)
    expect(flat.x).toBeCloseTo((400 - (400 * 20) / 49) / 2, 9)
  })

  it('coverage is luminance × alpha: white full, transparent and black nothing, the lockup\'s #FAFAFA nearly full', () => {
    const px = [255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 0, 255, 250, 250, 250, 255, 255, 255, 255, 128]
    const cov = m.coverageFromRgba(px, 5, 1)
    expect(cov[0]).toBeCloseTo(1, 4)
    expect(cov[1]).toBe(0)
    expect(cov[2]).toBe(0)
    expect(cov[3]).toBeCloseTo(250 / 255, 4)
    expect(cov[4]).toBeCloseTo(128 / 255, 4)
  })

  it('maskFromCoverage lights a cell at 0.5 and lists each column\'s lit rows bottom-up', () => {
    // 3 columns × 4 rows, row-major: column 0 all lit, column 1 around the threshold, column 2 dark.
    const cov = new Float32Array([
      1, 0.49, 0,
      1, 0.5, 0.1,
      1, 0.51, 0.2,
      1, 0, 0.49,
    ])
    const mask = m.maskFromCoverage(cov, 3, 4)
    expect(m.MASK_THRESHOLD).toBe(0.5)
    expect(mask.columns).toEqual([[3, 2, 1, 0], [2, 1], []])
    expect(mask.count).toBe(6)
    expect(Array.from(mask.lit)).toEqual([1, 0, 0, 1, 1, 0, 1, 1, 0, 1, 0, 0])
  })
})

describe('the chart: a seeded, bounded, price-like walk, one bar a column', () => {
  it('seeded and deterministic: the same seed, the same chart; another seed, another chart', () => {
    const a = m.walkHeights(58, 400)
    expect(m.walkHeights(58, 400)).toEqual(a)
    expect(m.walkHeights(58, 400, m.WALK_SEED + 1)).not.toEqual(a)
    const next = m.createWalk(58)
    expect(Array.from({ length: 400 }, () => next())).toEqual(a)
    expect(m.seeded(7)()).toBe(m.seeded(7)())
  })

  it.each([10, 58, 60, 110])('rows %i: starts mid-band, held to [2, rows − 2], one cell a column at most, its UP the sign of its move', (rows) => {
    const walk = m.walkHeights(rows, 6_000)
    const mid = (2 + rows - 2) / 2
    expect(Math.abs(walk[0]!.height - mid), 'starts at the middle').toBeLessThanOrEqual(1)
    let prev = Math.round(mid)
    for (const [i, p] of walk.entries()) {
      expect(p.height, `${i}`).toBeGreaterThanOrEqual(2)
      expect(p.height, `${i}`).toBeLessThanOrEqual(rows - 2)
      expect(Math.abs(p.height - prev), `${i}: one cell at most`).toBeLessThanOrEqual(1)
      if (p.up) expect(p.height, `${i}: a rise never lowers the bar`).toBeGreaterThanOrEqual(prev)
      else expect(p.height, `${i}: a fall never raises it`).toBeLessThanOrEqual(prev)
      prev = p.height
    }
  })

  it('price-like: it rises and falls in runs, about half of each, and keeps near the middle of the band', () => {
    const rows = 58
    const walk = m.walkHeights(rows, 6_000)
    const ups = walk.filter((p) => p.up).length / walk.length
    expect(ups).toBeGreaterThan(0.35)
    expect(ups).toBeLessThan(0.65)
    let runs = 1
    for (let i = 1; i < walk.length; i++) if (walk[i]!.up !== walk[i - 1]!.up) runs++
    expect(walk.length / runs, 'runs, not noise: a run averages several columns').toBeGreaterThan(3)
    const heights = walk.map((p) => p.height)
    const reach = rows * m.WALK_REACH
    expect(Math.min(...heights), 'it moves').toBeLessThan(rows / 2 - reach / 2)
    expect(Math.max(...heights)).toBeGreaterThan(rows / 2 + reach / 2)
    const near = heights.filter((h) => Math.abs(h - rows / 2) <= 1.5 * reach).length / heights.length
    expect(near, 'pulled back toward the middle').toBeGreaterThan(0.95)
    // One window of the tape (170 columns) shows a chart, not a flat line.
    const window = heights.slice(600, 770)
    expect(Math.max(...window) - Math.min(...window)).toBeGreaterThanOrEqual(8)
  })

  it('a bar is its rows bottom-up from the band\'s foot; up bars are the green, a grey bar\'s top cell its cap', () => {
    expect(m.barRows(3, 58)).toEqual([57, 56, 55])
    expect(m.barRows(0, 58)).toEqual([])
    expect(m.barRows(80, 4)).toEqual([3, 2, 1, 0])
    expect([0, 1, 2].map((i) => m.barInk(true, i, 3))).toEqual(['up', 'up', 'up'])
    expect([0, 1, 2].map((i) => m.barInk(false, i, 3))).toEqual(['body', 'body', 'cap'])
  })
})

describe('the loop: chart → write → hold → dissolve, 11.3 s, forever', () => {
  it('the durations and the cycle', () => {
    expect([m.TICK_MS, m.CHART_MS, m.WRITE_MS, m.HOLD_MS, m.DISSOLVE_MS, m.STAGGER]).toEqual([90, 5_000, 1_600, 3_500, 1_200, 0.35])
    expect(m.PHASES).toEqual(['chart', 'write', 'hold', 'dissolve'])
    expect(m.cycleMs).toBe(11_300)
    expect(Object.values(m.PHASE_MS).reduce((a, b) => a + b, 0)).toBe(m.cycleMs)
  })

  it('phaseAt: the phase and how far into it, at the edges', () => {
    expect(m.phaseAt(0)).toEqual({ phase: 'chart', t: 0 })
    expect(m.phaseAt(-50), 'before the reach: the chart').toEqual({ phase: 'chart', t: 0 })
    expect(m.phaseAt(2_500)).toEqual({ phase: 'chart', t: 0.5 })
    expect(m.phaseAt(4_999).phase).toBe('chart')
    expect(m.phaseAt(5_000)).toEqual({ phase: 'write', t: 0 })
    expect(m.phaseAt(5_800)).toEqual({ phase: 'write', t: 0.5 })
    expect(m.phaseAt(6_600)).toEqual({ phase: 'hold', t: 0 })
    expect(m.phaseAt(10_100)).toEqual({ phase: 'dissolve', t: 0 })
    expect(m.phaseAt(11_299).phase).toBe('dissolve')
    expect(m.phaseAt(11_300)).toEqual({ phase: 'chart', t: 0 })
  })

  it('phaseAt is periodic, and monotone within a cycle', () => {
    for (let x = 0; x < m.cycleMs; x += 37) {
      const a = m.phaseAt(x)
      for (const k of [1, 2, 7]) {
        const b = m.phaseAt(x + k * m.cycleMs)
        expect(b.phase, `${x} + ${k} cycles`).toBe(a.phase)
        expect(b.t).toBeCloseTo(a.t, 9)
      }
    }
    let prev = { i: 0, t: 0 }
    for (let x = 0; x < m.cycleMs; x += 10) {
      const p = m.phaseAt(x)
      const i = m.PHASES.indexOf(p.phase)
      expect(i > prev.i || (i === prev.i && p.t >= prev.t), `${x}`).toBe(true)
      expect(p.t).toBeGreaterThanOrEqual(0)
      expect(p.t).toBeLessThan(1)
      prev = { i, t: p.t }
    }
  })

  it('the stagger: the name writes left to right, each column moving over 65 % of the phase; the dissolve the same way', () => {
    const cols = 170
    expect(m.columnProgress(0, 0, cols)).toBe(0)
    expect(m.columnProgress(0.65, 0, cols), 'the first column done at 65 %').toBe(1)
    expect(m.columnProgress(0.35, cols - 1, cols), 'the last column barely started').toBeLessThan(0.01)
    expect(m.columnProgress(1, cols - 1, cols)).toBe(1)
    for (const c of [0, 50, 169]) {
      expect(m.columnMorph('chart', 0.7, c, cols)).toBe(0)
      expect(m.columnMorph('hold', 0.2, c, cols)).toBe(1)
      expect(m.columnMorph('write', 0, c, cols)).toBe(0)
      expect(m.columnMorph('write', 1, c, cols)).toBe(1)
      expect(m.columnMorph('dissolve', 0, c, cols)).toBe(1)
      expect(m.columnMorph('dissolve', 1, c, cols)).toBe(0)
    }
    // Mid-write, the left columns are further along than the right.
    expect(m.columnMorph('write', 0.5, 10, cols)).toBeGreaterThan(m.columnMorph('write', 0.5, 160, cols))
    // Mid-dissolve, the left columns are back to the chart first.
    expect(m.columnMorph('dissolve', 0.5, 10, cols)).toBeLessThan(m.columnMorph('dissolve', 0.5, 160, cols))
    // In-out cubic.
    expect([m.easeInOutCubic(0), m.easeInOutCubic(0.25), m.easeInOutCubic(0.5), m.easeInOutCubic(1)]).toEqual([0, 0.0625, 0.5, 1])
  })
})

describe('the pairing: the bar\'s cells travel into the letters, bottom-up', () => {
  const at = (a: number[], b: number[], t: number) => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => m.cellAt(i, a, b, t))

  it('a 3-cell bar into a 2-cell letter column: two cells travel, one shrinks where it stands', () => {
    const bar = m.barRows(3, 58) // [57, 56, 55]
    const letters = [30, 29]
    const start = at(bar, letters, 0)
    expect(start.map((c) => c!.from)).toEqual(['pair', 'pair', 'bar'])
    expect(start.map((c) => [c!.row, c!.scale, c!.white]), 't = 0 is the chart').toEqual([
      [57, 1, 0],
      [56, 1, 0],
      [55, 1, 0],
    ])
    const end = at(bar, letters, 1)
    expect(end.map((c) => [c!.row, c!.scale, c!.white]), 't = 1 is the lockup: the spare cell gone').toEqual([
      [30, 1, 1],
      [29, 1, 1],
      [55, 0, 0],
    ])
    const mid = at(bar, letters, 0.5)
    expect(mid[0]!.row, 'halfway, eased').toBe(43.5)
    expect(mid[2]!.scale).toBe(0.5)
    expect(mid.filter((c) => c!.from === 'pair')).toHaveLength(2)
    expect(mid.filter((c) => c!.from === 'bar')).toHaveLength(1)
  })

  it('a short bar under a tall letter: the spare letter cells grow, white, where they stand', () => {
    const start = at([57], [30, 29, 28], 0)
    expect(start.map((c) => [c!.from, c!.row, c!.scale, c!.white])).toEqual([
      ['pair', 57, 1, 0],
      ['mask', 29, 0, 1],
      ['mask', 28, 0, 1],
    ])
    const end = at([57], [30, 29, 28], 1)
    expect(end.map((c) => [c!.row, c!.scale])).toEqual([
      [30, 1],
      [29, 1],
      [28, 1],
    ])
    expect(m.cellAt(3, [57], [30, 29, 28], 0.5), 'past both lists').toBeNull()
    expect(m.cellAt(0, [], [], 0.5)).toBeNull()
  })

  it('the painter\'s scratch cell is written in place', () => {
    const out: m.MorphCell = { row: 0, scale: 0, white: 0, from: 'pair' }
    expect(m.cellAt(0, [57], [30], 1, out)).toBe(out)
    expect(out).toEqual({ row: 30, scale: 1, white: 1, from: 'pair' })
  })
})

describe('the inks: the hero\'s green and the stage\'s neutrals, never red', () => {
  it('up is `--up`, the grey bar `--landing-stage-4` with a `--landing-stage-3` cap, the lockup `--landing-stage-1`', () => {
    expect(m.MATRIX_INKS).toEqual({ up: '--up', body: '--landing-stage-4', cap: '--landing-stage-3', ink: '--landing-stage-1' })
    expect(Object.values(m.MATRIX_INKS).join(' ')).not.toMatch(/--down|--destructive|red|--signal/)
  })

  it('the stage inks are neutrals (chroma 0) written once on :root; `--up` is a green in every palette', () => {
    const css = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const token of [m.MATRIX_INKS.body, m.MATRIX_INKS.cap, m.MATRIX_INKS.ink]) {
      const defs = [...css.matchAll(new RegExp(`${token}:\\s*([^;]+);`, 'g'))].map((x) => x[1]!.trim())
      expect(defs, `${token} is written once`).toHaveLength(1)
      expect(defs[0], `${token} is a neutral`).toMatch(/^oklch\([\d.]+ 0 0\)$/)
    }
    const ups = [...css.matchAll(/--up:\s*oklch\(([\d.]+) ([\d.]+) ([\d.]+)\);/g)].map((x) => Number(x[3]))
    expect(ups.length).toBeGreaterThan(0)
    for (const hue of ups) expect(hue, 'a green hue').toBeGreaterThanOrEqual(130)
  })

  it('the painter reads only these tokens: no `--down`, no hex, no named or literal colour', () => {
    const src = source('components', 'landing', 'closing-matrix.tsx')
    expect(src).not.toMatch(/--down|--destructive|#[0-9a-fA-F]{3,8}\b|'(?:red|green|white|black)'|rgba?\(\d/)
    expect(source('lib', 'landing', 'closing-matrix.ts')).not.toMatch(/--down|--destructive/)
  })
})

describe('the painter (components/landing/closing-matrix.tsx): one loop, on screen only, no pointer', () => {
  const src = source('components', 'landing', 'closing-matrix.tsx')

  it('a client component that answers nothing: no pointer, mouse, touch, wheel or scroll listener', () => {
    expect(src).toMatch(/^'use client'/)
    expect(src).not.toMatch(/\bon(?:Pointer|Mouse|Touch|Wheel|Scroll)\w*=|addEventListener\(\s*'(?:pointer|mouse|touch|wheel|scroll)/)
    expect(src).not.toMatch(/scrollY|getBoundingClientRect/)
  })

  it('ONE requestAnimationFrame loop, gated by an IntersectionObserver and visibilitychange, clocked by the frames', () => {
    expect([...src.matchAll(/requestAnimationFrame\(tick\)/g)]).toHaveLength(2) // the start and the loop's own next frame
    expect(src).toContain("document.addEventListener('visibilitychange', visibility)")
    expect(src).toContain("document.visibilityState === 'visible'")
    expect(src).toMatch(/new IntersectionObserver\(\s*\(entries\) => \{\s*onScreen = entries\.some\(\(e\) => e\.isIntersecting\)/)
    expect(src, 'no ambient clock: the frames\' own timestamps').not.toMatch(/performance\.now|Date\.now|new Date\b|setInterval|setTimeout/)
    expect(src).toContain('Math.min(MAX_FRAME_MS, Math.max(0, now - last))')
    expect(src).toContain('new ResizeObserver(measure)')
    expect(src).toContain('Math.min(DPR_CAP, window.devicePixelRatio || 1)')
  })

  it('mounted on the reach (the how and who sections\' line), at once under reduced motion; still = no loop', () => {
    expect(src).toContain('const live = browser && (isReached || still)')
    expect(src, 'the canvas is the browser\'s only: false in the server\'s markup').toMatch(/useSyncExternalStore\(\s*subscribeNothing,\s*\(\) => true,\s*\(\) => false,?\s*\)/)
    expect(src).toContain('{ rootMargin: LIT_ROOT_MARGIN, threshold: 0 }')
    expect(src).toContain('entries.some(reached)')
    expect(src).toContain("const running = () => !still && onScreen && document.visibilityState === 'visible'")
    expect(src).toContain("show(still ? 'still' : 'chart')")
  })

  it('a decoration: the canvas in an aria-hidden box, no role, no name, no chart attribute; no motion import', () => {
    expect(src).toContain('<div className="absolute inset-0" aria-hidden="true">')
    expect(src).toContain('<canvas ref={canvas} className="block size-full" />')
    expect(src).not.toMatch(/role=|aria-label|data-chart|data-landing-figure/)
    expect(src).not.toMatch(/from 'motion|from 'framer-motion/)
    expect(src).toContain('className="relative h-full w-full landing-band-fade" data-landing-closing-canvas=""')
  })
})
