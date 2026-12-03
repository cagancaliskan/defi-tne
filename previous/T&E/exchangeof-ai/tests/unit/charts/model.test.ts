/* The Technical model (components/charts/technical/model.ts): what the canvas, the legend and the
   panels all read. Pins: one slot per PUBLISHED day (an unpublished day has none); Week/Month bars
   are shape.ts buckets; a break sits only at a stored fact; % and Indexed are exact in decimal
   against the FIXED base of the base range; indicators are computed on the interval's closes and
   reset at a break; the price-pane copy is re-based while the legend value stays in price units;
   the list rate never draws an estimate or another unit; markers land on real bars. */
import { describe, expect, it } from 'vitest'
import { sma } from '@/domain/indicators'
import { barChange, barsOf, buildModel, compareBarAt, daysOf, perBar, trackedAt, transformer, windowBars, type ModelInput } from '@/components/charts/technical/model'
import { dec } from '@/domain/decimal'
import { plain } from '@/lib/charts/shape'
import { specOf } from '@/components/charts/technical/state'
import { closesOf, rangeWindow } from '@/lib/charts/shape'
import type { ChartPayload, CountPoint, FixingPoint } from '@/lib/charts/types'
import { pt, run } from './fixtures'
import { TODAY, storyListRate, storyPayload } from './story'

const payload = (points: FixingPoint[], over: Partial<ChartPayload<FixingPoint>> = {}): ChartPayload<FixingPoint> => ({ ...storyPayload(), points, events: [], spans: [], ...over })
const state = (over: Partial<ModelInput['state']> = {}): ModelInput['state'] => ({ type: 'line', interval: 'day', scale: 'auto', baseRange: 'all', indicators: [], overlays: { listRate: false }, ...over })

describe('slots: one per published day, never one per calendar day', () => {
  it('Day bars are the published days, in order; a gap is not a slot', () => {
    const ps = [pt('2026-09-01', '10'), pt('2026-09-02', '11'), pt('2026-09-07', '12')]
    const bars = barsOf(payload(ps), 'day', TODAY)
    expect(bars.map((b) => b.t)).toEqual(['2026-09-01', '2026-09-02', '2026-09-07'])
    expect(bars.some((b) => b.brk)).toBe(false)
  })

  it('a point with n = 0 or no value is not published and has no slot', () => {
    const ps = [pt('2026-09-01', '10'), pt('2026-09-02', '11', { n: 0 }), pt('2026-09-03', '12')]
    expect(barsOf(payload(ps), 'day', TODAY).map((b) => b.t)).toEqual(['2026-09-01', '2026-09-03'])
  })

  it('Week bars are ISO-week buckets, the close is the last published day, and today makes a bucket partial', () => {
    const ps = run('2026-09-07', ['10', '12', '9', '11', '10', '13', '14', '15'])
    const bars = barsOf(payload(ps), 'week', '2026-09-15')
    expect(bars.map((b) => b.t)).toEqual(['2026-09-07', '2026-09-14'])
    expect(bars[0]!.close.t).toBe('2026-09-13')
    expect(bars[0]!.bucket).toMatchObject({ days: 7 })
    expect(bars[1]!.partial).toBe(true)
  })

  it('a methodology change breaks the line and splits the bucket; the candle kind is grey when any day is an assessment', () => {
    const ps = [pt('2026-09-07', '10'), pt('2026-09-08', '11', { flagged: true }), pt('2026-09-09', '12', { mv: 'ref-v0.2' })]
    const day = barsOf(payload(ps), 'day', TODAY)
    expect(day.map((b) => b.brk)).toEqual([false, false, true])
    const week = barsOf(payload(ps), 'week', TODAY)
    expect(week).toHaveLength(2)
    expect(week[0]).toMatchObject({ candleKind: 'assessment', lineKind: 'assessment' })
    expect(week[1]).toMatchObject({ t: '2026-09-09', brk: true })
  })

  it('a suspended span between two days breaks the line', () => {
    const ps = [pt('2026-09-01', '10'), pt('2026-09-10', '11')]
    const bars = barsOf(payload(ps, { spans: [{ from: '2026-09-03', to: '2026-09-09', kind: 'suspended' }] }), 'day', TODAY)
    expect(bars[1]!.brk).toBe(true)
  })
})

