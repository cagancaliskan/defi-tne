/* The Market's house components (W2, BUILD-SPEC §3.3; DESIGN-DIRECTION T0–T2, §2.6):
   components/app/{market-layout, instrument-select, blotter, more-menu, remember-instrument}.tsx,
   PageHeader's `dock`, DataTable's `fill` and `hideBelowMd`; and the colour hooks — identity.tsx
   and the accent on the current chip, tab and row (ADR-0010).

   Rendered to static markup the way tests/unit/lib/relative.test.ts renders <Relative> —
   `createElement`, not JSX, because vitest.config.ts collects `*.test.ts` only. What is
   asserted is what e2e/journeys and axe will read on the real page: the markers, the
   accessible names, the solid fill on the current view, no count in the view strip, and the
   one structural rule a static render CAN prove — no link holds a button or a provenance
   trigger (axe `nested-interactive`, plan §0.2 fact 6).

   Layout itself (the fold, `mine` ≥ 240px, `capacity` ≥ 40px or ≥ 160px with the Offers) is
   measured in a browser by e2e/journeys/viewport.spec.ts, never guessed here. */
import { createHash } from 'node:crypto'
import { createElement as h, Fragment, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { reverseRoles } from '../../../../scripts/codemods/type-roles'

vi.mock('@/i18n/navigation', () => ({
  // next-intl's Link, minus the router: an <a> with every attribute the component set. `scroll`
  // and `prefetch` are router options, not attributes, so they are dropped as Link drops them.
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode; scroll?: boolean; prefetch?: boolean }) => {
    const attrs: Record<string, unknown> = { ...rest }
    delete attrs.scroll
    delete attrs.prefetch
    return h('a', { href, ...attrs }, children)
  },
  useLinkStatus: () => ({ pending: false }),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}))

const { IdentityMark, identityVar, byIdentityOrder, isInstrumentKind, IDENTITY_ORDER } = await import('@/components/app/identity')
const { MarketLayout } = await import('@/components/app/market-layout')
const { InstrumentSelect } = await import('@/components/app/instrument-select')
const { Blotter } = await import('@/components/app/blotter')
const { MoreMenu } = await import('@/components/app/more-menu')
const { RememberInstrument } = await import('@/components/app/remember-instrument')
const { ChipLink, Chip } = await import('@/components/app/toolbar')
const { PageHeader, PageTabs, DOCK_PAD } = await import('@/components/app/page-header')
const { DataTable, COLUMN_WIDTH } = await import('@/components/app/data-table')
type Column<T> = import('@/components/app/data-table').Column<T>
const { SellerTable } = await import('@/app/[locale]/(customer)/market/_components/seller-table')
const { Figure } = await import('@/components/figure/figure')
const { Button } = await import('@/components/ui/button')
const { EmptyState } = await import('@/components/app/empty-state')
const { KeyValueList } = await import('@/components/app/key-value-list')

const render = (el: ReturnType<typeof h>) => renderToStaticMarkup(el)
const NOW = '2026-09-14T09:00:00.000Z'
const countObs = (value: string) => ({ value, unit: 'count' as const, decimals: 0, observedAt: NOW, quality: 'measured' as const, sourceKind: 'derived' as const, method: '#market' as const })

/** Every <a>…</a> in the markup (links never nest, so a lazy match is exact). */
const anchors = (html: string) => [...html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].map((m) => m[0])
/** The opening tag of the element carrying `marker`. */
const tagOf = (html: string, marker: string) => {
  const at = html.indexOf(marker)
  expect(at, marker).toBeGreaterThan(-1)
  return html.slice(html.lastIndexOf('<', at), html.indexOf('>', at) + 1)
}
const classOf = (tag: string) => tag.match(/class="([^"]*)"/)?.[1].replace(/&gt;/g, '>').replace(/&amp;/g, '&').split(/\s+/) ?? []

const SEED = ['anthropic_pt', 'azure_ptu', 'bedrock_pt', 'neocloud_top', 'openai_gc', 'vertex_gsu'] as const

/* ── <MarketLayout> ───────────────────────────────────────────────────────────────────── */

