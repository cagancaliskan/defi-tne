/* components/charts/simple/model.ts — every rule the Simple chart decides on the server (charts
   spec §3.2, §6), pinned without rendering:

     · the range: the URL's when it holds 6 published days, else 3M → 1Y → All; the chips are the
       three that hold 6 days plus the URL's own range when it is another one;
     · weekly sampling past 18 months, with the base still the range's FIRST published day;
     · geometry inside the box; a ring on the latest day; a dot per day only up to 31;
     · a line breaks at a methodology change and never at an unpublished day;
     · the headline change: null on the first day, signed and directed at the column's precision;
     · the list-rate sentence only under its four conditions (§3.2.5);
     · spans, method-change labels, the band, truncation, the accessible summary. */
import { describe, expect, it } from 'vitest'
import { listRateCompare, rangeWord, simpleModel, simpleRange, type SimpleInput } from '@/components/charts/simple/model'
import { dayIndex, fromDayIndex } from '@/components/charts/paths'
import { changeOver, inWindow, publishedOf, rangeWindow } from '@/lib/charts/shape'
import type { ChartPayload, FixingPoint, StepPoint } from '@/lib/charts/types'
import { pt, run } from '../../charts/fixtures'
import { storyListRate, storyPayload, TODAY } from '../../charts/story'
import { words } from './simple-fixtures'

const W = words('en')
const model = (over: Partial<SimpleInput> = {}) => simpleModel({ payload: storyPayload(), view: { range: null }, today: TODAY, words: W, ...over })

describe('range', () => {
  it('defaults to 3M and offers the three Simple ranges that hold six days', () => {
    const m = model()
    expect(m.range).toBe('3m')
    expect(m.chips.map((c) => [c.range, c.current, c.word])).toEqual([
      ['3m', true, '3M'],
      ['1y', false, '1Y'],
      ['all', false, 'All'],
    ])
  })

  it("honours a shared Technical link's 6m and shows its chip in range order", () => {
    const m = model({ view: { range: '6m' } })
    expect(m.range).toBe('6m')
    expect(m.chips.map((c) => c.range)).toEqual(['3m', '6m', '1y', 'all'])
    expect(m.chips.find((c) => c.current)?.range).toBe('6m')
  })

  it('drops a URL range that holds fewer than six published days', () => {
    // The last month keeps three published days, so 1M is not a range here.
    const few = storyPayload().points.filter((d) => d.t <= '2026-08-20' || d.t >= '2026-09-21')
    expect(simpleRange(publishedOf(few), TODAY, '1m')).toBe('3m')
    expect(simpleRange(publishedOf(few), TODAY, '6m')).toBe('6m')
  })

  it('falls back 3M → 1Y → All', () => {
    const sparse = run('2025-01-06', ['1', '2', '3', '4', '5', '6', '7'])
    expect(simpleRange(sparse, TODAY, null)).toBe('all')
  })

  it('names ranges with fmt-v0 counts and the translated words', () => {
    expect(rangeWord(W, '3m')).toBe('3M')
    expect(rangeWord(W, '5y')).toBe('5Y')
    expect(rangeWord(W, 'ytd')).toBe('This year')
    expect(rangeWord(words('tr'), '3m')).toBe('3A')
  })
})

describe('what is plotted', () => {
  it('3M plots every published day in the window, the latest resting', () => {
    const m = model()
    const expected = inWindow(publishedOf(storyPayload().points), rangeWindow('3m', TODAY, '2026-03-02'))
    expect(m.points.map((p) => p.t)).toEqual(expected.map((d) => d.t))
    expect(m.resting).toBe(m.points.length - 1)
    expect(m.points[m.resting]!.t).toBe(TODAY)
    expect(m.sampled).toBe(false)
  })

  it('past 18 months it plots the last published day of each week, and the base stays the first day', () => {
    const days: FixingPoint[] = []
    for (let d = dayIndex('2024-01-01'); d <= dayIndex(TODAY); d += 1) {
      const wd = (((d + 4) % 7) + 7) % 7 // 0 = Sunday
      if (wd === 0 || wd === 6) continue
      days.push(pt(fromDayIndex(d), String(100 + (d % 13))))
    }
    const p: ChartPayload<FixingPoint> = { ...storyPayload(), points: days, events: [] }
    const m = simpleModel({ payload: p, view: { range: 'all' }, today: TODAY, words: W })
    expect(m.sampled).toBe(true)
    expect(m.base).toBe('2024-01-01')
    expect(m.points[0]!.t).toBe('2024-01-05') // Friday: the last published day of the first week
    for (let i = 1; i < m.points.length; i++) expect(m.points[i]!.d - m.points[i - 1]!.d).toBeGreaterThanOrEqual(1)
    expect(m.points.at(-1)!.t).toBe(TODAY)
    // The first plotted day already moved from the base, so it carries a change.
    expect(m.points[0]!.delta).not.toBeNull()
  })

  it('every mark sits inside the plot box', () => {
    const m = model({ view: { range: 'all' } })
    for (const p of m.points) {
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.x).toBeLessThanOrEqual(1)
      expect(p.y).toBeGreaterThan(0)
      expect(p.y).toBeLessThan(1)
    }
    expect(m.y.domain[0]).toBeGreaterThan(0) // never forced to zero
  })
})

