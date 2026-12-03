/* <DataTable>'s Wave 3 additions (B1-C0, 26 Sep 2026; BUILD-SPEC-W3-7 V24; w3-register.md §4.1,
   §6.2; DESIGN-DIRECTION T2 "Under 640 px", "Umbrella").

   Rendered to static markup with `createElement` (vitest.config.ts collects `*.test.ts` only —
   the spec's `data-table.test.tsx` would never run). What a static render can prove:
     · a table that passes none of the new props renders none of their markup (the byte-for-byte
       pins live in workspace-kit.test.ts);
     · stacked rows: under 640px the table region hides and one list of two-line rows takes its
       place, a row per record, name and chip then one muted meta line;
     · the whole row opens: the row names its href, and a stacked row IS the link (no link
       inside a link);
     · umbrellas: a member row is indented, the umbrella row is at weight 500;
     · no hue class, no underline, no coloured edge anywhere in the new markup.
   The click itself (a plain click on the row clicks the row's own link) is the browser's, and is
   exercised by e2e/journeys/register.spec.ts at the closing gate. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode; scroll?: boolean; prefetch?: boolean }) => {
    const attrs: Record<string, unknown> = { ...rest }
    delete attrs.scroll
    delete attrs.prefetch
    return h('a', { href, ...attrs }, children)
  },
  useLinkStatus: () => ({ pending: false }),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}))

const { DataTable } = await import('@/components/app/data-table')
type Column<T> = import('@/components/app/data-table').Column<T>

type R = { key: string; name: string; parent: boolean; depth: number; ends: string }
const rows: R[] = [
  { key: 'u', name: 'Umbrella commitment', parent: true, depth: 0, ends: 'in 381 days' },
  { key: 'm', name: 'Member draw', parent: false, depth: 1, ends: 'in 16 days' },
  { key: 'o', name: 'OpenAI prepaid credits', parent: false, depth: 0, ends: 'in 108 days' },
]
const labels = {
  empty: 'No rows.', previous: 'Previous', next: 'Next', sortAscending: 'Sort asc', sortDescending: 'Sort desc',
  qualityLegend: '', page: 'Page {page} of {pages}', rowsShown: '{shown} of {total} rows', scrollRegion: 'Table', sortNone: '',
}
const columns: Column<R>[] = [
  { id: 'name', header: 'Commitment', accessor: (r: R) => h('a', { href: `/register/commitments/${r.key}`, 'data-row-link': '' }, r.name) },
  { id: 'ends', header: 'Ends', accessor: (r: R) => r.ends },
]
const base = { columns, rows, rowKey: (r: R) => r.key, labels, where: 't:w3' }
const render = (props: Record<string, unknown> = {}) => renderToStaticMarkup(h(DataTable<R>, { ...base, ...props }))
const mobileRow = (r: R) => ({ title: r.name, chip: h('span', { 'data-chip': '' }, 'Verified'), meta: `${r.ends} · $90,000` })
const rowHref = (r: R) => `/register/commitments/${r.key}`

/** The opening tag of the first element carrying `marker`. */
const tagOf = (html: string, marker: string) => {
  const at = html.indexOf(marker)
  expect(at, marker).toBeGreaterThan(-1)
  return html.slice(html.lastIndexOf('<', at), html.indexOf('>', at) + 1)
}
const classOf = (tag: string) => tag.match(/class="([^"]*)"/)?.[1].split(/\s+/) ?? []
/** Tailwind palette hues, and any line: what the founder's rules forbid in house markup. */
const HUE = /\b(?:text|bg|border|ring|outline|fill|stroke|decoration)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d{2,3}\b/
const LINE = /\b(?:underline|overline|decoration-|border-(?:primary|destructive|accent|signal|state|up|down)|border-[lrtb]-2)/
/** Class tokens the stock catalog file ships (components/ui/item.tsx is never edited, rule 16):
 *  `ItemTitle`'s `underline-offset-4` and `ItemDescription`'s `[&>a]:underline` are the author's,
 *  inert while no link sits inside them — which the stacked row guarantees (a link is the whole
 *  row, never inside the description). What is checked is what this component ADDS. */