describe('<MarketLayout>', () => {
  const layout = (p: Partial<Parameters<typeof MarketLayout>[0]> = {}) =>
    render(h(MarketLayout, { seat: 'buyer', capacity: h('p', null, 'cap'), capacityLabel: 'Capacity', mine: h('p', null, 'rows'), mineLabel: 'Your transfers', ...p }))

  it('the root carries data-workspace, data-seat and data-template="table"; two named sections in reading order', () => {
    const html = layout()
    expect(tagOf(html, 'data-workspace=')).toMatch(/data-workspace="" data-seat="buyer" data-template="table"/)
    expect([...html.matchAll(/<section data-workspace-region="(\w+)" aria-label="([^"]+)"/g)].map((m) => [m[1], m[2]])).toEqual([
      ['capacity', 'Capacity'],
      ['mine', 'Your transfers'],
    ])
  })

  it('≥ md: `mine` takes what is left and scrolls inside; `capacity` keeps its height — 200px to 42% only with the Offers', () => {
    expect(classOf(tagOf(layout(), 'data-workspace-region="mine"'))).toEqual(expect.arrayContaining(['md:flex-1', 'md:min-h-0']))
    const plain = classOf(tagOf(layout(), 'data-workspace-region="capacity"'))
    expect(plain).toContain('shrink-0')
    expect(plain).not.toContain('md:min-h-[200px]')
    expect(classOf(tagOf(layout({ offers: true }), 'data-workspace-region="capacity"'))).toEqual(expect.arrayContaining(['md:min-h-[200px]', 'md:max-h-[42%]']))
  })

  it('flat: no tray, no panel ring, no coloured edge — one neutral hairline under the capacity region; a lone sentence is not boxed', () => {
    const html = layout({ line: h('p', { 'data-market-authority': 'none' }, 'Nobody can sell or buy for Northwind yet.') })
    expect(html).not.toMatch(/surface-plane|surface-panel|panel-ring|ring-|shadow|border-(primary|destructive|accent|signal|state|up|down)/)
    expect(classOf(tagOf(html, 'data-workspace-region="capacity"'))).toContain('border-b')
    expect(html).toMatch(/<div class="shrink-0"><p data-market-authority/)
  })

  it('a seat that does not buy has no capacity region at all', () => {
    const html = render(h(MarketLayout, { seat: 'seller', mine: h('p', null, 'rows'), mineLabel: 'Your transfers' }))
    expect(html).not.toContain('data-workspace-region="capacity"')
    expect(html).toContain('data-seat="seller"')
  })
})

/* ── <InstrumentSelect> ───────────────────────────────────────────────────────────────── */

describe('<InstrumentSelect>', () => {
  // The caller passes the board's OPEN instruments only (marketData filters Bedrock out).
  const open = SEED.filter((c) => c !== 'bedrock_pt')
  const options = open.map((c) => ({ value: `/market?i=${c}`, label: `${c} · West Europe`, description: c === 'openai_gc' ? 'Ask sellers for prices' : 'Desk-brokered' }))
  const html = render(h(InstrumentSelect, { options, value: '/market?i=azure_ptu', label: 'Choose capacity' }))

  it('one select at every width, named, showing the current instrument’s name alone', () => {
    const trigger = tagOf(html, 'data-instrument-select')
    expect(trigger).toMatch(/aria-label="Choose capacity"/)
    expect(classOf(trigger)).not.toContain('md:hidden')
    expect(classOf(trigger)).not.toContain('max-md:hidden')
    expect(html).toContain('azure_ptu · West Europe')
    // The descriptions are the (closed) list's second lines, never the trigger's.
    expect(html).not.toContain('Ask sellers for prices')
  })

  it('never offers a rule refused in writing', () => {
    expect(html).not.toContain('bedrock_pt')
  })
})

/* ── <Blotter> ────────────────────────────────────────────────────────────────────────── */

describe('<Blotter>', () => {
  const tabs = [
    { label: 'Open', href: '/market', current: true },
    { label: 'History', href: '/market?view=history', current: false },
    { label: 'Money', href: '/market?view=money', current: false },
  ]
  const more = h(MoreMenu, { label: 'More', items: [{ label: 'Transfers (CSV)', href: '/en/market/export?tab=transfers&view=open', download: true }, { label: 'All signed documents', href: '/market?sheet=documents' }] })
  const html = render(h(Blotter, { heading: 'Your transfers', tabs, tabsLabel: 'Your transfers', more, children: h('p', null, 'rows') }))

  it('a visible h2, then the view choice at every width, then the ⋯ menu', () => {
    expect(html).toMatch(/<h2 class="[^"]*">Your transfers<\/h2>/)
    expect(html).not.toMatch(/sr-only/)
    const strip = classOf(tagOf(html, 'data-blotter-tabs'))
    expect(strip).not.toContain('max-md:hidden')
    expect(strip).not.toContain('hidden')
    expect(html.indexOf('data-blotter-tabs')).toBeLessThan(html.indexOf('data-more-menu'))
  })

  /* Round 4 · D7: Open · History · Money were three links above the rows (P17's budget is six
     controls there). They are ONE select: a combobox named by the region, showing the current
     view's word, with no link left in the heading row. */
  it('the views are ONE select (D7): a combobox named by the region, showing the current view, no link', () => {
    const at = html.indexOf('data-blotter-tabs')
    const strip = html.slice(at, html.indexOf('data-blotter-body'))
    expect(strip.match(/role="combobox"/g)).toHaveLength(1)
    expect(tagOf(strip, 'role="combobox"')).toMatch(/aria-label="Your transfers"/)
    expect(strip).toContain('data-view-select="blotter"')
    expect(strip.replace(/<[^>]*>/g, '')).toContain('Open')
    expect(strip).not.toMatch(/<a\b/)
  })

  it('no digit in the view choice; no card, band or ring', () => {
    const at = html.indexOf('data-blotter-tabs')
    const strip = html.slice(html.indexOf('>', at) + 1, html.indexOf('data-blotter-body'))
    expect(strip.replace(/<[^>]*>/g, '')).not.toMatch(/\d/)
    expect(html).not.toMatch(/surface-band|surface-panel|ring-panel-ring|border-b|underline/)
  })

  it('a view list with none marked current still shows the first view', () => {
    const none = render(h(Blotter, { heading: 'Your transfers', tabs: tabs.map((t) => ({ ...t, current: false })), tabsLabel: 'Your transfers', children: null }))
    expect(none.slice(none.indexOf('data-blotter-tabs')).replace(/<[^>]*>/g, '')).toContain('Open')
  })
})