describe('scales: exact in decimal, on a fixed base', () => {
  it('% and Indexed transform against the base in decimal', () => {
    const base = pt('2026-09-01', '80')
    expect(transformer('pct', base)('100')).toBe('25')
    expect(transformer('indexed', base)('100')).toBe('125')
    expect(transformer('pct', base)('79.2')).toBe('-1')
    expect(transformer('auto', base)('100')).toBe('100')
    expect(transformer('pct', pt('2026-09-01', '0'))('5')).toBe('5')
  })

  it('the base is the first published day of the BASE range, and the plot follows it', () => {
    const ps = run('2026-09-01', ['50', '100', '110', '120', '130', '140', '150'])
    const m = buildModel({ primary: payload(ps), today: '2026-09-07', state: state({ scale: 'pct', baseRange: 'all' }) })
    expect(m.base?.t).toBe('2026-09-01')
    expect(m.plot.map((p) => p.v)).toEqual(['0', '100', '120', '140', '160', '180', '200'])
    expect(m.scale).toBe('pct')
  })

  it('a refused scale falls back to Auto: Log on a value ≤ 0, % on a base ≤ 0', () => {
    const neg = run('2026-09-01', ['-1', '2', '3'])
    expect(buildModel({ primary: payload(neg), today: TODAY, state: state({ scale: 'log' }) })).toMatchObject({ scale: 'auto', allows: { log: false } })
    expect(buildModel({ primary: payload(neg), today: TODAY, state: state({ scale: 'pct' }) })).toMatchObject({ scale: 'auto', allows: { pct: false } })
  })
})

describe('indicators: on the interval closes, reset at a break, re-based only for drawing', () => {
  it('SMA at Day equals the domain maths on the published values', () => {
    const ps = run('2026-09-01', ['10', '11', '12', '13', '12'])
    const m = buildModel({ primary: payload(ps), today: TODAY, state: state({ indicators: [specOf({ kind: 'sma', params: { length: 3 } }, 'sma1')] }) })
    const line = m.indicators[0]!.lines[0]!
    expect(line.values).toEqual(sma(['10', '11', '12', '13', '12'], 3))
    expect(m.indicators[0]).toMatchObject({ pane: 'price', slot: 1, defined: true })
  })

  it('a methodology change resets it: the new run warms up again', () => {
    const ps = [...run('2026-09-01', ['10', '11', '12']), ...run('2026-09-04', ['20', '21', '22'], { mv: 'ref-v0.2' })]
    const m = buildModel({ primary: payload(ps), today: TODAY, state: state({ indicators: [specOf({ kind: 'sma', params: { length: 3 } }, 'sma1')] }) })
    expect(m.indicators[0]!.lines[0]!.values.map((v) => (v === null ? null : Number(v)))).toEqual([null, null, 11, null, null, 21])
  })

  it('at Week the closes are the buckets\' last published days', () => {
    const ps = run('2026-08-03', Array.from({ length: 35 }, (_, i) => String(100 + i)))
    const m = buildModel({ primary: payload(ps), today: TODAY, state: state({ interval: 'week', indicators: [specOf({ kind: 'sma', params: { length: 2 } }, 'sma1')] }) })
    const closes = closesOf(ps, 'week', TODAY).filter((c) => c.v !== null).map((c) => c.v)
    expect(m.bars.map((b) => b.close.v)).toEqual(closes)
    expect(m.indicators[0]!.lines[0]!.values).toEqual(sma(closes, 2))
  })

  it('the price-pane copy is re-based on % while the legend value stays in price units; an own pane never is', () => {
    const ps = run('2026-09-01', ['100', '110', '120', '130'])
    const m = buildModel({
      primary: payload(ps),
      today: '2026-09-04',
      state: state({ scale: 'pct', indicators: [specOf({ kind: 'sma', params: { length: 2 } }, 'sma1'), specOf({ kind: 'roc', params: { length: 1 } }, 'roc2')] }),
    })
    const ma = m.indicators[0]!.lines[0]!
    expect(ma.values[1]).toBe('105')
    expect(ma.plot[1]).toBe('5')
    const roc = m.indicators[1]!
    expect(roc).toMatchObject({ pane: 1, slot: 0 })
    expect(roc.lines[0]!.plot).toEqual(roc.lines[0]!.values)
  })

  it('an indicator still warming up is marked undefined (the legend says what it needs)', () => {
    const ps = run('2026-09-01', ['1', '2', '3'])
    const m = buildModel({ primary: payload(ps), today: TODAY, state: state({ indicators: [specOf({ kind: 'rsi', params: { length: 14 } }, 'rsi1')] }) })
    expect(m.indicators[0]!.defined).toBe(false)
  })
})

