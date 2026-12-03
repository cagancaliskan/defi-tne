/* <Fold> (components/app/fold.tsx; Wave 1, BUILD-SPEC §2.2 item 10 and R12): a native
   <details>/<summary>, so it opens with JavaScript off and its closed content is still in the
   server HTML — the property the Radix Collapsible lacks, and the reason it is hand-written. */
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { Fold, FoldChevron } from '@/components/app/fold'

describe('<Fold>', () => {
  it('a closed <details> whose content is in the markup, named by data-fold', () => {
    const html = renderToStaticMarkup(h(Fold, { name: 'order-form', summary: 'Order Form fingerprint', children: h('code', null, 'a3f9') }))
    expect(html).toMatch(/^<details data-fold="order-form" class="group">/)
    expect(html).not.toMatch(/<details[^>]*\sopen/)
    expect(html).toContain('<summary')
    // The summary still opens with its words (the chevron is written after them, drawn first).
    expect(html).toMatch(/<summary[^>]*>Order Form fingerprint<svg/)
    expect(html).toContain('<code>a3f9</code>')
  })

  it('open when asked; className joins the group class', () => {
    const html = renderToStaticMarkup(h(Fold, { summary: 'S', open: true, className: 'mt-4', children: 'x' }))
    expect(html).toMatch(/<details open="" class="group mt-4">/)
  })

  it('the summary is words: a neutral hover fill, no underline, no border colour; a hint is muted words', () => {
    const html = renderToStaticMarkup(h(Fold, { summary: 'History', hint: 'three steps', children: 'x' }))
    const summary = /<summary[^>]*>/.exec(html)?.[0] ?? ''
    expect(summary).toContain('hover:bg-muted')
    expect(summary).not.toMatch(/underline|border-|decoration/)
    expect(html).toMatch(/<span class="[^"]*text-muted-foreground[^"]*">three steps<\/span>/)
    expect(html).not.toMatch(/<button/)
  })

  /* Round 4 · polish §1.6 (11 Oct 2026): the browser's triangle is gone (globals.css), and the
     fold draws a muted chevron before its words that turns when ITS OWN details opens. */
  it('the chevron is aria-hidden, muted, drawn first, and turns only with its own fold', () => {
    const html = renderToStaticMarkup(h(Fold, { summary: 'History', hint: 'three steps', children: 'x' }))
    const svg = /<svg[^>]*data-fold-chevron[^>]*>/.exec(html)?.[0] ?? ''
    expect(svg, 'the chevron is found (negative control)').not.toBe('')
    expect(svg).toContain('aria-hidden="true"')
    const cls = /class="([^"]*)"/.exec(svg)?.[1].replace(/&gt;/g, '>').replace(/&amp;/g, '&').split(/\s+/) ?? []
    expect(cls).toEqual(expect.arrayContaining(['size-3.5', 'text-muted-foreground', 'order-first', 'motion-reduce:transition-none', '[details[open]>summary>&]:rotate-90']))
    expect(cls.some((c) => c.startsWith('group-open')), 'never any open ancestor').toBe(false)
    const summary = /<summary[^>]*>/.exec(html)?.[0] ?? ''
    expect(summary).toMatch(/\bflex\b/)
    expect(html).toMatch(/<span class="[^"]*\bml-auto\b[^"]*">three steps<\/span>/)
    expect(html).not.toContain('float-right')
  })

  /* Round 4 · Wave 2 fix E2 (11 Oct 2026): a sentence-long hint held on one line by `shrink-0` stood
     7–19 px past a 390 phone (the record's "Price vs list" fold in Turkish). The hint shrinks to its
     longest word and wraps, right-aligned. */
  it('a long hint wraps inside the row instead of pushing it past the phone', () => {
    const html = renderToStaticMarkup(h(Fold, { summary: 'Price vs list', hint: 'List-price comparison, not a market index.', children: 'x' }))
    const span = /<span class="([^"]*)">List-price comparison/.exec(html)?.[1].split(/\s+/) ?? []
    expect(span, 'the hint is found (negative control)').toContain('ml-auto')
    expect(span).toContain('text-right')
    expect(span).not.toContain('shrink-0')
    expect(span.some((c) => c === 'truncate' || c.startsWith('whitespace-nowrap')), 'wraps, never clipped').toBe(false)
  })

  it('FoldChevron alone is the same mark, for a <details> drawn by hand', () => {
    const html = renderToStaticMarkup(h(FoldChevron))
    expect(html).toMatch(/^<svg[^>]*aria-hidden="true"/)
    expect(html).toContain('data-fold-chevron=""')
  })
})
