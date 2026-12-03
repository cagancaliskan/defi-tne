/* <CellGrid> never shows a grey cell (Wave 0 T22, 24 Sep 2026; components/app/panel.tsx).

   The hairline grid is `gap-px bg-border p-px`: the grid's own background, in the border
   colour, showing through a one-pixel gap. Anywhere no cell covers shows it as a grey block,
   and callers draw a tile only when it has a value — so a commitment with three of its four
   tiles left a grey quarter (3 in 4), the desk's measured strip 2 in 3, compliance 10 in 4,
   settings › organisation 1 in 2. The grid now counts what it was given and lays `lg` out so
   every row is full: that many columns below `cols`; else `cols`, `cols + 1`, `cols − 1`,
   whichever packs; else `cols` with a blank of the cells' own surface in each hole. `md` is
   two columns, spans do not apply there, and an odd count gets one `md` blank.

   Two readings. The named cases render to static markup — `createElement`, not JSX, because
   vitest.config.ts collects `*.test.ts` only — and assert the classes the browser will lay
   out. The sweep calls `CellGrid` as the function it is and places its children the way CSS
   grid auto-placement does (row-major, no `dense`), for every count from one to twelve,
   every `cols`, with and without a full-row cell: no row at `lg` or `md` may be left short,
   and no span may exceed the column count (a `col-span` wider than the grid adds implicit
   columns). Layout in pixels is the browser's to measure, never guessed here. */
import { createElement as h, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

const { CellGrid, Cell } = await import('@/components/app/panel')
const { StatTile, StatStrip } = await import('@/components/app/stat-tile')

type Cols = 2 | 3 | 4 | 5
type Span = 1 | 2 | 3 | 4 | 5

const tile = (label: string) => h(StatTile, { key: label, label, children: h('span', null, label) })
const tiles = (n: number) => Array.from({ length: n }, (_, i) => tile(`t${String.fromCharCode(97 + i)}`))
const wide = (span: Span, key = 'wide') => h(Cell, { key, span, children: h('span', null, 'chart') })

const render = (cols: Cols, children: ReactNode) => renderToStaticMarkup(h(CellGrid, { cols, children }))

/** The grid's own class list: the first `class` in the markup is the grid's. */
const gridClass = (html: string) => /^<div class="([^"]*)"/.exec(html)?.[1].split(' ') ?? []
const fillers = (html: string, at: 'lg' | 'md') => html.split(`data-cell-filler="${at}"`).length - 1

describe('CellGrid — the named grey cells are gone', () => {
  it('a commitment with three of its four tiles (register.commitment, 3 in 4): three columns, nothing blank', () => {
    const html = render(4, [tiles(3), null, false])
    expect(gridClass(html)).toEqual(['grid', 'grid-cols-1', 'gap-px', 'bg-border', 'p-px', 'md:grid-cols-2', 'lg:grid-cols-3'])
    expect(fillers(html, 'lg')).toBe(0)
    // Three at `md` in two columns leave the last row half empty: one blank, `md` only.
    expect(fillers(html, 'md')).toBe(1)
    expect(html).toContain('class="hidden bg-background md:block lg:hidden"')
  })

  it("the desk's measured strip (desk.root, 2 in 3): two columns", () => {
    const html = renderToStaticMarkup(h(StatStrip, { cols: 3, children: tiles(2) }))
    expect(gridClass(html)).toContain('lg:grid-cols-2')
    expect(gridClass(html)).not.toContain('lg:grid-cols-3')
    expect(fillers(html, 'lg') + fillers(html, 'md')).toBe(0)
  })

  it('compliance (compliance.root, 10 in 4): five columns, two full rows', () => {
    const html = renderToStaticMarkup(h(StatStrip, { cols: 4, children: tiles(10) }))
    expect(gridClass(html)).toContain('lg:grid-cols-5')
    expect(fillers(html, 'lg') + fillers(html, 'md')).toBe(0)
  })

  it('settings › organisation (settings.org, 1 in 2): one column at every width', () => {
    const html = render(2, tiles(1))
    expect(gridClass(html)).toEqual(['grid', 'grid-cols-1', 'gap-px', 'bg-border', 'p-px', 'lg:grid-cols-1'])
    expect(fillers(html, 'lg') + fillers(html, 'md')).toBe(0)
  })

  it('a provider consent with two of four tiles (provider consent): two columns', () => {
    const html = render(4, [tiles(2), undefined, null])
    expect(gridClass(html)).toContain('lg:grid-cols-2')
    expect(fillers(html, 'lg') + fillers(html, 'md')).toBe(0)
  })

  it('a provider briefing of six months in four columns: three columns, two full rows', () => {
    const html = renderToStaticMarkup(h(StatStrip, { cols: 4, children: tiles(6) }))
    expect(gridClass(html)).toContain('lg:grid-cols-3')
    expect(fillers(html, 'lg') + fillers(html, 'md')).toBe(0)
  })
})

describe('CellGrid — what was already full is drawn exactly as before', () => {
  it('four tiles in four columns: the original class string, no blank', () => {
    const html = render(4, tiles(4))
    expect(gridClass(html)).toEqual(['grid', 'grid-cols-1', 'gap-px', 'bg-border', 'p-px', 'md:grid-cols-2', 'lg:grid-cols-4'])
    expect(html).not.toContain('data-cell-filler')
  })

  it('four tiles over a full-row chart (the desk pages): four columns, the chart keeps lg:col-span-4', () => {
    const html = render(4, [...tiles(4), wide(4)])
    expect(gridClass(html)).toContain('lg:grid-cols-4')
    expect(html).toContain('lg:col-span-4')
    expect(fillers(html, 'lg')).toBe(0)
    // Five cells at `md` (spans are `lg:` classes): the last row is completed by one blank.
    expect(fillers(html, 'md')).toBe(1)
  })

  it('four tiles and two half-row cells (the register home): four columns, spans untouched', () => {
    const html = render(4, [...tiles(4), wide(2, 'a'), wide(2, 'b')])
    expect(gridClass(html)).toContain('lg:grid-cols-4')
    expect(html.split('lg:col-span-2').length - 1).toBe(2)
    expect(fillers(html, 'lg') + fillers(html, 'md')).toBe(0)
  })
})

