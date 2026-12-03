/* The full row's source kind is a WORD on a screen (Round 4 · Part 1, lane B; budget rows S10
   and A4). The row used to print `POSTED` in uppercase mono; the house style allows uppercase,
   tracking and mono on PAPER only. So: Geist Sans, the translated word, and every uppercase,
   tracking and mono class behind `print:`; the code stays as `title=`. The tag beside the
   method link loses its box on a screen the same way. */
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { Figure } from '@/components/figure/figure'
import { SOURCE_KIND } from '@/domain/enums'
import type { AppObservation } from '@/lib/fmt/figure'
import { figureLabels as reportFigureLabels, reportT } from '@/lib/report/i18n'
import enCommon from '@/messages/en/common.json'
import trCommon from '@/messages/tr/common.json'

const o: AppObservation = {
  value: '2.19',
  unit: '$/M dTok',
  decimals: 2,
  observedAt: '2026-09-14T09:00:00Z',
  quality: 'measured',
  sourceKind: 'posted',
  method: '#dtok-v0',
  n: 11,
  provenanceTag: 'EST',
}

const full = (labels?: Parameters<typeof Figure>[0]['labels']) =>
  renderToStaticMarkup(h(Figure, { o, where: 'test:kind', methodHref: '/en/method', density: 'full', labels }))

/** Every `class="…"` token on the page that is not behind a `print:` variant. */
const screenClasses = (html: string) =>
  Array.from(html.matchAll(/class="([^"]*)"/g)).flatMap((m) => (m[1] ?? '').split(/\s+/).filter((c) => c && !c.startsWith('print:')))

describe('<Figure density="full"> source kind', () => {
  it('draws the word, not the code, and keeps the code as the title', () => {
    const html = full()
    expect(html).toMatch(/title="POSTED"[^>]*>Posted<\/span>/)
    expect(html).not.toContain('>POSTED<')
  })

  it('takes the translated words when the builder passes them', () => {
    const html = full({ sourceKinds: trCommon.figure.sourceKind })
    expect(html).toContain('>İlan edilen</span>')
  })

  it('has no uppercase, tracking or mono on a screen — only behind print:', () => {
    const html = full()
    for (const c of screenClasses(html)) expect(c, `a screen class that belongs to paper: ${c}`).not.toMatch(/^(uppercase|font-mono|tracking-|border)$|^tracking-\[/)
    expect(html).toContain('print:uppercase')
    expect(html).toContain('print:font-mono')
    expect(html).toContain('print:border')
  })

  it('a word exists for every source kind, in both locales', () => {
    for (const c of [enCommon, trCommon]) {
      for (const k of SOURCE_KIND) expect((c.figure.sourceKind as Record<string, string>)[k], k).toMatch(/\S/)
    }
  })

  it('the report passes its own words, in the report language', () => {
    expect(full(reportFigureLabels(reportT('tr')))).toMatch(/title="POSTED"[^>]*>İlan edilen<\/span>/)
    expect(full(reportFigureLabels(reportT('en')))).toMatch(/title="POSTED"[^>]*>Posted<\/span>/)
  })
})
