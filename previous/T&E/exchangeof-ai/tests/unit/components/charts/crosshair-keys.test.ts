/* <Crosshair> and <ChartLegend> key their entries by identity, never by series name
   (Wave 0 residual, 24 Sep 2026; verdict-1 #9 — X1 fixed the same fault in line-chart.tsx).

   The readout's markers and lines and the legend's entries were keyed `v.name` / `it.name`.
   Two series may share a name, and two entries with one key is React's duplicate-key warning
   — the console error the dev overlay counts as "1 Issue". Each entry now keys by the
   caller's `id` when it gives one, else by its position.

   React's server renderer does not check keys, and the readout only draws once a pointer or
   focus sets its index, so <Crosshair> is called here as the function it is with `useState`
   answering "the first readout is showing", and its element tree is walked with the client
   reconciler's rule: within one mapped list, no two elements share a key.

   AND EACH ENTRY'S COLOUR KEY IS A DOT (Wave 0 round 3, verdict2-1 #11). Both lists drew a
   2px-high coloured stroke beside each name — a line as a marker, which CLAUDE.md rule 6 bans
   anywhere. The last block renders both to markup and reads the swatch itself. */
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('react', async (importOriginal) => {
  const real = await importOriginal<typeof import('react')>()
  // The readout at index 0 is showing; nothing here needs to change it.
  return { ...real, useState: <T,>() => [0 as unknown as T, () => {}] as const }
})

const { Crosshair, ChartLegend } = await import('@/components/charts/crosshair')

/** Every duplicate or missing key in a mapped list, as the client reconciler reports it. */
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
    const children = (el.props as { children?: ReactNode }).children
    if (Array.isArray(children)) list(children, false, where)
    else if (isValidElement(children)) element(children, where)
  }
  if (isValidElement(node)) element(node, 'root')
  return faults
}

/** Every key inside mapped lists, in tree order. */
function keysOf(node: ReactNode, out: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((n) => keysOf(n, out))
  else if (isValidElement(node)) {
    if (node.key !== null) out.push(node.key)
    keysOf((node.props as { children?: ReactNode }).children, out)
  }
  return out
}

const PAD = { l: 40, r: 12, t: 12, b: 28 }
// Two series that share a name — the case the name key could not survive.
const SAME_NAME = [
  { name: 'Prints', value: '1.20', tone: 'var(--signal)' },
  { name: 'Prints', value: '1.40', tone: 'var(--muted-foreground)' },
]

describe('Crosshair — readout entries keyed by identity', () => {
  it('two series with one name: no duplicate key in the markers or the readout lines', () => {
    const tree = Crosshair({ width: 640, height: 220, pad: PAD, label: 'Read the chart', readouts: [{ px: 100, label: 'day', values: SAME_NAME }] })
    expect(keyFaults(tree)).toEqual([])
    // Both lines are drawn: two markers and two readout rows, keyed by position.
    expect(keysOf(tree).filter((k) => k.startsWith('at:'))).toEqual(['at:0', 'at:1', 'at:0', 'at:1'])
  })

  it("a caller's own id is the key when it gives one", () => {
    const values = SAME_NAME.map((v, i) => ({ ...v, id: `s${i}` }))
    const tree = Crosshair({ width: 640, height: 220, pad: PAD, label: 'Read the chart', readouts: [{ px: 100, label: 'day', values }] })
    expect(keyFaults(tree)).toEqual([])
    expect(keysOf(tree)).toEqual(['id:s0', 'id:s1', 'id:s0', 'id:s1'])
  })
})

describe('ChartLegend — entries keyed by identity', () => {
  it('two entries with one name: no duplicate key, both drawn', () => {
    const tree = ChartLegend({ items: [{ name: 'Active', tone: 'var(--chart-1)' }, { name: 'Active', tone: 'var(--chart-2)' }] })
    expect(keyFaults(tree)).toEqual([])
    expect(keysOf(tree)).toEqual(['at:0', 'at:1'])
  })
})

/** Every series swatch in rendered markup, and every span drawn as a line (a fixed
 *  height of a few px, or a pixel rule) — the shape the founder banned as a marker. */
const swatches = (html: string) => html.match(/<span[^>]*data-series-dot[^>]*>/g) ?? []
const LINE_SHAPED = /<span[^>]*class="[^"]*\b(?:h-\[[1-3]px\]|h-px|h-0\.5)\b[^"]*"[^>]*>/

describe('series keys are dots, never lines', () => {
  it('the readout: one round swatch per series, in its own tone, and no line-shaped span', () => {
    const html = renderToStaticMarkup(createElement(Crosshair, { width: 640, height: 220, pad: PAD, label: 'Read the chart', readouts: [{ px: 100, label: 'day', values: SAME_NAME }] }))
    const dots = swatches(html)
    expect(dots).toHaveLength(SAME_NAME.length)
    SAME_NAME.forEach((v, i) => {
      expect(dots[i]).toMatch(/\bsize-2\b/)
      expect(dots[i]).toMatch(/\brounded-full\b/)
      expect(dots[i]).toContain(`background-color:${v.tone}`)
      expect(dots[i]).toContain('aria-hidden="true"')
    })
    expect(html).not.toMatch(LINE_SHAPED)
  })

  it('the legend: one round swatch per entry, and no line-shaped span', () => {
    const items = [{ name: 'Active', tone: 'var(--chart-1)' }, { name: 'Closed', tone: 'var(--chart-2)' }]
    const html = renderToStaticMarkup(createElement(ChartLegend, { items }))
    const dots = swatches(html)
    expect(dots).toHaveLength(items.length)
    items.forEach((it, i) => {
      expect(dots[i]).toMatch(/\brounded-full\b/)
      expect(dots[i]).toContain(`background-color:${it.tone}`)
    })
    expect(html).not.toMatch(LINE_SHAPED)
  })

  it('the source draws no swatch as a stroke', () => {
    const src = readFileSync(join(__dirname, '..', '..', '..', '..', 'components', 'charts', 'crosshair.tsx'), 'utf8')
    expect(src).not.toMatch(/h-\[2px\]/)
  })
})