/* ── <MoreMenu> ───────────────────────────────────────────────────────────────────────── */

describe('<MoreMenu>', () => {
  it('a ghost icon-only trigger, named, holding the ellipsis — one of the four icon-only controls', () => {
    const html = render(h(MoreMenu, { label: 'More', items: [{ label: 'Ledger lines (CSV)', href: '/en/market/export?tab=money&view=journal', download: true }] }))
    const trigger = tagOf(html, 'data-more-menu')
    expect(trigger).toMatch(/aria-label="More"/)
    expect(trigger).toMatch(/data-variant="ghost" data-size="icon-sm"/)
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/)
  })

  it('nothing to offer renders nothing', () => {
    expect(render(h(MoreMenu, { label: 'More', items: [] }))).toBe('')
  })

  it('`name` tells two menus on one page apart (D7: the capacity line has its own ⋯)', () => {
    expect(tagOf(render(h(MoreMenu, { label: 'More', name: 'capacity', items: [{ label: 'Activity', href: '/market?sheet=activity' }] })), 'data-more-menu')).toMatch(/data-more-menu="capacity"/)
    expect(tagOf(render(h(MoreMenu, { label: 'More', items: [{ label: 'Activity', href: '/market?sheet=activity' }] })), 'data-more-menu')).toMatch(/data-more-menu=""/)
  })
})

/* ── <PageHeader dock> ────────────────────────────────────────────────────────────────── */

describe('<PageHeader dock>', () => {
  /* Round 4 · D1 (11 Oct 2026): the bar is drawn only on a page a menu entry owns, so the dock's
     offset is the shell's `--bottom-bar-h` (3.5rem with the bar, 0px without), falling back to
     3.5rem outside a shell that sets it — the old literal `3.5rem` floated the dock over nothing
     on a page with no bar. */
  it('below md the one action docks above the bottom bar (the shell’s --bottom-bar-h), full width and 44px; ≥ md it sits against the title', () => {
    const html = render(h(PageHeader, { title: 'Market', dock: true, actions: h(Button, { asChild: true }, h('a', { href: '/market/transfers/new' }, 'Sell capacity')) }))
    const actions = classOf(tagOf(html, 'data-page-actions'))
    expect(actions).toEqual(expect.arrayContaining(['max-md:fixed', 'max-md:inset-x-4', 'max-md:bottom-[calc(var(--bottom-bar-h,3.5rem)+env(safe-area-inset-bottom)+0.5rem)]', 'max-md:[&>*]:h-11', 'max-md:[&>*]:w-full']))
    expect(actions, 'no literal bar height').not.toContain('max-md:bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.5rem)]')
    expect(actions.some((c) => c.startsWith('md:') && c.includes('fixed'))).toBe(false)
    expect(DOCK_PAD).toBe('max-md:pb-16')
  })

  it('without `dock`, the header is what it was', () => {
    const html = render(h(PageHeader, { title: 'Market', actions: h('a', { href: '/x' }, 'Go') }))
    expect(tagOf(html, 'data-page-actions')).toBe('<div data-page-actions="true" class="flex max-w-full shrink-0 flex-wrap items-center gap-2">')
  })

  /* Round 4 · Wave 2 fix E2 (11 Oct 2026): a `shrink-0` box is its children's width on one line, so
     its own `flex-wrap` never fired and the Spend header stood up to 206 px past a 390 phone.
     Capped at the row's width (both forms), the actions wrap inside their own box. */
  it('the actions box never grows past the header row, docked or not, so its children wrap', () => {
    for (const dock of [false, true]) {
      const html = render(h(PageHeader, { title: 'Spend', dock, actions: h('a', { href: '/x' }, 'Go') }))
      const actions = classOf(tagOf(html, 'data-page-actions'))
      expect(actions).toEqual(expect.arrayContaining(['max-w-full', 'flex-wrap']))
    }
  })
})

/* ── identity (ADR-0010) ──────────────────────────────────────────────────────────────── */

