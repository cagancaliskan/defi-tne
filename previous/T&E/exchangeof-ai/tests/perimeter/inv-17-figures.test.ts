/* Invariant 17 — CLAUDE.md rule 1; PRD §2.11; ADR-07.
   SOURCE  `assertObservation` refuses a figure without an ISO-Z observedAt, without a method
           anchor, with a bad precision, a transacted figure without n, and a published price
           without n; fmt-v0 renders the same bytes whatever the process locale; the
           number-format gate is clean over the tree.
   RENDER  (19 Sep 2026) rule 1 grew a "Density" clause: provenance is required DATA and is
           no longer required INK. The DATA half above did not move by one field and the
           throw tests below are unchanged — they are the proof of that. What is new is the
           second half of the file: where the facts are DRAWN. `density="quiet"` (the
           default) draws the value — which is itself the one named trigger since 24 Sep
           2026, with no glyph beside it — and an optional delta; every provenance fact
           lives in a clipped-but-present popover. The [FOUNDER INPUT] badge
           is the one exception and stays inline at both densities — it answers whether the
           number is settled, not how it was measured. `density="full"` draws the row inline
           for the one figure a detail page is about and for anything printed.

           These render tests exist because "we moved it, we did not drop it" is a claim
           only markup can settle. Each one is a pair: the fact is ABSENT from the inline
           text AND PRESENT in the panel. Asserting only the first half would pass just as
           happily on a <Figure> that had deleted the provenance outright, which is the one
           unacceptable outcome. */
import { execFileSync } from 'node:child_process'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { Figure } from '@/components/figure/figure'
import { FigureCell } from '@/components/figure/figure-cell'
import { assertObservation, figureTone, QUALITY_GLYPH, type AppObservation } from '@/lib/fmt/figure'
import { display, stamp } from '@/lib/fmt/fmt-v0'
import enCommon from '@/messages/en/common.json'
import enReport from '@/messages/en/report.json'
import trCommon from '@/messages/tr/common.json'
import trReport from '@/messages/tr/report.json'
import { code, repoFiles, ROOT } from '../helpers/perimeter'

const base: AppObservation = { value: '1250000.5', unit: 'USD', decimals: 2, observedAt: '2026-09-14T09:00:00.000Z', quality: 'measured', sourceKind: 'derived', method: '#strand-v0.1' }

describe('Inv 17 · Every figure through fmt-v0 with unit, column precision, observedAt (Z), data_quality, completeness; a published price without n throws at render', () => {
  it('a well-formed figure passes and renders en-US bytes', () => {
    expect(() => assertObservation(base, 'perimeter')).not.toThrow()
    expect(display(base)).toBe('$1,250,000.50')
  })

  it('refuses a local-time observedAt, a missing method anchor, and a fractional precision', () => {
    expect(() => assertObservation({ ...base, observedAt: '2026-09-14 09:00:00' }, 'p')).toThrow(/ending in Z/)
    expect(() => assertObservation({ ...base, method: 'strand' as never }, 'p')).toThrow(/method/)
    expect(() => assertObservation({ ...base, decimals: 1.5 }, 'p')).toThrow(/decimals/)
    expect(() => assertObservation({ ...base, completeness: 1.2 }, 'p')).toThrow(/completeness/)
  })

  it('a published price without n throws; a transacted figure without n throws', () => {
    expect(() => assertObservation({ ...base, published: true } as AppObservation, 'p')).toThrow(/published price must carry n/)
    expect(() => assertObservation({ ...base, sourceKind: 'transacted' }, 'p')).toThrow(/transacted/)
    expect(() => assertObservation({ ...base, sourceKind: 'transacted', n: 5, published: true } as AppObservation, 'p')).not.toThrow()
  })

  it('only a transacted figure is amber (ADR-07)', () => {
    expect(figureTone({ ...base, sourceKind: 'transacted', n: 5 })).toBe('signal')
    for (const k of ['posted', 'quote', 'derived', 'estimate', 'assessment'] as const) expect(figureTone({ ...base, sourceKind: k })).toBe('accent')
  })

  it('the number-format gate is clean over the tree', () => {
    expect(execFileSync('pnpm', ['exec', 'tsx', 'scripts/lint-fmt.ts'], { cwd: ROOT, encoding: 'utf8' })).toMatch(/clean/)
  }, 120_000)
})