const STOCK = new Set(readFileSync(join(process.cwd(), 'components', 'ui', 'item.tsx'), 'utf8').match(/[^\s"'`]+/g) ?? [])
const authored = (html: string) =>
  [...html.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].replace(/&amp;/g, '&').replace(/&gt;/g, '>').split(/\s+/)).filter((c) => c && !STOCK.has(c)).join(' ')

describe('DataTable — without the Wave 3 props, none of their markup', () => {
  it('no stacked list, no row href, no depth, no emphasis, no hidden table', () => {
    const html = render()
    for (const marker of ['data-stacked-rows', 'data-row-href', 'data-depth', 'data-emphasis', 'max-sm:hidden', 'cursor-pointer', 'padding-left']) {
      expect(html, marker).not.toContain(marker)
    }
    expect(classOf(tagOf(html.slice(html.indexOf('<tbody')), 'data-slot="table-row"'))).toEqual(['border-b', 'transition-colors', 'hover:bg-muted/50', 'has-aria-expanded:bg-muted/50', 'data-[state=selected]:bg-muted', 'group/row'])
  })

  it('mobileRow alone stacks at the one breakpoint there is (stackBelow defaults to sm)', () => {
    expect(render({ mobileRow })).toContain('data-stacked-rows')
  })
})

describe('DataTable — stacked rows under 640px (mobileRow + stackBelow)', () => {
  const html = render({ mobileRow, stackBelow: 'sm', regionLabel: 'Commitments' })

  it('the table region hides under sm, and one list shows only there', () => {
    expect(classOf(tagOf(html, 'role="region"'))).toContain('max-sm:hidden')
    const list = tagOf(html, 'data-stacked-rows')
    expect(list).toMatch(/role="list"/)
    expect(list).toMatch(/aria-label="Commitments"/)
    expect(classOf(list)).toEqual(['sm:hidden'])
  })

  it('one listitem per row: the name and its chip, then one muted meta line', () => {
    expect([...html.matchAll(/role="listitem"/g)]).toHaveLength(rows.length)
    expect([...html.matchAll(/data-stacked-row="(\w)"/g)].map((m) => m[1])).toEqual(['u', 'm', 'o'])
    const item = html.slice(html.indexOf('data-stacked-row="o"'))
    expect(item).toMatch(/data-slot="item-title"[^>]*>OpenAI prepaid credits</)
    expect(item.indexOf('data-chip')).toBeGreaterThan(item.indexOf('OpenAI prepaid credits'))
    expect(item).toMatch(/data-slot="item-description"[^>]*>in 108 days · \$90,000</)
  })

  it('a divider is the house hairline, never a coloured edge; no hue, no underline in the new markup', () => {
    const list = html.slice(html.indexOf('data-stacked-rows'))
    expect(classOf(tagOf(list, 'role="listitem"'))).toEqual(expect.arrayContaining(['border-b', 'border-border', 'last:border-b-0']))
    expect(list).not.toMatch(HUE)
    expect(authored(list)).not.toMatch(LINE)
    expect(list.match(/data-slot="item-description"[^>]*>[^<]*</g)?.length, 'nothing but text in the meta line (R4)').toBe(rows.length)
  })

  it('an empty table says its empty sentence in the list too', () => {
    const empty = render({ mobileRow, stackBelow: 'sm', rows: [] })
    expect(empty.slice(empty.indexOf('data-stacked-rows'))).toContain('No rows.')
  })
})

describe('DataTable — the whole row opens its record (rowHref)', () => {
  const html = render({ mobileRow, stackBelow: 'sm', rowHref })

  it('each row names its href and shows the pointer; the row is not itself a link', () => {
    const tr = tagOf(html, 'data-row-href="/register/commitments/o"')
    expect(tr.startsWith('<tr')).toBe(true)
    expect(classOf(tr)).toContain('cursor-pointer')
    expect(tr).not.toMatch(/role=|tabindex=/)
  })

  it('a stacked row IS the link, and no link holds another', () => {
    const list = html.slice(html.indexOf('data-stacked-rows'))
    const links = [...list.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
    expect(links.map((m) => m[1])).toEqual(rows.map(rowHref))
    for (const m of links) expect(m[2], 'no nested anchor').not.toMatch(/<a\b/)
  })

  it('a row with no href opens nothing', () => {
    const some = render({ rowHref: (r: R) => (r.key === 'o' ? rowHref(r) : undefined) })
    expect([...some.matchAll(/data-row-href=/g)]).toHaveLength(1)
  })
})

describe('DataTable — umbrellas (rowDepth, rowEmphasis)', () => {
  const html = render({ mobileRow, stackBelow: 'sm', rowDepth: (r: R) => r.depth, rowEmphasis: (r: R) => r.parent })

  it('the umbrella row is at weight 500; its member is indented 24px a level, with no glyph', () => {
    const umbrella = tagOf(html, 'data-emphasis=""')
    expect(umbrella.startsWith('<tr')).toBe(true)
    expect(classOf(umbrella)).toContain('font-medium')
    const member = html.slice(html.indexOf('data-depth="1"'))
    expect(member.startsWith('data-depth="1"')).toBe(true)
    // An unboxed table's first cell has no padding of its own (Round 4 §1.7), so the 24px is all of it.
    expect(member).toMatch(/<td[^>]*style="padding-left:1.5rem"/)
    expect([...html.matchAll(/data-depth=/g)], 'only the member (table row and stacked row)').toHaveLength(2)
    expect(html).not.toMatch(/[▸▾›└├]/)
  })

  it('the stacked member carries the same indent', () => {
    const list = html.slice(html.indexOf('data-stacked-rows'))
    const member = tagOf(list, 'data-stacked-row="m"')
    expect(member).toContain('style="padding-left:calc(0.75rem + 1.5rem)"')
    expect(tagOf(list, 'data-stacked-row="o"')).not.toContain('padding-left')
  })
})
