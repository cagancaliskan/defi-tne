/* lib/charts/layout-schema.ts — charts spec §3.5: a stored layout is untrusted input. Garbage, a
   wrong version, anything over 64 KB, over 200 drawings or with a note over 280 characters is
   ignored whole (the caller uses the defaults); a write over a limit is refused, never truncated;
   keys embed the viewer's HMAC key. The localStorage half (throwing get/set, the 400 ms debounce,
   URL overrides) is lane C's layout-store test. */
import { describe, expect, it } from 'vitest'
import { LAYOUT_LIMITS, layoutKey, parseStoredLayout, parseStoredSets, serializeLayout, serializeSets, setsKey, type Drawing, type Layout } from '@/lib/charts/layout-schema'

const VK = '0123456789abcdef'

const style = { w: 1, dash: 'solid', ink: 'fg' } as const
const drawing = (i: number): Drawing => ({ id: `d${i}`, style, kind: 'trend', a: { t: '2026-09-01', p: '118.40' }, b: { t: '2026-09-10', p: '120', dx: 2 } })

const LAYOUT: Layout = {
  v: 1,
  type: 'candles',
  interval: 'week',
  scale: 'pct',
  compareMode: 'overlay',
  indicators: [
    { uid: 'i1', kind: 'sma', params: { length: 20 }, visible: true, width: 2 },
    { uid: 'i2', kind: 'bb', params: { length: 20, width: '2.5' }, visible: false, width: 1 },
    { uid: 'i3', kind: 'macd', params: { fast: 12, slow: 26, signal: 9 }, visible: true, width: 1 },
  ],
  drawings: [
    drawing(1),
    { id: 'c', style: { ...style, extR: true, labels: true }, kind: 'channel', a: { t: '2026-09-01', p: '1' }, b: { t: '2026-09-02', p: '2' }, c: { t: '2026-09-03', p: '-1.5' } },
    { id: 'h', style, kind: 'hline', p: '117' },
    { id: 'r', style, kind: 'hray', a: { t: '2026-09-01', p: '1' } },
    { id: 'v', style: { ...style, locked: true, hidden: true }, kind: 'vline', t: '2026-09-04' },
    { id: 'n', style: { ...style, ink: 'muted', dash: 'dotted', w: 3 }, kind: 'note', a: { t: '2026-09-01', p: '1' }, text: '<b>plain text</b>' },
  ],
  settings: { grid: true, lastValue: true, invert: false },
  panel: { open: false, tab: 'details' },
}

const stored = (x: unknown) => JSON.stringify(x)

describe('keys', () => {
  it('embed the viewer key and the series code; a key that is not the HMAC shape is refused', () => {
    expect(layoutKey(VK, 'TE.openai_gc.us-east.D2.6-12')).toBe('te-chart:v1:0123456789abcdef:TE.openai_gc.us-east.D2.6-12')
    expect(setsKey(VK)).toBe('te-chart:v1:0123456789abcdef:sets')
    expect(() => layoutKey('user-42', 'TE.x')).toThrow()
    expect(() => setsKey('0123456789ABCDEF')).toThrow()
  })
})

