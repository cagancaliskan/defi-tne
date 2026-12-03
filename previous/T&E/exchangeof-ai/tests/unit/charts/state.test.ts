/* Spec §3.3.4 / §8.1 — the Technical workspace's reducer (components/charts/technical/state.ts).
   Pins: both directions of the Day/candle invariant with their notices; Log refused when a loaded
   value is ≤ 0 and % / Indexed when the base is ≤ 0 (never accepted, never drawn); the 3-addition
   and 3-pane limits and the 6 in all; slot stability; undo/redo over exactly the undoable fields,
   capped at 100; a range request re-frames even for the same range; the first state from defaults
   ← stored layout ← link. */
import { describe, expect, it } from 'vitest'
import type { IndicatorRef } from '@/domain/indicators'
import { LAYOUT_VERSION, type Layout } from '@/lib/charts/layout-schema'
import { DEFAULT_VIEW } from '@/lib/charts/url'
import { DEFAULT_FACTS, HISTORY_LIMIT, assignCompareSlots, defaultState, initHistory, initialState, layoutOf, nextUid, reducer, roomFor, viewOf, type Action, type Facts, type History } from '@/components/charts/technical/state'
import type { Drawing } from '@/lib/charts/layout-schema'

const start = (over: Partial<ReturnType<typeof defaultState>> = {}, facts = DEFAULT_FACTS): History => initHistory({ ...defaultState('3m'), ...over }, facts)
const run = (h: History, ...as: Action[]) => as.reduce(reducer, h)
const add = (ref: IndicatorRef): Action => ({ type: 'addIndicator', ref })
const SMA = (length: number): IndicatorRef => ({ kind: 'sma', params: { length } })
const RSI: IndicatorRef = { kind: 'rsi', params: { length: 14 } }
const COMPARED_FACTS: Facts = { ...DEFAULT_FACTS, compared: 1, spreadAllowed: true }

describe('the Day / candle invariant, both directions (§3.3.4)', () => {
  it('candles or bars at Day → Week, with type.candlesNeedWeek', () => {
    for (const type of ['candles', 'bars'] as const) {
      const h = run(start(), { type: 'setType', value: type })
      expect(h.present).toMatchObject({ type, interval: 'week' })
      expect(h.notice?.key).toBe('type.candlesNeedWeek')
    }
  })

  it('Day picked on candles or bars → Line, with type.dayNeedsLine', () => {
    const h = run(start(), { type: 'setType', value: 'candles' }, { type: 'setInterval', value: 'day' })
    expect(h.present).toMatchObject({ type: 'line', interval: 'day' })
    expect(h.notice?.key).toBe('type.dayNeedsLine')
  })

  it('a first state with candles at Day is normalised, with the notice', () => {
    const h = start({ type: 'bars', interval: 'day' })
    expect(h.present.interval).toBe('week')
    expect(h.notice?.key).toBe('type.candlesNeedWeek')
  })

  it('line types keep any interval; candles keep Week and Month', () => {
    const h = run(start(), { type: 'setInterval', value: 'month' }, { type: 'setType', value: 'candles' }, { type: 'setType', value: 'step' })
    expect(h.present).toMatchObject({ type: 'step', interval: 'month' })
  })
})

describe('scales the data refuses are never accepted', () => {
  it('Log is refused when a loaded value is ≤ 0', () => {
    const h = run(start({}, { ...DEFAULT_FACTS, logAllowed: false }), { type: 'setScale', value: 'log' })
    expect(h.present.scale).toBe('auto')
    expect(h.past).toHaveLength(0)
  })

  it('% and Indexed are refused when the base range has no positive base; the base moves with the range', () => {
    const facts = { ...DEFAULT_FACTS, pctAllowed: false, pctByRange: { '3m': false, '1y': true } }
    let h = run(start({}, facts), { type: 'setScale', value: 'pct' })
    expect(h.present.scale).toBe('auto')
    h = run(h, { type: 'setRange', value: '1y' }, { type: 'setScale', value: 'indexed' })
    expect(h.present.scale).toBe('indexed')
    // Back to a range whose base is ≤ 0: the scale falls back to Auto.
    h = run(h, { type: 'setRange', value: '3m' })
    expect(h.present.scale).toBe('auto')
  })

  it('a stored Log on data that refuses it starts on Auto', () => {
    expect(start({ scale: 'log' }, { ...DEFAULT_FACTS, logAllowed: false }).present.scale).toBe('auto')
  })
})