/* ── the render contract (19 Sep 2026) ───────────────────────────────────────────────────

   `renderToStaticMarkup` and not a DOM: this is the same door tests/golden uses, and for the
   same reason — <Figure> is a server component with no hooks, so its markup is the whole of
   its behaviour, and the bytes are stable enough to assert on. What a DOM would add here is
   the CSS, and the CSS is exactly what these tests must NOT depend on: the panel is hidden
   by `clip-path` and by nothing else, so to a renderer without stylesheets both densities
   look alike. The split below is what tells them apart. */

/** A figure carrying every fact the row used to print, so each one can be looked for on
 *  both sides of the split. `posted` and not `transacted`, so the amber rule is tested
 *  where it belongs (its own case below) and not by accident here.
 *
 *  `pairs`, `reviewed: false` and `provenanceTag` joined this fixture on review. The density
 *  clause names eleven facts and the fixture carried eight, so the pair count, the DRAFT chip
 *  and the provenance tag were pinned nowhere — and those last two were inline before 18 Sep,
 *  which is the exact direction a revert slides. `founderInput` is deliberately NOT here: it
 *  is the one thing that stays inline at every density, and it has its own case below. */
const rich: AppObservation = {
  ...base,
  sourceKind: 'posted',
  quality: 'measured',
  n: 11,
  pairs: 4,
  completeness: 0.87,
  methodologyVersion: 'spread-v0.1',
  reviewed: false,
  provenanceTag: 'UNVERIFIED',
}

/** Every fact rule 1 moved, and the string it is recognised by. ONE list, read by both
 *  densities: quiet asserts each is out of the inline text and inside the panel, full asserts
 *  the same list is back inline. Two hand-kept lists would drift, and the day they drifted the
 *  quiet half would still be green while describing a contract the full half no longer keeps. */
const MOVED_FACTS = [
  ['the source kind', 'POSTED'],
  ['the quality glyph beside its word', `${QUALITY_GLYPH.measured} measured`],
  ['the quality word', 'measured'],
  ['the UTC stamp', stamp(rich.observedAt)],
  ['n', 'n = 11'],
  ['the pair count', '4 pairs'],
  ['the completeness', '87% complete'],
  ['the methodology version', 'spread-v0.1'],
  ['the DRAFT chip', 'DRAFT'],
  ['the provenance tag', 'UNVERIFIED'],
  ['the method link', 'method'],
] as const

const render = (o: AppObservation, props: { density?: 'quiet' | 'full'; glyph?: boolean; where?: string; delta?: ReactNode } = {}) =>
  renderToStaticMarkup(
    createElement(Figure, {
      o,
      where: props.where ?? 'perimeter:inv17',
      methodHref: '/en/method',
      ...(props.density ? { density: props.density } : {}),
      ...(props.glyph ? { glyph: true } : {}),
      ...(props.delta ? { delta: props.delta } : {}),
    }),
  )

/** The panel's markup, and the markup with the panel cut out.

    The cut is the point. The popover is ALWAYS in the DOM — clipped, never `display:none`,
    so it never leaves the accessibility tree — which means a naive `expect(html).not
    .toContain(stamp)` would be asserting nothing at all: the panel's own copy of the stamp
    would satisfy it. Take the panel out first, and "not inline" becomes a real claim.

    Span depth rather than a lazy `indexOf('</span>')`: the panel nests a <span> per fact.

    A missing panel returns `{ inline: html, panel: '' }` rather than throwing, and every
    `not.toContain` below is therefore paired with a `toContain` against `panel` — an empty
    panel fails the second half loudly instead of passing the first half quietly. */
