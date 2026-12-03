/* engine/series-factories.ts — the options of every series the chart draws (spec §1.3, §5.2).
   Pure; tests/unit/charts/series-factories.test.ts asserts every factory:

     · `priceLineVisible: false` on all of them (a horizontal line across the plot at the last
       value is a line used as a marker);
     · each carries its OWN `priceFormat` (engine/format.ts), so no axis prints another pane's unit;
     · `lastValueVisible` is true ONLY on the primary series, and only when the reader keeps
       "Last value on the scale" on; false on every indicator, overlay and count series
       (critique 2 C2) — they are named by end labels and the legend instead;
     · inks come from the theme and mean what §5.2 says: amber for an index day's line, muted
       and dashed for an assessment, up/down only on a candle body, and grey for everything
       computed. No series is ever coloured by direction as a line. */
import { LineStyle, LineType, type BarSeriesPartialOptions, type CandlestickSeriesPartialOptions, type HistogramSeriesPartialOptions, type LineSeriesPartialOptions, type LineWidth } from 'lightweight-charts'
import { priceFormatOf, type AxisKind } from './format'
import type { PublishedLineOptions } from './primitives/published-line'
import type { HLCAreaSeriesOptions } from '@tradingview/lwc-plugin-hlc-area-series'
import type { InstrumentKind } from '@/domain/enums'
import type { Theme } from './theme'
import { withAlpha } from './theme'

type Ink = Pick<Theme, 'signal' | 'mutedForeground' | 'foreground' | 'background'>

/** The primary in the line types (the custom PublishedLine series). */
export function primaryLineOptions(input: { theme: Ink; axis: AxisKind; lastValue: boolean; step: boolean; markers: boolean }): Partial<PublishedLineOptions> {
  return {
    color: input.theme.signal,
    indexColor: input.theme.signal,
    assessmentColor: input.theme.mutedForeground,
    background: input.theme.background,
    lineWidth: 2,
    step: input.step,
    markers: input.markers,
    priceFormat: priceFormatOf(input.axis),
    priceLineVisible: false,
    lastValueVisible: input.lastValue,
  }
}

/** Candles (Week and Month only, C4): filled bodies, no border, wicks in the body's ink. The
 *  per-bar colour is set on each data item (up, down, flat, assessment grey, partial at 50 %),
 *  so the defaults here are only a fallback. The scale tag is the neutral PriceTag primitive. */
export function candleOptions(input: { theme: Pick<Theme, 'up' | 'down'>; axis: AxisKind }): CandlestickSeriesPartialOptions {
  return {
    upColor: input.theme.up,
    downColor: input.theme.down,
    wickUpColor: input.theme.up,
    wickDownColor: input.theme.down,
    borderVisible: false,
    wickVisible: true,
    priceFormat: priceFormatOf(input.axis),
    priceLineVisible: false,
    lastValueVisible: false,
  }
}

/** OHLC bars: the same colour rules as candles. */
export function barOptions(input: { theme: Pick<Theme, 'up' | 'down'>; axis: AxisKind }): BarSeriesPartialOptions {
  return {
    upColor: input.theme.up,
    downColor: input.theme.down,
    openVisible: true,
    // A 1 px stem and ticks: a thick bar at Month width reads as a block, not an OHLC bar.
    thinBars: true,
    priceFormat: priceFormatOf(input.axis),
    priceLineVisible: false,
    lastValueVisible: false,
  }
}

/** A price-pane indicator line by slot: 1 foreground solid, 2 muted solid, 3 foreground dotted
 *  (spec §3.3.6). The reader picks the width (1/2/3); colours are fixed. */
export function priceIndicatorOptions(input: { theme: Ink; axis: AxisKind; slot: 1 | 2 | 3; width: 1 | 2 | 3; band?: boolean }): LineSeriesPartialOptions {
  const ink = input.slot === 2 ? input.theme.mutedForeground : input.theme.foreground
  return {
    color: input.band ? withAlpha(ink, 0.7) : ink,
    lineWidth: (input.band ? Math.max(1, input.width - 1) : input.width) as LineWidth,
    lineStyle: input.slot === 3 ? LineStyle.Dotted : LineStyle.Solid,
    lineType: LineType.Simple,
    pointMarkersVisible: false,
    crosshairMarkerVisible: false,
    priceFormat: priceFormatOf(input.axis),
    priceLineVisible: false,
    lastValueVisible: false,
  }
}

/** A line in its own pane: RSI, MACD, signal, ROC. Foreground, or muted for MACD's signal. Never
 *  amber, never up/down (a threshold is a state, not a direction). */