describe('candles, the list rate, markers, the legend change', () => {
  it('candle direction is taken at the column precision; flat when open and close print the same', () => {
    const ps = [...run('2026-09-07', ['10.001', '10.004']), ...run('2026-09-14', ['10', '12']), ...run('2026-09-21', ['12', '11'])]
    const m = buildModel({ primary: payload(ps), today: TODAY, state: state({ type: 'candles', interval: 'week' }) })
    expect(m.direction).toEqual(['flat', 'up', 'down'])
    expect(m.plot[1]).toMatchObject({ o: '10', h: '12', l: '10', c: '12' })
  })

  it('the list rate draws only a posted or derived step in the series\' unit, never an estimate', () => {
    const lr = storyListRate()
    const ps = run('2026-09-01', ['100', '101'])
    const on = buildModel({ primary: payload(ps), listRate: lr, today: TODAY, state: state({ overlays: { listRate: true } }) })
    expect(on.listRate).toEqual(['110.00', '110.00'])
    const est = buildModel({ primary: payload(ps), listRate: { ...lr, points: lr.points.map((s) => ({ ...s, kind: 'estimate' as const })) }, today: TODAY, state: state({ overlays: { listRate: true } }) })
    expect(est.listRate).toEqual([null, null])
    const other = buildModel({ primary: payload(ps), listRate: { ...lr, unit: '$/M dTok' }, today: TODAY, state: state({ overlays: { listRate: true } }) })
    expect(other.listRate).toBeNull()
  })

  it('markers land on real bars: a methodology change, a revision, a suspension', () => {
    const p = storyPayload()
    const m = buildModel({ primary: { ...p, spans: [{ from: '2026-09-21', to: null, kind: 'suspended' }] }, today: TODAY, state: state() })
    const kinds = m.markers.map((x) => [x.kind, m.bars[x.bar]!.close.t])
    expect(kinds).toContainEqual(['method', '2026-06-01'])
    expect(kinds).toContainEqual(['revision', '2026-08-12'])
    expect(kinds).toContainEqual(['suspended', '2026-09-21'])
  })

  it('a span outside the delivered history marks no bar: one that ended before it, or ended after it', () => {
    const ps = run('2026-09-01', ['10', '11', '12', '13'])
    const marks = (spans: ChartPayload<FixingPoint>['spans']) => buildModel({ primary: payload(ps, { spans }), today: TODAY, state: state() }).markers
    // Suspended in 2021 and resumed in 2021: the chart starts in 2026, and "Suspended 4 Jan 2021"
    // on its first bar would date the wrong day.
    expect(marks([{ from: '2021-01-04', to: '2021-02-01', kind: 'suspended' }])).toEqual([])
    // Starts and ends after the last bar: not drawn history either.
    expect(marks([{ from: '2026-09-10', to: '2026-09-12', kind: 'suspended' }])).toEqual([])
    // Still open after the last bar: the series' present state, on the last bar.
    expect(marks([{ from: '2026-09-10', to: null, kind: 'delisted' }])).toEqual([{ bar: 3, kind: 'delisted', t: '2026-09-10' }])
    // Inside the history: the first bar after it starts.
    expect(marks([{ from: '2026-09-02', to: '2026-09-03', kind: 'suspended' }])).toEqual([{ bar: 1, kind: 'suspended', t: '2026-09-02' }])
  })

  it('a dated methodology-change event breaks the line AND resets the indicators, at the same bar', () => {
    // Same version on both sides, but an event dated between the 3rd and the 4th published day.
    const ps = run('2026-09-01', ['10', '11', '12', '13', '14', '15'])
    const events: ChartPayload<FixingPoint>['events'] = [{ t: '2026-09-04', kind: 'methodology_change', version: 'ref-v0.1' }]
    const m = buildModel({ primary: payload(ps, { events }), today: TODAY, state: state({ indicators: [specOf({ kind: 'sma', params: { length: 2 } }, 'sma1')] }) })
    expect(m.bars.map((b) => b.brk)).toEqual([false, false, false, true, false, false])
    // SMA(2) restarts on the far side: nothing on the bar after the break, a value on the next.
    expect(m.indicators[0]!.lines[0]!.values).toEqual([null, '10.5', '11.5', null, '13.5', '14.5'])
  })

  it('the legend change is close against the previous close, never across a break', () => {
    const ps = [...run('2026-09-01', ['100', '110']), pt('2026-09-03', '120', { mv: 'ref-v0.2' })]
    const m = buildModel({ primary: payload(ps), today: TODAY, state: state() })
    expect(barChange(m, 1)).toMatchObject({ diff: '10', pct: '10', direction: 'up' })
    expect(barChange(m, 2)).toBeNull()
    expect(barChange(m, 0)).toBeNull()
  })
})

