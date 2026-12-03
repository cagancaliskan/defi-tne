/* lib/charts/url.ts — charts spec §4.2 and §8.1: round trip, canonical order, bad values dropped,
   the `ind` clamp, `cmp` ≤ 3, resolveChartMode (param > cookie > simple; forced Simple when
   Technical is unavailable), and the data rules `reconcileChartView` applies. */
import { describe, expect, it } from 'vitest'
import {
  CHART_COOKIE,
  CHART_PARAMS,
  DEFAULT_VIEW,
  chartViewQuery,
  indicatorToken,
  parseChartView,
  parseIndicatorToken,
  reconcileChartView,
  resolveChartMode,
  seriesChartHref,
  type ViewFacts,
} from '@/lib/charts/url'
import { CHART_MODES, CHART_TYPES, COMPARE_MODES, INTERVALS, RANGES, SCALES, type ChartView } from '@/lib/charts/types'
import type { IndicatorRef } from '@/domain/indicators'

const q = (s: string) => parseChartView(new URLSearchParams(s))
const tokens = (v: ChartView) => v.indicators.map(indicatorToken)

describe('parse and serialise', () => {
  it('an empty query is the default view, and the default view serialises to nothing', () => {
    expect(q('')).toEqual(DEFAULT_VIEW)
    expect(chartViewQuery(DEFAULT_VIEW)).toBe('')
    expect(CHART_COOKIE).toBe('te-chart')
  })

  it('writes the canonical order whatever order it read, with defaults omitted', () => {
    const shuffled = 'cmpMode=spread&cmp=TE.a.x,TE.b.y&ind=sma.20,bb.20.2.5,rsi.14&scale=pct&type=candles&iv=w&range=6m&chart=technical&unknown=1'
    expect(chartViewQuery(q(shuffled))).toBe('chart=technical&range=6m&iv=w&type=candles&scale=pct&ind=sma.20,bb.20.2.5,rsi.14&cmp=TE.a.x,TE.b.y&cmpMode=spread')
    expect(CHART_PARAMS).toEqual(['chart', 'range', 'iv', 'type', 'scale', 'ind', 'cmp', 'cmpMode'])
    expect(chartViewQuery(q('iv=d&type=line&scale=auto&cmpMode=overlay&ind=&cmp='))).toBe('')
  })

  it('keeps chart=simple: the mode link must carry it past a remembered technical cookie', () => {
    expect(chartViewQuery({ ...DEFAULT_VIEW, chart: 'simple' })).toBe('chart=simple')
    expect(seriesChartHref('/series/TE.openai_gc.us-east.D2.6-12', { ...DEFAULT_VIEW, chart: 'technical' })).toBe('/series/TE.openai_gc.us-east.D2.6-12?chart=technical')
    expect(seriesChartHref('/index/series/abc', DEFAULT_VIEW)).toBe('/index/series/abc')
  })

  it('round-trips: parse(serialise(v)) ≡ v across the whole vocabulary', () => {
    const inds: IndicatorRef[][] = [
      [],
      [{ kind: 'sma', params: { length: 20 } }],
      [
        { kind: 'bb', params: { length: 20, width: '2.5' } },
        { kind: 'ema', params: { length: 50 } },
        { kind: 'macd', params: { fast: 12, slow: 26, signal: 9 } },
        { kind: 'roc', params: { length: 1 } },
      ],
    ]
    let n = 0
    for (const chart of [null, ...CHART_MODES])
      for (const range of [null, ...RANGES])
        for (const interval of INTERVALS)
          for (const type of CHART_TYPES)
            for (const scale of SCALES)
              for (const compareMode of COMPARE_MODES)
                for (const indicators of inds)
                  for (const compare of [[], ['TE.openai_gc.us-east.D2.6-12', 'TE.b']]) {
                    const v: ChartView = { chart, range, interval, type, scale, indicators, compare, compareMode }
                    expect(q(chartViewQuery(v))).toEqual(v)
                    n++
                  }
    expect(n).toBeGreaterThan(10_000)
  })

  it('reads a Next.js searchParams record, taking the first of a repeated parameter', () => {
    expect(parseChartView({ chart: ['technical', 'simple'], ind: 'rsi', iv: undefined }).chart).toBe('technical')
    expect(tokens(parseChartView({ ind: ['sma.30', 'ema.5'] }))).toEqual(['sma.30'])
  })
})