function splitPanel(html: string): { inline: string; panel: string } {
  const open = html.indexOf('<span role="note"')
  if (open === -1) return { inline: html, panel: '' }
  const tags = /<span\b|<\/span>/g
  tags.lastIndex = open
  let depth = 0
  for (let m = tags.exec(html); m; m = tags.exec(html)) {
    depth += m[0] === '</span>' ? -1 : 1
    if (depth === 0) {
      const end = m.index + m[0].length
      return { inline: html.slice(0, open) + html.slice(end), panel: html.slice(open, end) }
    }
  }
  throw new Error('the prov-panel span never closes — the markup changed shape')
}

describe('Inv 17 · density="quiet" is the default: the value is ink, the provenance is a popover', () => {
  it('is what a <Figure> renders when no density is passed at all', () => {
    const html = render(rich)
    expect(html).toContain(display(rich))
    expect(html).toContain('data-density="quiet"')
  })

  for (const [what, needle] of MOVED_FACTS) {
    it(`${what} is absent from the inline text and present in the panel`, () => {
      const { inline, panel } = splitPanel(render(rich))
      expect(inline, `${what} is still inline furniture under a quiet figure`).not.toContain(needle)
      expect(panel, `${what} was dropped, not moved — rule 1 allows moving it and nothing else`).toContain(needle)
    })
  }

  it('the value survives the split, so the split is cutting the panel and not the figure', () => {
    // Guards the assertions above against a splitPanel that swallowed everything.
    expect(splitPanel(render(rich)).inline).toContain(display(rich))
  })

  it('a delta stays inline beside the value — it is a movement, not a provenance fact', () => {
    /* Rule 1's quiet clause lists three things the reader is given without asking: the
       value, its unit and an optional delta. A delta answers "what changed", which is the
       question the number is on the page to answer — so the popover is precisely where a
       tidy-up would sweep it, and precisely where it must not go. Nothing said so. */
    const { inline, panel } = splitPanel(render(rich, { where: 'perimeter:delta', delta: createElement('span', null, '+4.1 pts') }))
    expect(panel, 'no panel rendered at all — the assertion below would be vacuous').not.toBe('')
    expect(inline).toContain('+4.1 pts')
    expect(panel).not.toContain('+4.1 pts')
  })

  it('the founder-input mark stays inline too, and it is the only fact that does ("Not final" on a screen, the [FOUNDER INPUT] badge on paper)', () => {
    /* Not an oversight and not provenance. Provenance answers "how do you know this?", and
       the whole change is that a reader may now ask rather than be told. This answers "is
       this rate settled at all?", and for the three inputs the founder has not closed the
       answer is no. The plan ("Before P0 starts" #3) and ADR-0003's footer require it
       RENDERED in-app, and components/figure/figure-cell.tsx says the rest out loud: a
       tooltip is not a rendering. Sweeping it into the popover with everything else is the
       obvious tidy-up, and it is the one that has to fail. */
    /* On a screen the mark is two words since 24 Sep 2026 (founder decision F4; ADR-0003
       amendment): "Not final", 12px muted — no box, no brackets, no uppercase. The printed
       report keeps the bracketed badge, with its own label (messages/<lang>/report.json). */
    const badged: AppObservation = { ...rich, founderInput: true }
    const { inline, panel } = splitPanel(render(badged, { where: 'perimeter:founder' }))
    expect(panel, 'no panel rendered at all — the assertion below would be vacuous').not.toBe('')
    expect(inline).toContain('data-founder-input="true"')
    expect(inline).toContain('>Not final<')
    expect(inline, 'no bracketed badge on a screen').not.toContain('[Not final]')
    expect(panel).not.toContain('Not final')
    const printed = renderToStaticMarkup(createElement(Figure, { o: badged, where: 'perimeter:founder:full', methodHref: '/en/method', density: 'full', labels: { founderInput: enReport.figure.founderInput } }))
    expect(printed).toContain('[FOUNDER INPUT]')
  })

  it('carries exactly one provenance trigger, it is a <button>, it wraps the value, and it is named by its content', () => {
    /* REWRITTEN 24 Sep 2026 (ADR-0005 amendment). The trigger used to be a glyph beside the
       number, named by an aria-label; the founder called the dots "looking bad and useless".
       The number is the trigger now, so the assertions follow it: the value is INSIDE the
       button, the name comes from the content (WCAG 2.5.3 — the number, then the translated
       "Provenance" in a visually hidden span), and there is no aria-label to override it. */
    const html = render(rich)
    const triggers = html.match(/data-provenance-trigger/g) ?? []
    expect(triggers).toHaveLength(1)

    const tag = /<([a-z]+)\b[^>]*data-provenance-trigger[^>]*>/.exec(html)
    expect(tag, 'the trigger must be an element, not a bare attribute').not.toBeNull()
    expect(tag?.[1], 'a hoverable <span> is not operable by keyboard; rule 1 requires a real control').toBe('button')
    expect(tag?.[0]).toContain('type="button"')
    expect(tag?.[0], 'an aria-label would replace the visible number as the name (WCAG 2.5.3)').not.toMatch(/\baria-label=/)

    const inner = /data-provenance-trigger[^>]*>([\s\S]*?)<\/button>/.exec(html)?.[1]
    expect(inner, 'the trigger has no content — the number is what the reader aims at').toBeTruthy()
    expect(inner, 'the trigger IS the value').toContain(display(rich))
    expect(inner).toContain('data-figure-value')

    /* The second half of the name. The leading space is part of the pin: without it the
       name would run into the number ("$1,250,000.50Provenance"). */
    const label = /<span\b[^>]*data-provenance-label[^>]*>([^<]*)<\/span>/.exec(inner ?? '')?.[1]
    expect(label, 'the trigger carries its hidden name span').toBeDefined()
    expect(label).toMatch(/^\s+\S/)
    expect(label?.trim()).toBe('Provenance')

    // No glyph inside the control either: it would join the accessible name.
    expect(inner).not.toMatch(/[●◐○⊘]/)
  })

  it('no glyph beside a number — quiet, with a delta, and with the founder-input badge (24 Sep 2026)', () => {
    /* The founder, 24 Sep 2026: "these gray dots … are looking bad and useless". The glyph
       still exists — inside the panel, beside its word ("● measured"), where it explains
       itself — and nowhere on the inline side. */
    for (const html of [
      render(rich),
      render(rich, { where: 'perimeter:glyph:delta', delta: createElement('span', null, '+4.1 pts') }),
      render({ ...rich, founderInput: true }, { where: 'perimeter:glyph:founder' }),
    ]) {
      const { inline, panel } = splitPanel(html)
      expect(panel, 'no panel rendered at all — the assertion below would be vacuous').toContain(`${QUALITY_GLYPH.measured} measured`)
      expect(inline).not.toMatch(/[●◐○⊘]/)
    }
  })

  it('the trigger is named in BOTH locales, from the message bundles and not from the default', () => {
    /* `moreProvenance` → `provenance` renamed the message key as well as the prop. A rename
       that lands in one bundle is a Turkish reader meeting a control called "Provenance" —
       or, if the key is simply missing, one called nothing at all. DEFAULT_FIGURE_LABELS is
       English, so a test that only ever renders the default cannot tell any of that apart.
       Both surfaces carry the key: `common` for the app, `report` for the printed document. */
    for (const [locale, bundle, expected] of [
      ['en', enCommon, 'Provenance'],
      ['tr', trCommon, 'Kaynak bilgisi'],
    ] as const) {
      expect(bundle.figure.provenance, `messages/${locale}/common.json lost figure.provenance`).toBe(expected)
      const html = renderToStaticMarkup(
        createElement(Figure, { o: rich, where: `perimeter:${locale}`, methodHref: `/${locale}/method`, labels: { provenance: bundle.figure.provenance } }),
      )
      // The name's second half is the hidden label span (24 Sep 2026), not an aria-label.
      const label = /<span\b[^>]*data-provenance-label[^>]*>([^<]*)<\/span>/.exec(html)?.[1]
      expect(label?.trim(), `${locale}: the trigger's hidden name`).toBe(expected)
      expect(html).not.toContain(`aria-label="${expected}"`)
    }
    expect(enReport.figure.provenance, 'messages/en/report.json lost figure.provenance').toBe('Provenance')
    expect(trReport.figure.provenance, 'messages/tr/report.json lost figure.provenance').toBe('Kaynak bilgisi')
  })

  it('the trigger describes the panel, and the panel is a note that is in the DOM', () => {
    const { panel } = splitPanel(render(rich, { where: 'perimeter:described' }))
    expect(panel).toContain('role="note"')
    expect(panel).toContain('id="prov:perimeter:described"')
    expect(panel).toContain('class="prov-panel"')
    /* aria-describedby is the whole bargain of the change: the sighted reader asks for the
       provenance, the screen-reader user is simply told it. */
    expect(render(rich, { where: 'perimeter:described' })).toContain('aria-describedby="prov:perimeter:described"')
  })

  it('the panel is clipped BY THE MARKUP, and never removed from the accessibility tree', () => {
    /* REWRITTEN 19 Sep 2026, second pass, and the rewrite is the point.

       It used to read `not.toMatch(/prov-panel[^>]*hidden/)` — the `hidden` ATTRIBUTE — and
       it passed for the wrong reason: the panel's whole closed state was a class, so there
       was no markup to look at either way. The row then came back inline under every figure
       on the dev server, because a stylesheet older than `.prov-panel` left the span with no
       rules at all, and nothing here could have noticed: a class name is not a guarantee.

       The closed geometry is an inline style now (components/figure/provenance.tsx), so the
       guarantee is finally in the bytes this test reads. Both halves are asserted — clipped
       WITHOUT the stylesheet, and still in the accessibility tree — because either one
       alone is satisfied by the other's failure. */
    const { panel } = splitPanel(render(rich))
    const style = /<span[^>]*class="prov-panel"[^>]*style="([^"]*)"/.exec(panel)?.[1] ?? ''
    expect(style, 'the closed panel carries its geometry in the markup, not only in a class').not.toBe('')
    for (const decl of ['width:1px', 'height:1px', 'overflow:hidden', 'clip-path:inset(50%)']) {
      expect(style, `a stale or missing stylesheet must not be able to un-clip the panel (${decl})`).toContain(decl)
    }
    // The `hidden` attribute, and the two declarations that take it out of the tree.
    expect(panel, 'the `hidden` attribute removes the panel from the accessibility tree').not.toMatch(/<span[^>]*\shidden(?:=|\s|>)/)
    expect(style).not.toMatch(/display:\s*none/)
    expect(style).not.toMatch(/visibility:\s*hidden/)
  })

  it('the method link is operable and locale-prefixed, inside the panel', () => {
    const { inline, panel } = splitPanel(render(rich))
    expect(panel).toContain(`href="/en/method${rich.method}"`)
    expect(inline).not.toContain('/en/method')
  })
})