describe('windows and the Table rows', () => {
  it('windowBars covers a calendar window; daysOf lists the published days behind bars', () => {
    const ps = storyPayload().points
    const m = buildModel({ primary: payload(ps), today: TODAY, state: state({ interval: 'week' }) })
    const w = windowBars(m.bars, rangeWindow('1m', TODAY, ps[0]!.t))!
    expect(w.to).toBe(m.bars.length - 1)
    const days = daysOf(m, ps, w.from, w.to)
    expect(days[days.length - 1]!.t).toBe(TODAY)
    expect(days.every((d) => d.t >= m.bars[w.from]!.bucket!.o.t)).toBe(true)
  })
})

// ── C-M2: compare, spread and ratio, activity, the union axis ─────────────────────────────

describe('compared series (spec §3.3.5, C16)', () => {
  const a = payload(run('2026-09-07', ['100', '102', '104', '103', '105']))
  const same = (points: FixingPoint[], over: Partial<ChartPayload<FixingPoint>> = {}): ChartPayload<FixingPoint> => payload(points, { code: 'B', ...over })
  const m = (compare: ChartPayload<FixingPoint>[], over: Partial<ModelInput['state']> = {}) => buildModel({ primary: a, compare, today: TODAY, state: state({ baseRange: 'all', ...over }) })

  it('the axis is the union of both series\' days; a day only B published has no primary bar', () => {
    const b = same([pt('2026-09-06', '50'), pt('2026-09-08', '51'), pt('2026-09-12', '53')])
    const model = m([b])
    expect(model.slots.map((s) => [s.t, s.bar])).toEqual([
      ['2026-09-06', null],
      ['2026-09-07', 0],
      ['2026-09-08', 1],
      ['2026-09-09', 2],
      ['2026-09-10', 3],
      ['2026-09-11', 4],
      ['2026-09-12', null],
    ])
    expect(model.slotOfBar).toEqual([1, 2, 3, 4, 5])
    expect(model.compare[0]!.barBySlot.get(6)).toBe(2)
    expect(trackedAt(model, 0)).toEqual({ slot: 0, bar: null })
    expect(trackedAt(model, null)).toEqual({ slot: 5, bar: 4 })
    // At rest a compared row shows its own latest; on a tracked slot, only that slot's day.
    expect(compareBarAt(model.compare[0]!, 2, false)).toBe(1)
    expect(compareBarAt(model.compare[0]!, 3, false)).toBeNull()
    expect(compareBarAt(model.compare[0]!, 5, true)).toBe(2)
  })

  it('on %, each compared series is based on its OWN first published day on or after the range start', () => {
    const b = same([pt('2026-09-08', '50'), pt('2026-09-09', '55')])
    const model = m([b], { scale: 'pct' })
    expect(model.compare[0]!.plot).toEqual(['0', '10'])
    expect(model.compare[0]!.base!.t).toBe('2026-09-08')
    expect(model.compare[0]!.baseDiffers).toBe(true)
  })

  it('another unit on Auto is drawn in % (mixedUnits); a same-unit series on Auto keeps its prices', () => {
    const other = same([pt('2026-09-07', '2'), pt('2026-09-08', '2.2')], { unit: '$/M dTok' })
    const mixed = m([other])
    expect(mixed.mixedUnits).toBe(true)
    expect(mixed.scale).toBe('pct')
    expect(mixed.compare[0]!.plot).toEqual(['0', '10'])
    const plain = m([same([pt('2026-09-07', '99')])])
    expect(plain.scale).toBe('auto')
    expect(plain.compare[0]!.plot).toEqual(['99'])
  })

  it('a hidden compared line stays on the axis (its days keep their slots) but is not visible', () => {
    const b = same([pt('2026-09-06', '50')])
    const model = m([b], { hiddenCompare: ['B'] })
    expect(model.compare[0]!.visible).toBe(false)
    expect(model.slots[0]!.t).toBe('2026-09-06')
  })

  it('style slots come from the assignment, else the order added', () => {
    const b = same([pt('2026-09-07', '1')])
    const c = same([pt('2026-09-07', '1')], { code: 'C' })
    expect(buildModel({ primary: a, compare: [b, c], compareSlots: { B: 3, C: 1 }, today: TODAY, state: state() }).compare.map((x) => x.slot)).toEqual([3, 1])
    expect(m([b, c]).compare.map((x) => x.slot)).toEqual([1, 2])
  })
})

