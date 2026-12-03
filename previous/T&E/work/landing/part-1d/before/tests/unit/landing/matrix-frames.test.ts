/* matrixFrames() — the price index as frames for the hero's LED dot matrix (lib/landing/matrix-frames.ts; the
   landing rebuild, part 1c, 16 Oct 2026). Pinned here: the resampling (one column a day, the average of its
   bucket), the heights (the drawn columns' own low..high, a floor of one lit pixel, a flat series at half height),
   the pixels (lit from the bottom, the top one at full brightness, the rest at BODY), and the draw-in (frame k
   lights the first ⌈k / drawInFrames · cols⌉ columns; frame 0 is empty; `final` is the last frame). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { BODY, columnHeights, matrixFrames, resample, TOP, type Frame } from '@/lib/landing/matrix-frames'

const ROOT = join(__dirname, '..', '..', '..')

/** How many pixels of column `c` are lit, and the brightness of each from the top down. */
function column(frame: Frame, c: number): number[] {
  return frame.map((row) => row[c]!).filter((v) => v > 0)
}
const litColumns = (frame: Frame) => frame[0]!.map((_, c) => column(frame, c).length > 0).filter(Boolean).length

describe('resample — one column a day, the average of its bucket', () => {
  it('averages buckets when the series is longer than the field', () => {
    expect(resample([1, 3, 5, 7], 2)).toEqual([2, 6])
    expect(resample([1, 2, 3, 4, 5, 6], 3)).toEqual([1.5, 3.5, 5.5])
  })

  it('stretches a series shorter than the field instead of padding it', () => {
    expect(resample([1, 9], 4)).toEqual([1, 1, 9, 9])
  })

  it('keeps every bucket non-empty and the length the field asks for', () => {
    const out = resample(Array.from({ length: 120 }, (_, i) => i), 92)
    expect(out).toHaveLength(92)
    expect(out.every((v) => Number.isFinite(v))).toBe(true)
  })

  it('draws nothing from nothing', () => {
    expect(resample([], 10)).toEqual([])
    expect(resample([1, 2], 0)).toEqual([])
  })
})

describe('columnHeights — the series\' own low..high, never less than one pixel', () => {
  it('the lowest column is one pixel, the highest the whole field', () => {
    const h = columnHeights([10, 20, 30, 40, 50], 24, 5)
    expect(h[0]).toBe(1)
    expect(h[4]).toBe(24)
    expect(h).toEqual([...h].sort((a, b) => a - b))
  })

  it('a flat series stands at half height', () => {
    expect(columnHeights([5, 5, 5], 24, 3)).toEqual([12, 12, 12])
  })
})

describe('matrixFrames — the shapes, the pixels and the draw-in', () => {
  const values = [3, 1, 4, 1, 5, 9, 2, 6, 5, 3]
  const rows = 8
  const cols = 10
  const drawInFrames = 5
  const { frames, final } = matrixFrames({ values, rows, cols, drawInFrames })

  it('one frame more than the draw-in (the empty field first), each rows × cols', () => {
    expect(frames).toHaveLength(drawInFrames + 1)
    for (const f of [...frames, final]) {
      expect(f).toHaveLength(rows)
      for (const row of f) expect(row).toHaveLength(cols)
    }
  })

  it('final IS the last frame, and frame 0 is the empty field', () => {
    expect(final).toBe(frames[frames.length - 1])
    expect(frames[frames.length - 1]).toEqual(final)
    expect(frames[0]!.flat().every((v) => v === 0)).toBe(true)
  })

  it('frame k lights the first ⌈k / drawInFrames · cols⌉ columns', () => {
    frames.forEach((f, k) => expect(litColumns(f), `frame ${k}`).toBe(Math.ceil((k / drawInFrames) * cols)))
  })

  it('every column is lit from the bottom, its top pixel at TOP and the rest at BODY', () => {
    const heights = columnHeights(values, rows, cols)
    for (let c = 0; c < cols; c++) {
      const lit = final.map((row) => row[c]!)
      const h = heights[c]!
      expect(lit.slice(0, rows - h).every((v) => v === 0), `column ${c}: dark above its level`).toBe(true)
      expect(lit[rows - h], `column ${c}: the top pixel`).toBe(TOP)
      expect(lit.slice(rows - h + 1).every((v) => v === BODY), `column ${c}: the body`).toBe(true)
    }
    expect(TOP).toBe(1)
    expect(BODY, 'not above 0.5: the catalog glows only what is above it, so only the cap glows').toBe(0.5)
  })

  it('the lowest day still draws one pixel; the highest fills the field', () => {
    const counts = Array.from({ length: cols }, (_, c) => column(final, c).length)
    expect(Math.min(...counts)).toBe(1)
    expect(Math.max(...counts)).toBe(rows)
  })

  it('no draw-in: one frame, the still', () => {
    const still = matrixFrames({ values, rows, cols, drawInFrames: 0 })
    expect(still.frames).toEqual([still.final])
  })
})

describe('the hero\'s own series (the frozen sample, OpenAI GC)', () => {
  it('120 days draw a full field at 1440 (92 columns) and at 390 (45 columns)', () => {
    const sample = JSON.parse(readFileSync(join(ROOT, 'lib', 'landing', 'sample.json'), 'utf8')) as { series: { code: string; history: { value: string }[] }[] }
    const series = sample.series.find((s) => s.code === 'TE.openai_gc.us-east.D2.6-12')!
    const values = series.history.map((p) => Number(p.value))
    expect(values.length).toBe(120)
    for (const c of [92, 45]) {
      const { frames, final } = matrixFrames({ values, rows: 24, cols: c, drawInFrames: 48 })
      expect(frames).toHaveLength(49)
      expect(litColumns(final)).toBe(c)
    }
  })
})