export function paneLineOptions(input: { theme: Ink; axis: AxisKind; muted?: boolean; width: 1 | 2 | 3; fixedRange?: { min: number; max: number } }): LineSeriesPartialOptions {
  const range = input.fixedRange
  return {
    color: input.muted ? input.theme.mutedForeground : input.theme.foreground,
    lineWidth: input.width as LineWidth,
    lineStyle: LineStyle.Solid,
    lineType: LineType.Simple,
    pointMarkersVisible: false,
    crosshairMarkerVisible: false,
    priceFormat: priceFormatOf(input.axis),
    priceLineVisible: false,
    lastValueVisible: false,
    ...(range ? { autoscaleInfoProvider: () => ({ priceRange: { minValue: range.min, maxValue: range.max } }) } : {}),
  }
}

/** MACD's histogram: muted at 40 %, on a zero base. */
export function histogramOptions(input: { theme: Ink; axis: AxisKind }): HistogramSeriesPartialOptions {
  return {
    color: withAlpha(input.theme.mutedForeground, 0.4),
    base: 0,
    priceFormat: priceFormatOf(input.axis),
    priceLineVisible: false,
    lastValueVisible: false,
  }
}

/** The list rate: a step-after line in foreground at 50 %, labelled "List rate" — a posted
 *  price, not a trade, so no colour at all (rule 7). */
export function listRateOptions(input: { theme: Ink; axis: AxisKind }): LineSeriesPartialOptions {
  return {
    color: withAlpha(input.theme.foreground, 0.5),
    lineWidth: 1,
    lineStyle: LineStyle.Solid,
    lineType: LineType.WithSteps,
    pointMarkersVisible: false,
    crosshairMarkerVisible: false,
    priceFormat: priceFormatOf(input.axis),
    priceLineVisible: false,
    lastValueVisible: false,
  }
}

/** The RSI thresholds: solid muted hairlines with their level on the scale (30, 70). A threshold
 *  is a state, so it is never up or down. */
export function thresholdLine(price: number, theme: Pick<Theme, 'mutedForeground'>) {
  return { price, color: withAlpha(theme.mutedForeground, 0.6), lineWidth: 1 as LineWidth, lineStyle: LineStyle.Solid, axisLabelVisible: true, title: '' }
}

/** A compared series (spec §3.3.5, C13): its provider's identity hue — an identity hue on a chart
 *  mark, which rule 6 allows — at 1.5 px, and a line style by the order it was added (solid,
 *  dotted, sparse dotted), because two identities can share or nearly share a hue and colour is
 *  never the only carrier. Its direct end label carries its code; no tag on the price scale. */
export function compareLineOptions(input: { theme: Pick<Theme, 'identity'>; axis: AxisKind; instrument: InstrumentKind; slot: 1 | 2 | 3; visible: boolean }): LineSeriesPartialOptions {
  return {
    color: input.theme.identity[input.instrument],
    // The engine strokes at any width; its type only lists whole pixels.
    lineWidth: 1.5 as LineWidth,
    lineStyle: input.slot === 1 ? LineStyle.Solid : input.slot === 2 ? LineStyle.Dotted : LineStyle.SparseDotted,
    lineType: LineType.Simple,
    pointMarkersVisible: false,
    crosshairMarkerVisible: true,
    crosshairMarkerRadius: 3,
    visible: input.visible,
    priceFormat: priceFormatOf(input.axis),
    priceLineVisible: false,
    lastValueVisible: false,
  }
}

/** Spread (A − B) or Ratio (A ÷ B) in their own pane: foreground, never amber — a difference of
 *  two published values is derived, not transacted. */
export function derivedLineOptions(input: { theme: Ink; axis: AxisKind }): LineSeriesPartialOptions {
  return paneLineOptions({ theme: input.theme, axis: input.axis, width: 2 })
}

/** All <provider> transfers per week: muted bars on a zero base in their own pane; the week in
 *  progress is set per item at half strength. A count, so no colour. */
export function activityOptions(input: { theme: Ink }): HistogramSeriesPartialOptions {
  return {
    color: input.theme.mutedForeground,
    base: 0,
    priceFormat: priceFormatOf({ kind: 'count' }),
    priceLineVisible: false,
    lastValueVisible: false,
  }
}

/** The range area's band (C-M3, the bundled HLC-area plugin): the space between a week's or
 *  month's highest and lowest published day, a flat muted fill with no edge line and no hover
 *  dots — the closes are drawn over it by the primary line, in their kinds' inks. */
export function hlcBandOptions(input: { theme: Pick<Theme, 'mutedForeground'>; axis: AxisKind }): Partial<HLCAreaSeriesOptions> {
  const fill = withAlpha(input.theme.mutedForeground, 0.16)
  return {
    highLineVisible: false,
    lowLineVisible: false,
    closeLineVisible: false,
    areaVisible: true,
    highAreaColor: fill,
    lowAreaColor: fill,
    highAreaTopColor: '',
    highAreaBottomColor: '',
    lowAreaTopColor: '',
    lowAreaBottomColor: '',
    hoverPointRadius: 0,
    lineType: 'simple',
    priceFormat: priceFormatOf(input.axis),
    priceLineVisible: false,
    lastValueVisible: false,
  }
}
