/* A chart earns its place (Wave 1 quiet pass, 24 Sep 2026; BUILD-SPEC §2.2 item 9, AM-W1-2,
   DESIGN-DIRECTION principle 10): six observations or more, AND values that vary. Below that
   every house chart draws nothing and the page drops the titled region round it.

   The gate itself (lib/ui/observations.ts), then each chart at the edge: five → nothing, six
   equal → nothing, six varied → drawn. Rendered to static markup with `createElement` —
   vitest.config.ts collects `*.test.ts` only. */
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { chartable, enoughObservations, MIN_OBSERVATIONS, varies } from '@/lib/ui/observations'

const { LineChart } = await import('@/components/charts/line-chart')
const { StackedBars } = await import('@/components/charts/stacked-bars')
const { Band } = await import('@/components/charts/band')
const { AreaChart } = await import('@/components/charts/area-chart')
const { Timeline } = await import('@/components/app/timeline')
const { addDays } = await import('@/components/charts/paths')

const label = (v: number) => `v${v}`
const html = (node: ReturnType<typeof h> | null) => (node === null ? '' : renderToStaticMarkup(node))
const seq = <T,>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i))

describe('the gate (lib/ui/observations.ts)', () => {
  it('six is the minimum', () => {
    expect(MIN_OBSERVATIONS).toBe(6)
    expect(enoughObservations(5)).toBe(false)
    expect(enoughObservations(6)).toBe(true)
    expect(enoughObservations(Number.NaN)).toBe(false)
  })

  it('varies: two distinct values, nulls ignored; strings compare by value', () => {
    expect(varies([1, 1, 1])).toBe(false)
    expect(varies([1, null, 2])).toBe(true)
    expect(varies([null, undefined, 3])).toBe(false)
    expect(varies(['0:5', '0:5', '0:6'])).toBe(true)
    expect(varies([Number.NaN, 1])).toBe(false)
  })

  it('chartable: at least six non-null values and at least two distinct — zeros and negatives count', () => {
    expect(chartable([1, 2, 3, 4, 5])).toBe(false)
    expect(chartable([4, 4, 4, 4, 4, 4])).toBe(false)
    expect(chartable([0, 0, 0, 0, 0, -1])).toBe(true)
    expect(chartable([1, 2, 3, 4, 5, null])).toBe(false)
    expect(chartable([1, 2, 3, 4, 5, 6])).toBe(true)
  })
})

describe('every house chart: nothing at five, nothing at six equal, drawn at six varied', () => {
  it('<LineChart> (distinct x with an observed y)', () => {
    const line = (n: number, f: (i: number) => number) => html(LineChart({ series: [{ name: 'S', points: seq(n, (i) => ({ x: i, y: f(i) })) }], xLabel: label, yLabel: label, title: 'T' }))
    expect(line(5, (i) => i)).toBe('')
    expect(line(6, () => 3)).toBe('')
    expect(line(6, (i) => i)).toContain('data-chart="line"')
    // A null y is not an observation: six points, one unmeasured, is five.
    expect(html(LineChart({ series: [{ name: 'S', points: [...seq(5, (i) => ({ x: i, y: i })), { x: 5, y: null }] }], xLabel: label, yLabel: label, title: 'T' }))).toBe('')
  })

  it('<AreaChart> (points)', () => {
    const area = (n: number, f: (i: number) => number) => html(AreaChart({ series: seq(n, (i) => ({ label: `d${i}`, value: f(i) })), label: 'S', title: 'T', unit: 'count' }))
    expect(area(5, (i) => i)).toBe('')
    expect(area(6, () => 2)).toBe('')
    expect(area(6, (i) => i)).toContain('data-chart="line"')
  })

  it('<StackedBars> (rows; a row is its total)', () => {
    const bars = (n: number, f: (i: number) => number) => html(StackedBars({ rows: seq(n, (i) => ({ x: i, values: [f(i), 1] })), seriesNames: ['a', 'b'], xLabel: label, yLabel: label, title: 'T' }))
    expect(bars(5, (i) => i)).toBe('')
    expect(bars(6, () => 2)).toBe('')
    expect(bars(6, (i) => i)).toContain('data-chart="bars"')
  })

  it('<Band> (rows; a row is its low/high pair)', () => {
    const band = (n: number, hi: (i: number) => number) => html(Band({ rows: seq(n, (i) => ({ name: `r${i}`, lo: 0, hi: hi(i) })), label, title: 'T' }))
    expect(band(5, (i) => i + 1)).toBe('')
    expect(band(6, () => 5)).toBe('')
    expect(band(6, (i) => i + 1)).toContain('data-chart="band"')
  })

  it('<Timeline> (spans)', () => {
    const start = '2026-09-01'
    const tl = (n: number, len: (i: number) => number) =>
      html(
        Timeline({
          start,
          end: '2027-09-01',
          today: '2026-09-24',
          rows: seq(n, (i) => ({ label: `c${i}`, from: start, to: addDays(start, len(i)) })),
          markers: [],
          labels: { today: 'today', band: '{days}-day band' },
          dateLabel: (d: string) => d,
        }),
      )
    expect(tl(5, (i) => 30 + i)).toBe('')
    expect(tl(6, () => 90)).toBe('')
    expect(tl(6, (i) => 30 + i)).toContain('data-chart="timeline"')
  })

  it('no house chart writes a word inside its SVG (AM-W1-2: every word is HTML at 12px)', () => {
    const drawn = [
      html(LineChart({ series: [{ name: 'S', points: seq(6, (i) => ({ x: i, y: i })) }], xLabel: label, yLabel: label, title: 'T' })),
      html(StackedBars({ rows: seq(6, (i) => ({ x: i, values: [i + 1] })), seriesNames: ['a'], xLabel: label, yLabel: label, title: 'T' })),
      html(Band({ rows: seq(6, (i) => ({ name: `r${i}`, lo: 0, hi: i + 1 })), label, title: 'T' })),
    ]
    for (const d of drawn) {
      expect(d).not.toContain('<text')
      expect(d).toContain('preserveAspectRatio="none"')
      expect(d).toContain('text-caption')
      expect(d).not.toMatch(/text-\[(?:9|10|10\.5|11|11\.5)px\]/)
    }
  })
})

describe('<StackedBars> inks (debt-register #28): five series, five distinct inks', () => {
  it('no two of the five are the same token, and each is a theme token', async () => {
    const { STACK_INKS } = await import('@/components/charts/stacked-bars')
    expect(STACK_INKS).toHaveLength(5)
    expect(new Set(STACK_INKS).size).toBe(5)
    for (const ink of STACK_INKS) expect(ink).toMatch(/^var\(--[a-z0-9-]+\)$/)
    // the first two are unchanged, so a two-stack chart (the commitments chart) draws as before
    expect(STACK_INKS.slice(0, 2)).toEqual(['var(--primary)', 'var(--muted-foreground)'])
  })

  it('a five-stack chart paints five different fills', () => {
    const drawn = html(StackedBars({ rows: seq(6, (i) => ({ x: i, values: [i + 1, 2, 3, 4, 5] })), seriesNames: ['a', 'b', 'c', 'd', 'e'], xLabel: label, yLabel: label, title: 'T' }))
    const fills = new Set([...drawn.matchAll(/<rect[^>]* fill="([^"]+)"/g)].map((m) => m[1]))
    expect(fills.size).toBe(5)
  })
})