describe('marks and lines', () => {
  it('more than 31 days: a ring on the latest day and no dot per day', () => {
    const m = model()
    expect(m.points.length).toBeGreaterThan(31)
    expect(m.markers).toHaveLength(1)
    expect(m.markers[0]).toMatchObject({ last: true, x: m.points.at(-1)!.x, y: m.points.at(-1)!.y })
  })

  it('31 days or fewer: a dot on every day, the latest a ring', () => {
    const p = { ...storyPayload(), points: storyPayload().points.slice(-20) }
    const m = simpleModel({ payload: p, view: { range: 'all' }, today: TODAY, words: W })
    expect(m.markers).toHaveLength(20)
    expect(m.markers.filter((k) => k.last)).toHaveLength(1)
  })

  it('both kinds are drawn as their own segments; an assessment run is its own kind', () => {
    const m = model()
    expect(m.kinds).toEqual({ index: true, assessment: true })
    expect(new Set(m.lines.map((l) => l.kind))).toEqual(new Set(['index', 'assessment']))
  })

  it('a methodology change breaks the line and is labelled under the axis; an unpublished day does not', () => {
    const m6 = model({ view: { range: '6m' } })
    expect(m6.breaks.map((b) => b.t)).toEqual(['2026-06-01'])
    const m3 = model()
    expect(m3.breaks).toEqual([])
    // Weekends are unpublished days: the 3M index segments are not split at every weekend.
    expect(m3.lines.length).toBeLessThan(6)
  })

  it('a suspended span is tinted inside the window, clamped to it', () => {
    const p = { ...storyPayload(), spans: [{ from: '2026-08-03', to: '2026-08-10', kind: 'suspended' as const }, { from: '2025-01-01', to: '2025-02-01', kind: 'delisted' as const }] }
    const m = simpleModel({ payload: p, view: { range: null }, today: TODAY, words: W })
    expect(m.spans).toHaveLength(1)
    expect(m.spans[0]!.kind).toBe('suspended')
    expect(m.spans[0]!.from).toBeLessThan(m.spans[0]!.to)
  })

  it('draws the band only from what it is given, per plotted day with both ends', () => {
    expect(model().band).toEqual([])
    const band = storyPayload().points.map((d) => ({ t: d.t, lo: String(Number(d.v) - 2), hi: String(Number(d.v) + 2) }))
    const m = model({ band })
    expect(m.band).toHaveLength(1)
    expect(m.band[0]).toMatch(/^M.*Z$/)
  })
})

describe('the headline data', () => {
  it('no change on the first day; every later day is signed and directed at the column precision', () => {
    const m = model()
    expect(m.points[0]!.delta).toBeNull()
    expect(m.points[0]!.dir).toBeNull()
    const days = inWindow(publishedOf(storyPayload().points), rangeWindow('3m', TODAY, '2026-03-02'))
    const want = changeOver([days[0]!, days.at(-1)!], 2)!
    const last = m.points.at(-1)!
    expect(last.dir).toBe(want.direction)
    expect(last.delta).toMatch(/^[+−]\$\d+\.\d\d \([+−]\d+\.\d%\)$/) // the unit mark only: the figure carries the denominator
    expect(last.delta).not.toMatch(/-[\d$]/) // a minus is U+2212, never a hyphen (the unit keeps its own)
  })

  it('each day is the headline’s own observation: amber exactly on an index day', () => {
    const m = model()
    for (const p of m.points) {
      expect(p.o.sourceKind).toBe(p.kind === 'index' ? 'transacted' : 'assessment')
      expect(p.o.n).toBeGreaterThan(0)
      expect(p.o.observedAt).toBe(`${p.t}T16:00:00.000Z`)
      expect(p.o.method).toBe('#ref-v0')
      expect(p.o.nLabel).toBe(W.nTransactions)
    }
  })

  it('the summary names the series, the range, and the first and last values', () => {
    expect(model().title).toBe('Azure provisioned throughput · West Europe, 3M: from $107.47/PTU-mo to $102.59/PTU-mo.')
  })
})