describe('Inv 17 · density="full" is the printed row: everything inline, no popover', () => {
  it('draws the whole row inline — on a screen the quality is its word, with no glyph (24 Sep 2026)', () => {
    const html = render(rich, { density: 'full' })
    expect(html).toContain('data-density="full"')
    expect(html).toContain(display(rich))
    expect(html).toContain(`href="/en/method${rich.method}"`)
    /* The same list the quiet half asserts is absent. That is what makes the quiet half
       falsifiable rather than vacuous: these strings demonstrably exist for this fixture,
       so "not inline at quiet" is a statement about the density and not about the data.
       One entry is the report's alone: the glyph beside its word (next case). */
    for (const [what, needle] of MOVED_FACTS) {
      if (needle === `${QUALITY_GLYPH.measured} measured`) continue
      expect(html, `${what} must be inline ink at density="full"`).toContain(needle)
    }
    expect(html, 'a glyph beside a number on a screen (CLAUDE.md rule 1)').not.toMatch(/[●◐○⊘]/)
  })

  it('the printed report passes `glyph`: the whole list inline, "● measured" included — on PAPER only (24 Sep 2026)', () => {
    const html = render(rich, { density: 'full', glyph: true })
    for (const [what, needle] of MOVED_FACTS) {
      /* The glyph is `hidden print:inline`: the report is also a web page (/r/<id>), and on a
         screen no dot sits beside a number — so it prints, beside its word, and nothing else. */
      if (needle === `${QUALITY_GLYPH.measured} measured`) {
        expect(html, `${what} prints on paper only`).toContain(`<span class="hidden print:inline">${QUALITY_GLYPH.measured} </span>measured`)
        continue
      }
      expect(html, `${what} must be inline ink on the report`).toContain(needle)
    }
  })

  it('renders no trigger and no panel at all', () => {
    const html = render(rich, { density: 'full' })
    expect(html).not.toContain('data-provenance-trigger')
    expect(html).not.toContain('prov-trigger')
    expect(html).not.toContain('prov-panel')
  })
})