describe('the limits: 3 price additions, 3 extra panes, 6 in all', () => {
  it('the 4th price-pane addition is refused and names the three', () => {
    const h = run(start(), add(SMA(10)), add(SMA(20)), { type: 'addIndicator', ref: { kind: 'bb', params: { length: 20, width: '2' } } }, add({ kind: 'ema', params: { length: 9 } }))
    expect(h.present.indicators.map((i) => i.kind)).toEqual(['sma', 'sma', 'bb'])
    expect(h.notice).toMatchObject({ key: 'indicators.limit', uids: ['sma1', 'sma2', 'bb3'] })
  })

  it('compared series count toward the price additions', () => {
    expect(roomFor('sma', [], { ...DEFAULT_FACTS, compared: 3 })).toMatchObject({ ok: false, notice: 'indicators.limit' })
    expect(roomFor('rsi', [], { ...DEFAULT_FACTS, compared: 3 })).toEqual({ ok: true })
  })

  it('the 4th extra pane is refused; a spread pane takes one', () => {
    const h = run(start(), add(RSI), add({ kind: 'macd', params: { fast: 12, slow: 26, signal: 9 } }), add({ kind: 'roc', params: { length: 10 } }), add({ kind: 'rsi', params: { length: 7 } }))
    expect(h.present.indicators).toHaveLength(3)
    expect(h.notice?.key).toBe('indicators.panesLimit')
    expect(roomFor('rsi', [], { ...DEFAULT_FACTS, panesTaken: 3 })).toMatchObject({ ok: false })
  })

  it('never more than 6 in all', () => {
    const h = run(start(), add(SMA(5)), add(SMA(10)), add(SMA(15)), add(RSI), add({ kind: 'roc', params: { length: 5 } }), add({ kind: 'macd', params: { fast: 5, slow: 10, signal: 3 } }))
    expect(h.present.indicators).toHaveLength(6)
    expect(roomFor('rsi', h.present.indicators, DEFAULT_FACTS).ok).toBe(false)
  })

  it('an identical indicator is not added twice', () => {
    const h = run(start(), add(SMA(20)), add(SMA(20)))
    expect(h.present.indicators).toHaveLength(1)
  })
})

describe('uids are stable', () => {
  // A price-pane indicator's SLOT (ink and dash) is the model's: model.test.ts pins it.
  it('uids are deterministic: one past the highest in use', () => {
    expect(nextUid('ema', [{ uid: 'sma1' }, { uid: 'rsi7' }])).toBe('ema8')
    expect(nextUid('sma', [])).toBe('sma1')
  })
})

