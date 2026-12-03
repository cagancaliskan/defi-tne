/* Spec §1.3, §5.2 / §8.1 — every series factory (components/charts/technical/engine/
   series-factories.ts):
     · `priceLineVisible === false` on all of them;
     · each has its OWN custom `priceFormat.formatter`, printing its own terms through fmt/plot
       (the price in its unit, RSI whole, ROC and % signed, Indexed plain, counts whole) — never the
       primary's unit on another pane;
     · `lastValueVisible` is true only on the primary line (and only while the setting is on);
       false on candles and bars (their tag is the neutral PriceTag), indicators, the list rate;
     · inks mean what §5.2 says: amber only on the primary's index days; the assessment muted;
       up/down only on candle bodies, with no border; indicators grey by slot, slot 3 dotted; no
       indicator, threshold, list rate or reader line is ever amber, up or down. */
import { LineStyle, LineType, type PriceFormatCustom } from 'lightweight-charts'
import { describe, expect, it } from 'vitest'
import { activityOptions, barOptions, candleOptions, compareLineOptions, derivedLineOptions, histogramOptions, hlcBandOptions, listRateOptions, paneLineOptions, priceIndicatorOptions, primaryLineOptions, thresholdLine } from '@/components/charts/technical/engine/series-factories'
import type { AxisKind } from '@/components/charts/technical/engine/format'

const theme = {
  signal: 'rgba(144,93,0,1)',
  up: 'rgba(0,120,60,1)',
  down: 'rgba(200,40,30,1)',
  mutedForeground: 'rgba(115,115,115,1)',
  foreground: 'rgba(10,10,10,1)',
  background: 'rgba(255,255,255,1)',
}
const price: AxisKind = { kind: 'price', unit: '$/PTU-mo', decimals: 2 }
const identity = { azure_ptu: 'rgba(1,1,1,1)', openai_gc: 'rgba(2,2,2,1)', vertex_gsu: 'rgba(3,3,3,1)', bedrock_pt: 'rgba(4,4,4,1)', anthropic_pt: 'rgba(5,5,5,1)', neocloud_top: 'rgba(6,6,6,1)' }
const fmt = (o: { priceFormat?: unknown }, v: number) => {
  const pf = o.priceFormat as PriceFormatCustom
  expect(pf.type).toBe('custom')
  return pf.formatter(v as never)
}

const ALL = {
  primary: primaryLineOptions({ theme, axis: price, lastValue: true, step: false, markers: false }),
  candles: candleOptions({ theme, axis: price }),
  bars: barOptions({ theme, axis: price }),
  indicator1: priceIndicatorOptions({ theme, axis: price, slot: 1, width: 1 }),
  indicator3: priceIndicatorOptions({ theme, axis: price, slot: 3, width: 2 }),
  rsi: paneLineOptions({ theme, axis: { kind: 'rsi' }, width: 1, fixedRange: { min: 0, max: 100 } }),
  roc: paneLineOptions({ theme, axis: { kind: 'pct' }, width: 1 }),
  macd: paneLineOptions({ theme, axis: price, width: 1 }),
  hist: histogramOptions({ theme, axis: price }),
  listRate: listRateOptions({ theme, axis: price }),
  compare1: compareLineOptions({ theme: { identity }, axis: price, instrument: 'openai_gc', slot: 1, visible: true }),
  compare3: compareLineOptions({ theme: { identity }, axis: { kind: 'pct' }, instrument: 'vertex_gsu', slot: 3, visible: false }),
  spread: derivedLineOptions({ theme, axis: price }),
  ratio: derivedLineOptions({ theme, axis: { kind: 'ratio' } }),
  activity: activityOptions({ theme }),
  hlcBand: hlcBandOptions({ theme, axis: price }),
}

describe('every factory', () => {
  it('draws no last-price line across the plot', () => {
    for (const [k, o] of Object.entries(ALL)) expect(o.priceLineVisible, k).toBe(false)
  })

  it('carries its own custom price format', () => {
    for (const [k, o] of Object.entries(ALL)) expect((o.priceFormat as PriceFormatCustom).type, k).toBe('custom')
  })

  it('shows a last-value tag only on the primary line', () => {
    for (const [k, o] of Object.entries(ALL)) expect(o.lastValueVisible, k).toBe(k === 'primary')
    expect(primaryLineOptions({ theme, axis: price, lastValue: false, step: false, markers: false }).lastValueVisible).toBe(false)
  })
})

