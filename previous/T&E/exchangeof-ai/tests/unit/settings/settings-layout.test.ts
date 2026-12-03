/* The Settings page's two columns and its row (W4-L1, 26 Sep 2026; components/settings/
   {settings-layout,settings-row}.tsx; w4-settings-front.md §1.2, §4.1; BUILD-SPEC-W3-7 V20).

   Rendered to static markup with `createElement` (vitest collects `*.test.ts` only). What a static
   render proves:
     · the section list is ONE list: at 390 a 2 × 3 grid of 44 px links, at 768+ a 200 px column
       of 32 px items — re-flowed by CSS, never drawn twice;
     · the current section is a solid fill with `aria-current="page"`; every other one hovers
       neutral; no border, ring, underline, rail, icon or dot on any item;
     · the section's name is the h2 over the content;
     · a row is label · value · one action, divided by a neutral hairline, with no hover and no
       filled button of its own; a group is an h3 with one hairline under it. */
import { Fragment, createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode; scroll?: boolean; prefetch?: boolean }) => {
    const attrs: Record<string, unknown> = { ...rest }
    delete attrs.scroll
    delete attrs.prefetch
    return h('a', { href, ...attrs }, children)
  },
}))

const { SettingsLayout } = await import('@/components/settings/settings-layout')
const { SettingsGroup, SettingsRow, SettingsNote } = await import('@/components/settings/settings-row')

const SECTIONS = ['company', 'people', 'connections', 'payments', 'agreements', 'security'] as const
const nav = (current: string) => ({
  label: 'Settings sections',
  items: SECTIONS.map((k) => ({ key: k, label: k[0].toUpperCase() + k.slice(1), href: `/settings?section=${k}`, current: k === current })),
})

/** The opening tag of the first element carrying `marker`. */
const tagOf = (html: string, marker: string) => {
  const at = html.indexOf(marker)
  expect(at, marker).toBeGreaterThan(-1)
  return html.slice(html.lastIndexOf('<', at), html.indexOf('>', at) + 1)
}

/** A line used as a marker: a one-sided or thick rule, a coloured border, an underline, a ring that
 *  is not the stock focus ring. (The stock `Item` keeps its own `focus-visible:ring-*`.) */
const MARKERS = /(?<![\w:-])(?:border-[lrt](?:-\d)?|border-b-\d|border-(?:primary|accent|destructive|signal)|ring-\d|underline(?!-offset)|decoration-\w)(?![\w-])/

describe('the section list', () => {
  const html = renderToStaticMarkup(h(SettingsLayout, { nav: nav('people'), heading: 'People', children: h('p', null, 'body') }))

  it('is one named nav list, a 2 × 3 grid below md and a column above it', () => {
    expect(html.match(/<nav/g)).toHaveLength(1)
    expect(html.match(/<ul/g)).toHaveLength(1)
    expect(tagOf(html, 'aria-label="Settings sections"')).toContain('<nav')
    const ul = html.slice(html.indexOf('<ul'), html.indexOf('>', html.indexOf('<ul')) + 1)
    expect(ul).toContain('grid-cols-2')
    expect(ul).toContain('md:flex-col')
    for (const k of SECTIONS) expect(html).toContain(`data-settings-section="${k}"`)
  })

  it('draws the current section as a solid fill with aria-current, the rest with a neutral hover', () => {
    const current = tagOf(html, 'data-settings-section="people"')
    expect(current).toContain('aria-current="page"')
    expect(current).toContain('bg-accent-ui')
    expect(current).toContain('text-accent-ui-foreground')
    const other = tagOf(html, 'data-settings-section="company"')
    expect(other).not.toContain('aria-current')
    expect(other).toContain('hover:bg-muted')
    expect(other).not.toContain('bg-accent-ui')
  })

  it('carries no line, ring, icon or dot on an item, and 44 px cells that become 32 px rows', () => {
    const nav = html.slice(html.indexOf('<nav'), html.indexOf('</nav>'))
    expect(nav).not.toMatch(MARKERS)
    expect(nav).not.toContain('<svg')
    expect(tagOf(html, 'data-settings-section="company"')).toContain('h-11')
    expect(tagOf(html, 'data-settings-section="company"')).toContain('md:h-8')
  })

  it("names the section in the content column's h2", () => {
    expect(html).toMatch(/<h2 id="settings-section-title"[^>]*>People<\/h2>/)
    expect(tagOf(html, 'aria-labelledby="settings-section-title"')).toContain('<section')
  })
})

describe('a settings group and row', () => {
  const html = renderToStaticMarkup(
    h(SettingsGroup, {
      name: 'details',
      title: 'Company details',
      action: h('a', { href: '/settings?section=company&edit=details', 'data-edit': '' }, 'Edit'),
      children: h(
        Fragment,
        null,
        h(SettingsRow, { name: 'legal-name', label: 'Legal name', value: 'Northwind Systems Inc', detail: 'Registration number 5512093' }),
        h(SettingsRow, { name: 'residency', label: 'Tax residency', value: 'United States', chip: h('span', { 'data-chip': '' }, 'In review') }),
      ),
    }),
  )

  it('is an h3 with one hairline under it and its action on the same line', () => {
    const head = html.slice(0, html.indexOf('<h3>'))
    expect(head.slice(head.lastIndexOf('<div'))).toContain('border-b border-border')
    expect(html).toMatch(/<h3>Company details<\/h3>/)
    expect(html).toContain('data-edit=""')
  })

  it('is label, value, detail and chip, divided by a neutral hairline, with no hover and no filled button', () => {
    const row = tagOf(html, 'data-settings-row="legal-name"')
    expect(row).toContain('role="listitem"')
    expect(row).toContain('border-b border-border')
    expect(row).toContain('last:border-b-0')
    // No hover of its own: a fact row is not a link (the stock `[a]:hover` applies to an anchor only).
    expect(row).not.toMatch(/(?<!\[a\]:)hover:/)
    expect(html).toContain('Registration number 5512093')
    expect(html).toContain('data-chip=""')
    // (The stock Item's own `data-variant="default"` is its variant, not a filled button.)
    expect(html).not.toMatch(/data-slot="button"[^>]*data-variant="default"/)
    expect(html.replace(/border-b border-border/g, '')).not.toMatch(MARKERS)
  })

  it('names who can change a section in one muted line', () => {
    const note = renderToStaticMarkup(h(SettingsNote, { name: 'kept-by', children: 'Dana Whitfield can change these.' }))
    expect(note).toContain('data-settings-note="kept-by"')
    expect(note).toContain('text-muted-foreground')
  })
})
