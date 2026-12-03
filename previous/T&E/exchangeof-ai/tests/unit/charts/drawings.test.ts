/* Spec §3.3.7 / §8.1 — the drawing tools (components/charts/technical/drawings/**). Pins:
   anchors are days and prices, so they survive an interval change (a day lands on the bucket that
   holds it and comes back to itself); snap takes the day's published value; the right-margin
   `dx` is bounded; hit-testing measures what is drawn; a note is capped at 280 characters and
   plain text; Fibonacci levels are the constants; a move keeps prices decimal; the measure counts
   calendar days and published steps; every tool has its word, its clicks and its group. */
import { describe, expect, it } from 'vitest'
import { DrawingZ, LAYOUT_LIMITS, LayoutV1, type Drawing } from '@/lib/charts/layout-schema'
import { RIGHT_OFFSET } from '@/lib/charts/types'
import {
  FIB_EXT_LEVELS,
  FIB_LEVELS,
  anchorAt,
  axisPricesOf,
  distanceTo,
  distToSeg,
  extend,
  handleAt,
  handlesOf,
  logicalOf,
  measureFacts,
  measureShapes,
  moveDrawing,
  setHandle,
  shapesOf,
  slotOfDay,
  type Frame,
  type Shape,
  type SlotAxis,
  type Words,
} from '@/components/charts/technical/drawings/geometry'
import { CLICKS, EXTENDABLE, LABELLED, TOOLS, TOOL_GROUPS, TOOL_SHORTCUT, TOOL_WORD, dayOf, defaultStyle, drawingFrom, nextDrawingId } from '@/components/charts/technical/drawings/tools'
import { TOOL_KEYS } from '@/components/charts/technical/keys'
import { anchorOfPoint, buildModel, snapPrice, untransformer, type ModelInput } from '@/components/charts/technical/model'
import { dec } from '@/domain/decimal'
import { run } from './fixtures'
import { TODAY, storyPayload } from './story'

const STYLE = { w: 1, dash: 'solid', ink: 'fg' } as const

/** A frame where slot i sits at x = 10·i and price p at y = 1000 − 10·p (so up is up). */
function frame(axis: SlotAxis, width = 400, height = 300): Frame {
  return { x: (a) => logicalOf(axis, a) * 10, y: (p) => 1000 - Number(p) * 10, width, height }
}
const WORDS: Words = { price: (p) => `$${p}`, level: (l) => `${Number(l) * 100}%`, readout: () => 'R' }
const segs = (shapes: Shape[]) => shapes.filter((s): s is Extract<Shape, { k: 'seg' }> => s.k === 'seg')

describe('the tools (spec §3.3.7 table)', () => {
  it('thirteen saved tools in five groups, plus the transient Measure, each with its word and clicks', () => {
    expect(TOOL_GROUPS.map((g) => g.id)).toEqual(['lines', 'fib', 'shapes', 'notes', 'measure'])
    expect(TOOLS).toHaveLength(14)
    expect(TOOLS.filter((t) => t !== 'measure')).toHaveLength(13)
    expect(TOOL_GROUPS.find((g) => g.id === 'lines')!.tools.map((t) => CLICKS[t])).toEqual([2, 2, 2, 1, 1, 1, 3])
    expect(['fib', 'fibExt', 'rect', 'note', 'arrow', 'measure', 'range'].map((t) => CLICKS[t as keyof typeof CLICKS])).toEqual([2, 3, 2, 1, 2, 2, 2])
    for (const t of TOOLS) expect(TOOL_WORD[t]).toMatch(/^draw\./)
    expect(TOOL_WORD.range).toBe('draw.dateRange')
  })

  it('every Alt shortcut a tooltip shows is one the keyboard map acts on, and the other way round', () => {
    const fromKeys = Object.entries(TOOL_KEYS).map(([code, tool]) => [tool, `Alt+${code.slice(3)}`])
    expect(Object.entries(TOOL_SHORTCUT).sort()).toEqual(fromKeys.sort())
  })

  it('a finished tool is a drawing the stored schema accepts; ids are deterministic', () => {
    const a = { t: '2026-09-01', p: '100' }
    const b = { t: '2026-09-10', p: '104.5' }
    const c = { t: '2026-09-15', p: '102' }
    for (const kind of TOOLS) {
      if (kind === 'measure') continue
      const d = drawingFrom(kind, [a, b, c].slice(0, CLICKS[kind]), nextDrawingId(kind, []), defaultStyle(kind), 'A note')
      expect(DrawingZ.safeParse(d).success, kind).toBe(true)
    }
    expect(nextDrawingId('trend', [{ id: 'hline3' }, { id: 'note1' }])).toBe('trend4')
    expect(dayOf(drawingFrom('hline', [a], 'h', STYLE))).toBeNull()
    expect(dayOf(drawingFrom('vline', [b], 'v', STYLE))).toBe('2026-09-10')
  })

  it('ink is foreground or muted only, never amber or a direction; horizontal levels print their price by default', () => {
    for (const kind of TOOLS) {
      if (kind === 'measure') continue
      expect(['fg', 'muted']).toContain(defaultStyle(kind).ink)
    }
    expect(defaultStyle('hline').labels).toBe(true)
    expect(defaultStyle('fib').labels).toBe(true)
    expect(defaultStyle('trend').labels).toBeUndefined()
    expect(DrawingZ.safeParse({ ...drawingFrom('trend', [{ t: '2026-09-01', p: '1' }, { t: '2026-09-02', p: '2' }], 't', STYLE), style: { ...STYLE, ink: 'signal' } }).success).toBe(false)
    expect([...EXTENDABLE].every((k) => !['ray', 'extended', 'hline', 'vline'].includes(k))).toBe(true)
    expect(LABELLED.has('note')).toBe(false)
  })
})