describe('each axis prints its own terms (critique 1 B6)', () => {
  it('the price in its unit mark; RSI whole; ROC signed %; MACD in the price unit', () => {
    expect(fmt(ALL.primary, 118.4)).toBe('$118.40')
    expect(fmt(ALL.candles, -2)).toBe('−$2.00')
    expect(fmt(ALL.rsi, 61.4)).toBe('61')
    expect(fmt(ALL.roc, 4.21)).toBe('+4.2%')
    expect(fmt(ALL.roc, -3.14)).toBe('−3.1%')
    expect(fmt(ALL.macd, 0.5)).toBe('$0.50')
    expect(fmt(primaryLineOptions({ theme, axis: { kind: 'indexed' }, lastValue: true, step: false, markers: false }), 104.2)).toBe('104.20')
    expect(fmt(primaryLineOptions({ theme, axis: { kind: 'pct' }, lastValue: true, step: false, markers: false }), 0)).toBe('0.0%')
  })

  it('a non-finite value prints the em dash inside the paint loop, never throws', () => {
    expect(fmt(ALL.primary, Number.NaN)).toBe('—')
  })
})

describe('inks (§5.2)', () => {
  it('amber marks the primary\'s index days only; the assessment is muted', () => {
    expect(ALL.primary).toMatchObject({ indexColor: theme.signal, assessmentColor: theme.mutedForeground, color: theme.signal })
    const inks = JSON.stringify([ALL.indicator1, ALL.indicator3, ALL.rsi, ALL.roc, ALL.macd, ALL.hist, ALL.listRate, thresholdLine(70, theme)])
    for (const hue of [theme.signal, theme.up, theme.down]) expect(inks).not.toContain(hue)
  })

  it('candles and bars: up/down fills with no border; wicks in the body\'s ink', () => {
    expect(ALL.candles).toMatchObject({ upColor: theme.up, downColor: theme.down, wickUpColor: theme.up, wickDownColor: theme.down, borderVisible: false })
    expect(ALL.bars).toMatchObject({ upColor: theme.up, downColor: theme.down })
  })

  it('price-pane indicators are grey by slot, the third dotted', () => {
    expect(ALL.indicator1).toMatchObject({ color: theme.foreground, lineStyle: LineStyle.Solid, lineWidth: 1 })
    expect(priceIndicatorOptions({ theme, axis: price, slot: 2, width: 1 }).color).toBe(theme.mutedForeground)
    expect(ALL.indicator3).toMatchObject({ lineStyle: LineStyle.Dotted, lineWidth: 2 })
  })

  it('RSI is pinned to 0–100; the list rate is a step line (a reader\'s level is a drawing: drawings.test.ts)', () => {
    const range = (ALL.rsi.autoscaleInfoProvider as () => { priceRange: { minValue: number; maxValue: number } })()
    expect(range.priceRange).toEqual({ minValue: 0, maxValue: 100 })
    expect(ALL.listRate.lineType).toBe(LineType.WithSteps)
  })
})

describe('compare, spread, ratio and activity (C-M2, C13)', () => {
  it('a compared line is its provider\'s identity hue, 1.5 px, solid / dotted / sparse dotted by slot, never tagged', () => {
    expect(ALL.compare1).toMatchObject({ color: identity.openai_gc, lineWidth: 1.5, lineStyle: LineStyle.Solid, lastValueVisible: false, priceLineVisible: false, visible: true })
    expect(compareLineOptions({ theme: { identity }, axis: price, instrument: 'azure_ptu', slot: 2, visible: true }).lineStyle).toBe(LineStyle.Dotted)
    expect(ALL.compare3).toMatchObject({ color: identity.vertex_gsu, lineStyle: LineStyle.SparseDotted, visible: false })
    expect(fmt(ALL.compare3, 4.25)).toBe('+4.2%') // half-even, as every figure
  })

  it('spread is in the primary\'s unit, ratio a multiple at 4 places; both foreground, never amber', () => {
    expect(ALL.spread.color).toBe(theme.foreground)
    expect(fmt(ALL.spread, -1.5)).toBe('−$1.50')
    expect(fmt(ALL.ratio, 1.04)).toBe('1.0400×')
    expect(JSON.stringify([ALL.spread, ALL.ratio, ALL.activity])).not.toContain(theme.signal)
  })

  it('transfers per week are muted bars on a zero base, counted whole', () => {
    expect(ALL.activity).toMatchObject({ color: theme.mutedForeground, base: 0, lastValueVisible: false })
    expect(fmt(ALL.activity, 12.4)).toBe('12')
  })
})

describe('the range area band (C-M3, the HLC-area plugin)', () => {
  it('a flat muted fill with no edge line, no hover dots and no tag; never amber, up or down', () => {
    expect(ALL.hlcBand).toMatchObject({ highLineVisible: false, lowLineVisible: false, closeLineVisible: false, areaVisible: true, hoverPointRadius: 0, highAreaTopColor: '', lowAreaBottomColor: '' })
    expect(ALL.hlcBand.highAreaColor).toBe('rgba(115,115,115,0.16)')
    expect(JSON.stringify(ALL.hlcBand)).not.toMatch(new RegExp([theme.signal, theme.up, theme.down].map((c) => c.replace(/[()]/g, '\\$&')).join('|')))
  })
})