describe('undo and redo', () => {
  it('cover type, interval, scale, indicators, drawings and settings — not the range or the panel', () => {
    let h = run(start(), { type: 'setInterval', value: 'week' }, add(SMA(20)), { type: 'setSetting', key: 'grid', value: false }, { type: 'setRange', value: '1y' }, { type: 'openPanel', tab: 'table' })
    expect(h.past).toHaveLength(3)
    h = run(h, { type: 'undo' })
    expect(h.present.settings.grid).toBe(true)
    expect(h.present.range).toBe('1y')
    expect(h.present.panel).toEqual({ open: true, tab: 'table' })
    h = run(h, { type: 'undo' }, { type: 'undo' })
    expect(h.present).toMatchObject({ interval: 'day', indicators: [] })
    h = run(h, { type: 'redo' }, { type: 'redo' }, { type: 'redo' })
    expect(h.present).toMatchObject({ interval: 'week', settings: { grid: false } })
    expect(h.present.indicators).toHaveLength(1)
  })

  it('a new change drops the redo stack; nothing to undo is a no-op', () => {
    let h = run(start(), { type: 'setScale', value: 'pct' }, { type: 'undo' }, { type: 'setType', value: 'step' })
    expect(h.future).toEqual([])
    h = run(start(), { type: 'undo' }, { type: 'redo' })
    expect(h.present).toEqual(start().present)
  })

  it('keeps at most 100 steps', () => {
    let h = start()
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) h = reducer(h, { type: 'setSetting', key: 'grid', value: i % 2 === 0 })
    expect(h.past).toHaveLength(HISTORY_LIMIT)
  })

  it('an undo restores the invariants too (a restored candles at Day cannot exist)', () => {
    const h = run(start(), { type: 'setType', value: 'candles' }, { type: 'setInterval', value: 'day' }, { type: 'undo' })
    expect(h.present).toMatchObject({ type: 'candles', interval: 'week' })
  })

  it('removing every drawing can be undone', () => {
    const drawing = { id: 'h1', kind: 'hline' as const, p: '101.5', style: { w: 1 as const, dash: 'solid' as const, ink: 'fg' as const } }
    const h = run(start(), { type: 'addDrawing', drawing }, { type: 'removeDrawings' }, { type: 'undo' })
    expect(h.present.drawings).toEqual([drawing])
  })
})

describe('the range and the panel', () => {
  it('a range request bumps rangeSeq even for the range already selected; a pan lets the range go but keeps the base', () => {
    let h = run(start(), { type: 'setRange', value: '3m' })
    const seq = h.present.rangeSeq
    h = run(h, { type: 'freePan' })
    expect(h.present).toMatchObject({ range: null, baseRange: '3m', rangeSeq: seq })
    h = run(h, { type: 'setRange', value: '3m' })
    expect(h.present.rangeSeq).toBe(seq + 1)
  })

  it('the panel starts closed; a second press on the open tab closes it', () => {
    let h = start()
    expect(h.present.panel.open).toBe(false)
    h = run(h, { type: 'togglePanel', tab: 'details' })
    expect(h.present.panel).toEqual({ open: true, tab: 'details' })
    h = run(h, { type: 'togglePanel', tab: 'details' })
    expect(h.present.panel.open).toBe(false)
  })
})

