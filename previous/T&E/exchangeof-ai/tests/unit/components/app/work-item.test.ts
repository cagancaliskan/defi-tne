/* <WorkItem> and <WorkList> — the Wave 5 edits, inert for Home (W5-L1, 26 Sep 2026;
   w5-staff-lists.md §3.2, §9.1).

     · a row with `when`: below `sm` the words open the second line under the text and the button
       sits at its far end — "One day late ······ [Ask provider]"; a Home row (no `when`) keeps
       its button on its own line;
     · the `when` words are never a hue and never an edge: 500 foreground when late, muted else;
     · `counted` drives `data-work-mine` (the count), `mine` the foreground title and the button;
     · `after` is muted words under the list, outside its container;
     · `InboxSheet`'s `changes={null}` (the staff bell) draws no "What changed" fold. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ListTodo } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
}))

const { WorkItem } = await import('@/components/app/work-item')
const { WorkList } = await import('@/components/app/work-list')
const { Inbox } = await import('@/components/app/inbox')

const base = { kind: 'ask', rowKey: 'ask:1', mine: true, icon: ListTodo, title: 'Northwind · Azure PTU', sentence: 'Ask the provider.' }
const button = h('a', { href: '/desk?sheet=transfer&id=1', 'data-btn': '' }, 'Ask provider')

describe('<WorkItem> (Wave 5)', () => {
  it('with `when`: the words open the second line below sm, the button sits at its far end', () => {
    const html = renderToStaticMarkup(h(WorkItem, { ...base, when: 'One day late', late: true, action: button }))
    const when = /<span data-work-when="[^"]*" class="([^"]+)"/.exec(html)?.[1] ?? ''
    for (const c of ['max-sm:order-3', 'max-sm:w-auto', 'max-sm:pl-[26px]', 'max-sm:text-left', 'font-medium', 'text-foreground']) expect(when.split(' ')).toContain(c)
    expect(html).toMatch(/data-slot="item-actions" class="[^"]*max-sm:order-4 max-sm:ml-auto/)
    expect(html).toMatch(/data-slot="item-content" class="[^"]*max-sm:basis-\[calc\(100%-26px\)\]/)
  })

  it('a Home row (no `when`) keeps its button on its own line under the text', () => {
    const html = renderToStaticMarkup(h(WorkItem, { ...base, action: button }))
    expect(html).toMatch(/data-slot="item-actions" class="[^"]*max-sm:basis-full max-sm:pl-\[26px\]/)
    expect(html).not.toContain('max-sm:order-')
    expect(html).not.toContain('max-sm:basis-[calc')
  })

  it('the `when` words are muted when not late, and never a hue or an edge', () => {
    const html = renderToStaticMarkup(h(WorkItem, { ...base, when: 'in 4 days' }))
    expect(/<span data-work-when="[^"]*" class="([^"]+)"/.exec(html)?.[1]).toContain('text-muted-foreground')
    expect(html).not.toMatch(/text-(red|amber|green|yellow|orange|destructive)|border-(red|amber|destructive)/)
  })

  it('`counted` sets data-work-mine; `mine` alone keeps the title in the foreground', () => {
    const halt = renderToStaticMarkup(h(WorkItem, { ...base, counted: false }))
    expect(halt).not.toContain('data-work-mine')
    expect(halt).toMatch(/text-foreground/)
    expect(renderToStaticMarkup(h(WorkItem, base))).toContain('data-work-mine=""')
  })
})

/* Round 4 · polish §1.3 and §1.7 (11 Oct 2026): the list is unboxed and fills the well. */
describe('<WorkList> unboxed (Round 4)', () => {
  const link = h(WorkItem, { ...base, rowKey: 'ask:2', href: '/desk?sheet=transfer&id=2' })
  const row = h(WorkItem, { ...base, action: button })
  const html = renderToStaticMarkup(
    h(WorkList, {
      entries: [
        { key: 'a', kind: 'ask', name: 'Northwind', mine: true, node: row },
        { key: 'b', kind: 'ask', name: 'Northwind', mine: true, node: link },
      ],
      count: 2,
      heading: '2 things need you.',
      othersName: 'Waiting on someone else',
    }),
  )
  const section = /<section[^>]*>/.exec(html)?.[0] ?? ''

  it('no box and no width cap: the parts are divided by the hairline, nothing more', () => {
    expect(section, 'the list is found (negative control)').toContain('data-work-list')
    expect(section).toContain('divide-y')
    expect(section).not.toMatch(/rounded|(?<![\w-])border(?![\w-])|max-w-|overflow-hidden/)
  })

  it('the words start on the page’s x: no side padding on the heading, a row takes none, a link row bleeds its fill 12px', () => {
    const heading = html.slice(html.indexOf('<div', html.indexOf('<section')), html.indexOf('<h2'))
    expect(heading).not.toMatch(/\bpx-/)
    const group = /<div[^>]*data-slot="item-group"[^>]*>/.exec(html)?.[0] ?? /<div[^>]*role="list"[^>]*>/.exec(html)?.[0] ?? ''
    const cls = /class="([^"]*)"/.exec(group)?.[1].replace(/&gt;/g, '>').replace(/&amp;/g, '&').split(/\s+/) ?? []
    expect(cls).toEqual(expect.arrayContaining(['[&>[data-slot=item]]:px-0', '[&>[role=listitem]>[data-slot=item]]:-mx-3', '[&>[role=listitem]>[data-slot=item]]:w-auto']))
  })

  it('a row sentence is held to the reading measure', () => {
    expect(html).toMatch(/data-slot="item-description" class="[^"]*max-w-\[68ch\]/)
  })

  it('`after` is not capped either', () => {
    const after = renderToStaticMarkup(h(WorkList, { entries: [], count: 0, heading: 'x', othersName: 'y', after: 'z' }))
    expect(/data-work-after="[^"]*" class="([^"]*)"/.exec(after)?.[1]).not.toMatch(/max-w-/)
  })
})

describe('<WorkList> `after` and <Inbox> without What changed', () => {
  it('after: muted words under the container, outside it', () => {
    const html = renderToStaticMarkup(h(WorkList, { entries: [], count: 0, heading: 'Nothing needs you.', othersName: 'Waiting on someone else', after: 'Everything else ran on time.' }))
    const end = html.indexOf('</section>')
    const after = html.indexOf('data-work-after')
    expect(after).toBeGreaterThan(end)
    expect(html).toMatch(/data-work-after="[^"]*" class="[^"]*text-muted-foreground/)
    expect(renderToStaticMarkup(h(WorkList, { entries: [], count: 0, heading: 'x', othersName: 'y' }))).not.toContain('data-work-after')
  })

  it('changes={null}: no "What changed" fold (the staff bell); [] still draws it (the customer bell)', () => {
    const labels = { needs: 'Needs you', changed: 'What changed', empty: 'Nothing needs you.', changedEmpty: 'Nothing moved.', partial: 'Partial', archive: 'Archive {item}', moveBack: 'Move back', moveBackItem: 'Move back {item}', archived: 'Archived' }
    const props = { needs: [], archived: new Set<string>(), onArchive: () => {}, onRestore: () => {}, since: null, partial: false, labels }
    expect(renderToStaticMarkup(h(Inbox, { ...props, changes: null }))).not.toContain('data-inbox-section="changed"')
    expect(renderToStaticMarkup(h(Inbox, { ...props, changes: [] }))).toContain('data-inbox-section="changed"')
  })
})
