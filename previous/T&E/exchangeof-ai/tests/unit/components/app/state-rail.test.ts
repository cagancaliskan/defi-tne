/* <StateRail> (components/app/timeline.tsx) — Wave 0, T5, 24 Sep 2026.

   The provider's rail read "matched matched · consented consented": every step printed its
   `<code>` and then its gloss, and the English gloss of most slice states is the code itself.
   CLAUDE.md rule 10 has led with the gloss since 19 Sep, the same contract as <StateChip>: the
   visible text is the translated gloss, and the code travels in `title` and `data-code`. The
   exits legend follows the same rule.

   Rendered to static markup the way the other component tests here render — `createElement`,
   not JSX, because vitest.config.ts collects `*.test.ts` only. The glosses are deliberately
   NOT the codes, so a regression that prints the code is visible as a code in the text. */
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { StateRail } from '@/components/app/timeline'

const CHAIN = ['matched', 'consent_requested', 'consented', 'executed', 'settled', 'printed'] as const
const GLOSS: Record<string, string> = {
  matched: 'Buyer found',
  consent_requested: 'Waiting for provider',
  consented: 'Provider approved',
  executed: 'Delivered',
  settled: 'Paid to seller',
  printed: 'Complete',
  expired: 'Window closed',
  refused: 'Provider said no',
}
const gloss = (code: string) => GLOSS[code] ?? code

function render(current: string, exits: string[] = ['expired', 'refused']): string {
  return renderToStaticMarkup(h(StateRail, { states: CHAIN, current, exits, gloss, labels: { legend: 'Can also end' } }))
}

/** The visible text of the markup, tags removed, whitespace collapsed. */
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

describe('StateRail — gloss on the face, code in the attributes (T5)', () => {
  it('prints each step once, as its gloss, and never a <code>', () => {
    const html = render('consent_requested')
    expect(html).not.toContain('<code')
    const visible = text(html)
    for (const code of CHAIN) {
      expect(visible, code).toContain(GLOSS[code])
      // no code on the face: `consent_requested` and friends appear only inside attributes
      expect(visible.split(' '), code).not.toContain(code)
    }
  })

  it('carries each step’s code in data-code and in title', () => {
    const html = render('consent_requested')
    for (const code of CHAIN) {
      expect(html).toMatch(new RegExp(`<span[^>]*data-code="${code}"[^>]*title="${code}"[^>]*>${GLOSS[code]}</span>`))
    }
  })

  it('marks exactly one step current, the one asked for, and says so to assistive tech', () => {
    const html = render('consented')
    expect(html.match(/data-state="current"/g)).toHaveLength(1)
    expect(html).toMatch(/data-state="current" data-code="consented"[^>]*aria-current="step"/)
    expect(html.match(/data-state="done"/g)).toHaveLength(2)
    expect(html.match(/data-state="next"/g)).toHaveLength(3)
  })

  it('the regression itself: an English gloss equal to its code is printed once, not twice', () => {
    const html = renderToStaticMarkup(h(StateRail, { states: ['matched', 'consented'], current: 'matched', exits: [], gloss: (c: string) => c, labels: { legend: 'x' } }))
    expect(text(html)).toBe('matched consented')
  })

  it('the exits legend is gloss-only too, with the code in data-code and title', () => {
    const html = render('consent_requested', ['expired', 'refused'])
    expect(text(html)).toContain('Can also end Window closed Provider said no')
    for (const code of ['expired', 'refused']) {
      expect(html).toMatch(new RegExp(`data-code="${code}" title="${code}">${GLOSS[code]}</span>`))
    }
  })

  it('draws no legend when there is no exit', () => {
    expect(text(render('printed', []))).not.toContain('Can also end')
  })

  it('the legend label is not set in uppercase tracking (house checklist: sentence case)', () => {
    expect(render('matched')).not.toMatch(/uppercase|tracking-/)
  })
})