describe('the first state: defaults ← stored layout ← link', () => {
  const stored: Layout = {
    v: LAYOUT_VERSION,
    type: 'step',
    interval: 'week',
    scale: 'pct',
    compareMode: 'overlay',
    indicators: [{ kind: 'rsi', params: { length: 14 }, uid: 'rsi1', visible: true, width: 2 }],
    drawings: [{ id: 'h1', kind: 'hline', p: '100', style: { w: 1, dash: 'solid', ink: 'fg' } }],
    settings: { grid: false, lastValue: true, invert: false },
    panel: { open: true, tab: 'table' },
  }

  it('the stored layout wins over the defaults, and the panel still starts closed', () => {
    const s = initialState({ view: DEFAULT_VIEW, stored, range: '3m' })
    expect(s).toMatchObject({ type: 'step', interval: 'week', scale: 'pct', settings: { grid: false }, panel: { open: false, tab: 'table' } })
    expect(s.drawings).toHaveLength(1)
  })

  it('a link parameter that is not its default wins over the stored value; drawings always come from storage', () => {
    const s = initialState({ view: { ...DEFAULT_VIEW, interval: 'month', indicators: [SMA(50)] }, stored, range: '1y' })
    expect(s.interval).toBe('month')
    expect(s.type).toBe('step')
    expect(s.indicators.map((i) => [i.kind, i.uid])).toEqual([['sma', 'sma1']])
    expect(s.drawings).toHaveLength(1)
    expect(s.range).toBe('1y')
  })

  it('what the layout and the link bring together is admitted like a saved set: over a limit is left out, with the notice', () => {
    // Six stored, three of them on the price pane; the link compares one series as a Spread.
    const six: Layout = {
      ...stored,
      compareMode: 'overlay',
      indicators: [
        { uid: 'sma1', kind: 'sma', params: { length: 20 }, visible: true, width: 1 },
        { uid: 'ema2', kind: 'ema', params: { length: 20 }, visible: true, width: 1 },
        { uid: 'bb3', kind: 'bb', params: { length: 20, width: '2' }, visible: true, width: 1 },
        { uid: 'rsi4', kind: 'rsi', params: { length: 14 }, visible: true, width: 1 },
        { uid: 'macd5', kind: 'macd', params: { fast: 12, slow: 26, signal: 9 }, visible: true, width: 1 },
        { uid: 'roc6', kind: 'roc', params: { length: 10 }, visible: true, width: 1 },
      ],
    }
    const present = initialState({ view: { ...DEFAULT_VIEW, compare: ['B'], compareMode: 'spread' }, stored: six, range: '3m' })
    const h = initHistory(present, { ...COMPARED_FACTS, compared: 1, spreadAllowed: true })
    const kinds = h.present.indicators.map((i) => i.kind)
    // The compared series takes one of the price pane's three, the spread pane one of the three panes.
    expect(kinds).toEqual(['sma', 'ema', 'rsi', 'macd'])
    expect(h.present.compareMode).toBe('spread')
    expect(h.notice?.key).toBe('indicators.panesLimit')
    // Admitted, the state is one the reducer could have reached: nothing more fits.
    expect(run(h, add(SMA(50))).notice).toMatchObject({ key: 'indicators.limit', uids: ['sma1', 'ema2'] })
  })

  it('a twin in the stored list (same uid, or same kind and parameters) is kept once', () => {
    const twins: Layout = {
      ...stored,
      indicators: [
        { uid: 'sma1', kind: 'sma', params: { length: 20 }, visible: true, width: 1 },
        { uid: 'sma2', kind: 'sma', params: { length: 20 }, visible: true, width: 2 },
      ],
    }
    const h = initHistory(initialState({ view: DEFAULT_VIEW, stored: twins, range: '3m' }))
    expect(h.present.indicators.map((i) => i.uid)).toEqual(['sma1'])
  })

  it('facts that change under the chart re-admit it: a series compared later takes a price-pane place', () => {
    let h = run(start(), add(SMA(10)), add(SMA(20)), add(SMA(30)))
    h = run(h, { type: 'setFacts', facts: { ...DEFAULT_FACTS, compared: 1 } })
    expect(h.present.indicators.map((i) => i.uid)).toEqual(['sma1', 'sma2'])
    expect(h.notice?.key).toBe('indicators.limit')
  })

  it('layoutOf and viewOf round-trip the shareable fields', () => {
    const s = initialState({ view: DEFAULT_VIEW, stored, range: '3m' })
    expect(layoutOf(s)).toMatchObject({ v: LAYOUT_VERSION, type: 'step', interval: 'week', indicators: stored.indicators })
    expect(viewOf(s, { ...DEFAULT_VIEW, compare: ['X'] })).toMatchObject({ chart: 'technical', range: '3m', type: 'step', interval: 'week', compare: ['X'], indicators: [{ kind: 'rsi', params: { length: 14 } }] })
  })
})

// ── C-M2: drawings, compare, activity, saved sets ─────────────────────────────────────────

/** The two-point drawings share one member of the union (kind is one of seven there). */
type Trend = Extract<Drawing, { kind: 'trend' | 'ray' | 'extended' | 'rect' | 'fib' | 'arrow' | 'range' }>
const TREND = (id = 'trend1'): Trend => ({ id, kind: 'trend', a: { t: '2026-09-01', p: '100' }, b: { t: '2026-09-03', p: '101' }, style: { w: 1, dash: 'solid', ink: 'fg' } })
const COMPARED: Facts = { ...DEFAULT_FACTS, compared: 1, spreadAllowed: true }