describe('the slot axis: anchors are days, and survive an interval change', () => {
  // Two weeks of daily points; Week buckets start on Mondays.
  const primary = { ...storyPayload(), points: run('2026-09-07', ['10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23']), events: [], spans: [] }
  const model = (interval: 'day' | 'week', compare: ModelInput['compare'] = []) =>
    buildModel({ primary, compare, today: TODAY, state: { type: 'line', interval, scale: 'auto', baseRange: 'all', indicators: [], overlays: { listRate: false } } })

  it('at Day a published day is its own slot; at Week it lands on the bucket that holds it; back at Day, on itself', () => {
    const day = model('day').axis
    const week = model('week').axis
    const a = { t: '2026-09-10', p: '13' }
    expect(day.times[slotOfDay(day, a.t)]).toBe('2026-09-10')
    expect(week.times[slotOfDay(week, a.t)]).toBe('2026-09-07')
    // A point placed on the Week bar stores the bucket's LAST published day, which is a day.
    const placed = anchorAt(week, 0, '13')
    expect(placed.t).toBe('2026-09-13')
    expect(day.times[slotOfDay(day, placed.t)]).toBe('2026-09-13')
    expect(slotOfDay(week, placed.t)).toBe(0)
  })

  it('a day before the first slot is the first slot; a logical position left of it is too', () => {
    const day = model('day').axis
    expect(slotOfDay(day, '2026-01-01')).toBe(0)
    expect(anchorAt(day, -3.6, '1')).toEqual({ t: '2026-09-07', p: '1' })
  })

  it('the right margin: dx counts bars past the last day and stops at RIGHT_OFFSET', () => {
    const day = model('day').axis
    const last = day.times.length - 1
    expect(anchorAt(day, last + 2.2, '5')).toEqual({ t: '2026-09-20', p: '5', dx: 2 })
    expect(anchorAt(day, last + 40, '5')).toEqual({ t: '2026-09-20', p: '5', dx: RIGHT_OFFSET })
    expect(logicalOf(day, { t: '2026-09-20', dx: 2 })).toBe(last + 2)
    // And the stored schema refuses anything further.
    const trend = drawingFrom('trend', [{ t: '2026-09-07', p: '1' }, { t: '2026-09-20', p: '2', dx: RIGHT_OFFSET + 1 }], 't', STYLE)
    expect(DrawingZ.safeParse(trend).success).toBe(false)
  })

  it('a compared series adds its own days to the axis; a drawing anchored there keeps its day', () => {
    const cmp = { ...primary, code: 'AZ-PTU-SEC', points: run('2026-09-05', ['9', '9.5']) }
    const m = model('day', [cmp])
    expect(m.slots.slice(0, 3).map((s) => [s.t, s.bar])).toEqual([
      ['2026-09-05', null],
      ['2026-09-06', null],
      ['2026-09-07', 0],
    ])
    expect(anchorAt(m.axis, 1, '9.5').t).toBe('2026-09-06')
  })
})

