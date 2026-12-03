/* Spec §1.3 / §8.1 — the chart options that are law, asserted on the object the engine receives
   (components/charts/technical/engine/options.ts), and the formatter hooks (engine/format.ts).

     · attributionLogo === false (its link sends host + path to a third party, §1.6, §7.1);
     · NO chart-level priceFormatter (it would print the primary's unit on the RSI axis, B6);
     · a tickMarkFormatter that returns a STRING for every tick-mark type, through fmt/plot;
     · a solid crosshair, no vertical grid, vertTouchDrag false, kinetic scroll off under reduced
       motion; 12 px type (the house floor);
     · lib/fmt/plot.ts's TICK_MARK mirror equals the engine's own enum;
     · Log and Invert are the price pane's alone; its top margin reserves the legend. */
import { CrosshairMode, LineStyle, PriceScaleMode, TickMarkType } from 'lightweight-charts'
import { describe, expect, it } from 'vitest'
import { chartOptions, pricePaneScale } from '@/components/charts/technical/engine/options'
import { tickMarkFormatter, timeFormatter } from '@/components/charts/technical/engine/format'
import { TICK_MARK } from '@/lib/fmt/plot'

const theme = { background: 'rgba(255,255,255,1)', foreground: 'rgba(10,10,10,1)', muted: 'rgba(247,247,247,1)', mutedForeground: 'rgba(115,115,115,1)', border: 'rgba(229,229,229,1)', crosshair: 'rgba(10,10,10,0.4)', sans: 'system-ui, sans-serif' }
const opts = (over: Partial<Parameters<typeof chartOptions>[0]> = {}) => chartOptions({ theme, settings: { grid: true }, type: 'line', reducedMotion: false, ...over })

describe('engine options (§1.3)', () => {
  it('the attribution logo is off', () => {
    expect(opts().layout?.attributionLogo).toBe(false)
  })

  it('there is no chart-level priceFormatter: every series formats its own axis', () => {
    const o = opts()
    expect(o.localization && 'priceFormatter' in o.localization).toBe(false)
    expect(o.localization?.tickmarksPriceFormatter).toBeUndefined()
  })

  it('the crosshair is solid, magnet to published days; OHLC magnet for candles and bars', () => {
    const o = opts()
    expect(o.crosshair?.vertLine?.style).toBe(LineStyle.Solid)
    expect(o.crosshair?.horzLine?.style).toBe(LineStyle.Solid)
    expect(o.crosshair?.mode).toBe(CrosshairMode.Magnet)
    expect(opts({ type: 'candles' }).crosshair?.mode).toBe(CrosshairMode.MagnetOHLC)
    expect(opts({ type: 'bars' }).crosshair?.mode).toBe(CrosshairMode.MagnetOHLC)
  })

  it('no vertical grid; the horizontal grid is a solid hairline the reader can switch off', () => {
    expect(opts().grid?.vertLines?.visible).toBe(false)
    expect(opts().grid?.horzLines).toMatchObject({ visible: true, style: LineStyle.Solid, color: theme.border })
    expect(opts({ settings: { grid: false } }).grid?.horzLines?.visible).toBe(false)
  })

  it('a vertical drag scrolls the page; kinetic scroll is touch-only and off under reduced motion', () => {
    expect(opts().handleScroll).toMatchObject({ vertTouchDrag: false, horzTouchDrag: true })
    expect(opts().kineticScroll).toEqual({ touch: true, mouse: false })
    expect(opts({ reducedMotion: true }).kineticScroll).toEqual({ touch: false, mouse: false })
  })

  it('type at the 12 px floor, in the theme\'s faces and inks; the right margin is RIGHT_OFFSET', () => {
    // The sans, as the legend beside it (the house keeps mono for copy-verbatim strings only).
    expect(opts().layout).toMatchObject({ fontSize: 12, fontFamily: theme.sans, textColor: theme.mutedForeground })
    expect(opts().timeScale).toMatchObject({ rightOffset: 4, fixLeftEdge: true })
  })
})

describe('the formatter hooks (§3.4.1)', () => {
  it('lib/fmt/plot mirrors the engine\'s TickMarkType by value', () => {
    expect(TICK_MARK).toEqual({ Year: TickMarkType.Year, Month: TickMarkType.Month, DayOfMonth: TickMarkType.DayOfMonth, Time: TickMarkType.Time, TimeWithSeconds: TickMarkType.TimeWithSeconds })
  })

  it('a string for EVERY tick-mark type, never null (a null hands the axis to the engine\'s locale)', () => {
    const out = [TickMarkType.Year, TickMarkType.Month, TickMarkType.DayOfMonth, TickMarkType.Time, TickMarkType.TimeWithSeconds].map((type) => tickMarkFormatter('2026-09-02', type))
    expect(out).toEqual(['2026', 'Sep', '2 Sep', '2 Sep', '2 Sep'])
    expect(opts().timeScale?.tickMarkFormatter).toBe(tickMarkFormatter)
  })

  it('the crosshair date is fmt-v0\'s dateOnly, from any engine time shape', () => {
    expect(timeFormatter('2026-09-02')).toBe('2 Sep 2026')
    expect(timeFormatter({ year: 2026, month: 9, day: 2 })).toBe('2 Sep 2026')
    expect(opts().localization?.timeFormatter).toBe(timeFormatter)
  })
})

describe('the price pane\'s own scale', () => {
  it('Log and Invert apply to the price pane; the top margin reserves the legend rows', () => {
    expect(pricePaneScale({ log: true, invert: true, legendRows: 1, paneHeight: 500 })).toMatchObject({ mode: PriceScaleMode.Logarithmic, invertScale: true })
    expect(pricePaneScale({ log: false, invert: false, legendRows: 1, paneHeight: 500 }).mode).toBe(PriceScaleMode.Normal)
    const one = pricePaneScale({ log: false, invert: false, legendRows: 1, paneHeight: 500 }).scaleMargins.top
    const four = pricePaneScale({ log: false, invert: false, legendRows: 4, paneHeight: 500 }).scaleMargins.top
    expect(four).toBeGreaterThan(one)
    expect(pricePaneScale({ log: false, invert: false, legendRows: 40, paneHeight: 200 }).scaleMargins.top).toBeLessThanOrEqual(0.45)
    // A measured legend (a wrapped row) wins over the row count.
    const wrapped = pricePaneScale({ log: false, invert: false, legendRows: 1, legendPx: 64, paneHeight: 500 }).scaleMargins.top
    expect(wrapped).toBeCloseTo((8 + 64) / 500)
    expect(wrapped).toBeGreaterThan(one)
  })
})
