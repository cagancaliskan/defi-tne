/* The report's two charts as pure geometry — the web `<svg>` (components/report) and the
   PDF `<Svg>` (lib/report/pdf.tsx) draw the same paths from here, which is the product.md §4
   rule "one source of geometry for both surfaces". Labels are formatted by fmt-v0; nothing
   here reads a clock or formats a number itself. Colours are token NAMES, resolved by each
   renderer (CSS variables on the web, the print palette in the PDF). */
import { dec } from '@/domain/decimal'
import { bandEdges, dayIndex, fromDayIndex, linePath, niceTicks, scaleLinear, stackedBars } from '@/components/charts/paths'
import { dateOnly, money } from '@/lib/fmt/fmt-v0'

export type ChartTone = 'accent' | 'mut' | 'line' | 'critical' | 'fg'
export type ChartGeometry = {
  width: number
  height: number
  title: string
  paths: { d: string; tone: ChartTone; dashed?: boolean; fill?: boolean; name: string }[]
  rects: { x: number; y: number; w: number; h: number; tone: ChartTone }[]
  xTicks: { x: number; label: string }[]
  yTicks: { y: number; label: string }[]
  markers: { x: number; label: string; tone: ChartTone }[]
  empty: boolean
}

const W = 640
const H = 200
const PAD = { l: 64, r: 12, t: 10, b: 26 }

function emptyChart(title: string): ChartGeometry {
  return { width: W, height: H, title, paths: [], rects: [], xTicks: [], yTicks: [], markers: [], empty: true }
}

/** Block 2's expiry wall: committed USD by the month each commitment ends, with band edges
 *  at 30/60/90/180/365 days from the as-of date and the Azure exchange-policy cliff. */
export function expiryWall(input: { title: string; asOf: string; wall: { endsOn: string; amountUsd: string }[]; cliff?: { date: string; label: string } }): ChartGeometry {
  if (input.wall.length === 0) return emptyChart(input.title)
  const byMonth = new Map<string, number>()
  for (const w of input.wall) {
    const m = `${w.endsOn.slice(0, 7)}-01`
    byMonth.set(m, (byMonth.get(m) ?? 0) + dec(w.amountUsd).toNumber())
  }
  const months = [...byMonth.keys()].sort()
  const x0 = dayIndex(input.asOf)
  const lastDay = Math.max(dayIndex(months.at(-1) as string) + 31, x0 + 366)
  const x = scaleLinear([x0, lastDay], [PAD.l, W - PAD.r])
  const ymax = Math.max(...byMonth.values())
  const y = scaleLinear([0, ymax], [H - PAD.b, PAD.t])
  const bars = stackedBars(months.map((m) => ({ x: dayIndex(m), values: [byMonth.get(m) ?? 0] })))
  const barW = Math.max(4, x(x0 + 26) - x(x0))
  const rects = bars.map((b) => ({ x: x(Math.max(b.x, x0)), y: y(b.y1), w: barW, h: y(b.y0) - y(b.y1), tone: 'accent' as const }))
  const yTicks = niceTicks([0, ymax], 4).map((v) => ({ y: y(v), label: money(String(Math.round(v)), 'USD', 0) }))
  // Band edges at 30/60/90/180/365 days; a label closer than ~70 units to the one before is
  // dropped so the axis stays legible (the gridline positions are the same either way).
  const xTicks: ChartGeometry['xTicks'] = []
  for (const e of bandEdges(input.asOf)) {
    const px = x(e.day)
    if (xTicks.length === 0 || px - (xTicks.at(-1) as { x: number }).x >= 70) xTicks.push({ x: px, label: dateOnly(fromDayIndex(e.day)) })
  }
  const markers = input.cliff && dayIndex(input.cliff.date) <= lastDay ? [{ x: x(dayIndex(input.cliff.date)), label: input.cliff.label, tone: 'critical' as const }] : []
  return { width: W, height: H, title: input.title, paths: [], rects, xTicks, yTicks, markers, empty: false }
}

/** Block 3: cumulative consumption observed vs the p50 path, with the remaining amount as a
 *  horizontal line — "the moment those lines diverge" (16 §8). One chart per commitment. */
export function consumptionChart(input: { title: string; currency: 'USD' | 'TRY'; observedCum: [string, string][]; p50Cum: [string, string][]; remaining: string | null; observedName: string; p50Name: string; remainingName: string }): ChartGeometry {
  const pts = [...input.observedCum, ...input.p50Cum]
  if (pts.length === 0) return emptyChart(input.title)
  const xs = pts.map(([d]) => dayIndex(d))
  const toPoints = (arr: [string, string][]) => arr.map(([d, v]) => ({ x: dayIndex(d), y: dec(v).toNumber() }))
  const obs = toPoints(input.observedCum)
  const p50 = toPoints(input.p50Cum)
  // the paths are cumulative from the start of the term; the commitment's full amount sits at
  // consumed-to-date (the p50 path's first point) plus what remains
  const base = p50.length ? p50[0].y : obs.length ? (obs.at(-1) as { y: number }).y : 0
  const rem = input.remaining === null ? null : dec(input.remaining).toNumber() + base
  const ys = [...obs, ...p50].map((p) => p.y).concat(rem === null ? [] : [rem])
  const xd: [number, number] = [Math.min(...xs), Math.max(...xs)]
  const yd: [number, number] = [0, Math.max(...ys)]
  const x = scaleLinear(xd, [PAD.l, W - PAD.r])
  const y = scaleLinear(yd, [H - PAD.b, PAD.t])
  const paths: ChartGeometry['paths'] = [
    { d: linePath(obs, x, y), tone: 'fg', name: input.observedName },
    { d: linePath(p50, x, y), tone: 'accent', dashed: true, name: input.p50Name },
  ]
  if (rem !== null) paths.push({ d: linePath([{ x: xd[0], y: rem }, { x: xd[1], y: rem }], x, y), tone: 'critical', name: input.remainingName })
  return {
    width: W,
    height: H,
    title: input.title,
    paths,
    rects: [],
    yTicks: niceTicks(yd, 4).map((v) => ({ y: y(v), label: money(String(Math.round(v)), input.currency, 0) })),
    xTicks: niceTicks(xd, 4).map((v) => ({ x: x(v), label: dateOnly(fromDayIndex(Math.round(v))) })),
    markers: [],
    empty: false,
  }
}