describe('Spread and Ratio: common published days only', () => {
  const a = payload(run('2026-09-07', ['100', '102', '104', '103', '105', '106', '107']))
  const b = payload([pt('2026-09-07', '90'), pt('2026-09-09', '100'), pt('2026-09-10', '0'), pt('2026-09-13', '100')], { code: 'B' })
  const m = (mode: 'spread' | 'ratio', interval: 'day' | 'week' = 'day') => buildModel({ primary: a, compare: [b], today: TODAY, state: { ...state({ interval }), compareMode: mode } })

  it('Spread (A − B) per primary bar, only where both published; a pane of its own', () => {
    const d = m('spread').derived!
    expect(d).toMatchObject({ kind: 'spread', a: 'AZ-PTU-WEU', b: 'B', pane: 1 })
    expect(d.values).toEqual(['10', null, '4', '103', null, null, '7'])
  })

  it('Ratio (A ÷ B); a day where B is 0 is absent', () => {
    expect(m('ratio').derived!.values).toEqual([plain(dec('100').div(90)), null, '1.04', null, null, null, '1.07'])
  })

  it('at Week the bar takes the latest common day inside the bucket', () => {
    // Week of 7 Sep holds 7…13 Sep: the latest common day is the 13th.
    expect(m('spread', 'week').derived!.values).toEqual(['7'])
  })

  it('Overlay draws no derived pane; a compared series in another unit draws none either', () => {
    expect(buildModel({ primary: a, compare: [b], today: TODAY, state: state() }).derived).toBeNull()
    const other = { ...b, unit: '$/M dTok' as const }
    expect(buildModel({ primary: a, compare: [other], today: TODAY, state: { ...state(), compareMode: 'spread' } }).derived).toBeNull()
  })

  it('perBar is the rule: the latest common day inside each bar', () => {
    const bars = barsOf(a, 'day', TODAY)
    expect(perBar(bars, [{ t: '2026-09-08', v: '1' }])).toEqual([null, '1', null, null, null, null, null])
  })
})

describe('All <provider> transfers per week (C-M2)', () => {
  const a = payload(run('2026-08-31', Array.from({ length: 21 }, (_, i) => String(100 + i))))
  const activity = { ...storyActivityOf(['2026-08-31', '2026-09-07', '2026-09-14']), provider: a.provider }
  const m = (interval: 'day' | 'week', on = true) => buildModel({ primary: a, activity, today: '2026-09-16', state: state({ interval, overlays: { listRate: false, activity: on } }) })

  it('drawn at Week only: one count per ISO week on its bar; the open week is marked', () => {
    const w = m('week').activity!
    expect(w.values.map((c) => c && [c.c, c.open])).toEqual([
      [4, false],
      [0, false],
      [9, true],
    ])
    expect(m('day').activity).toBeNull()
    expect(m('week', false).activity).toBeNull()
  })

  it('its pane comes after the indicators\' and the derived pane', () => {
    // RSI(2) has a value by the third weekly bar (a longer one would still be warming up: no pane).
    const rsi = specOf({ kind: 'rsi', params: { length: 2 } }, 'rsi1')
    const model = buildModel({ primary: a, activity, today: '2026-09-16', state: state({ interval: 'week', indicators: [rsi], overlays: { listRate: false, activity: true } }) })
    expect(model.indicators[0]!.pane).toBe(1)
    expect(model.activity!.pane).toBe(2)
  })
})

