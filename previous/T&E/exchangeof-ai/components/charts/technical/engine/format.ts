/* engine/format.ts — every string the engine paints comes from lib/fmt/plot.ts (spec §3.4.1).

   No chart-level `priceFormatter` exists (critique 1 B6): it would override every series and
   print the primary's currency on the RSI axis. Each series carries its own `priceFormat`
   instead, built here by what the series IS. The time axis gets a `tickMarkFormatter` that
   returns a string for EVERY tick-mark type (a `null` would hand the axis back to the engine's
   own locale formatter), and the crosshair's date is fmt-v0's `dateOnly`. No Intl, no locale:
   EN and TR paint identical strings. */
import { TickMarkType, type PriceFormatCustom, type Time } from 'lightweight-charts'
import type { Unit } from '@/lib/fmt/fmt-v0'
import { RATIO_DECIMALS } from '../model'
import { isoOfTime, plotCount, plotDate, plotLabel, plotNum, plotPct, plotTick, TICK_MARK } from '@/lib/fmt/plot'

// lib/fmt/plot.ts mirrors the engine's enum by value so it never imports the engine; the two
// must agree, or a Year tick would print as a day. tests/unit/charts/engine-options.test.ts
// pins the same thing from outside.
const mirror: Record<keyof typeof TICK_MARK, TickMarkType> = { Year: TickMarkType.Year, Month: TickMarkType.Month, DayOfMonth: TickMarkType.DayOfMonth, Time: TickMarkType.Time, TimeWithSeconds: TickMarkType.TimeWithSeconds }
for (const k of Object.keys(mirror) as (keyof typeof TICK_MARK)[]) {
  if (mirror[k] !== TICK_MARK[k]) throw new Error(`engine/format: TICK_MARK.${k} is ${TICK_MARK[k]}, the engine says ${mirror[k]}`)
}

/** The time axis: `2026` · `Sep` · `2 Sep`, a string for every tick-mark type. */
export function tickMarkFormatter(time: Time, type: TickMarkType): string {
  return plotTick(isoOfTime(time), type)
}

/** The crosshair's date tag: `2 Sep 2026`. */
export function timeFormatter(time: Time): string {
  return plotDate(isoOfTime(time))
}

/** What a series' axis prints. */
export type AxisKind =
  | { kind: 'price'; unit: Unit; decimals: number }
  | { kind: 'pct' }
  /** An unsigned % at 2 dp: the volatility of changes. */
  | { kind: 'pct2' }
  | { kind: 'indexed' }
  | { kind: 'rsi' }
  | { kind: 'count' }
  | { kind: 'ratio' }
  /** A correlation coefficient, −1…1 at 2 dp. */
  | { kind: 'corr' }

/** A series' own price format. `minMove` is the axis step at the column's precision. */
export function priceFormatOf(axis: AxisKind): PriceFormatCustom {
  switch (axis.kind) {
    case 'price':
      return { type: 'custom', formatter: (v: number) => plotLabel(v, axis.unit, axis.decimals), minMove: 10 ** -axis.decimals }
    case 'pct':
      return { type: 'custom', formatter: (v: number) => plotPct(v), minMove: 0.1 }
    case 'indexed':
      return { type: 'custom', formatter: (v: number) => plotNum(v, 2), minMove: 0.01 }
    case 'rsi':
      // Whole numbers: the DOM prints RSI through <Rate unit="count">, which is whole, and the
      // axis must not show a precision the legend cannot.
      return { type: 'custom', formatter: (v: number) => plotNum(v, 0), minMove: 1 }
    case 'count':
      return { type: 'custom', formatter: (v: number) => plotCount(v), minMove: 1 }
    case 'ratio':
      return { type: 'custom', formatter: (v: number) => plotLabel(v, '×', RATIO_DECIMALS), minMove: 10 ** -RATIO_DECIMALS }
    case 'pct2':
      return { type: 'custom', formatter: (v: number) => plotLabel(v, '%', 2), minMove: 0.01 }
    case 'corr':
      return { type: 'custom', formatter: (v: number) => plotLabel(v, '×', 2), minMove: 0.01 }
  }
}