describe('identity (ADR-0010)', () => {
  it('the validated order is the enum order', () => {
    expect([...IDENTITY_ORDER]).toEqual(['azure_ptu', 'openai_gc', 'vertex_gsu', 'bedrock_pt', 'anthropic_pt', 'neocloud_top'])
    expect([...SEED].sort(byIdentityOrder)).toEqual([...IDENTITY_ORDER])
    // Unknown codes sort last and keep their relative order.
    expect(['x_unknown', 'neocloud_top', 'azure_ptu'].sort(byIdentityOrder)).toEqual(['azure_ptu', 'neocloud_top', 'x_unknown'])
  })
  it('identityVar names the token; isInstrumentKind is the enum', () => {
    expect(identityVar('bedrock_pt')).toBe('var(--identity-bedrock_pt)')
    expect(isInstrumentKind('openai_gc')).toBe(true)
    expect(isInstrumentKind('openai')).toBe(false)
  })
  it('one shape: an 8px dot, filled with the identity hue', () => {
    const dot = render(h(IdentityMark, { instrument: 'vertex_gsu' }))
    expect(dot).toBe('<span data-identity="vertex_gsu" aria-hidden="true" class="inline-block size-2 shrink-0 rounded-full" style="background-color:var(--identity-vertex_gsu)"></span>')
  })
  it('never an edge (founder, 23 Sep 2026: coloured edges are AI slop): no box-shadow, no border, no absolute overlay', () => {
    const dot = render(h(IdentityMark, { instrument: 'azure_ptu', className: 'self-center' }))
    expect(dot).not.toMatch(/box-shadow|border|absolute|inset/)
  })
  it('aria-hidden beside a name; with `label` it is an image named by it', () => {
    const named = render(h(IdentityMark, { instrument: 'azure_ptu', label: 'Azure PTU' }))
    expect(named).toContain('role="img"')
    expect(named).toContain('aria-label="Azure PTU"')
    expect(named).not.toContain('aria-hidden')
  })
  it('never colours text: no identity token reaches a `color` declaration', () => {
    expect(render(h(IdentityMark, { instrument: 'azure_ptu' }))).not.toMatch(/(^|[;"])color:/)
  })
})

/* ── the accent (ADR-0010): current chip, pressed chip, current tab ────────────────────────
   Round 4 · D2 (11 Oct 2026): a filter chip holds a chosen VALUE, so it is the solid
   `bg-primary`; the light `--accent-ui` fill is LOCATION (a page tab, the rail) and nothing else. */

describe('the accent marks where you are; a chosen value is the solid primary fill', () => {
  it('ChipLink: current = the solid primary fill; otherwise neither fill', () => {
    const on = classOf(tagOf(render(h(ChipLink, { href: '/x', current: true, children: 'Offers' })), '<a'))
    expect(on).toEqual(expect.arrayContaining(['border-transparent', 'bg-primary', 'text-primary-foreground']))
    expect(on.join(' ')).not.toContain('accent-ui')
    const off = render(h(ChipLink, { href: '/x', children: 'Offers' }))
    expect(off).not.toMatch(/accent-ui|bg-primary/)
    expect(off).not.toContain('aria-current')
  })
  it('Chip: the pressed state is the same solid primary fill, on aria-pressed', () => {
    const cls = classOf(tagOf(render(h(Chip, { pressed: true, children: 'All' })), '<button'))
    expect(cls).toEqual(expect.arrayContaining(['aria-pressed:border-transparent', 'aria-pressed:bg-primary', 'aria-pressed:text-primary-foreground']))
    expect(cls.join(' ')).not.toContain('accent-ui')
  })
  it('PageTabs: the current tab is a solid fill', () => {
    const html = render(h(PageTabs, { label: 'Tabs', items: [{ label: 'One', href: '/1', current: true }, { label: 'Two', href: '/2', current: false }] }))
    const [one, two] = anchors(html)
    expect(one).toContain('aria-current="page"')
    expect(classOf(tagOf(one, '<a'))).toEqual(expect.arrayContaining(['bg-accent-ui', 'text-accent-ui-foreground', 'rounded-md']))
    expect(two).not.toContain('accent-ui')
    expect(html).not.toMatch(/border-b|underline/)
  })
  it('PageTabs: the strip is a scrollport with 4px of room, so a tab’s focus outline is not clipped', () => {
    // The house outline sits 4px outside the tab (2px offset + 2px width); `overflow-x-auto`
    // clips at the padding box on both axes. `p-1` makes the room, `-m-1` gives it back.
    const html = render(h(PageTabs, { label: 'Tabs', items: [{ label: 'One', href: '/1', current: true }] }))
    expect(classOf(tagOf(html, '<nav'))).toEqual(expect.arrayContaining(['overflow-x-auto', 'p-1', '-m-1']))
  })
})

const tableLabels = { empty: 'Nothing.', previous: 'Previous', next: 'Next', sortAscending: 'Sort ascending', sortDescending: 'Sort descending', qualityLegend: 'legend', page: 'Page {page} of {pages}', rowsShown: '{shown} of {total} rows', scrollRegion: 'Offers', sortNone: 'none' }


/* ── unboxed house parts (Round 4 · polish §1.3, 11 Oct 2026) ─────────────────────────────
   A box round something that already has its own row rules is a second line saying the same
   thing: EmptyState is a sentence on the page's ground, KeyValueList's rows are divided by the
   hairline with no side padding unless a caller asks for the box. */

describe('unboxed: <EmptyState> and <KeyValueList>', () => {
  it('EmptyState: no border, no card fill, no radius — the sentence and its one outline action', () => {
    const html = render(h(EmptyState, { sentence: 'No transfers yet.', action: { label: 'Sell capacity', href: '/market/transfers/new' } }))
    const root = tagOf(html, 'data-empty-state')
    expect(root).not.toMatch(/border|bg-card|rounded|px-5/)
    expect(html).toContain('data-variant="outline"')
  })
  it('KeyValueList: unboxed by default — divide-y rows with no side padding; the old -mx-3.5 pull is ignored', () => {
    const items = [{ label: 'Legal name', value: 'Northwind Systems Inc' }, { label: 'Country', value: 'United States' }]
    const html = render(h(KeyValueList, { items, className: '-mx-3.5 mt-3' }))
    const dl = classOf(tagOf(html, '<dl'))
    expect(dl).toEqual(expect.arrayContaining(['divide-y', 'divide-border', 'mt-3']))
    expect(dl).not.toEqual(expect.arrayContaining(['-mx-3.5']))
    expect(dl.join(' ')).not.toMatch(/rounded|(?<![\w-])border(?![\w-])|bg-card/)
    const row = classOf(tagOf(html.slice(html.indexOf('<dl') + 3), '<div'))
    expect(row).toContain('px-0')
    expect(row).not.toContain('px-3.5')
  })
  it('KeyValueList dense: the retired .kv-r rhythm (6px rows); the default stays 10px', () => {
    const rowOf = (html: string) => classOf(tagOf(html.slice(html.indexOf('<dl') + 3), '<div'))
    const items = [{ label: 'A', value: 'a' }]
    expect(rowOf(render(h(KeyValueList, { items, dense: true })))).toEqual(expect.arrayContaining(['py-1.5', 'px-0']))
    expect(rowOf(render(h(KeyValueList, { items, dense: true })))).not.toContain('py-2.5')
    expect(rowOf(render(h(KeyValueList, { items })))).toContain('py-2.5')
  })
  it('KeyValueList bordered: the container tier (rounded-xl) and its own padded rows', () => {
    const html = render(h(KeyValueList, { items: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }], bordered: true }))
    expect(classOf(tagOf(html, '<dl'))).toEqual(expect.arrayContaining(['rounded-xl', 'border', 'bg-card']))
    expect(html).toContain('px-3.5 border-t border-border')
  })
})

/* ── <RememberInstrument> ─────────────────────────────────────────────────────────────── */

describe('<RememberInstrument>', () => {
  it('renders nothing (the cookie is written by an effect, which a server render never runs)', () => {
    expect(render(h(RememberInstrument, { instrument: 'azure_ptu' }))).toBe('')
  })
})

/* ── the kit, composed ────────────────────────────────────────────────────────────────── */

describe('composed: no link holds a button or a provenance trigger anywhere', () => {
  it('holds for the Market page’s parts: a figure in the capacity line, a row action, the ⋯ menu and the view strip', () => {
    const figure = h(Figure, { o: { value: '1', unit: 'USD', decimals: 2, observedAt: NOW, quality: 'measured', sourceKind: 'derived', method: '#market' }, where: 't:capacity:rate', methodHref: '/en/method' })
    const rowAction = h(Button, { asChild: true, variant: 'outline', size: 'sm' }, h('a', { href: '/market?sheet=request&id=x', 'data-primary': '' }, 'Send a price'))
    const html = render(
      h(Fragment, null,
        h(PageHeader, { title: 'Market', dock: true, actions: h(Button, { asChild: true }, h('a', { href: '/market/transfers/new' }, 'Sell capacity')) }),
        h(MarketLayout, {
          seat: 'both',
          capacity: h('p', null, 'List rate ', figure, ' ', h('a', { href: '/market?sheet=activity' }, 'Activity')),
          capacityLabel: 'Capacity',
          mine: h(Blotter, {
            heading: 'Your transfers',
            tabsLabel: 'Your transfers',
            tabs: [{ label: 'Open', href: '/market', current: true }],
            more: h(MoreMenu, { label: 'More', items: [{ label: 'All signed documents', href: '/market?sheet=documents' }] }),
            children: rowAction,
          }),
          mineLabel: 'Your transfers',
        }),
      ),
    )
    expect(html.match(/data-provenance-trigger/g)?.length).toBeGreaterThanOrEqual(1)
    const links = anchors(html)
    expect(links.length).toBeGreaterThanOrEqual(4)
    for (const a of links) expect(a).not.toMatch(/<button|data-provenance-trigger/)
  })
})

/* ── DataTable `fill` ─────────────────────────────────────────────────────────────────── */

type R = { key: string; name: string; units: string }
const rows: R[] = [
  { key: 'a', name: 'Alpha', units: '100.5' },
  { key: 'b', name: 'Beta', units: '20' },
]
const labelsDT = { ...tableLabels, scrollRegion: 'Table', sortAscending: 'Sort asc', sortDescending: 'Sort desc' }
const columns: Column<R>[] = [
  { id: 'name', header: 'Name', accessor: (r: R) => h('a', { href: '#' + r.key, 'data-primary': '' }, r.name), width: '20ch' },
  { id: 'units', header: 'Units', unit: 'count' as const, decimals: 2, sortable: true, accessor: (r: R) => ({ ...countObs(r.units), decimals: 2 }) },
]
const base = { columns, rows, rowKey: (r: R) => r.key, caption: { observedAt: NOW, note: 'note' }, labels: labelsDT, where: 't:x' }
const sha = (s: string) => createHash('sha256').update(s).digest('hex')

/* The hashes below pin DataTable's and SellerTable's markup for callers that do not pass
   `fill`. They were checked on 22 Sep 2026 against renders of the files as they stood BEFORE
   `fill` was added (same fixtures, character for character equal), so a change here is a
   change to every one of the product's ~60 existing tables.

   Re-pinned 24 Sep 2026: FigureCell draws no glyph; the selected row has no rail. Checked
   before re-pinning: each new render, with only the removed parts put back — the
   `<span aria-label="measured" class="text-[12px] text-muted-foreground">●</span>` after each
   cell's value, and `shadow-[inset_2px_0_0_var(--accent-ui)]` at the end of the selected
   row's first cell's class — hashes to the old pin exactly (6b8f0413…, 9201d209…, ba94e45d…,
   738e9e32…). Nothing else in any of the four moved.

   Re-pinned 24 Sep 2026, Wave 1 (W1-L1; BUILD-SPEC §2.2 item 3, AM-W1-1): the caption is
   `sr-only` (no date line under a table — it is still the table's accessible description),
   and numbers are Geist Sans in tabular figures (`font-mono` gone from the numeric cell, the
   <FigureCell> and the caption's <Stamp>). Checked the same way: each new render with `sr-only`
   taken off the caption and `font-mono` put back in those three places hashes to the pins
   above exactly (cfce88e6…, e053f55d…, e072cf4b…, 13355928…). Nothing else moved.

   Re-pinned 11 Oct 2026, Round 4 · polish §1.3/§1.7 (lane T): a table that does not fill is
   unboxed — the root's `overflow-hidden rounded-lg border` is `-mx-2` (the table steps into the
   gutter by the cell's own 8px, so its words sit on the page's x) — and the page bar's `px-4` is
   `px-2` for the same x; the bar's Previous / Next take the control radius (`rounded-md` →
   `rounded-lg`, §1.2). Checked the same way, and kept in the cases below as `boxed()`: each new
   render with the root's three classes, the bar's `px-4` and the buttons' `rounded-md` put back
   hashes to the previous pin exactly (090d4647…, dd028701…, 73c30a12…, c1d2f05c…). Nothing else
   moved.

   Re-pinned 11 Oct 2026, Round 4 Wave 1 checker: the `-mx-2` step made the head and row rules
   run 8px past the section's rules on both sides, so it is the plan's §1.7 literally now — the
   root carries no class, the table's outer cells drop their 8px (`UNBOXED`), and the page bar
   has no inline padding (its words on the first cell's x). Checked the same way, and kept below
   as `stepped()`: each new render with the root's `-mx-2`, the bar's `px-2` put back and the
   table's `UNBOXED` taken off hashes to the previous pin exactly (c6288671…, 834ed8c8…,
   0d9c9699…, d6a6e6d3…). Nothing else moved.

   Re-pinned 11 Oct 2026, Round 4 Wave 3 (lane Y — the type roles): `text-[13px]` is `text-footnote`
   in every screen file (scripts/codemods/type-roles.ts), so the page bar's class changed and, with
   it, the two pagination cases (the other two renders draw no size and kept their pins). Checked
   the same way, and kept below as `pinned()`: each new render with the REVERSE TOKEN MAP applied
   (`reverseRoles`: `text-footnote` back to `text-[13px]`, and the other six roles) hashes to the
   previous pin exactly, at all three layers — (090d4647…, c6288671…, fe4e2220…), (dd028701…,
   834ed8c8…, 0135596f…), (73c30a12…, 0d9c9699…, 9aa721b8…), (c1d2f05c…, d6a6e6d3…, 7ce74b18…).
   Nothing else moved. */
/** The markup a reader sees: `title` is a native tooltip, and FigureCell keeps the quality
 *  word (glyph included) there byte-for-byte. */
const onScreen = (html: string) => html.replace(/title="[^"]*"/g, '')
const UNBOXED = ' [&amp;_th:first-child]:pl-0 [&amp;_td:first-child]:pl-0 [&amp;_th:last-child]:pr-0 [&amp;_td:last-child]:pr-0'
/** The render with the checker's correction undone: the root's `-mx-2`, the bar's `px-2` back; no outer-cell rule. */
const stepped = (html: string) => {
  expect(html, 'the root carries no class (negative control)').toMatch(/^<div>/)
  expect(html, 'the outer cells drop their 8px (negative control)').toContain(UNBOXED)
  return html
    .replace(/^<div>/, '<div class="-mx-2">')
    .replace(UNBOXED, '')
    .replace('border-t py-2 text-footnote', 'border-t px-2 py-2 text-footnote')
}
/** The render with Round 4's unboxing undone: the root's box back, the page bar's `px-4` back. */
const boxed = (html: string) => {
  expect(html, 'the unboxed root (negative control)').toContain('<div class="-mx-2">')
  return html
    .replace('<div class="-mx-2">', '<div class="overflow-hidden rounded-lg border">')
    .replace('border-t px-2 py-2 text-footnote', 'border-t px-4 py-2 text-footnote')
    .replace(/(inline-flex h-8 items-center |h-8 cursor-pointer )rounded-lg border/g, '$1rounded-md border')
}
/** The three layers a pin is taken at, outermost first: Round 4's unboxing undone, the checker's step undone, the render. */
const layers = (html: string) => [boxed(stepped(html)), stepped(html), html]
/** Round 4 Wave 3 (lane Y — the type roles): `now` are the pins of the render as it is; `was` are the
 *  previous ones, which the reverse token map must reproduce byte for byte (the proof, kept). */
function pinned(html: string, now: [string, string, string], was: [string, string, string]) {
  layers(html).forEach((layer, i) => {
    expect(sha(reverseRoles(layer)), `layer ${i}: the reverse token map gives the previous pin`).toBe(was[i])
    expect(sha(layer), `layer ${i}`).toBe(now[i])
  })
}
describe('DataTable — without `fill`, the markup is what it was', () => {
  it('plain', () => {
    const html = render(h(DataTable<R>, base))
    expect(onScreen(html)).not.toMatch(/[●◐○⊘]/)
    // No date line under a table: the caption is the table's description for a screen reader.
    expect(classOf(tagOf(html, 'data-slot="table-caption"'))).toContain('sr-only')
    expect(html, 'numbers are sans with tabular figures (AM-W1-1)').not.toMatch(/font-mono/)
    expect(html, 'no box round rows that have their own rules (Round 4 §1.3)').not.toMatch(/rounded-lg border/)
    pinned(html, ['090d46477479e9ee358cdbc3167f1f111215ec676db3b2973fd89c627101ce8b', 'c62886715d6cf08b3c96bd95dcd7d32e77222592d9026135fa531fcfb46d9121', 'fe4e22207f49cf4f1fe69f65618853861e55a8f72821d0ef0cafd688fcaf36c7'], ['090d46477479e9ee358cdbc3167f1f111215ec676db3b2973fd89c627101ce8b', 'c62886715d6cf08b3c96bd95dcd7d32e77222592d9026135fa531fcfb46d9121', 'fe4e22207f49cf4f1fe69f65618853861e55a8f72821d0ef0cafd688fcaf36c7'])
  })
  it('toolbar · compact · stickyFirst · scrollHeight · selectedKey · keyboardNavigation · button pagination', () => {
    const html = render(h(DataTable<R>, { ...base, toolbar: h('div', null, 'tb'), density: 'compact', stickyFirst: true, scrollHeight: '256px', selectedKey: 'b', keyboardNavigation: true, pagination: { page: 1, pageSize: 2, total: 5 } }))
    /* Re-pinned 23 Sep 2026 (v4.2, ADR-0010): the selected row's rail was `var(--accent-ui)`,
       was `var(--primary)` before that. Re-pinned 24 Sep 2026: selection is a fill (founder:
       never a line), so the rail is gone; the selected row is the table's own
       `data-[state=selected]:bg-muted` plus `aria-current`, and FigureCell draws no glyph. */
    expect(html).not.toMatch(/shadow-\[inset/)
    expect(html).toContain('data-state="selected"')
    expect(html).toContain('aria-current')
    expect(onScreen(html)).not.toMatch(/[●◐○⊘]/)
    pinned(html, ['ef40bf9577ff7367a3f8da836b2252c50274823a5f86e268d8a82d628e376d5a', '5a38f5ec1aa2611b04a28723059b2025c51b4d3b49c95a082230d3625ed8378f', '31ba2bb83c56c934ce49dae0665551cf45ca1fa5cb622d02a7f0b5559685ffe3'], ['dd028701799e5346c11dccd6a61099a16b2f22ea61d270707773d1ccaf8ae5f8', '834ed8c8e2727060aa0437fc8a80b259222308a59850debf27764eccb504b03e', '0135596f27085025c85a30085dabef167197a5deedc5892234146533ac87f12b'])
  })
  it('link pagination (baseHref)', () => {
    const html = render(h(DataTable<R>, { ...base, pagination: { page: 2, pageSize: 2, total: 5, baseHref: '/market?tab=x' } }))
    pinned(html, ['87609d9486dfd5e3de179fb731409382448481071ba554ea8a80b328b47835fb', 'b6ee39068a278740c7aa8a4277fde7af3d9d0c01e0df5ee779c8dcc37d7e7bdb', 'fbd6b200c308b7f5a5f429f0c667d512bfec6a7645cc6e1c599d42498dfe982c'], ['73c30a12d0927a669af00b05af4b77fc10eac958c311e01c1b72da45dee0ae55', '0d9c9699ad2e045e7e42868d177434240270dc0fbfc4c4ba6529026443e31883', '9aa721b8a71fb5faf83e9cdd48b9d4c3217554c519c0e147ae7f3301f575bd6d'])
  })
  it('SellerTable passes nothing new through when `fill` is absent', () => {
    const html = render(
      h(SellerTable, {
        columns: [{ id: 'a', header: 'A' }, { id: 'u', header: 'U', unit: 'count', decimals: 0 }],
        rows: [{ key: 'k', cells: { a: { kind: 'text', text: 'hello' }, u: { kind: 'obs', o: countObs('3') } } }],
        caption: { observedAt: NOW },
        labels: labelsDT,
        where: 's:x',
        density: 'compact',
      }),
    )
    expect(onScreen(html)).not.toMatch(/[●◐○⊘]/)
    /* Re-pinned 25 Sep 2026 (W2-L3): a plain text cell no longer carries an empty `class=" "`
       (the W1-deferred UNMONO of seller-table.tsx). Checked before re-pinning: the new render
       with ` class=" "` put back on the one text cell hashes to the old pin (e4d94ffb…) exactly. */
    expect(sha(reverseRoles(boxed(stepped(html))).replace('<span title="hello">', '<span title="hello" class=" ">'))).toBe('e4d94ffbfb2a86a4c1c85f8dd690650b8ef7ae631d09122f6e2212bb2252d636')
    pinned(html, ['c1d2f05c4d38d1177f2142599d64fa35f4cc9d4753e0b029c3b0401a96569d05', 'd6a6e6d3f6991c30b656b5fe3b5828e0f3898df185af08e009a0abf9cf87b412', '7ce74b18cf40956a361fc94cf72146b82a817daeed5cafcb8d7158f1512f83b4'], ['c1d2f05c4d38d1177f2142599d64fa35f4cc9d4753e0b029c3b0401a96569d05', 'd6a6e6d3f6991c30b656b5fe3b5828e0f3898df185af08e009a0abf9cf87b412', '7ce74b18cf40956a361fc94cf72146b82a817daeed5cafcb8d7158f1512f83b4'])
  })
})

/* Round 4 · polish §1.12 (11 Oct 2026): a table whose every column declares a width is as wide as
   its columns — no 1,550px spread at 1440 — and one that does not keeps the stock `w-full`. */
describe('DataTable — column widths', () => {
  it('every column declares one: `table-fixed w-auto max-w-full`, and the stock `w-full` is merged away', () => {
    const cols: Column<R>[] = [columns[0], { ...columns[1], width: COLUMN_WIDTH.count }]
    const table = classOf(tagOf(render(h(DataTable<R>, { ...base, columns: cols })), 'data-slot="table"'))
    expect(table).toEqual(expect.arrayContaining(['table-fixed', 'w-auto', 'max-w-full']))
    expect(table).not.toContain('w-full')
    expect(render(h(DataTable<R>, { ...base, columns: cols }))).toContain('<col style="width:10ch"/>')
  })
  it('one column without a width: the table spans the well as before', () => {
    const table = classOf(tagOf(render(h(DataTable<R>, base)), 'data-slot="table"'))
    expect(table).toContain('w-full')
    expect(table).not.toContain('table-fixed')
  })
  it('every column declares a PERCENTAGE: a share of the well, so the table keeps the stock `w-full`', () => {
    // Wave 1 checker: Market › Your transfers (40/16/16/28%) shrank to its content and left a 230px band at 1440.
    const cols: Column<R>[] = [{ ...columns[0], width: '60%' }, { ...columns[1], width: '40%' }]
    const html = render(h(DataTable<R>, { ...base, columns: cols }))
    const table = classOf(tagOf(html, 'data-slot="table"'))
    expect(table).toContain('w-full')
    expect(table).not.toEqual(expect.arrayContaining(['table-fixed']))
    expect(table).not.toContain('w-auto')
    expect(html).toContain('<col style="width:60%"/>')
  })
  it('a mix of lengths and percentages is not "every width fixed": the stock `w-full` again', () => {
    const cols: Column<R>[] = [columns[0], { ...columns[1], width: '30%' }]
    expect(classOf(tagOf(render(h(DataTable<R>, { ...base, columns: cols })), 'data-slot="table"'))).not.toContain('w-auto')
  })
  it('the house widths: money 12ch, rate and count 10ch, date 14ch, chip 16ch', () => {
    expect(COLUMN_WIDTH).toEqual({ money: '12ch', rate: '10ch', count: '10ch', date: '14ch', chip: '16ch' })
  })
})

describe('DataTable — `fill`', () => {
  const html = render(h(DataTable<R>, { ...base, fill: true, scrollHeight: '256px', pagination: { page: 1, pageSize: 2, total: 5, baseHref: '/market?tab=transfers' } }))
  it('the root is a full-height flex column with no border of its own', () => {
    expect(html.startsWith('<div class="flex h-full min-h-0 flex-col">')).toBe(true)
  })
  it('the scroll region takes what is left and ignores scrollHeight (the region is the limit)', () => {
    expect(html).toContain('<div tabindex="0" role="region" aria-label="Table" class="min-h-0 flex-1 overflow-auto">')
    expect(html).not.toContain('max-height')
  })
  it('the head sticks, on the panel surface, with its rule drawn as an inset shadow', () => {
    expect(classOf(tagOf(html, 'data-slot="table-header"'))).toEqual(expect.arrayContaining(['sticky', 'top-0', 'z-3', '[&_th]:bg-surface-panel']))
  })
  it('the page bar cannot shrink, and stays outside the scroll region', () => {
    const after = html.slice(html.indexOf('</table>'))
    expect(after).toMatch(/^<\/table><\/div><div class="flex shrink-0 items-center justify-between border-t/)
    expect(after).toContain('rel="next"')
  })
})


describe('DataTable — `hideBelowMd`', () => {
  const cols: Column<R>[] = [columns[0], { ...columns[1], hideBelowMd: true }]
  const html = render(h(DataTable<R>, { ...base, columns: cols }))
  it('the column’s <col>, <th> and every <td> carry max-md:hidden — and nothing else does', () => {
    expect(html.match(/max-md:hidden/g)).toHaveLength(2 + rows.length)
    expect(html).toMatch(/<col class="max-md:hidden"\/>/)
  })
  it('a table that asks for nothing renders no max-md:hidden at all', () => {
    expect(render(h(DataTable<R>, base))).not.toContain('max-md:hidden')
  })
  it('SellerTable passes it through', () => {
    const seller = render(
      h(SellerTable, {
        columns: [{ id: 'a', header: 'A' }, { id: 'u', header: 'U', unit: 'count', decimals: 0, hideBelowMd: true }],
        rows: [{ key: 'k', cells: { a: { kind: 'text', text: 'hello' }, u: { kind: 'obs', o: countObs('3') } } }],
        caption: { observedAt: NOW },
        labels: labelsDT,
        where: 's:x',
      }),
    )
    expect(seller.match(/max-md:hidden/g)).toHaveLength(3)
  })
})