describe('drawings in the reducer (spec §3.3.7)', () => {
  it('a finished drawing is added, selected, and the tool goes back to the crosshair; one undo step removes it', () => {
    let h = run(start(), { type: 'armTool', tool: 'trend' }, { type: 'addDrawing', drawing: TREND() })
    expect(h.present).toMatchObject({ tool: null, selected: 'trend1' })
    expect(h.present.drawings).toHaveLength(1)
    h = run(h, { type: 'undo' })
    expect(h.present.drawings).toHaveLength(0)
    expect(h.present.selected).toBeNull()
  })

  it('arming a tool drops the selection; a second add of the same id is ignored', () => {
    const h = run(start(), { type: 'addDrawing', drawing: TREND() }, { type: 'armTool', tool: 'fib' }, { type: 'addDrawing', drawing: TREND() })
    expect(h.present.selected).toBeNull()
    expect(h.present.drawings).toHaveLength(1)
  })

  it('at most 200 drawings: the 201st is refused with draw.limit and the tool disarms', () => {
    const many = Array.from({ length: 200 }, (_, i) => TREND(`t${i}`))
    const h = run(start({ drawings: many, tool: 'trend' }), { type: 'addDrawing', drawing: TREND('t200') })
    expect(h.present.drawings).toHaveLength(200)
    expect(h.notice?.key).toBe('draw.limit')
    expect(h.present.tool).toBeNull()
  })

  it('a move and a restyle are undoable steps; a drawing cannot change kind', () => {
    let h = run(start(), { type: 'addDrawing', drawing: TREND() })
    h = run(h, { type: 'updateDrawing', drawing: { ...TREND(), a: { t: '2026-09-02', p: '100.5' } } }, { type: 'setDrawingStyle', id: 'trend1', style: { dash: 'dotted', locked: true } })
    expect(h.present.drawings[0]).toMatchObject({ a: { t: '2026-09-02' }, style: { dash: 'dotted', locked: true } })
    expect(run(h, { type: 'updateDrawing', drawing: { id: 'trend1', kind: 'hline', p: '1', style: { w: 1, dash: 'solid', ink: 'fg' } } }).present.drawings[0]!.kind).toBe('trend')
    h = run(h, { type: 'undo' })
    expect(h.present.drawings[0]!.style.dash).toBe('solid')
    h = run(h, { type: 'undo' })
    expect((h.present.drawings[0] as Trend).a.t).toBe('2026-09-01')
  })

  it('removing the selected drawing clears the selection; Remove all can be undone', () => {
    let h = run(start(), { type: 'addDrawing', drawing: TREND() }, { type: 'addDrawing', drawing: TREND('trend2') })
    h = run(h, { type: 'removeDrawing', id: 'trend2' })
    expect(h.present.selected).toBeNull()
    h = run(h, { type: 'removeDrawings' })
    expect(h.present.drawings).toEqual([])
    expect(run(h, { type: 'undo' }).present.drawings).toHaveLength(1)
  })

  it('selecting an unknown id does nothing; an undo that removes the selected drawing clears it', () => {
    let h = run(start(), { type: 'select', id: 'nope' })
    expect(h.present.selected).toBeNull()
    h = run(h, { type: 'addDrawing', drawing: TREND() }, { type: 'undo' })
    expect(h.present.selected).toBeNull()
  })

  it('snap is on by default; snap, lock all and hide all are settings — stored and undoable', () => {
    const h = run(start(), { type: 'setSetting', key: 'lockAll', value: true }, { type: 'setSetting', key: 'snap', value: false })
    expect(h.present.settings).toMatchObject({ snap: false, lockAll: true, hideAll: false })
    expect(layoutOf(h.present).settings).toMatchObject({ snap: false, lockAll: true })
    expect(run(h, { type: 'undo' }).present.settings.snap).toBe(true)
    // A layout stored before these existed takes their defaults.
    const old = initialState({ view: DEFAULT_VIEW, stored: { ...layoutOf(defaultState('3m')), settings: { grid: false, lastValue: true, invert: false } }, range: '3m' })
    expect(old.settings).toEqual({ grid: false, lastValue: true, invert: false, snap: true, lockAll: false, hideAll: false })
  })
})