describe('a hidden own-pane indicator gives up its pane', () => {
  it('the next own pane moves up, so the engine\'s panes stay dense and the legends find them', () => {
    const rsi = { ...specOf({ kind: 'rsi', params: { length: 14 } }, 'rsi1'), visible: false }
    const roc = specOf({ kind: 'roc', params: { length: 1 } }, 'roc2')
    const model = buildModel({ primary: payload(run('2026-09-01', ['1', '2', '3'])), today: TODAY, state: state({ indicators: [rsi, roc] }) })
    expect(model.indicators.map((i) => i.pane)).toEqual(['hidden', 1])
  })

  it('so does one still warming up: its row waits in the price legend, saying what it needs, instead of an empty pane', () => {
    const rsi = specOf({ kind: 'rsi', params: { length: 14 } }, 'rsi1')
    const roc = specOf({ kind: 'roc', params: { length: 1 } }, 'roc2')
    const model = buildModel({ primary: payload(run('2026-09-01', ['1', '2', '3'])), today: TODAY, state: state({ indicators: [rsi, roc] }) })
    expect(model.indicators.map((i) => [i.pane, i.defined])).toEqual([
      ['hidden', false],
      [1, true],
    ])
  })
})

/** An activity payload with the given week starts: counts 4, 0, 9…, the last week open. */
function storyActivityOf(weeks: string[]): ChartPayload<CountPoint> {
  const counts = [4, 0, 9, 2]
  return { ...storyPayload(), id: 'market.activity.count', audience: 'market', grain: 'week', events: [], points: weeks.map((t, i) => ({ t, c: counts[i % counts.length]!, open: i === weeks.length - 1 })) }
}

describe('C-M3 indicators in the model', () => {
  const a = payload(run('2026-09-01', ['10', '11', '12', '13', '12', '11', '12', '14', '15', '14']))
  const m = (spec: ReturnType<typeof specOf>, compare: ChartPayload<FixingPoint>[] = []) => buildModel({ primary: a, compare, today: TODAY, state: state({ indicators: [spec] }) })

  it('correlation pairs the primary with the first compared series on the bars both published', () => {
    // B publishes every day but the 5th: the pairs skip it, and no reset is invented there.
    const b = payload(run('2026-09-01', ['20', '19', '21', '22', '20', '18', '19', '23', '24', '22']).filter((p) => p.t !== '2026-09-05'), { code: 'B' })
    const corr = m(specOf({ kind: 'corr', params: { length: 4 } }, 'corr1'), [b]).indicators[0]!
    expect(corr).toMatchObject({ pane: 1, with: 'B', defined: true })
    const v = corr.lines[0]!.values
    expect(v[3]).not.toBeNull()
    expect(v[4]).toBeNull()
    expect(v[5]).not.toBeNull()
  })

  it('correlation with nothing to compare is not defined, and says what it needs', () => {
    expect(m(specOf({ kind: 'corr', params: { length: 4 } }, 'corr1')).indicators[0]).toMatchObject({ with: null, defined: false })
  })

  it('Donchian and linear regression draw three lines on the price pane; drawdown and volatility their own', () => {
    expect(m(specOf({ kind: 'donchian', params: { length: 3 } }, 'd1')).indicators[0]!.lines.map((l) => l.key)).toEqual(['mid', 'upper', 'lower'])
    expect(m(specOf({ kind: 'linreg', params: { length: 4, width: '2' } }, 'l1')).indicators[0]).toMatchObject({ pane: 'price', slot: 1 })
    expect(m(specOf({ kind: 'drawdown', params: {} }, 'dd1')).indicators[0]).toMatchObject({ pane: 1, slot: 0 })
    expect(m(specOf({ kind: 'drawdown', params: {} }, 'dd1')).indicators[0]!.lines[0]!.values[5]).toBe(plain(dec('11').div('13').minus(1).times(100)))
  })
})
