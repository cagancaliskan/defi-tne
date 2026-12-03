/* The report document's keyboard reachability. Block 2 carries nine columns and block 9 a
   code listing, so both overflow the 880px document column and scroll horizontally; a
   region that scrolls must be operable by keyboard (WCAG 2.1.1 — axe fails it as a
   `serious` `scrollable-region-focusable`, which is what `e2e/journeys/a11y.spec.ts` saw on
   `/r/[id]` in both locales). axe's own check needs layout, which no unit environment has,
   so the invariant is asserted on the markup instead: every element that can scroll in the
   report's web surface carries a tab stop. */
import { describe, expect, it } from 'vitest'

import { reportHtml } from '@/lib/report/html'
import { toViewModel } from '@/lib/report/model'
import { LEGACY, RUN, SUPPRESSED } from '../../golden/report/fixture'

/** The opening tags of every element whose classes let it scroll. */
function scrollers(html: string): string[] {
  return (html.match(/<[a-z]+[^>]*class="[^"]*overflow-[xy]-(?:auto|scroll)[^"]*"[^>]*>/g) ?? []).map((t) => t)
}

describe('the report document is keyboard-operable', () => {
  for (const lang of ['en', 'tr'] as const) {
    it(`every scrollable region in the report is a tab stop (${lang})`, () => {
      const html = reportHtml(toViewModel(RUN(lang)))
      const found = scrollers(html)
      expect(found.length, 'the fixture renders at least the wide commitments table and the method listing').toBeGreaterThan(1)
      expect(found.filter((tag) => !/\btabindex="0"/.test(tag))).toEqual([])
    })
  }

  it('the wide block-2 commitments table is the one axe flagged, and it scrolls from the keyboard', () => {
    const html = reportHtml(toViewModel(RUN('en')))
    const block2 = html.slice(html.indexOf('id="block-2"'), html.indexOf('id="block-3"'))
    expect(block2).toContain('data-report-table="commitments"')
    expect(block2).toMatch(/<div class="my-3 overflow-x-auto" tabindex="0">/)
  })

  it('holds for the suppressed and legacy runs too', () => {
    for (const vm of [SUPPRESSED('en'), LEGACY('tr')]) {
      expect(scrollers(reportHtml(toViewModel(vm))).filter((tag) => !/\btabindex="0"/.test(tag))).toEqual([])
    }
  })
})