describe('a bad parameter is dropped, never thrown', () => {
  it('unknown values fall back to the default', () => {
    const v = q('chart=pro&range=2y&iv=h&type=area&scale=linear&cmpMode=diff')
    expect(v).toEqual(DEFAULT_VIEW)
    // prototype keys are not values
    expect(q('iv=constructor&type=toString&scale=__proto__')).toEqual(DEFAULT_VIEW)
  })

  it('a code that is not a series code is dropped from cmp; cmp keeps at most 3, deduplicated', () => {
    expect(q('cmp=TE.a,TE.a,<script>,TE b,,TE.c,TE.d,TE.e').compare).toEqual(['TE.a', 'TE.c', 'TE.d'])
  })
})

describe('ind: clamped, capped, deduplicated', () => {
  it('clamps each parameter to its bounds and fills a missing one with its default', () => {
    const cases: [string, string | null][] = [
      ['sma.500', 'sma.200'],
      ['sma.1', 'sma.2'],
      ['ema', 'ema.20'],
      ['rsi', 'rsi.14'],
      ['rsi.1000', 'rsi.100'],
      ['roc.0', 'roc.1'],
      ['bb', 'bb.20.2'],
      ['bb.20.7', 'bb.20.4'],
      ['bb.20.0.3', 'bb.20.0.5'],
      ['bb.20.2.3', 'bb.20.2.5'],
      ['bb.20.2.2', 'bb.20.2'],
      ['bb.20.2.0', 'bb.20.2'],
      ['macd.12.26', 'macd.12.26.9'],
      ['macd.300.400.9', null], // both clamp to 200: fast is not below slow
      ['macd.30.20.9', null],
      ['sma.abc', null],
      ['sma.-5', null],
      ['sma.20.5', null],
      ['sma.', null],
      ['vwap.20', null],
      ['bb.20.2.5.1', null],
    ]
    for (const [token, want] of cases) {
      const ref = parseIndicatorToken(token)
      expect(ref === null ? null : indicatorToken(ref), token).toBe(want)
    }
  })

  it('keeps the first 3 price-pane and the first 3 own-pane entries, 6 in all, no duplicates', () => {
    const v = q('ind=sma.10,sma.20,sma.20,sma.30,sma.40,rsi.14,rsi.7,roc.10,macd.12.26.9,ema.9')
    expect(tokens(v)).toEqual(['sma.10', 'sma.20', 'sma.30', 'rsi.14', 'rsi.7', 'roc.10'])
  })
})

describe('resolveChartMode: param > cookie > simple; Simple whenever Technical is unavailable', () => {
  it.each([
    ['technical', null, true, 'technical'],
    ['simple', 'technical', true, 'simple'],
    [null, 'technical', true, 'technical'],
    [null, 'garbage', true, 'simple'],
    ['garbage', 'technical', true, 'technical'],
    [null, null, true, 'simple'],
    ['technical', 'technical', false, 'simple'],
  ] as const)('param %s, cookie %s, available %s → %s', (param, cookie, technicalAvailable, want) => {
    expect(resolveChartMode({ param, cookie, technicalAvailable })).toBe(want)
  })
})