describe('snap (spec §3.3.7: on by default)', () => {
  const primary = { ...storyPayload(), points: run('2026-09-07', ['10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23']), events: [], spans: [] }
  const m = (type: 'line' | 'candles', scale: 'auto' | 'pct' = 'auto') =>
    buildModel({ primary, today: TODAY, state: { type, interval: type === 'candles' ? 'week' : 'day', scale, baseRange: 'all', indicators: [], overlays: { listRate: false } } })

  it('snapped, a point takes the published value of its day; unsnapped, the pointer price at two more places', () => {
    const model = m('line')
    const id = untransformer(model.scale, model.base)
    expect(anchorOfPoint(model, id, { logical: 2.3, drawn: 12.7 }, true)).toEqual({ t: '2026-09-09', p: '12' })
    expect(anchorOfPoint(model, id, { logical: 2.3, drawn: 12.7 }, false)).toEqual({ t: '2026-09-09', p: '12.7' })
    expect(anchorOfPoint(model, id, { logical: 2, drawn: null }, true)).toBeNull()
  })

  it('on candles and bars it takes the nearest of open, high, low and close', () => {
    const model = m('candles')
    // Week 1: 10…16 (o 10, h 16, l 10, c 16); week 2: 17…23.
    expect(snapPrice(model, 0, dec('11'))).toBe('10')
    expect(snapPrice(model, 1, dec('22.9'))).toBe('23')
  })

  it('on the % scale the pointer is taken back to a price before it is stored', () => {
    const model = m('line', 'pct')
    const back = untransformer(model.scale, model.base)
    // Base 10: +50 % is 15.
    expect(anchorOfPoint(model, back, { logical: 1, drawn: 50 }, false)).toEqual({ t: '2026-09-08', p: '15' })
  })

  it('in the right margin there is no bar to snap to: the pointer price stands', () => {
    const model = m('line')
    expect(anchorOfPoint(model, untransformer(model.scale, model.base), { logical: 15, drawn: 30 }, true)).toEqual({ t: '2026-09-20', p: '30', dx: 2 })
  })
})

describe('moving and reshaping keep prices decimal and days published', () => {
  const axis: SlotAxis = { times: ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04'], days: ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04'] }
  const trend = drawingFrom('trend', [{ t: '2026-09-01', p: '100.10' }, { t: '2026-09-03', p: '100.30' }], 't1', STYLE) as Extract<Drawing, { kind: 'trend' | 'ray' | 'extended' | 'rect' | 'fib' | 'arrow' | 'range' }>

  it('a body move shifts every anchor by slots and by an exact decimal price', () => {
    const moved = moveDrawing(trend, axis, 1, '0.1')
    expect(moved).toMatchObject({ a: { t: '2026-09-02', p: '100.2' }, b: { t: '2026-09-04', p: '100.4' } })
    // Past the last day it becomes dx, never a day that does not exist.
    expect(moveDrawing(trend, axis, 2, '0')).toMatchObject({ b: { t: '2026-09-04', dx: 1 } })
  })

  it('a horizontal line moves only in price, a vertical line only in time', () => {
    const h = drawingFrom('hline', [{ t: '2026-09-01', p: '5' }], 'h', STYLE)
    const v = drawingFrom('vline', [{ t: '2026-09-02', p: '5' }], 'v', STYLE)
    expect(moveDrawing(h, axis, 3, '-0.25')).toMatchObject({ p: '4.75' })
    expect(moveDrawing(v, axis, 1, '9')).toMatchObject({ t: '2026-09-03' })
    expect(moveDrawing(v, axis, 9, '0')).toMatchObject({ t: '2026-09-04' })
  })

  it('a handle moves one anchor', () => {
    expect(setHandle(trend, 'b', { t: '2026-09-04', p: '99' })).toMatchObject({ a: trend.a, b: { t: '2026-09-04', p: '99' } })
    const ch = drawingFrom('channel', [trend.a, trend.b, { t: '2026-09-02', p: '101' }], 'c', STYLE)
    expect(setHandle(ch, 'c', { t: '2026-09-04', p: '102' })).toMatchObject({ c: { t: '2026-09-04', p: '102' } })
  })
})