describe('Inv 17 · the inline row is the exception now, and the source is where that is visible', () => {
  /* Rule 1 allows `density="full"` once per detail page, plus unconditionally on the report
     and the PDF; `expanded`, the prop it replaced, is gone. Neither half is visible in any
     one component's markup — nothing you can render tells you that a second page quietly
     turned the row back on for every figure it draws. So this is a source assertion, the
     same door this file already uses for lint:fmt. */
  const files = repoFiles(['app', 'components'])
  const fullCallers = (src: string) => src.match(/<Figure\b[^>]*density="full"/g) ?? []

  it('the density gate is clean over the tree', () => {
    /* scripts/lint-density.ts is new on 19 Sep and joined `pnpm check` with the rule it
       enforces. A gate no perimeter test runs is a gate that can be deleted from
       package.json in a tidy-up and missed, which is how rule 1's budget would go back to
       being a sentence in a file nobody reads. lint:fmt is run five tests above for the
       same reason. */
    expect(execFileSync('pnpm', ['exec', 'tsx', 'scripts/lint-density.ts'], { cwd: ROOT, encoding: 'utf8' })).toMatch(/clean/)
  }, 120_000)

  it('no <Figure> takes the old `expanded` prop any more', () => {
    const offenders = files.filter((f) => /<Figure\b[^>]*\bexpanded\b/.test(code(f)))
    expect(offenders, `${offenders.join(', ')} still passes \`expanded\`; it is density="full" now`).toEqual([])
  })

  it('components/** draws the inline row once, in the report — the half the gate cannot see', () => {
    /* lint:density walks `app/**` and exempts `app/r/` by a written row, because the report
       route renders components/report/document.tsx and that file prints EVERY figure full.
       Which means the one call site the whole exemption is written around sits outside the
       gate's root and is read by nothing. If it ever loses `density="full"`, the printed
       document's provenance collapses into a popover that prints closed — n, completeness
       and the methodology version simply off a page a regulator reads. */
    const callers = files.filter((f) => f.startsWith('components/') && fullCallers(code(f)).length > 0)
    /* The second row (Round 3 · Stage 4): the Sell screen's live total. It is the ONE full
       figure that page is about (the spec names it), and it lives in components/ only because
       the total is computed on the client as the seller types — the page itself
       (app/[locale]/(customer)/market/transfers/new/_screens/sell.tsx) draws no full figure,
       so the page still spends its budget of one exactly once. Exactly one call there. */
    expect(callers).toEqual(['components/market/sell-flow.tsx', 'components/report/document.tsx'])
    expect(fullCallers(code('components/market/sell-flow.tsx'))).toHaveLength(1)
    expect(fullCallers(code('app/[locale]/(customer)/market/transfers/new/_screens/sell.tsx'))).toEqual([])
  })

  it('only the report passes <Figure glyph> — on a screen no dot sits near a number (24 Sep 2026)', () => {
    const callers = files.filter((f) => /<Figure\b[^>]*\bglyph\b/.test(code(f)))
    expect(callers).toEqual(['components/report/document.tsx'])
  })
})