describe('reconcileChartView: the rules that need the data', () => {
  const facts: ViewFacts = {
    primaryCode: 'TE.p',
    primaryUnit: '$/PTU-mo',
    primaryCurrency: 'USD',
    ranges: ['3m', '1y', 'all'],
    logAllowed: true,
    comparable: [
      { code: 'TE.same', unit: '$/PTU-mo', currency: 'USD' },
      { code: 'TE.same2', unit: '$/PTU-mo', currency: 'USD' },
      { code: 'TE.other', unit: '$/GPU-hr', currency: 'USD' },
    ],
  }
  const r = (s: string, f: Partial<ViewFacts> = {}) => reconcileChartView(q(s), { ...facts, ...f })

  it('a range with fewer than 6 days falls back to the default', () => {
    expect(r('range=6m').view.range).toBeNull()
    expect(r('range=1y').view.range).toBe('1y')
  })

  it('candles or bars at Day move to Week, with the notice', () => {
    expect(r('type=candles')).toMatchObject({ view: { type: 'candles', interval: 'week' }, notices: ['type.candlesNeedWeek'] })
    expect(r('type=bars&iv=m')).toMatchObject({ view: { interval: 'month' }, notices: [] })
    expect(r('type=line').view.interval).toBe('day')
  })

  it('log is dropped when a loaded value is ≤ 0 (the option is not drawn, so no notice)', () => {
    expect(r('scale=log', { logAllowed: false })).toMatchObject({ view: { scale: 'auto' }, notices: [] })
    expect(r('scale=log').view.scale).toBe('log')
  })

  it('cmp keeps only comparable codes and never the primary itself', () => {
    expect(r('cmp=TE.p,TE.unknown,TE.same').view.compare).toEqual(['TE.same'])
  })

  it('a compared series in another unit forces the % scale, with the notice; Indexed stays', () => {
    expect(r('cmp=TE.other')).toMatchObject({ view: { scale: 'pct' }, notices: ['scale.pctNotice'] })
    expect(r('cmp=TE.other&scale=indexed')).toMatchObject({ view: { scale: 'indexed' }, notices: [] })
    expect(r('cmp=TE.same').view.scale).toBe('auto')
  })

  it('spread and ratio need a first compared series in the same unit and currency', () => {
    expect(r('cmp=TE.same&cmpMode=spread').view.compareMode).toBe('spread')
    expect(r('cmp=TE.other&cmpMode=ratio')).toMatchObject({ view: { compareMode: 'overlay' }, notices: ['scale.pctNotice', 'compare.needsSameUnit'] })
    expect(r('cmpMode=spread')).toMatchObject({ view: { compareMode: 'overlay' }, notices: [] })
  })

  it('compared series and price-pane indicators share 3 slots; a spread pane takes one of the 3 panes', () => {
    const price = r('cmp=TE.same,TE.same2&ind=sma.20,ema.20,bb.20.2,rsi.14')
    expect(tokens(price.view)).toEqual(['sma.20', 'rsi.14'])
    expect(price.notices).toEqual(['indicators.limit'])
    const panes = r('cmp=TE.same&cmpMode=spread&ind=rsi.14,macd.12.26.9,roc.10')
    expect(tokens(panes.view)).toEqual(['rsi.14', 'macd.12.26.9'])
    expect(panes.notices).toEqual(['indicators.panesLimit'])
  })

  it('never mutates the view it was given', () => {
    const v = q('type=candles&cmp=TE.p&ind=sma.20')
    const before = structuredClone(v)
    reconcileChartView(v, facts)
    expect(v).toEqual(before)
  })
})

describe('C-M3 indicators in the URL', () => {
  it('a linear-regression width keeps its dot; drawdown has no parameter; correlation clamps', () => {
    expect(parseIndicatorToken('linreg.30.2.5')).toEqual({ kind: 'linreg', params: { length: 30, width: '2.5' } })
    expect(parseIndicatorToken('linreg')).toEqual({ kind: 'linreg', params: { length: 50, width: '2' } })
    expect(parseIndicatorToken('drawdown')).toEqual({ kind: 'drawdown', params: {} })
    expect(parseIndicatorToken('drawdown.3')).toBeNull()
    expect(parseIndicatorToken('corr.1')).toEqual({ kind: 'corr', params: { length: 3 } })
    for (const t of ['wma.20', 'donchian.20', 'stdev.20', 'hv.20', 'linreg.50.2', 'corr.20', 'drawdown']) expect(indicatorToken(parseIndicatorToken(t)!)).toBe(t)
  })
})

describe('C-M3: the range area in the URL', () => {
  it('type=hlc round-trips, and at Day it is moved to Week with its own notice', () => {
    const v = parseChartView(new URLSearchParams('type=hlc&iv=w'))
    expect(v).toMatchObject({ type: 'hlcArea', interval: 'week' })
    expect(chartViewQuery(v)).toBe('iv=w&type=hlc')
    const r = reconcileChartView(parseChartView(new URLSearchParams('type=hlc')), { primaryCode: 'A', primaryUnit: '$/PTU-mo', primaryCurrency: 'USD', ranges: ['all'], logAllowed: true, comparable: [] })
    expect(r.view.interval).toBe('week')
    expect(r.notices).toEqual(['type.areaNeedsWeek'])
  })
})