describe('compare in the reducer (spec §3.3.4, §3.3.5)', () => {
  it('Spread and Ratio need a compared series in the same unit and currency (compare.needsSameUnit)', () => {
    let h = run(start({}, { ...DEFAULT_FACTS, compared: 1, spreadAllowed: false }), { type: 'setCompareMode', value: 'spread' })
    expect(h.present.compareMode).toBe('overlay')
    expect(h.notice?.key).toBe('compare.needsSameUnit')
    h = run(start({}, COMPARED), { type: 'setCompareMode', value: 'ratio' })
    expect(h.present.compareMode).toBe('ratio')
  })

  it('the spread pane counts toward the 3 extra panes, both ways', () => {
    const own = [RSI, { kind: 'roc', params: { length: 10 } }, { kind: 'macd', params: { fast: 12, slow: 26, signal: 9 } }] as IndicatorRef[]
    const full = run(start({}, COMPARED), ...own.map(add))
    expect(run(full, { type: 'setCompareMode', value: 'spread' }).notice?.key).toBe('indicators.panesLimit')
    const spread = run(start({}, COMPARED), { type: 'setCompareMode', value: 'spread' }, add(RSI), add({ kind: 'roc', params: { length: 10 } }))
    expect(run(spread, add({ kind: 'macd', params: { fast: 12, slow: 26, signal: 9 } })).notice?.key).toBe('indicators.panesLimit')
  })

  it('compared series count toward the price pane: with 2 compared, one moving average fits and a second does not', () => {
    const h = run(start({}, { ...DEFAULT_FACTS, compared: 2 }), add(SMA(20)), add(SMA(50)))
    expect(h.present.indicators).toHaveLength(1)
    expect(h.notice?.key).toBe('indicators.limit')
  })

  it('another unit forces % (Auto and Log would draw two units on one axis) with scale.pctNotice; Indexed stays', () => {
    let h = run(start(), { type: 'setFacts', facts: { ...DEFAULT_FACTS, compared: 1, mixedUnits: true } })
    expect(h.present.scale).toBe('pct')
    expect(h.notice?.key).toBe('scale.pctNotice')
    expect(run(h, { type: 'setScale', value: 'auto' }).present.scale).toBe('pct')
    expect(run(h, { type: 'setScale', value: 'indexed' }).present.scale).toBe('indexed')
    h = run(start({ scale: 'indexed' }), { type: 'setFacts', facts: { ...DEFAULT_FACTS, compared: 1, mixedUnits: true } })
    expect(h.present.scale).toBe('indexed')
  })

  it('when the compared series goes, Spread goes back to Overlay', () => {
    const h = run(start({}, COMPARED), { type: 'setCompareMode', value: 'spread' }, { type: 'setFacts', facts: DEFAULT_FACTS })
    expect(h.present.compareMode).toBe('overlay')
  })

  it('a compared line keeps its style slot while it stays; a new one takes the lowest free slot', () => {
    let slots = assignCompareSlots({}, ['A', 'B', 'C'])
    expect(slots).toEqual({ A: 1, B: 2, C: 3 })
    slots = assignCompareSlots(slots, ['B', 'C'])
    expect(slots).toEqual({ B: 2, C: 3 })
    expect(assignCompareSlots(slots, ['B', 'C', 'D'])).toEqual({ B: 2, C: 3, D: 1 })
  })

  it('hiding a compared line is view state: not undone, not stored', () => {
    const h = run(start(), { type: 'hideCompare', code: 'A', hidden: true })
    expect(h.present.hiddenCompare).toEqual(['A'])
    expect(h.past).toHaveLength(0)
    expect(JSON.stringify(layoutOf(h.present))).not.toContain('hiddenCompare')
  })
})

