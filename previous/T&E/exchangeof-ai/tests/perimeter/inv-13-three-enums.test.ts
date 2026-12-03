/* Invariant 13 — CLAUDE.md rule 5; 20 §4 (the three dimensions of a provider).
   SOURCE  the three closed enums with exactly their values; `lint:enums` passes over the tree
           (no bare "phase" anywhere a person or a column could read it).
   RENDER  (19 Sep 2026) rule 10 kept "enum codes are never translated" and changed which of
           the code and the gloss the reader meets first. <StateChip> now shows the gloss and
           carries the code in `title` and `data-code`. That rewrite is exactly the kind that
           can quietly become "the code is gone", so the chip's markup is pinned here, beside
           the enums themselves: the code must still be in the markup, verbatim, and must be
           byte-identical whatever the gloss's locale. */
import { execFileSync } from 'node:child_process'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { StateChip } from '@/components/figure/state-chip'
import { INTEGRATION_DEPTH, MARKET_FORM, PRICE_MODE } from '@/domain/enums'
import { ROOT } from '../helpers/perimeter'

describe('Inv 13 · Three enums, never bare phase (lint:enums)', () => {
  it('integration_depth, price_mode and market_form are closed and exactly as the plan names them', () => {
    expect([...INTEGRATION_DEPTH]).toEqual(['consented', 'partner', 'native'])
    expect([...PRICE_MODE]).toEqual(['desk', 'rfq', 'posted'])
    expect([...MARKET_FORM]).toEqual(['assignment', 'standardised'])
  })

  it('the no-bare-phase gate is clean over the whole tree', () => {
    const out = execFileSync('pnpm', ['exec', 'tsx', 'scripts/lint-enums.ts'], { cwd: ROOT, encoding: 'utf8' })
    expect(out).toMatch(/clean/)
  }, 120_000)
})

describe('Inv 13 · <StateChip> leads with the gloss and still carries the untranslated code', () => {
  const chip = (props: { code: string; gloss: string; density?: 'quiet' | 'full' }) =>
    renderToStaticMarkup(createElement(StateChip, props))

  it('the visible text is the gloss; the code travels in title and data-code', () => {
    const html = chip({ code: 'consented', gloss: 'onaylandı' })
    expect(html).toContain('data-state-chip')
    expect(html).toContain('data-code="consented"')
    expect(html).toContain('title="consented"')
    // The gloss is what is BETWEEN the tags — the code only ever sits inside an attribute.
    expect(html).toMatch(/>onaylandı</)
    expect(html).not.toMatch(/>consented</)
  })

  it('only the gloss moves between locales — the rest of the chip is byte-identical', () => {
    /* This case used to render both locales and assert that each contained
       `data-code="consented"` and that the Turkish one did not contain an ASCII-folded
       gloss. Both are true of any component that simply echoes the props the test handed
       it: the test supplied the code itself, so "the code survived" was a statement about
       the test, not about <StateChip>. What rule 10 actually promises is narrower and
       checkable — the gloss is the ONLY thing the locale is allowed to change. So: render
       twice, blank the gloss out of each, and require the remaining bytes to be equal. A
       chip that localised the code, that put the gloss in `title` beside it, or that
       styled a Turkish row differently now fails here. */
    const blank = (gloss: string) => chip({ code: 'consented', gloss }).replace(`>${gloss}<`, '>·<')
    expect(blank('onaylandı')).toBe(blank('consented (glossed)'))
    expect(blank('onaylandı')).toContain('data-code="consented"')
  })

  it('every value of the three enums survives as its own code, untranslated', () => {
    /* The rule is about the vocabulary, not about one example of it: a chip that hardcoded
       or normalised any of these would still pass the single-code test above. */
    for (const code of [...INTEGRATION_DEPTH, ...PRICE_MODE, ...MARKET_FORM]) {
      expect(chip({ code, gloss: `gloss for ${code}` })).toContain(`data-code="${code}"`)
    }
  })

  it('density="full" prints code · gloss, in that order, for the report and the PDF', () => {
    /* Paper cannot be hovered, so a `title` on paper is a fact removed — the printed
       surfaces carry the record's own word on their face. The ORDER is asserted and not
       just the presence: rule 10 spells the printed chip `code · gloss`, and a chip that
       printed them the screen way round would satisfy every other line here while handing
       a regulator a document whose first word is a translation. */
    const html = chip({ code: 'consented', gloss: 'onaylandı', density: 'full' })
    expect(html).toContain('data-code="consented"')
    expect(html).toMatch(/>consented</)
    expect(html).toMatch(/>onaylandı</)
    expect(html.indexOf('>consented<')).toBeLessThan(html.indexOf('>onaylandı<'))
  })

  it('the default chip is the uncoloured group: data-state-group="neutral", no paint, still no aria-label', () => {
    /* The founder's groups (23 Sep 2026, option a; ADR-0010 §7) are the CALLER's to pass —
       never derived from the code — so a chip nobody gave a tone is 'neutral': the stock grey
       `secondary` Badge, no inline fill, no state token. The group rides in an attribute,
       the gloss stays the accessible name. */
    const html = chip({ code: 'consented', gloss: 'onaylandı' })
    expect(html).toContain('data-state-group="neutral"')
    expect(html).toContain('data-variant="secondary"')
    expect(html).not.toContain('style=')
    expect(html).not.toContain('--state-')
    expect(html).not.toContain('aria-label')
  })

  it('density="full" carries no group: the report and PDF chip is byte-for-byte the old one', () => {
    /* Golden parity: the four report goldens render `density="full"`, and on paper a state is
       its word. A group attribute or paint here would move them. */
    const html = chip({ code: 'consented', gloss: 'onaylandı', density: 'full' })
    expect(html).not.toContain('data-state-group')
    expect(html).not.toContain('style=')
    expect(html).not.toContain('--state-')
  })

  it('the code rides in `title` and never in `aria-label` — the gloss is the accessible name', () => {
    /* The distinction the component's own comment turns on, and nothing held it. An
       `aria-label={code}` would REPLACE the gloss as the accessible name, so a screen-reader
       user would hear `consented` and lose the words — the exact inversion rule 10 is
       undoing, and invisible to every assertion above, which all read the markup as a
       sighted reader does. */
    const html = chip({ code: 'consented', gloss: 'onaylandı' })
    expect(html).toContain('title="consented"')
    expect(html).not.toContain('aria-label')
  })
})