describe('CellGrid — counting', () => {
  it('a missing tile above a full-row chart: three columns, and the chart re-spans to the whole row', () => {
    const html = render(4, [...tiles(3), null, wide(4)])
    expect(gridClass(html)).toContain('lg:grid-cols-3')
    expect(html).toContain('lg:col-span-3')
    expect(html).not.toContain('lg:col-span-4')
    expect(fillers(html, 'lg')).toBe(0)
  })

  it('a count no column number divides (7 in 4): four columns, one blank closing the last row', () => {
    const html = render(4, tiles(7))
    expect(gridClass(html)).toContain('lg:grid-cols-4')
    expect(fillers(html, 'lg')).toBe(1)
    expect(fillers(html, 'md')).toBe(1)
    expect(html).toContain('class="hidden bg-background lg:block"')
  })

  it('a blank is inert: aria-hidden, no content, the cells’ own surface', () => {
    const html = render(4, tiles(7))
    expect(html).toMatch(/<div aria-hidden="true" data-cell-filler="lg" class="hidden bg-background lg:block"><\/div>/)
    expect(html).not.toMatch(/data-cell-filler="[a-z]+"[^>]*bg-border/)
  })

  it('a hole in the middle is filled where it is, not at the end (one tile, then a full-row chart)', () => {
    const drawn = kids(CellGrid({ cols: 4, children: [tile('only'), wide(4)] }))
    const order = drawn.map((k) => (filler(k) ?? (isValidElement(k) && k.type === Cell ? 'cell' : 'tile')))
    expect(order).toEqual(['tile', 'lg', 'lg', 'lg', 'cell'])
  })

  it('fragments are opened and null / false / undefined are not cells', () => {
    const html = render(4, [h(Fragment, { key: 'f' }, tile('a'), tile('b')), false, null, undefined, h(Fragment, { key: 'g' }, tile('c'))])
    expect(gridClass(html)).toContain('lg:grid-cols-3')
    expect(fillers(html, 'lg')).toBe(0)
  })

  it('an empty grid draws nothing — not a grey line of padding', () => {
    expect(render(4, [null, false])).toBe('')
    expect(render(3, [])).toBe('')
  })
})

/* ---- the sweep ------------------------------------------------------------------------- */

type Drawn = ReactElement<{ span?: Span; className?: string; 'data-cell-filler'?: 'lg' | 'md' }>

function kids(el: unknown): Drawn[] {
  const grid = el as ReactElement<{ className: string; children: Drawn[] }>
  return grid.props.children
}
const filler = (k: Drawn) => (k.type === 'div' ? (k.props['data-cell-filler'] ?? null) : null)

/** Row-major auto-placement, as a browser does it without `dense`. True when every row is full. */
function rowsFull(spans: number[], n: number): boolean {
  let used = 0
  for (const s of spans) {
    if (s > n) return false
    if (used > 0 && used + s > n) return false
    used = (used + s) % n
  }
  return used === 0
}

describe('CellGrid — the sweep: no row is left short at lg or md', () => {
  const COLS: Cols[] = [2, 3, 4, 5]
  const shapes: { name: string; cols: Cols; children: ReactElement[] }[] = []
  for (const cols of COLS)
    for (let n = 1; n <= 12; n++) {
      shapes.push({ name: `${n} tiles in ${cols}`, cols, children: tiles(n) })
      shapes.push({ name: `${n} tiles and a full-row cell in ${cols}`, cols, children: [...tiles(n), wide(cols as Span)] })
      if (cols >= 3) shapes.push({ name: `${n} tiles and a two-wide cell in ${cols}`, cols, children: [...tiles(n), wide(2)] })
    }

  it.each(shapes)('$name', ({ cols, children }) => {
    const el = CellGrid({ cols, children }) as ReactElement<{ className: string }>
    const cls = el.props.className.split(' ')
    const lg = Number(/^lg:grid-cols-(\d)$/.exec(cls.find((c) => c.startsWith('lg:grid-cols-')) ?? '')?.[1])
    const md = cls.includes('md:grid-cols-2') ? 2 : 1
    const drawn = kids(el)
    const real = drawn.filter((k) => filler(k) === null)
    expect(real).toHaveLength(children.length)

    const lgSpans = drawn.filter((k) => filler(k) !== 'md').map((k) => (k.type === Cell ? (k.props.span ?? 1) : 1))
    expect(lg).toBeGreaterThanOrEqual(1)
    expect(lg).toBeLessThanOrEqual(5)
    expect(rowsFull(lgSpans, lg)).toBe(true)

    const mdSpans = drawn.filter((k) => filler(k) !== 'lg').map(() => 1)
    expect(rowsFull(mdSpans, md)).toBe(true)

    // A full-row cell stays a full row whatever the column count became.
    const full = drawn.find((k) => k.type === Cell && k.key === '.$wide')
    if (full && children.some((c) => c.type === Cell && (c.props as { span: number }).span >= cols)) expect(full.props.span).toBe(lg)
  })
})
