import { HERO_SERIES_CODE, sampleConsent, sampleSeries, sampleTicket } from '@/components/landing/hero-tiles/sample-data'
import { dec } from '@/domain/decimal'
import { candleAt, chartGeometry, WIDE_MIN } from '@/lib/landing/chart-geometry'

const HERO = sampleSeries(HERO_SERIES_CODE)
const SERIES = HERO.history.map((p) => dec(p.value).toNumber())
const DAYS = HERO.history.map((p) => p.day)
const MARKS = [
  { kind: 'approved' as const, day: DAYS.indexOf(sampleConsent().signedOn) },
  { kind: 'bought' as const, day: DAYS.indexOf(sampleTicket().matchedAt.slice(0, 10)) },
]
const step = (lo: number, base: number, per: number, hi: number, vw: number) => Math.min(hi, Math.max(lo, base + (per * vw) / 100))
const FONT_EM_NEVER_EN = 29.59
// h1 size: min(clamp(2.25rem?...)) unknown; take h1 from e2e comments: 96 at >=1440, 74.2 at 1000. Use clamp-ish interpolation for others.
function h1px(vw: number) { return Math.min(96, Math.max(44, 0.5 * 16 + 0.06 * vw * 1.0 + 0)) }
function run(vw: number, vh: number, h1: number, ledeLines: number, short: boolean) {
  const lede = step(18, 14.4, 0.6, 24, vw) * 1.35 * ledeLines
  const nvPx = step(14, 12.8, 0.2, 17, vw)
  const never = nvPx * 1.4
  const gap = short ? 16 : 24
  const block = h1 + lede + 44 + never + 3 * gap
  const middle = short ? (64 + vh - 96) / 2 : vh / 2
  const neverBottom = middle + block / 2
  const neverTop = neverBottom - never
  const band = vw >= WIDE_MIN ? Math.max(380, vh * 0.62) : Math.max(280, vh * 0.5)
  const bandTop = vh - band
  const geo = chartGeometry({ values: SERIES, width: vw, height: band, scale: 1, marks: MARKS })
  const span = (nvPx * FONT_EM_NEVER_EN * 0.98) / 0.98 // px of the line (calibrated advance)
  const left = vw / 2 - span / 2, right = vw / 2 + span / 2
  let worst = Infinity, worstX = 0
  for (const c of geo.candles) {
    if (c.x1 < left || c.x0 > right) continue
    const { wick, body } = candleAt(c, 1, geo.dojiHeight)
    const top = bandTop + Math.min(body.y, wick ? wick.y : Number.POSITIVE_INFINITY)
    if (top - neverBottom < worst) { worst = top - neverBottom; worstX = c.cx }
  }
  console.log(`${vw}x${vh} h1=${h1.toFixed(1)} neverY=${neverTop.toFixed(0)}-${neverBottom.toFixed(0)} span=${left.toFixed(0)}-${right.toFixed(0)} bandTop=${bandTop.toFixed(0)} min(candleTop - neverBottom)=${worst.toFixed(1)} at x=${worstX.toFixed(0)}`)
}
// h1 sizes: 96 at 1440+, 74.2 at 1000 per the lane's comments
run(1728, 975, 96 * 1.04, 1, false)
run(1440, 900, 96 * 1.04, 1, false)
run(1440, 810, 96 * 1.04, 1, false)
run(1440, 760, 96 * 1.04, 1, false)
run(1440, 720, 96 * 1.04, 1, false)
run(1280, 720, 80 * 1.04, 1, false)
run(1280, 700, 80 * 1.04, 1, false)
run(1536, 730, 96 * 1.04, 1, false)
run(1920, 1080, 96 * 1.04, 1, false)
run(1000, 540, 74.2 * 1.04, 1, true)
run(1000, 540, 74.2 * 1.04, 2, true)
run(1366, 657, 82 * 1.04, 1, true)