describe('Inv 17 · the source kind is an attribute on the frame, not an ordinal position', () => {
  /* e2e used to read the source kind as the second [data-tone] sibling inside the frame,
     so inserting a wrapper could break the amber rule (ADR-07) without failing anything.
     It is an attribute now. This asserts the attribute exists and is honest for both sides
     of the rule, and re-asserts the tone alongside it so the two can never drift: the
     attribute is what e2e reads, `figureTone` is what paints.

     Read out of the frame's opening tag rather than by adjacency to `data-figure`: the
     point of the attribute is that it survives the markup changing, and a reader that
     breaks when a class is inserted between the two would be making the same bet the
     ordinal read made. */
  const frame = (html: string) => /<div\b[^>]*\bdata-figure=[^>]*>/.exec(html)?.[0] ?? ''
  const sourceKind = (html: string) => /\bdata-source-kind="([^"]*)"/.exec(frame(html))?.[1]

  it('a transacted figure carries data-source-kind="transacted" and is the only amber one', () => {
    const o: AppObservation = { ...base, sourceKind: 'transacted', n: 5 }
    expect(sourceKind(render(o))).toBe('transacted')
    expect(sourceKind(render(o, { density: 'full' }))).toBe('transacted')
    expect(figureTone(o)).toBe('signal')
  })

  it('a non-transacted figure carries its own kind and is not amber', () => {
    for (const k of ['posted', 'quote', 'derived', 'estimate', 'assessment'] as const) {
      const o: AppObservation = { ...base, sourceKind: k }
      expect(sourceKind(render(o))).toBe(k)
      expect(figureTone(o)).toBe('accent')
    }
  })
})

