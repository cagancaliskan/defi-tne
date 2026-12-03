import { it } from 'vitest'
import { HERO_SERIES_CODE, sampleSeries } from '@/components/landing/hero-tiles/sample-data'
import { dec } from '@/domain/decimal'
import { candleAt, chartGeometry, plotTop } from '@/lib/landing/chart-geometry'

it('geo', () => {
  const HERO = sampleSeries(HERO_SERIES_CODE)
  const SERIES = HERO.history.map((p) => dec(p.value).toNumber())
  for (const [vw, vh] of [[1000, 540], [1440, 810], [1440, 900], [1280, 720], [1000, 699], [1000, 700], [768, 540]] as const) {
    const band = vw >= 768 ? Math.max(380, vh * 0.62) : Math.max(280, vh * 0.5)
    const bandTop = vh - band
    const geo = chartGeometry({ values: SERIES, width: vw, height: band, scale: 1 })
    const reach = (c: any) => { const { wick, body } = candleAt(c, 1, geo.dojiHeight); return Math.min(body.y, wick ? wick.y : Infinity) + bandTop }
    const h1 = Math.min(Math.min(Math.max(44, 1.543 * 16 + 0.04952 * vw), 96)) * 1.04
    for (const [name, lede] of [['EN', 24], ['TR', 48]] as const) {
      const block = h1 + lede + 44 + 18 + 72
      const neverTop = vh / 2 + block / 2 - 18
      const neverBottom = vh / 2 + block / 2
      const cx = vw / 2
      const span = { left: cx - 191, right: cx + 191 }
      const under = geo.candles.filter((c) => c.x1 > span.left && c.x0 < span.right)
      const lowest = Math.min(...under.map(reach))
      const all = Math.min(...geo.candles.map(reach))
      console.log(`${vw}x${vh} ${name} plotTop=${plotTop(vw, band)} band=${band} bandTop=${bandTop} never=${neverTop.toFixed(1)}-${neverBottom.toFixed(1)} minCandleTopUnderLine=${lowest} highestOverall=${all} clear=${(lowest - neverBottom).toFixed(1)}`)
    }
  }
})