describe('reading a stored layout', () => {
  it('a valid layout round-trips through serialise and parse', () => {
    const out = serializeLayout(LAYOUT)
    expect(out.ok).toBe(true)
    expect(parseStoredLayout(out.ok ? out.json : null)).toEqual(LAYOUT)
  })

  it('absent, garbage, the wrong version and a stray value are all ignored whole', () => {
    expect(parseStoredLayout(null)).toBeNull()
    expect(parseStoredLayout('{not json')).toBeNull()
    expect(parseStoredLayout('null')).toBeNull()
    expect(parseStoredLayout(stored({ ...LAYOUT, v: 2 }))).toBeNull()
    expect(parseStoredLayout(stored({ ...LAYOUT, type: 'area' }))).toBeNull()
    expect(parseStoredLayout(stored({ ...LAYOUT, panel: { open: true, tab: 'news' } }))).toBeNull()
  })

  it('a value over a limit is ignored whole: > 64 KB, > 200 drawings, a note > 280 characters', () => {
    expect(parseStoredLayout(stored(LAYOUT) + ' '.repeat(LAYOUT_LIMITS.bytes))).toBeNull()
    const many = Array.from({ length: LAYOUT_LIMITS.drawings + 1 }, (_, i) => drawing(i))
    expect(parseStoredLayout(stored({ ...LAYOUT, drawings: many }))).toBeNull()
    expect(parseStoredLayout(stored({ ...LAYOUT, drawings: many.slice(0, 200) }))).not.toBeNull()
    const note = (text: string) => ({ ...LAYOUT, drawings: [{ id: 'n', style, kind: 'note', a: { t: '2026-09-01', p: '1' }, text }] })
    expect(parseStoredLayout(stored(note('x'.repeat(280))))).not.toBeNull()
    expect(parseStoredLayout(stored(note('x'.repeat(281))))).toBeNull()
  })

  it('what the workspace could never write is ignored whole: > 3 on the price pane, > 3 own panes, a shared uid or id', () => {
    const ind = (uid: string, kind: 'sma' | 'ema' | 'wma' | 'rsi' | 'roc' | 'hv', length = 10) => ({ uid, kind, params: { length }, visible: true, width: 1 as const })
    const three = [ind('a', 'sma'), ind('b', 'ema'), ind('c', 'wma')]
    expect(parseStoredLayout(stored({ ...LAYOUT, indicators: three }))).not.toBeNull()
    expect(parseStoredLayout(stored({ ...LAYOUT, indicators: [...three, ind('d', 'sma', 20)] }))).toBeNull()
    const panes = [ind('p', 'rsi'), ind('q', 'roc'), ind('r', 'hv')]
    expect(parseStoredLayout(stored({ ...LAYOUT, indicators: [...panes, ...three] }))).not.toBeNull()
    expect(parseStoredLayout(stored({ ...LAYOUT, indicators: [...panes, ind('d', 'rsi', 20)] }))).toBeNull()
    expect(parseStoredLayout(stored({ ...LAYOUT, indicators: [ind('a', 'sma'), ind('a', 'ema')] }))).toBeNull()
    expect(parseStoredLayout(stored({ ...LAYOUT, drawings: [drawing(1), drawing(1)] }))).toBeNull()
  })

  it('a drawing can only be ink fg or muted, anchored on a day and a decimal-string price inside the right margin', () => {
    const bad: unknown[] = [
      { ...drawing(1), style: { ...style, ink: 'amber' } },
      { ...drawing(1), style: { ...style, w: 4 } },
      { ...drawing(1), a: { t: '2026-09-01', p: 118.4 } },
      { ...drawing(1), a: { t: '1 Sep 2026', p: '118.4' } },
      { ...drawing(1), b: { t: '2026-09-10', p: '120', dx: 5 } },
      { ...drawing(1), kind: 'measure' },
      { id: 'x', style, kind: 'channel', a: { t: '2026-09-01', p: '1' }, b: { t: '2026-09-02', p: '2' } },
    ]
    for (const d of bad) expect(parseStoredLayout(stored({ ...LAYOUT, drawings: [d] })), JSON.stringify(d)).toBeNull()
  })

  it('an indicator is stored exactly in bounds, or the layout is ignored', () => {
    const withInd = (ind: unknown) => stored({ ...LAYOUT, indicators: [ind] })
    const ok = { uid: 'i', kind: 'rsi', params: { length: 14 }, visible: true, width: 1 }
    expect(parseStoredLayout(withInd(ok))).not.toBeNull()
    for (const bad of [
      { ...ok, params: { length: 101 } },
      { ...ok, kind: 'vwap' },
      { ...ok, width: 4 },
      { ...ok, kind: 'bb', params: { length: 20, width: '2.3' } },
      { ...ok, kind: 'macd', params: { fast: 26, slow: 12, signal: 9 } },
    ]) {
      expect(parseStoredLayout(withInd(bad)), JSON.stringify(bad)).toBeNull()
    }
    const seven = Array.from({ length: 7 }, (_, i) => ({ ...ok, uid: `i${i}` }))
    expect(parseStoredLayout(stored({ ...LAYOUT, indicators: seven }))).toBeNull()
  })
})