describe('Inv 17 · <FigureCell> carries its provenance in its title and never a trigger (plan v4.1 §3.3)', () => {
  /* ADDED 22 Sep 2026 (plan v4.1 §3.3, "the density rule, resolved without weakening it").
     A table never gets a <Figure> per cell: a quiet <Figure> renders a <button>, and a
     blotter of sixty numbers would be sixty Tab stops. So a cell stays <FigureCell> — zero
     tab stops, per-row facts in its `title` — and the COLUMN carries one provenance trigger in
     its <th> (components/app/data-table.tsx, e2e `columnProvenanceFindings()`), which is
     where the method link the cells never had now lives.

     Two things make that bargain hold, and neither is visible in a page: the cell must not
     grow a trigger of its own (then the column's trigger is a duplicate and the table is
     back to one Tab stop per number), and the cell's title must still carry every per-row
     fact the quiet popover carries — else "moved to the header" silently means "dropped".
     Same MOVED_FACTS list as the <Figure> cases above, so the two surfaces cannot drift. */
  const cell = (o: AppObservation) =>
    renderToStaticMarkup(createElement(FigureCell, { o, column: { unit: o.unit, decimals: o.decimals }, where: 'perimeter:inv17:cell' }))
  const titleOf = (html: string) => /<span\b[^>]*\bdata-figure-cell=[^>]*\btitle="([^"]*)"/.exec(html)?.[1] ?? ''

  /* Needles the cell's title does NOT carry, each with why. Named rather than filtered by
     position, so the list can only change on purpose.
       · the method link — a link inside a `title` is not a link; the column's <th> trigger
         carries it (the header's panel holds an a[href*="/method#"]).
       · the provenance tag — chipParts() (components/figure/figure.tsx:93) never included it
         and <FigureCell> does not append it, while tests/golden/fixture.ts:17,19,34 renders
         three cells WITH a tag; adding it to the title changes golden bytes, which step 0
         of the plan must keep byte-identical. A known gap, stated, not hidden: the tag is
         a per-row fact the cell does not yet carry. */
  const NOT_IN_CELL_TITLE: Record<string, string> = {
    'the method link': 'the column header trigger carries the method link',
    'the provenance tag': 'not in chipParts(); adding it would move tests/golden bytes',
  }

  it('renders no provenance trigger and no panel — the column header owns the popover', () => {
    const html = cell(rich)
    expect(html).toContain('data-figure-cell="perimeter:inv17:cell"')
    expect(html, 'a trigger per cell is one Tab stop per number; the <th> carries one per column').not.toContain('data-provenance-trigger')
    expect(html).not.toContain('data-provenance=')
    expect(html).not.toContain('prov-panel')
    expect(html, 'a cell is not a control').not.toMatch(/<button\b|tabindex=/i)
  })

  it('the exceptions below name MOVED_FACTS entries that exist', () => {
    const names: readonly string[] = MOVED_FACTS.map(([what]) => what)
    for (const what of Object.keys(NOT_IN_CELL_TITLE)) expect(names, `NOT_IN_CELL_TITLE names a fact MOVED_FACTS no longer has: ${what}`).toContain(what)
  })

  for (const [what, needle] of MOVED_FACTS) {
    if (NOT_IN_CELL_TITLE[what]) continue
    it(`${what} is in the cell's title`, () => {
      const title = titleOf(cell(rich))
      expect(title, 'the cell rendered no title at all — every assertion below would be vacuous').not.toBe('')
      expect(title, `${what} left the cell and arrived nowhere`).toContain(needle)
    })
  }

  it('the title LEADS with the upper-case source kind — e2e reads it there (e2e/fixtures/figures.ts toneFindings)', () => {
    expect(titleOf(cell(rich)).split(' · ')[0]).toBe(rich.sourceKind.toUpperCase())
  })

  it('a quiet cell is its value and nothing else — no glyph; the title still carries the quality (24 Sep 2026)', () => {
    const html = cell(rich)
    // The title legitimately carries "● measured"; the rendered markup outside it may not.
    expect(html.replace(/\stitle="[^"]*"/, ''), 'a glyph beside a number on screen').not.toMatch(/[●◐○⊘]/)
    expect(titleOf(html)).toContain(`${QUALITY_GLYPH.measured} measured`)
  })

  it('density="full" keeps the glyph span for the printed report — on paper only, byte for byte', () => {
    const full = renderToStaticMarkup(
      createElement(FigureCell, { o: rich, column: { unit: rich.unit, decimals: rich.decimals }, where: 'perimeter:inv17:cell:full', density: 'full' }),
    )
    // `hidden print:inline` (24 Sep 2026): the report's web page is a screen too.
    expect(full).toContain('<span aria-label="measured" class="hidden text-caption text-muted-foreground print:inline">●</span>')
    expect(titleOf(full)).toBe(titleOf(cell(rich)))
  })

  it('only components/report/ passes <FigureCell density="full"> — paper cannot be hovered; a screen can', () => {
    const callers = repoFiles(['app', 'components', 'lib']).filter((f) => /<FigureCell\b[^>]*\bdensity=(?:"full"|\{\s*['"]full['"]\s*\})/.test(code(f)))
    expect(callers.length, 'the report draws its cells full — the scan found no caller at all').toBeGreaterThan(0)
    expect(callers.filter((f) => !f.startsWith('components/report/'))).toEqual([])
  })

  it('the provenance-tag gap is still a gap — when <FigureCell> gains the tag, delete this case and its NOT_IN_CELL_TITLE row', () => {
    /* The pin on the exception above. Without it, the exception would outlive the day the
       cell starts carrying the tag, and the list would go on excusing something that no
       longer needs excusing. */
    expect(titleOf(cell(rich))).not.toContain(rich.provenanceTag)
  })
})