describe('the activity layer and saved sets (C-M2)', () => {
  const ACT: Facts = { ...DEFAULT_FACTS, activity: true }

  it('turning transfers per week on at Day switches to Week (ind.activityWeekly); at Week it just turns on', () => {
    let h = run(start({}, ACT), { type: 'setOverlay', key: 'activity', on: true })
    expect(h.present).toMatchObject({ interval: 'week', overlays: { activity: true } })
    expect(h.notice?.key).toBe('ind.activityWeekly')
    h = run(start({ interval: 'week' }, ACT), { type: 'setOverlay', key: 'activity', on: true })
    expect(h.notice).toBeNull()
  })

  it('no payload, no layer; the activity pane counts toward the extra panes', () => {
    expect(run(start(), { type: 'setOverlay', key: 'activity', on: true }).present.overlays.activity).toBe(false)
    const h = run(start({ interval: 'week' }, ACT), { type: 'setOverlay', key: 'activity', on: true }, add(RSI), add({ kind: 'roc', params: { length: 10 } }))
    expect(run(h, add({ kind: 'macd', params: { fast: 12, slow: 26, signal: 9 } })).notice?.key).toBe('indicators.panesLimit')
  })

  it('applying a saved set replaces the indicators in its order, as one undo step, dropping what does not fit', () => {
    const before = run(start(), add(SMA(20)))
    const set = [{ ref: RSI, width: 2 as const }, { ref: SMA(50), width: 1 as const }]
    let h = run(before, { type: 'applySet', indicators: set })
    expect(h.present.indicators.map((s) => [s.kind, s.width])).toEqual([['rsi', 2], ['sma', 1]])
    h = run(h, { type: 'undo' })
    expect(h.present.indicators.map((s) => s.kind)).toEqual(['sma'])
    const crowded = run(start({}, { ...DEFAULT_FACTS, compared: 3 }), { type: 'applySet', indicators: set })
    expect(crowded.present.indicators.map((s) => s.kind)).toEqual(['rsi'])
    expect(crowded.notice?.key).toBe('indicators.limit')
  })
})

describe('C-M3: the range area and the maximised pane', () => {
  it('the range area is a bucket type: at Day it moves to Week with its own words; Day picked on it → Line', () => {
    let h = run(start(), { type: 'setType', value: 'hlcArea' })
    expect(h.present).toMatchObject({ type: 'hlcArea', interval: 'week' })
    expect(h.notice?.key).toBe('type.areaNeedsWeek')
    h = run(h, { type: 'setInterval', value: 'day' })
    expect(h.present).toMatchObject({ type: 'line', interval: 'day' })
    expect(initHistory({ ...defaultState('3m'), type: 'hlcArea' }).notice?.key).toBe('type.areaNeedsWeek')
  })

  it('maximising a pane is view state: not undone, not stored; a second press restores', () => {
    let h = run(start(), { type: 'maximise', pane: 1 })
    expect(h.present.maximised).toBe(1)
    expect(h.past).toHaveLength(0)
    expect(JSON.stringify(layoutOf(h.present))).not.toContain('maximised')
    h = run(h, { type: 'maximise', pane: null })
    expect(h.present.maximised).toBeNull()
  })
})

describe('a notice speaks for the step that caused it', () => {
  it('the next change with nothing to say clears it, so the live region and the dialog never answer a later step with it', () => {
    let h = run(start(), { type: 'setType', value: 'candles' })
    expect(h.notice?.key).toBe('type.candlesNeedWeek')
    h = run(h, { type: 'setInterval', value: 'month' })
    expect(h.notice).toBeNull()
    // A refused add, then a removal: "Remove one first" does not outlive the removal.
    h = run(start(), add(SMA(10)), add(SMA(20)), add(SMA(30)), add(SMA(40)))
    expect(h.notice?.key).toBe('indicators.limit')
    h = run(h, { type: 'removeIndicator', uid: 'sma1' })
    expect(h.notice).toBeNull()
  })

  it('the same notice twice is two notices: its seq moves, so a repeat is read again', () => {
    const once = run(start(), add(SMA(10)), add(SMA(20)), add(SMA(30)), add(SMA(40)))
    const twice = run(once, add(SMA(50)))
    expect(twice.notice?.key).toBe(once.notice?.key)
    expect(twice.notice!.seq).toBeGreaterThan(once.notice!.seq)
  })
})
