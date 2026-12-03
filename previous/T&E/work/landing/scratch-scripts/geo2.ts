import { HERO_SERIES_CODE, sampleSeries } from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/components/landing/hero-tiles/sample-data'
import { dec } from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/domain/decimal'
import { candleAt, chartGeometry, PLOT_TOP, PLOT_BOTTOM } from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/lib/landing/chart-geometry'

const HERO = sampleSeries(HERO_SERIES_CODE)
const SERIES = HERO.history.map((p) => dec(p.value).toNumber())
console.log('n values', SERIES.length, 'PLOT', PLOT_TOP, PLOT_BOTTOM)

type V = { name: string; vw: number; vh: number; h1: number; lede: number; never: number; neverW: number }
// h1 at width vw: min(clamp(44, 24.688 + 0.04952*vw, 96), ...) ; line height 1.04; EN title is one line when wide
const h1px = (vw: number) => Math.min(96, Math.max(44, 24.688 + 0.04952 * vw))
const views: V[] = []
for (const [vw, vh] of [[1280, 600], [1024, 600], [844, 390], [1280, 650], [1100, 640], [1440, 520]] as const) {
  const lines = 345.6 + 0.693 * vw <= vw - 48 ? 1 : 2
  views.push({ name: `${vw}x${vh}`, vw, vh, h1: lines * h1px(vw) * 1.04, lede: 24, never: 18, neverW: 420 })
}
views.push({ name: '375x667', vw: 375, vh: 667, h1: 2 * 44 * 1.04, lede: 24, never: 36, neverW: 343 })
views.push({ name: '375x667 TR', vw: 375, vh: 667, h1: 2 * (343 / 9) * 1.04, lede: 48, never: 36, neverW: 343 })
views.push({ name: '360x640', vw: 360, vh: 640, h1: 2 * 44 * 1.04, lede: 24, never: 36, neverW: 328 })
views.push({ name: '360x640 TR', vw: 360, vh: 640, h1: 2 * (328 / 9) * 1.04, lede: 48, never: 36, neverW: 328 })
views.push({ name: '320x568', vw: 320, vh: 568, h1: 2 * 44 * 1.04, lede: 48, never: 36, neverW: 288 })

for (const v of views) {
  const wide = v.vw >= 768
  const band = wide ? Math.max(380, v.vh * 0.62) : Math.max(280, v.vh * 0.5)
  const bandTop = v.vh - band
  const geo = chartGeometry({ values: SERIES, width: v.vw, height: band, scale: 1 })
  const block = v.h1 + v.lede + 44 + v.never + 72
  const top = 64 + (v.vh - 128 - block) / 2
  const bottom = top + block
  const ctaBottom = bottom - v.never - 24
  const neverTop = bottom - v.never
  // candle screen tops
  const tops = geo.candles.map((c) => {
    const { wick, body } = candleAt(c, 1, geo.dojiHeight)
    return { c, top: bandTop + Math.min(body.y, wick ? wick.y : 1e9), cx: c.cx, dir: c.direction }
  })
  const highest = Math.min(...tops.map((t) => t.top))
  const dotTop = bandTop + geo.end.y - geo.end.r
  const x0 = (v.vw - v.neverW) / 2, x1 = (v.vw + v.neverW) / 2
  const inSpan = tops.filter((t) => t.cx >= x0 && t.cx <= x1)
  const minInSpan = inSpan.length ? Math.min(...inSpan.map((t) => t.top)) : NaN
  const behind = inSpan.filter((t) => t.top < bottom)
  const downBehind = behind.filter((t) => t.dir === 'down').length
  const upBehind = behind.filter((t) => t.dir === 'up').length
  console.log(
    v.name.padEnd(11),
    `bandTop ${bandTop.toFixed(1)} band ${band.toFixed(1)} | block ${top.toFixed(1)}..${bottom.toFixed(1)} cta ${ctaBottom.toFixed(1)} never ${neverTop.toFixed(1)}..${bottom.toFixed(1)} | highest ${highest.toFixed(1)} dotTop ${dotTop.toFixed(1)} | clear of CTA by ${(highest - ctaBottom).toFixed(1)} | inSpan x ${x0.toFixed(0)}..${x1.toFixed(0)} minTop ${minInSpan.toFixed(1)} (vs never bottom ${bottom.toFixed(1)}) behind-never candles up ${upBehind} down ${downBehind}`,
  )
}