describe('the list rate (§3.2.5)', () => {
  const day = pt('2026-09-23', '102.59')
  const lr = (points: StepPoint[], over: Partial<ChartPayload<StepPoint>> = {}): ChartPayload<StepPoint> => ({ ...storyListRate(), points, ...over })
  const step = (v: string, kind: StepPoint['kind'] = 'posted', from = '2026-01-01', to: string | null = null): StepPoint => ({ from, to, v, kind, basis: 'list', at: '2026-01-01T00:00:00.000Z' })

  it('below, above and at, the percentage a derived figure on the corridor method', () => {
    const below = listRateCompare(day, '$/PTU-mo', 'USD', lr([step('110.00')]))!
    expect(below.kind).toBe('below')
    expect(below.o).toMatchObject({ unit: '%', decimals: 1, sourceKind: 'derived', quality: 'derived', method: '#corridor', observedAt: '2026-09-23T16:00:00.000Z' })
    expect(below.o!.value).toMatch(/^6\.7/)
    expect(listRateCompare(day, '$/PTU-mo', 'USD', lr([step('100.00')]))!.kind).toBe('above')
    expect(listRateCompare(day, '$/PTU-mo', 'USD', lr([step('102.60')]))).toEqual({ kind: 'at', o: null })
  })

  it('the stamp is the later of the day and the step', () => {
    const late = { ...step('110.00'), at: '2026-09-24T08:00:00.000Z' }
    expect(listRateCompare(day, '$/PTU-mo', 'USD', lr([late]))!.o!.observedAt).toBe('2026-09-24T08:00:00.000Z')
  })

  it('absent for an estimate, another unit or currency, a zero or negative rate, or no step that day', () => {
    expect(listRateCompare(day, '$/PTU-mo', 'USD', lr([step('110.00', 'estimate')]))).toBeNull()
    expect(listRateCompare(day, '$/PTU-mo', 'USD', lr([step('110.00')], { unit: '$/GSU-mo' }))).toBeNull()
    expect(listRateCompare(day, '$/PTU-mo', 'USD', lr([step('110.00')], { currency: 'TRY' }))).toBeNull()
    expect(listRateCompare(day, '$/PTU-mo', 'USD', lr([step('0')]))).toBeNull()
    expect(listRateCompare(day, '$/PTU-mo', 'USD', lr([step('110.00', 'posted', '2026-01-01', '2026-09-23')]))).toBeNull() // `to` is exclusive
    expect(listRateCompare(day, '$/PTU-mo', 'USD', null)).toBeNull()
  })

  it('the model compares the resting day', () => {
    expect(model({ listRate: storyListRate() }).listRate?.kind).toBe('below')
    expect(model().listRate).toBeNull()
  })
})

describe('axes and truncation', () => {
  it('price ticks sit inside the domain; a phone keeps the outer two', () => {
    const m = model()
    expect(m.y.ticks.length).toBeGreaterThanOrEqual(2)
    for (const t of m.y.ticks) {
      expect(t.at).toBeGreaterThanOrEqual(0)
      expect(t.at).toBeLessThanOrEqual(1)
      expect(t.label).toMatch(/^\$\d/)
    }
    expect(m.y.ticks.filter((t) => t.edge)).toHaveLength(2)
    expect(m.x.wide.length).toBeLessThanOrEqual(6)
    expect(m.x.phone.length).toBeLessThanOrEqual(3)
    expect(m.x.wide.map((t) => t.label)).toEqual(['Jul', 'Aug', 'Sep'])
  })

  it('says the history is truncated only when the range reaches the first day sent', () => {
    const p = { ...storyPayload(), truncated: true }
    expect(simpleModel({ payload: p, view: { range: 'all' }, today: TODAY, words: W }).truncated).toBe(true)
    expect(simpleModel({ payload: p, view: { range: '3m' }, today: TODAY, words: W }).truncated).toBe(false)
  })

  it('refuses to draw with no published day (SeriesChart draws <ChartThin> first)', () => {
    expect(() => simpleModel({ payload: { ...storyPayload(), points: [] }, view: { range: null }, today: TODAY, words: W })).toThrow(/ChartThin/)
  })
})