describe('writing', () => {
  it('refuses a layout over 64 KB instead of truncating it, and refuses an invalid one', () => {
    const notes = Array.from({ length: 200 }, (_, i): Drawing => ({ id: `n${i}`, style, kind: 'note', a: { t: '2026-09-01', p: '1' }, text: 'ş'.repeat(280) }))
    expect(serializeLayout({ ...LAYOUT, drawings: notes })).toEqual({ ok: false, reason: 'tooLarge' })
    expect(serializeLayout({ ...LAYOUT, scale: 'weird' } as unknown as Layout)).toEqual({ ok: false, reason: 'invalid' })
  })
})

describe('saved sets', () => {
  const set = (name: string, n = 1) => ({ name, indicators: Array.from({ length: n }, () => ({ kind: 'sma', params: { length: 20 }, width: 1 })) })

  it('at most 20 sets of at most 6 indicators, each named', () => {
    const ok = { v: 1, sets: [set('Trend', 6)] }
    expect(parseStoredSets(stored(ok))).toEqual(ok)
    expect(serializeSets(ok as never).ok).toBe(true)
    expect(parseStoredSets(stored({ v: 1, sets: Array.from({ length: 21 }, (_, i) => set(`s${i}`)) }))).toBeNull()
    expect(parseStoredSets(stored({ v: 1, sets: [set('Too many', 7)] }))).toBeNull()
    expect(parseStoredSets(stored({ v: 1, sets: [set('   ')] }))).toBeNull()
    expect(parseStoredSets(stored({ v: 1, sets: [set('Empty', 0)] }))).toBeNull()
  })
})

describe('drawing settings (C-M2)', () => {
  it('snap, lock all and hide all are optional: a layout stored before them still parses, and with them round-trips', () => {
    const before = { ...LAYOUT, settings: { grid: true, lastValue: true, invert: false } }
    expect(parseStoredLayout(JSON.stringify(before))?.settings).toEqual({ grid: true, lastValue: true, invert: false })
    const withThem = { ...LAYOUT, settings: { grid: true, lastValue: true, invert: false, snap: false, lockAll: true, hideAll: false } }
    expect(parseStoredLayout(JSON.stringify(withThem))?.settings).toEqual(withThem.settings)
    expect(parseStoredLayout(JSON.stringify({ ...LAYOUT, settings: { ...withThem.settings, snap: 'yes' } }))).toBeNull()
  })
})

describe('C-M3 indicators in a stored layout', () => {
  it('drawdown takes no parameter at all; the others their bounds', () => {
    const at = (indicators: unknown[]) => parseStoredLayout(JSON.stringify({ ...LAYOUT, indicators }))
    expect(at([{ kind: 'drawdown', params: {}, uid: 'drawdown1', visible: true, width: 1 }])).not.toBeNull()
    expect(at([{ kind: 'drawdown', params: { length: 3 }, uid: 'drawdown1', visible: true, width: 1 }])).toBeNull()
    expect(at([{ kind: 'linreg', params: { length: 50, width: '2.5' }, uid: 'linreg1', visible: true, width: 1 }])).not.toBeNull()
    expect(at([{ kind: 'linreg', params: { length: 50, width: '2.7' }, uid: 'linreg1', visible: true, width: 1 }])).toBeNull()
    expect(at([{ kind: 'corr', params: { length: 2 }, uid: 'corr1', visible: true, width: 1 }])).toBeNull()
  })
})
