/* <LineChart> keys its marks and ticks by position (Wave 0 X1, 24 Sep 2026;
   components/charts/line-chart.tsx), and since Wave 1 (24 Sep 2026, AM-W1-2) draws in real
   pixels: no marker on every point, one dot on each series' last observation, every word in
   HTML, and the data again as a visually hidden table.

   /index/reference drew "1 Issue" in the dev overlay. The chart keyed each mark
   `${series.name}-${x}`, and the reference page draws one mark per observation at the DAY it
   was observed — two observations on one day are two marks with one key, and React's client
   reconciler reports the duplicate as a console error. Tick keys were the tick's value, which
   repeats once a narrow span on a large magnitude is rounded to twelve digits; the line keys
   were the series name, which two series may share.

   React's server renderer does not check keys (a static render of duplicate keys is silent),
   so a static render alone cannot see the fault. The chart is therefore called as the function
   it is, and its element tree is walked with the rule the client reconciler applies: within
   one list of siblings — each `.map()` is its own list — no two elements share a key, and a
   mapped element has one. The static render then proves every observation still reaches the
   page (the hidden table), and that no per-point marker is drawn.

   Every fixture has six or more observations that vary: below that the chart draws nothing
   (lib/ui/observations.ts; tests/unit/lib/ui/observations.test.ts). */
import { createElement as h, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

const { LineChart } = await import('@/components/charts/line-chart')
const { niceScale } = await import('@/components/charts/axis')
type Series = import('@/components/charts/line-chart').Series

const label = (v: number) => `v${v}`

/** Every duplicate or missing key, as the client reconciler would report it. `children` that is
 *  an array directly under an element is JSX's own static list (positional, keys optional); an
 *  array inside it is a mapped list and a scope of its own. Function components are called, so
 *  the walk reaches the markup they return. */
function keyFaults(node: ReactNode): string[] {
  const faults: string[] = []
  const list = (items: ReactNode[], mapped: boolean, where: string) => {
    const seen = new Set<string>()
    items.forEach((item) => {
      if (Array.isArray(item)) return list(item, true, `${where}[]`)
      if (!isValidElement(item)) return
      if (mapped && item.key === null) faults.push(`${where}: <${String(item.type)}> without a key`)
      if (item.key !== null) {
        if (seen.has(item.key)) faults.push(`${where}: duplicate key "${item.key}"`)
        seen.add(item.key)
      }
      element(item, `${where} > ${typeof item.type === 'string' ? item.type : 'component'}`)
    })
  }
  const element = (el: ReactElement, where: string) => {
    if (typeof el.type === 'function') {
      try {
        const out = (el.type as (p: unknown) => ReactNode)(el.props)
        if (isValidElement(out)) return element(out, where)
      } catch {
        /* a client component with hooks cannot be called outside a render: walk its props only */
      }
    }
    const children = (el.props as { children?: ReactNode }).children
    if (Array.isArray(children)) list(children, false, where)
    else if (isValidElement(children)) element(children, where)
  }
  if (isValidElement(node)) element(node, 'root')
  return faults
}

/* The /index/reference shape (app/[locale]/(index)/index/reference/page.tsx): prints and
   other observations over one unit group, one mark per observation at its day index, a
   `null` where the row belongs to the other series. Day 20000 carries two prints. */
const REFERENCE: Series[] = [
  {
    name: 'Prints',
    tone: 'signal',
    points: [{ x: 20000, y: 1.2 }, { x: 20000, y: 1.4 }, { x: 20001, y: null }, { x: 20002, y: 1.3 }, { x: 20003, y: 1.25 }, { x: 20004, y: 1.5 }, { x: 20005, y: 1.35 }],
  },
  { name: 'Other', tone: 'mut', points: [{ x: 20000, y: null }, { x: 20001, y: 1.1 }, { x: 20006, y: 1.15 }] },
]

describe('LineChart — keys by position, drawn in real pixels', () => {
  it('two observations on one day (the /index/reference "1 Issue"): no duplicate key, both reach the page', () => {
    // The fixture really does repeat the old key: prints on day 20000 twice.
    const oldKeys = REFERENCE[0]!.points.filter((p) => p.y !== null).map((p) => `${REFERENCE[0]!.name}-${p.x}`)
    expect(new Set(oldKeys).size).toBeLessThan(oldKeys.length)

    const chart = LineChart({ series: REFERENCE, xLabel: label, yLabel: label, title: 'Reference set' })
    expect(chart).not.toBeNull()
    expect(keyFaults(chart)).toEqual([])

    const html = renderToStaticMarkup(chart!)
    // No marker on every point (AM-W1-2): one dot per series, on its last observation.
    expect(html).not.toContain('<circle')
    expect(html.split('data-last-point').length - 1).toBe(2)
    // Both prints on day 20000 are in the hidden data table.
    expect(html).toContain('v1.2 · v1.4')
    // The words are HTML, never SVG text.
    expect(html).not.toContain('<text')
  })

  it('with the hover layer on, the chart inside it is keyed the same way', () => {
    const chart = LineChart({ series: REFERENCE, xLabel: label, yLabel: label, title: 'Reference set', hoverLabel: 'Read the chart' })
    expect(keyFaults(chart)).toEqual([])
  })

  it('ticks whose values repeat (a narrow span on a large magnitude): no duplicate key', () => {
    const lo = 1_000_000_000_000
    const chart = LineChart({
      series: [{ name: 'Tokens', points: Array.from({ length: 6 }, (_, i) => ({ x: lo + i, y: -lo - i })) }],
      xLabel: label,
      yLabel: label,
      title: 'Tokens',
    })
    expect(chart).not.toBeNull()
    expect(keyFaults(chart)).toEqual([])
    const { ticks } = niceScale([-lo - 5, 0], 5)
    expect(ticks.length).toBeLessThanOrEqual(5)
  })

  it('two series that share a name: no duplicate key', () => {
    const pts = (k: number) => Array.from({ length: 6 }, (_, i) => ({ x: i, y: i * k }))
    const chart = LineChart({
      series: [
        { name: 'Same', points: pts(1) },
        { name: 'Same', points: pts(2), dashed: true },
      ],
      xLabel: label,
      yLabel: label,
      title: 'Twins',
    })
    expect(keyFaults(chart)).toEqual([])
    const html = renderToStaticMarkup(chart!)
    expect(html).not.toContain('<circle')
    expect(html.split('data-last-point').length - 1).toBe(2)
    expect(html, 'a reference series is dashed, not red').toContain('stroke-dasharray="4 3"')
  })

  it('the walker itself finds a duplicate (so a green result means something)', () => {
    const bad = h('svg', null, h('title', null, 't'), [1, 1].map((x) => h('circle', { key: `a-${x}` })))
    expect(keyFaults(bad)).toEqual([expect.stringContaining('duplicate key "a-1"')])
  })
})