describe('shapes and hit-testing: what is clicked is what is drawn', () => {
  const axis: SlotAxis = { times: ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-07'], days: ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-07'] }
  const f = frame(axis)

  it('a trend line is its segment; extend left and right take it to the pane edges, by screen side', () => {
    const d = drawingFrom('trend', [{ t: '2026-09-03', p: '90' }, { t: '2026-09-02', p: '92' }], 't', STYLE)
    expect(segs(shapesOf(d, f, WORDS))[0]).toMatchObject({ a: { x: 20, y: 100 }, b: { x: 10, y: 80 } })
    const right = segs(shapesOf({ ...d, style: { ...STYLE, extR: true } }, f, WORDS))[0]!
    // a (x 20) is the right-hand end: it runs on, along the line, until it leaves the pane (here
    // through the bottom edge, y = 300); b stays.
    expect(right.a.x).toBeCloseTo(120)
    expect(right.a.y).toBeCloseTo(300)
    expect(right.b).toEqual({ x: 10, y: 80 })
  })

  it('extend() leaves the pane exactly at its edge, both ways', () => {
    const [p, q] = extend({ x: 100, y: 100 }, { x: 110, y: 90 }, true, true, 400, 300)
    expect(p.x).toBeCloseTo(0)
    expect(p.y).toBeCloseTo(200)
    expect(q.x).toBeCloseTo(200)
    expect(q.y).toBeCloseTo(0)
  })

  it('Fibonacci levels are the constants: level 0 at the second point, 1 at the first, labelled by level and, with labels on, price', () => {
    expect(FIB_LEVELS).toEqual(['0', '0.236', '0.382', '0.5', '0.618', '0.786', '1'])
    expect(FIB_EXT_LEVELS).toEqual(['0', '0.618', '1', '1.618', '2.618'])
    const d = drawingFrom('fib', [{ t: '2026-09-01', p: '90' }, { t: '2026-09-04', p: '100' }], 'f', { ...STYLE, labels: true })
    const shapes = shapesOf(d, f, WORDS)
    const levels = segs(shapes).filter((s) => s.a.y === s.b.y)
    expect(levels.map((s) => s.a.y)).toEqual([0, 23.6, 38.2, 50, 61.8, 78.6, 100].map((dy) => 1000 - (100 - dy / 10) * 10))
    const texts = shapes.filter((s) => s.k === 'text').map((s) => (s as { text: string }).text)
    expect(texts[0]).toBe('0% $100')
    expect(texts[6]).toBe('100% $90')
    expect(shapesOf({ ...d, style: STYLE }, f, WORDS).filter((s) => s.k === 'text').map((s) => (s as { text: string }).text)[3]).toBe('50%')
  })

  it('a trend-based extension projects the move a → b from c', () => {
    const d = drawingFrom('fibExt', [{ t: '2026-09-01', p: '90' }, { t: '2026-09-02', p: '100' }, { t: '2026-09-03', p: '95' }], 'e', STYLE)
    const ys = segs(shapesOf(d, f, WORDS)).filter((s) => s.s.ink === 'fg').map((s) => s.a.y)
    expect(ys).toEqual(['95', '101.18', '105', '111.18', '121.18'].map((p) => 1000 - Number(p) * 10))
  })

  it('a parallel channel: the second line through c, parallel to a → b, with a muted middle', () => {
    const d = drawingFrom('channel', [{ t: '2026-09-01', p: '90' }, { t: '2026-09-03', p: '92' }, { t: '2026-09-02', p: '95' }], 'c', STYLE)
    const [base, other, mid] = segs(shapesOf(d, f, WORDS))
    expect(other!.a.y - base!.a.y).toBeCloseTo(-40)
    expect(other!.b.y - base!.b.y).toBeCloseTo(-40)
    expect(mid!.s).toMatchObject({ ink: 'muted', dash: 'dotted' })
  })

  it('hit-testing: near a segment within 6 px, inside a filled box, on a handle; far away is null', () => {
    expect(distToSeg({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(3)
    const trend = drawingFrom('trend', [{ t: '2026-09-01', p: '90' }, { t: '2026-09-04', p: '90' }], 't', STYLE)
    const shapes = shapesOf(trend, f, WORDS)
    expect(distanceTo(shapes, { x: 15, y: 104 })).toBe(4)
    expect(distanceTo(shapes, { x: 15, y: 120 })).toBeNull()
    const rect = shapesOf(drawingFrom('rect', [{ t: '2026-09-01', p: '90' }, { t: '2026-09-04', p: '80' }], 'r', STYLE), f, WORDS)
    expect(distanceTo(rect, { x: 15, y: 150 })).toBe(0)
    expect(handleAt(handlesOf(trend, f), { x: 32, y: 101 })).toBe('b')
    expect(handleAt(handlesOf(trend, f), { x: 20, y: 101 })).toBeNull()
  })

  it('a drawing off the axis draws nothing (and so cannot be hit)', () => {
    const off: Frame = { ...f, y: () => null }
    expect(shapesOf(drawingFrom('trend', [{ t: '2026-09-01', p: '90' }, { t: '2026-09-04', p: '90' }], 't', STYLE), off, WORDS)).toEqual([])
  })

  it('the Measure draws its box and arrows but no canvas text (its readout is DOM, through <Rate>)', () => {
    const m = measureShapes({ a: { t: '2026-09-01', p: '90' }, b: { t: '2026-09-04', p: '95' } }, f)
    expect(m.some((s) => s.k === 'text')).toBe(false)
    expect(m.filter((s) => s.k === 'head')).toHaveLength(2)
  })

  it('price labels on the scale: a horizontal level, a line\'s two anchors; nothing when labels are off', () => {
    const h = drawingFrom('hline', [{ t: '2026-09-01', p: '5' }], 'h', { ...STYLE, labels: true })
    expect(axisPricesOf(h)).toEqual(['5'])
    const t = drawingFrom('trend', [{ t: '2026-09-01', p: '1' }, { t: '2026-09-02', p: '2' }], 't', { ...STYLE, labels: true })
    expect(axisPricesOf(t)).toEqual(['1', '2'])
    expect(axisPricesOf({ ...t, style: STYLE })).toEqual([])
  })
})

describe('the measure (spec §3.3.7)', () => {
  const days = ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-07', '2026-09-08']
  it('Δ and Δ% of the first point; calendar days; published steps after the earlier day up to the later', () => {
    const f = measureFacts({ t: '2026-09-02', p: '100' }, { t: '2026-09-08', p: '104.5' }, days)
    expect(f).toEqual({ change: '4.5', pct: '4.5', days: 6, published: 4 })
    // Backwards: the same span, the signed change.
    expect(measureFacts({ t: '2026-09-08', p: '104.5' }, { t: '2026-09-02', p: '100' }, days)).toMatchObject({ change: '-4.5', days: 6, published: 4 })
  })

  it('a % of a non-positive first price does not exist', () => {
    expect(measureFacts({ t: '2026-09-01', p: '0' }, { t: '2026-09-02', p: '1' }, days).pct).toBeNull()
    expect(measureFacts({ t: '2026-09-01', p: '-2' }, { t: '2026-09-02', p: '1' }, days).pct).toBeNull()
  })
})

describe('notes: plain text, capped', () => {
  const note = (text: string) => drawingFrom('note', [{ t: '2026-09-01', p: '1' }], 'n', STYLE, text) as Drawing
  it('a note of 280 characters is kept; 281 is refused, and so is an empty one', () => {
    expect(DrawingZ.safeParse(note('x'.repeat(LAYOUT_LIMITS.noteChars))).success).toBe(true)
    expect(DrawingZ.safeParse(note('x'.repeat(LAYOUT_LIMITS.noteChars + 1))).success).toBe(false)
    expect(DrawingZ.safeParse(note('')).success).toBe(false)
  })

  it('markup in a note stays text: the shape carries the string, painted with fillText', () => {
    const s = shapesOf(note('<img src=x onerror=alert(1)>'), frame({ times: ['2026-09-01'], days: ['2026-09-01'] }), WORDS)
    expect(s.find((x) => x.k === 'text')).toMatchObject({ text: '<img src=x onerror=alert(1)>' })
  })

  it('a layout holds at most 200 drawings', () => {
    const base = { v: 1, type: 'line', interval: 'day', scale: 'auto', compareMode: 'overlay', indicators: [], settings: { grid: true, lastValue: true, invert: false }, panel: { open: false, tab: 'details' } }
    const d = (i: number) => drawingFrom('hline', [{ t: '2026-09-01', p: String(i) }], `hline${i}`, STYLE)
    expect(LayoutV1.safeParse({ ...base, drawings: Array.from({ length: 200 }, (_, i) => d(i)) }).success).toBe(true)
    expect(LayoutV1.safeParse({ ...base, drawings: Array.from({ length: 201 }, (_, i) => d(i)) }).success).toBe(false)
  })
})
