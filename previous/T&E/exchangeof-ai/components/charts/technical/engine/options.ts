/* engine/options.ts — the chart options that are law (spec §1.3), as one pure function.
   tests/unit/charts/engine-options.test.ts asserts them on the returned object.

     · attributionLogo: false — the logo's link appends utm_source=<host+path>, an internal path
       sent to a third party (§1.6, §7.1). The notice lives on /method#software instead.
     · no chart-level priceFormatter — each series formats its own axis (engine/format.ts).
     · a tickMarkFormatter for every tick type; the crosshair's date through fmt-v0.
     · the crosshair is SOLID, foreground at 40 %; no vertical grid; the horizontal grid is the
       1 px border hairline (structure, not a marker), switchable in Settings.
     · vertTouchDrag: false — below md the document scrolls, and a vertical drag must scroll it.
     · kinetic scroll only on touch, and never under reduced motion.
     · type is 12 px, the house floor (DESIGN-DIRECTION §2.1), in the SANS: the axis, the
       crosshair labels and the marker words ("revised", "Suspended {date}") print the same
       `$102.59` the legend prints beside them, and the house keeps mono for copy-verbatim strings
       only (CLAUDE.md checklist, AM-W1-1; this overrides spec §3.4.3's `--font-mono`).

   The border colours below are the neutral `--border` token: a 1 px divider between the plot
   and its axes is structure (CLAUDE.md rule 6), never a coloured edge. */
import { ColorType, CrosshairMode, LineStyle, PriceScaleMode, type ChartOptions, type DeepPartial } from 'lightweight-charts'
// The engine's right margin in bars; a drawing anchor's `dx` may reach into it, never further.
import { RIGHT_OFFSET, type ChartType } from '@/lib/charts/types'
import { tickMarkFormatter, timeFormatter } from './format'
import type { Theme } from './theme'

export type OptionInput = {
  theme: Pick<Theme, 'background' | 'foreground' | 'muted' | 'mutedForeground' | 'border' | 'crosshair' | 'sans'>
  settings: { grid: boolean }
  type: ChartType
  reducedMotion: boolean
}

export const FONT_SIZE = 12

export function chartOptions({ theme, settings, type, reducedMotion }: OptionInput): DeepPartial<ChartOptions> {
  const hairline = theme.border
  return {
    autoSize: true,
    layout: {
      attributionLogo: false,
      background: { type: ColorType.Solid, color: theme.background },
      textColor: theme.mutedForeground,
      fontFamily: theme.sans,
      fontSize: FONT_SIZE,
      panes: { enableResize: true, separatorColor: hairline, separatorHoverColor: theme.muted },
    },
    localization: { locale: 'en-US', timeFormatter },
    timeScale: { tickMarkFormatter, borderColor: hairline, rightOffset: RIGHT_OFFSET, fixLeftEdge: true, lockVisibleTimeRangeOnResize: true },
    rightPriceScale: { borderColor: hairline },
    grid: { vertLines: { visible: false }, horzLines: { visible: settings.grid, color: hairline, style: LineStyle.Solid } },
    crosshair: {
      mode: type === 'candles' || type === 'bars' ? CrosshairMode.MagnetOHLC : CrosshairMode.Magnet,
      vertLine: { style: LineStyle.Solid, width: 1, color: theme.crosshair, labelBackgroundColor: theme.foreground },
      horzLine: { style: LineStyle.Solid, width: 1, color: theme.crosshair, labelBackgroundColor: theme.foreground },
    },
    handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
    handleScale: { axisPressedMouseMove: true, axisDoubleClickReset: true, pinch: true, mouseWheel: true },
    kineticScroll: { touch: !reducedMotion, mouse: false },
  }
}

/** The PRICE pane's scale: Log and Invert belong to it alone (an RSI or MACD pane is never
 *  logarithmic — MACD crosses zero), and its top margin reserves the legend so the bare-text
 *  legend never sits on the line (critique 2 C3). The legend's measured height wins when it is
 *  known (a row can wrap); until then each row counts 20 px. */
export function pricePaneScale(input: { log: boolean; invert: boolean; legendRows: number; legendPx?: number; paneHeight: number }): { mode: PriceScaleMode; invertScale: boolean; scaleMargins: { top: number; bottom: number } } {
  const legend = input.legendPx && input.legendPx > 0 ? input.legendPx : input.legendRows * 20
  const reserve = input.paneHeight > 0 ? Math.min(0.45, (8 + legend) / input.paneHeight) : 0.2
  return { mode: input.log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal, invertScale: input.invert, scaleMargins: { top: Math.max(0.08, reserve), bottom: 0.08 } }
}
