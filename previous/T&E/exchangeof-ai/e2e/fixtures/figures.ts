/* Page-level assertions of the number contract, shared by the smoke sweep and the
   walkthrough.

   THE MARKUP MOVED ON 19 SEP 2026 (CLAUDE.md rule 1). `<Figure>` now renders at one of two
   densities, and the selectors here are written against both:

     density="quiet" (the default) — THE BUTTON WRAPS THE VALUE since 24 Sep 2026: there is
     no glyph beside the number, the number is the provenance trigger (ADR-0005 amendment)
       <div data-figure=… data-source-kind=… data-density="quiet">
         <div class="prov-anchor flex …">          the value row
           <span class="prov">
             <button data-provenance-trigger aria-describedby="prov:<where>">
               <span data-tone=… data-figure-value>$1,250,000.00</span>
               <span data-provenance-label> Provenance</span>   ← visually hidden; the name
             </button>                                             is the number, then this
             <span role="note" data-provenance="prov:<where>" class="prov-panel">
               DERIVED · ● measured · 14 Sep 2026 09:00 UTC · n = 11 · method ↗
             </span>
           </span>
           <div>…delta…</div>
         </div>
       </div>

     density="full" (the report, the PDF, one figure per detail page)
       …the value as <div data-tone=… data-figure-value>, and then a SECOND child holding the
       provenance inline: <div class="mt-2"><span data-tone=…>ESTIMATE</span><span> · …</span>…</div>

     `[data-figure-value]` is how every reader below finds the number, at either density.

   AMBER (ADR-07, CLAUDE.md rule 7). `<Figure>` and `<FigureCell>` stamp `data-tone` from
   `figureTone()`: `signal` exactly when the source kind is `transacted`. The kind itself is
   now read from `data-source-kind` on the frame — an attribute the component owns — rather
   than from the second `[data-tone]` inside it, which was an ordinal position in the markup
   and stopped meaning the source kind the moment the value gained a wrapper. `<FigureCell>`
   still says it in its `title`, and that branch is unchanged. Both directions are still
   checked: nothing amber that is not transacted, nothing transacted that is not amber.

   PROVENANCE (CLAUDE.md rule 1). Required data, no longer required ink. A quiet figure must
   carry it in the popover and must NOT carry it inline — `provenanceFindings()` asserts both
   halves, because "it moved" is only true if it arrived as well as left. "Not inline" is read
   twice over: the facts are not in the figure's own text, AND the panel holding them is not
   drawn while nothing is hovered or focused. One without the other is satisfied by a popover
   that is a row wearing a class name.

   BARE DIGITS (CLAUDE.md rule 1). Every text node that is a bare number must sit inside a
   figure-family element (`[data-figure]`, `[data-figure-cell]`, the data face of `<Money>`/
   `<Rate>`/`<Stamp>`), inside code/kbd/pre/time, or inside an attribute-only element (a
   hidden input). `bareDigits()` returns the offending strings so a failure names them.

   NUMBER STRINGS. `figureStrings()` reads the formatted value of every figure in document
   order; the same page in /en and /tr must return the same list (PRD §2.11).

   TWO ROOTS, NOT ONE (22 Sep 2026, plan v4.1 §2.3). `messageKeys()` and `bareDigits()` used
   to walk `main` alone. The workspaces open a record as a Radix Sheet (`?sheet=…`), and a
   Radix dialog PORTALS to <body> — outside `main` — so a whole detail page's worth of text
   would have been read by neither. Every walker below reads `main` (or <body> when there is
   none) plus every `[role="dialog"]` that is not already inside it.

   COLUMN PROVENANCE, DIRECTION, RELATIVE DATES (22 Sep 2026, plan v4.1 §3.3, §3.1, ui-rules
   §3). Three new page-level gates, each described where it is defined:
   `columnProvenanceFindings()`, `expectDirectionalOnlyOnDelta()`, `relativeStrings()`. */
import { expect, type Page } from '@playwright/test'

/* The four `DATA_QUALITY` codes (domain/enums.ts) and fmt-v0's `stamp()` shape,
   `14 Sep 2026 09:00 UTC`. Both are enum/format constants: identical in both locales, which
   is exactly why they are safe to grep for in either. Declared ONCE here and handed into each
   `page.evaluate` as a source string — a browser-side function cannot close over a module
   variable, and two hand-copied regexes are two regexes that drift. */
const QUALITY = /\b(?:measured|derived|estimated|unmeasurable)\b/
const STAMP = /\d{1,2}\s+\p{L}+\s+\d{4}\s+\d{2}:\d{2}\s+UTC/u
const PATTERNS = { quality: QUALITY.source, stamp: STAMP.source }

type ToneFinding = { where: string; tone: string; kind: string }

export async function toneFindings(page: Page): Promise<ToneFinding[]> {
  return page.evaluate(() => {
    const out: { where: string; tone: string; kind: string }[] = []
    for (const el of Array.from(document.querySelectorAll('[data-figure]'))) {
      const valueTone = el.querySelector('[data-tone]')?.getAttribute('data-tone') ?? ''
      /* The source kind as an ATTRIBUTE. It used to be `el.querySelectorAll('[data-tone]')[1]`
         — the uppercase word in the inline provenance row — which was true only while that
         row existed and only while it was the second toned element. Quiet figures have no
         such row at all, so the old read returned '' for ~190 of them and the amber rule
         silently checked nothing. `data-source-kind` is the same fact, stated once, and it
         survives the markup changing again. */
      const kind = (el.getAttribute('data-source-kind') ?? '').trim().toUpperCase()
      out.push({ where: el.getAttribute('data-figure') ?? '', tone: valueTone, kind })
    }
    for (const el of Array.from(document.querySelectorAll('[data-figure-cell]'))) {
      const kind = (el.getAttribute('title') ?? '').split(' · ')[0].trim().toUpperCase()
      out.push({ where: el.getAttribute('data-figure-cell') ?? '', tone: el.getAttribute('data-tone') ?? '', kind })
    }
    return out
  })
}

/** Amber if and only if transacted, on every figure currently on the page. */
export async function expectAmberOnlyOnTransacted(page: Page, label: string): Promise<void> {
  const findings = await toneFindings(page)
  const wrong = findings.filter((f) => f.tone !== 'none' && (f.tone === 'signal') !== (f.kind === 'TRANSACTED'))
  expect(wrong, `${label}: amber must mean transacted (ADR-07)`).toEqual([])
}

/** The formatted value of every figure that carries a number, in document order.
 *
 *  An empty slot shows the em dash and a suppressed one shows its REASON in the interface
 *  language; neither is a number string, so the `/\d/` filter drops them. The sharp edge,
 *  unchanged by the density move and recorded here because it is easy to mistake for one:
 *  a suppressed figure whose reason happens to carry a digit ("recon delta 0.7%") DOES pass
 *  the filter, and it arrives prefixed with the translated `figure.suppressed`
 *  (SUPPRESSED / GİZLENDİ) — so such a figure on a smoke-swept page would compare unequal
 *  across locales. That was equally true of the old selector against the old markup; this
 *  function restores the previous reading exactly rather than quietly changing what counts. */
export async function figureStrings(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    /* `[data-figure-value]` (24 Sep 2026): the value element names itself, at both
       densities — inside the trigger <button> at quiet, the row's first block at full. It
       used to be read by position (`[data-figure] > :first-child > [data-tone]`), which the
       button wrapping the value broke. A full figure's second child opens with
       `<span data-tone>ESTIMATE</span>`, the source kind, and carries no
       `data-figure-value`, so it is excluded by name. The popover's own numbers (n, pairs,
       completeness) are inside `.prov-panel` and the hidden name is in
       `[data-provenance-label]`, neither of which is the value element, so they are excluded
       structurally rather than by luck: they are the same facts in both locales but they are
       NOT the figure's value, and comparing them across /en and /tr would compare
       "87% complete" with "%87 tam". */
    Array.from(document.querySelectorAll('[data-figure-value], [data-figure-cell] > span:first-child'))
      .map((e) => (e.firstChild?.textContent ?? e.textContent ?? '').replace(/\s+/g, ' ').trim())
      .filter((t) => /\d/.test(t)),
  )
}

/** Text that reads like a next-intl message key (`area.group.key`) and is not a code shown in
 *  the data face (audit actions and permission verbs are dotted codes, rendered in mono). */
export async function messageKeys(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    // `main` plus every portalled dialog outside it (see the header, "two roots").
    const main = document.querySelector('main') ?? document.body
    const roots: Element[] = [main]
    for (const d of Array.from(document.querySelectorAll('[role="dialog"]'))) if (!roots.some((r) => r.contains(d))) roots.push(d)
    const KEY = /\b(?:common|register|market|market-seller|market-buyer|market-common|desk|compliance|index|provider|admin|auth|transfers|report|alerts|method|onboarding|settings|signatures|mail)\.[a-zA-Z]\w*\.[\w.]+\b/
    const isCode = (el: Element | null): boolean => {
      for (let e = el; e && e !== document.body; e = e.parentElement) {
        if (e.matches('code,kbd,pre,samp,[class*="font-data"],[class*="font-mono"]')) return true
      }
      return false
    }
    const hits: string[] = []
    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const m = (n.textContent ?? '').match(KEY)
        if (m && !isCode(n.parentElement)) hits.push(m[0])
      }
    }
    return hits
  })
}

type ProvenanceFinding = { where: string; problem: string; detail: string }

/** Every quiet figure's provenance: PRESENT in the popover, ABSENT inline.
 *
 *  This is the assertion that replaced "the chip words are under the number". The old test
 *  read the facts out of the figure's own text; that text is now the value and nothing else,
 *  so reading it and finding nothing would have looked like a pass. Both halves are checked
 *  here so that neither a popover that never renders nor a row that never left can slip
 *  through: the trigger exists exactly once, it wraps the value and is named by it, its
 *  panel is in the DOM and closed it is clipped rather than drawn, and the figure's inline
 *  text carries neither the UTC stamp nor the quality word — nor any quality glyph
 *  (24 Sep 2026: no glyph beside a number). */
export async function provenanceFindings(page: Page): Promise<ProvenanceFinding[]> {
  return page.evaluate((p) => {
    // QUALITY and STAMP, from the module header — the same two patterns as before.
    const QUALITY = new RegExp(p.quality)
    const STAMP = new RegExp(p.stamp, 'u')
    const out: { where: string; problem: string; detail: string }[] = []

    for (const el of Array.from(document.querySelectorAll('[data-figure][data-density="quiet"]'))) {
      const where = el.getAttribute('data-figure') ?? ''
      const triggers = Array.from(el.querySelectorAll('[data-provenance-trigger]'))
      if (triggers.length !== 1) {
        out.push({ where, problem: 'a quiet figure has exactly one provenance trigger', detail: `found ${triggers.length}` })
        continue
      }
      const trigger = triggers[0]

      // THE TRIGGER IS THE VALUE (24 Sep 2026). Its accessible name comes from its content
      // (WCAG 2.5.3): the number, then the translated `common.figure.provenance` in a
      // visually hidden `[data-provenance-label]`. An aria-label would REPLACE the visible
      // number as the name, so its absence is part of the contract.
      if (trigger.hasAttribute('aria-label')) out.push({ where, problem: 'the trigger is named by its content, not an aria-label (WCAG 2.5.3)', detail: `aria-label=${JSON.stringify(trigger.getAttribute('aria-label'))}` })
      if (!trigger.querySelector('[data-figure-value]')) out.push({ where, problem: 'the trigger wraps the value', detail: (trigger.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) })
      const name = (trigger.textContent ?? '').replace(/\s+/g, ' ').trim()
      const label = (trigger.querySelector('[data-provenance-label]')?.textContent ?? '').trim()
      if (!label) out.push({ where, problem: 'the trigger carries its translated name', detail: 'no [data-provenance-label] text' })
      else if (!name.includes(label)) out.push({ where, problem: "the trigger's name includes its translated label", detail: name.slice(0, 80) })

      const describes = trigger.getAttribute('aria-describedby') ?? ''
      const panel = Array.from(el.querySelectorAll('[data-provenance]')).find((p) => p.getAttribute('data-provenance') === describes)
      if (!panel) {
        out.push({ where, problem: 'the trigger points at a panel that exists', detail: `aria-describedby=${JSON.stringify(describes)}` })
        continue
      }

      // CLIPPED, never display:none and never visibility:hidden — that is the bargain of the
      // whole change (components/figure/provenance.tsx): the sighted reader asks for the
      // provenance, the screen-reader user is simply told. Either of those two declarations
      // takes the panel out of the accessibility tree and breaks it silently.
      const s = getComputedStyle(panel)
      if (s.display === 'none' || s.visibility === 'hidden') {
        out.push({ where, problem: 'the closed panel stays in the accessibility tree', detail: `display:${s.display} visibility:${s.visibility}` })
      }

      // AND IT IS CLIPPED — measured, not assumed. The inline read below cuts `.prov-panel`
      // out by class, so it stays clean whatever the panel looks like: a panel that lost its
      // clip and printed the eleven facts under the number again — the exact row 19 Sep moved
      // — would satisfy every other check here. The width is the only thing that separates
      // "the reader may ask" from "the reader is told", so it is the thing to read. A panel
      // whose own `.prov` is hovered or focused is legitimately OPEN; that is the popover
      // working, and a journey that clicked its way here may well have left focus inside one.
      const open = panel.closest('.prov')?.matches(':hover, :focus-within') ?? false
      const drawn = panel.getBoundingClientRect().width
      if (!open && drawn > 1) {
        out.push({ where, problem: 'the closed panel is clipped, not drawn under the number', detail: `${Math.round(drawn)}px wide with nothing hovered or focused` })
      }

      const shown = (panel.textContent ?? '').replace(/\s+/g, ' ').trim()
      if (!QUALITY.test(shown)) out.push({ where, problem: 'the panel names the data quality', detail: shown.slice(0, 80) })
      if (!STAMP.test(shown)) out.push({ where, problem: 'the panel carries the UTC stamp', detail: shown.slice(0, 80) })

      // The figure's own INLINE text: the frame with the panel and the hidden name cut out.
      // The trigger STAYS — it holds the value now. What is left must be the value (and its
      // unit, USD reference and delta).
      const clone = el.cloneNode(true) as HTMLElement
      clone.querySelectorAll('.prov-panel, [data-provenance-label]').forEach((n) => n.remove())
      const inline = (clone.textContent ?? '').replace(/\s+/g, ' ').trim()
      if (QUALITY.test(inline)) out.push({ where, problem: 'the quality word is NOT inline any more', detail: inline.slice(0, 80) })
      if (STAMP.test(inline)) out.push({ where, problem: 'the UTC stamp is NOT inline any more', detail: inline.slice(0, 80) })
    }

    // NO GLYPH ON A SCREEN (24 Sep 2026), at either density: the whole frame — the value
    // row AND a full figure's provenance row — with the popover panel and the hidden name cut
    // out carries no quality glyph. The panel keeps "● measured" (the mark beside its word,
    // drawn only when asked for). The printed report (`article[data-report]`, whose headline
    // passes `<Figure glyph>`) is the one place a row keeps it: paper cannot be hovered.
    // (Since 24 Sep the report's own glyphs are `hidden print:inline` — off on screen as well;
    // textContent still reads them, so the report stays skipped here.)
    for (const el of Array.from(document.querySelectorAll('[data-figure]'))) {
      if (el.closest('[data-report]')) continue
      const clone = el.cloneNode(true) as HTMLElement
      clone.querySelectorAll('.prov-panel, [data-provenance-label]').forEach((n) => n.remove())
      const inline = (clone.textContent ?? '').replace(/\s+/g, ' ').trim()
      if (/[●◐○⊘]/.test(inline)) out.push({ where: el.getAttribute('data-figure') ?? '', problem: 'no glyph beside a number on a screen (ADR-0005, 24 Sep 2026)', detail: inline.slice(0, 80) })
    }
    return out
  }, PATTERNS)
}

/** Provenance in the popover and not in the row, on every quiet figure on the page. */
export async function expectProvenanceInPopover(page: Page, label: string): Promise<void> {
  const findings = await provenanceFindings(page)
  expect(findings, `${label}: provenance belongs in the popover, not inline (CLAUDE.md rule 1)`).toEqual([])
}

/** Text nodes with a digit that are not inside a figure-family or code element. */
export async function bareDigits(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    // `main` plus every portalled dialog outside it (see the header, "two roots"). A sheet's
    // numbers are held to exactly the rule the page's are.
    const main = document.querySelector('main') ?? document.body
    const roots: Element[] = [main]
    for (const d of Array.from(document.querySelectorAll('[role="dialog"]'))) if (!roots.some((r) => r.contains(d))) roots.push(d)
    /* `.prov-panel` needs no entry of its own: the popover is rendered INSIDE the
       `[data-figure]` frame it belongs to (components/figure/figure.tsx), so `n = 11` and
       `87% complete` walk up to `[data-figure]` and are allowed by the first match, exactly
       as they were when the same strings sat in the inline row. Confirmed against the
       markup, not assumed — if the panel were ever portalled out of the frame, every quiet
       figure on the page would start failing this check, which is the right alarm. */
    const allowed = (el: Element | null): boolean => {
      for (let e = el; e && e !== document.body; e = e.parentElement) {
        if (e.matches('[data-figure],[data-figure-cell],[data-stamp],[data-money],[data-rate],code,kbd,pre,time,samp,script,style,svg,[data-allow-digits],.tabular-nums,[class*="font-data"],[class*="font-mono"]')) return true
      }
      return false
    }
    const found: string[] = []
    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.textContent ?? ''
        // A bare FIGURE: a text node that is a number and nothing else ("4", "25%", "≥ 5",
        // "$1,200.00"). A sentence carrying a number ("Based on 7 transactions…") is a message
        // with a `{value}` placeholder (CLAUDE.md rule 8), and a code carrying a digit ("T2",
        // "ref-v0", "gpt-5.6") is an identifier rendered as itself (rule 10) — neither is this.
        if (!/\d/.test(text) || /\p{L}/u.test(text)) continue
        if (allowed(n.parentElement)) continue
        found.push(text.trim().slice(0, 80))
      }
    }
    return found
  })
}

type Finding = { where: string; problem: string; detail: string }

/** Every table's column provenance, and every table cell's per-row provenance.
 *
 *  Plan v4.1 §3.3 (22 Sep 2026). A table never carries a <Figure> per cell — a quiet figure
 *  renders a <button>, and a blotter of sixty numbers would be sixty Tab stops — so the
 *  cells stay <FigureCell> (per-row facts in `title`, zero Tab stops) and the COLUMN carries
 *  one provenance popover in its header: unit, precision, the method link the cells never
 *  had, and the source kind and quality where they are uniform. Nothing was dropped; this is
 *  the assertion that says so, in both halves:
 *
 *    HEADER (for a `<th data-column-provenance>` — DataTable's `columns[].provenance`): it
 *      holds exactly one `[data-provenance-trigger]`, never nested in another button (it is
 *      a SIBLING of the sort button; a button in a button is axe `nested-interactive`), with
 *      a non-empty accessible name, whose `aria-describedby` resolves to a `[data-provenance]`
 *      panel that is in the tree, clipped while nothing opens it (the rule and the reason
 *      are `provenanceFindings()`'s, above), and carries an `a[href]` into /<locale>/method#.
 *    CELL (every `[data-figure-cell]`): its `title` leads with the upper-case source kind and
 *      carries the UTC stamp and the quality word — QUALITY and STAMP, the same two patterns.
 *
 *  A cell's column is found BY CELL INDEX: the cell's `<td>`/`<th>`, its `cellIndex`, and
 *  the same index in the last header row. A `[data-figure-cell]` outside a table (the
 *  instrument row's counts) has no column and is held to the CELL half only. */
export async function columnProvenanceFindings(page: Page): Promise<Finding[]> {
  return page.evaluate((p) => {
    const QUALITY = new RegExp(p.quality)
    const STAMP = new RegExp(p.stamp, 'u')
    const METHOD = /\/(en|tr)\/method#/
    const out: { where: string; problem: string; detail: string }[] = []

    const main = document.querySelector('main') ?? document.body
    const roots: Element[] = [main]
    for (const d of Array.from(document.querySelectorAll('[role="dialog"]'))) if (!roots.some((r) => r.contains(d))) roots.push(d)
    const cells = roots.flatMap((r) => Array.from(r.querySelectorAll('[data-figure-cell]')))

    const checked = new Set<Element>()
    const header = (th: HTMLTableCellElement, where: string) => {
      if (checked.has(th)) return
      checked.add(th)
      const col = `${where} ← th "${(th.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)}"`
      const triggers = Array.from(th.querySelectorAll('[data-provenance-trigger]'))
      if (triggers.length !== 1) {
        out.push({ where: col, problem: 'a provenance column header has exactly one trigger', detail: `found ${triggers.length}` })
        return
      }
      const trigger = triggers[0]
      if (trigger.parentElement?.closest('button, a')) {
        out.push({ where: col, problem: 'the trigger is a sibling of the sort button, never inside it', detail: 'nested in a button or link' })
      }
      // Named by aria-label or by its content (the header text, then the hidden label) — the
      // header text is the trigger's face since 24 Sep 2026.
      const colName = ((trigger.getAttribute('aria-label') ?? '') || (trigger.textContent ?? '')).replace(/\s+/g, ' ').trim()
      if (!colName) out.push({ where: col, problem: 'the trigger has an accessible name', detail: 'no aria-label and no text content' })
      const describes = trigger.getAttribute('aria-describedby') ?? ''
      const panel = Array.from(document.querySelectorAll('[data-provenance]')).find((x) => x.getAttribute('data-provenance') === describes)
      if (!panel) {
        out.push({ where: col, problem: 'the trigger points at a panel that exists', detail: `aria-describedby=${JSON.stringify(describes)}` })
        return
      }
      const s = getComputedStyle(panel)
      if (s.display === 'none' || s.visibility === 'hidden') {
        out.push({ where: col, problem: 'the closed panel stays in the accessibility tree', detail: `display:${s.display} visibility:${s.visibility}` })
      }
      const open = panel.closest('.prov')?.matches(':hover, :focus-within') ?? false
      const drawn = panel.getBoundingClientRect().width
      if (!open && drawn > 1) out.push({ where: col, problem: 'the closed panel is clipped, not drawn in the header', detail: `${Math.round(drawn)}px wide with nothing hovered or focused` })
      const links = Array.from(panel.querySelectorAll('a[href]')).map((a) => a.getAttribute('href') ?? '')
      if (!links.some((h) => METHOD.test(h))) out.push({ where: col, problem: 'the column panel links to the method page', detail: links.join(' ') || 'no link' })
    }

    for (const cell of cells) {
      const where = cell.getAttribute('data-figure-cell') ?? ''
      const title = cell.getAttribute('title') ?? ''
      // A cell is its value and nothing else on screen (24 Sep 2026): the quality glyph rides
      // in `title`, never beside the number. The one exception is the report (`/r/[id]`,
      // `article[data-report]`), whose cells are `density="full"` because it is printed.
      const face = (cell.textContent ?? '').replace(/\s+/g, ' ').trim()
      if (!cell.closest('[data-report]') && /[●◐○⊘]/.test(face)) out.push({ where, problem: 'no glyph beside a number in a cell (ADR-0005, 24 Sep 2026)', detail: face.slice(0, 80) })
      const kind = title.split(' · ')[0].trim()
      if (!/^[A-Z][A-Z_]*$/.test(kind)) out.push({ where, problem: "the cell's title leads with the upper-case source kind", detail: title.slice(0, 80) })
      if (!STAMP.test(title)) out.push({ where, problem: "the cell's title carries the UTC stamp", detail: title.slice(0, 80) })
      if (!QUALITY.test(title)) out.push({ where, problem: "the cell's title names the data quality", detail: title.slice(0, 80) })

      const td = cell.closest('td, th') as HTMLTableCellElement | null
      const table = td?.closest('table')
      if (!td || !table || td.closest('thead')) continue
      const headRows = table.tHead?.rows
      const th = headRows && headRows.length ? headRows[headRows.length - 1].cells[td.cellIndex] : undefined
      if (th && th.hasAttribute('data-column-provenance')) header(th, where)
    }
    return out
  }, PATTERNS)
}

/** Column provenance in the header, per-row provenance in each cell's title. */
export async function expectColumnProvenance(page: Page, label: string): Promise<void> {
  const findings = await columnProvenanceFindings(page)
  expect(findings, `${label}: a table's provenance is one popover per column and a title per cell (plan v4.1 §3.3)`).toEqual([])
}

/** Direction colour where it belongs, and nowhere else.
 *
 *  ADR-0008 (22 Sep 2026, plan v4.1 §3.1): `--up` / `--down` / `--flat` mean DIRECTION — the
 *  sign of a delta — and nothing else. Never a state (a chip), never an action (a button),
 *  never provenance (amber), and never a figure's VALUE (that ink is the tone rule's,
 *  ADR-07). Colour is never the only carrier: every directional element names its
 *  direction in `data-direction` and shows an arrow or a signed number.
 *
 *    UP / DOWN, BY COLOUR. Both tokens are resolved to sRGB through a probe element and a
 *      1×1 canvas (Chrome serialises an oklch() token as oklch(), so string equality would
 *      compare notations, not colours), then every element in main + dialogs whose computed
 *      `color`, `fill` or `stroke` is within ±1 per channel of either must sit inside
 *      `[data-delta]` (components/ui/badge-delta.tsx's root) or `[data-figure-cell]`, and
 *      must not be or sit inside `[data-state-chip]`, a `button`, or a figure's value
 *      (`[data-figure-value]`).
 *    FLAT, BY ATTRIBUTE ONLY. `--flat` is `--muted-foreground` written out byte for byte, on
 *      purpose (plan §3.1), so a colour probe would flag every muted label in the product.
 *      Instead: every `[data-direction="flat"]` computes to `--flat` (±1), and never to
 *      `--signal` (±1) — a flat delta in amber would be a provenance claim.
 *    NEVER COLOUR ALONE. Every `[data-direction]` contains an svg (the arrow), or a + / − / -
 *      sign in its text, or carries an aria-label. */
export async function directionFindings(page: Page): Promise<Finding[]> {
  return page.evaluate(() => {
    const out: { where: string; problem: string; detail: string }[] = []
    const main = document.querySelector('main') ?? document.body
    const roots: Element[] = [main]
    for (const d of Array.from(document.querySelectorAll('[role="dialog"]'))) if (!roots.some((r) => r.contains(d))) roots.push(d)

    // Any CSS colour → [r, g, b, a] in sRGB bytes, through the canvas's own parser.
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    const memo = new Map<string, number[] | null>()
    const rgba = (css: string): number[] | null => {
      if (!ctx || !css || css === 'none') return null
      if (memo.has(css)) return memo.get(css) ?? null
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = 'rgba(0, 0, 0, 0)'
      ctx.fillStyle = css
      ctx.fillRect(0, 0, 1, 1)
      const d = Array.from(ctx.getImageData(0, 0, 1, 1).data)
      const v = d[3] === 0 ? null : d
      memo.set(css, v)
      return v
    }
    const near = (a: number[] | null, b: number[] | null) => !!a && !!b && Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1 && Math.abs(a[2] - b[2]) <= 1
    const token = (name: string): number[] | null => {
      const probe = document.createElement('span')
      probe.style.color = `var(${name}, transparent)`
      ;(document.querySelector('main') ?? document.body).appendChild(probe)
      const v = rgba(getComputedStyle(probe).color)
      probe.remove()
      return v
    }
    const describe = (el: Element) => {
      const attrs = ['data-direction', 'data-delta', 'data-figure', 'data-figure-cell', 'data-testid'].filter((a) => el.hasAttribute(a)).map((a) => `${a}=${el.getAttribute(a)}`)
      return `<${el.tagName.toLowerCase()}${attrs.length ? ' ' + attrs.join(' ') : ''}> "${(el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)}"`
    }

    const up = token('--up')
    const down = token('--down')
    const flat = token('--flat')
    const signal = token('--signal')
    for (const [name, v] of [['--up', up], ['--down', down], ['--flat', flat], ['--signal', signal]] as const) {
      if (!v) out.push({ where: ':root', problem: `${name} resolves to a colour`, detail: 'the token is missing from app/globals.css' })
    }

    const all = new Set<Element>()
    for (const r of roots) {
      all.add(r)
      for (const el of Array.from(r.querySelectorAll('*'))) all.add(el)
    }

    if (up || down) {
      for (const el of all) {
        const s = getComputedStyle(el)
        const hit = (['color', 'fill', 'stroke'] as const).find((prop) => {
          const c = rgba(s[prop])
          return near(c, up) || near(c, down)
        })
        if (!hit) continue
        const where = describe(el)
        if (!el.closest('[data-delta],[data-figure-cell]')) {
          out.push({ where, problem: 'direction colour only inside [data-delta] or [data-figure-cell] (ADR-0008)', detail: `${hit}: ${s[hit]}` })
        }
        if (el.closest('[data-state-chip]')) out.push({ where, problem: 'a state chip never carries direction colour — a state is not a movement', detail: `${hit}: ${s[hit]}` })
        if (el.closest('button')) out.push({ where, problem: 'a button never carries direction colour — an action is not a movement', detail: `${hit}: ${s[hit]}` })
        if (el.closest('[data-figure-value]')) out.push({ where, problem: "a figure's value never carries direction colour — its ink is the tone rule's (ADR-07)", detail: `${hit}: ${s[hit]}` })
      }
    }

    for (const r of roots) {
      const directional = [...(r.matches('[data-direction]') ? [r] : []), ...Array.from(r.querySelectorAll('[data-direction]'))]
      for (const el of directional) {
        const where = describe(el)
        const dir = el.getAttribute('data-direction') ?? ''
        if (!['up', 'down', 'flat'].includes(dir)) out.push({ where, problem: 'data-direction is up, down or flat', detail: JSON.stringify(dir) })
        if (dir === 'flat') {
          const c = rgba(getComputedStyle(el).color)
          if (flat && !near(c, flat)) out.push({ where, problem: 'a flat delta is painted --flat', detail: getComputedStyle(el).color })
          if (signal && near(c, signal)) out.push({ where, problem: 'a flat delta is never amber — amber means transacted (ADR-07)', detail: getComputedStyle(el).color })
        }
        const text = el.textContent ?? ''
        const carried = !!el.querySelector('svg') || /[+−-]/.test(text) || !!(el.getAttribute('aria-label') ?? '').trim()
        if (!carried) out.push({ where, problem: 'colour is never the only carrier: an arrow, a sign, or an aria-label', detail: text.trim().slice(0, 40) })
      }
    }
    return out
  })
}

/** Direction colour only on deltas, flat never amber, never colour alone (ADR-0008). */
export async function expectDirectionalOnlyOnDelta(page: Page, label: string): Promise<void> {
  const findings = await directionFindings(page)
  expect(findings, `${label}: --up/--down mean the sign of a delta and nothing else (ADR-0008)`).toEqual([])
}

/** State groups, painted by their own tokens and never around the chip.
 *
 *  Founder, 23 Sep 2026 (option a; ADR-0010 §7): "Colour the state chips by group: in
 *  progress · needs you · done · refused." <StateChip> stamps `data-state-group` and paints a
 *  hued group through STATE_PAINT — an inline fill and ink on the `secondary` Badge — and the
 *  Your-move chip carries `data-state-group="action"` with the same paint. What a static test
 *  cannot see is whether the browser actually RESOLVES that paint (a misspelt variable
 *  computes to transparent and the chip silently goes grey), so:
 *
 *    PAINT. Every `[data-state-group]` in main + dialogs: a painted group (action, done,
 *      refused) computes its `background-color` to `--state-<group>` and its `color` to
 *      `--state-<group>-foreground` (±1 per channel, both resolved through the probe-and-canvas
 *      approach of `directionFindings()`); `neutral` AND `progress` compute to the stock
 *      `--secondary` fill. The group is one of the five.
 *    IN PROGRESS IS GREY (Round 4 · D5, 11 Oct 2026). `STATE_PAINT.progress` is undefined in
 *      components/figure/state-chip.tsx: an in-progress chip keeps `data-state-group="progress"`
 *      but draws as the grey `secondary` Badge, like neutral. It is held to `--secondary`, not
 *      to `--state-progress`, which stays in app/globals.css for the needs-you hue.
 *    NEVER AN EDGE (ADR-0010 §0). No `[data-state-chip]` or `[data-state-group]` computes a
 *      chromatic border (a drawn side), outline or box-shadow. The Badge's own `border
 *      border-transparent` and the neutral `--ring` focus ring are chroma 0 and pass.
 *    NEVER COLOUR ALONE. A chip has visible words (its gloss).
 *
 *  WHAT IT MUST NOT SAY (23 Sep 2026, when the smoke sweep started calling it on every page):
 *    A PAGE WITH NO CHIP returns [] before a single token is probed. The tokens used to be
 *      checked up front on every page, so a page with nothing to paint could still fail over
 *      a token it never uses (a document that does not load app/globals.css, for one).
 *      A group's tokens are now resolved only when a chip on the page wears that group, and
 *      `--secondary` only when a grey (neutral or progress) chip is there, which also ends a
 *      silent pass: a neutral chip with `--secondary` unresolved used to skip its paint check
 *      without a word.
 *    PRINT. `@media print` sets every `--state-*` to ink on white and `--secondary` to its print
 *      grey (app/globals.css). The probe and the chip are read in the same document under the
 *      same media, so the comparison holds on paper as it does on screen. Print draws no
 *      edge either: the Badge's transparent border stays transparent.
 *    A THEME FLIP. The Badge animates its colours (`transition-all`, 150ms), so a read taken
 *      right after `data-theme` changes sees a colour between the two grounds. Call it under
 *      `expect(...).toPass()`, as the smoke sweep does. */
export async function stateGroupFindings(page: Page): Promise<Finding[]> {
  return page.evaluate(() => {
    const out: { where: string; problem: string; detail: string }[] = []
    const main = document.querySelector('main') ?? document.body
    const roots: Element[] = [main]
    for (const d of Array.from(document.querySelectorAll('[role="dialog"]'))) if (!roots.some((r) => r.contains(d))) roots.push(d)

    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    const memo = new Map<string, number[] | null>()
    const rgba = (css: string): number[] | null => {
      if (!ctx || !css || css === 'none') return null
      if (memo.has(css)) return memo.get(css) ?? null
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = 'rgba(0, 0, 0, 0)'
      ctx.fillStyle = css
      ctx.fillRect(0, 0, 1, 1)
      const d = Array.from(ctx.getImageData(0, 0, 1, 1).data)
      const v = d[3] === 0 ? null : d
      memo.set(css, v)
      return v
    }
    const near = (a: number[] | null, b: number[] | null) => !!a && !!b && Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1 && Math.abs(a[2] - b[2]) <= 1
    /** Hue in a painted colour: its channels differ by more than rounding. */
    const chromatic = (c: number[] | null) => !!c && Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) > 2
    const token = (name: string): number[] | null => {
      const probe = document.createElement('span')
      probe.style.color = `var(${name}, transparent)`
      ;(document.querySelector('main') ?? document.body).appendChild(probe)
      const v = rgba(getComputedStyle(probe).color)
      probe.remove()
      return v
    }
    const describe = (el: Element) => {
      const attrs = ['data-state-group', 'data-code', 'data-your-move', 'data-testid'].filter((a) => el.hasAttribute(a)).map((a) => `${a}=${el.getAttribute(a)}`)
      return `<${el.tagName.toLowerCase()}${attrs.length ? ' ' + attrs.join(' ') : ''}> "${(el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)}"`
    }

    /* Only chips that are RENDERED are judged (24 Sep 2026). A chip inside a closed <details>
       or any other unrendered subtree keeps the style it had when it was last laid out: Chrome
       does not restyle a skipped subtree when the theme flips, so such a chip reported the
       previous theme's grey — a reading of something nobody can see. When the subtree opens it
       is restyled like the rest, and the next sweep that shows it judges it. */
    const rendered = (el: Element) =>
      typeof (el as HTMLElement).checkVisibility === 'function'
        ? (el as HTMLElement).checkVisibility({ contentVisibilityAuto: true, opacityProperty: false, visibilityProperty: true })
        : !el.closest('details:not([open])')
    const chips = new Set<Element>()
    for (const r of roots) {
      if (r.matches('[data-state-group], [data-state-chip]') && rendered(r)) chips.add(r)
      for (const el of Array.from(r.querySelectorAll('[data-state-group], [data-state-chip]'))) if (rendered(el)) chips.add(el)
    }
    // Nothing to paint and nothing to frame: no token is probed, so nothing can be reported.
    if (!chips.size) return out

    const GROUPS = ['progress', 'action', 'done', 'refused'] as const
    /** The groups drawn as the stock grey chip: neutral, and in progress since D5. */
    const GREY = ['neutral', 'progress'] as const
    /* Resolved on first use, once per page: only a group some chip here wears is probed, and a
       missing token is reported once for that group, not once per chip. */
    const paint = new Map<string, { fill: number[] | null; ink: number[] | null }>()
    const paintOf = (g: string) => {
      let p = paint.get(g)
      if (!p) {
        p = { fill: token(`--state-${g}`), ink: token(`--state-${g}-foreground`) }
        if (!p.fill || !p.ink) out.push({ where: ':root', problem: `--state-${g} and --state-${g}-foreground resolve to colours`, detail: 'the token is missing from app/globals.css' })
        paint.set(g, p)
      }
      return p
    }
    let secondary: number[] | null | undefined
    const grey = () => {
      if (secondary === undefined) {
        secondary = token('--secondary')
        if (!secondary) out.push({ where: ':root', problem: '--secondary resolves to a colour', detail: 'a neutral or in-progress chip has no stock grey to be checked against' })
      }
      return secondary
    }

    for (const el of chips) {
      const where = describe(el)
      const s = getComputedStyle(el)
      const group = el.getAttribute('data-state-group')

      if (group !== null) {
        if (!['neutral', ...GROUPS].includes(group)) {
          out.push({ where, problem: 'data-state-group is progress, action, done, refused or neutral', detail: JSON.stringify(group) })
        } else if ((GREY as readonly string[]).includes(group)) {
          const stock = grey()
          if (stock && !near(rgba(s.backgroundColor), stock)) out.push({ where, problem: `a ${group} chip is the stock grey (--secondary)`, detail: `background-color: ${s.backgroundColor}` })
        } else {
          const want = paintOf(group)
          if (want.fill && !near(rgba(s.backgroundColor), want.fill)) out.push({ where, problem: `a ${group} chip is filled with --state-${group}`, detail: `background-color: ${s.backgroundColor}` })
          if (want.ink && !near(rgba(s.color), want.ink)) out.push({ where, problem: `a ${group} chip is inked with --state-${group}-foreground`, detail: `color: ${s.color}` })
        }
        if (!(el.textContent ?? '').trim()) out.push({ where, problem: 'colour is never the only carrier: the chip shows its words', detail: 'no text' })
      }

      for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) {
        const width = parseFloat(s.getPropertyValue(`border-${side.toLowerCase()}-width`)) || 0
        const style = s.getPropertyValue(`border-${side.toLowerCase()}-style`)
        const colour = s.getPropertyValue(`border-${side.toLowerCase()}-color`)
        if (width > 0 && style !== 'none' && style !== 'hidden' && chromatic(rgba(colour))) out.push({ where, problem: 'a state chip never has a coloured edge (ADR-0010 §0)', detail: `border-${side.toLowerCase()}: ${width}px ${style} ${colour}` })
      }
      if (s.outlineStyle !== 'none' && (parseFloat(s.outlineWidth) || 0) > 0 && chromatic(rgba(s.outlineColor))) out.push({ where, problem: 'a state chip never has a coloured outline (ADR-0010 §0)', detail: `outline: ${s.outlineWidth} ${s.outlineStyle} ${s.outlineColor}` })
      if (s.boxShadow && s.boxShadow !== 'none') {
        for (const m of s.boxShadow.matchAll(/(?:rgba?|hsla?|oklch|oklab|lch|lab|color)\([^)]*\)/g)) {
          if (chromatic(rgba(m[0]))) out.push({ where, problem: 'a state chip never has a coloured ring, glow or edge shadow (ADR-0010 §0)', detail: `box-shadow: ${s.boxShadow}` })
        }
      }
    }
    return out
  })
}

/** Every state group painted by its own tokens, every chip without a coloured edge (ADR-0010 §7). */
export async function expectStateGroupsPainted(page: Page, label: string): Promise<void> {
  const findings = await stateGroupFindings(page)
  expect(findings, `${label}: a state chip is filled and inked by its group, never framed (ADR-0010 §7, §0)`).toEqual([])
}

/** Relative dates written as bare text.
 *
 *  ui-rules §3: dates are relative first ("in 16 days"), absolute in `title`. The relative
 *  string is computed from lib/clock.ts by `lib/fmt/relative.ts` and drawn by
 *  components/app/relative.tsx as `<time dateTime={iso} title={stamp(iso)}>` — which is
 *  what makes it checkable: the absolute instant is one hover away and machine-readable. A
 *  "3 days ago" that is NOT inside a `time[datetime]` (or an element whose title starts with
 *  the UTC stamp) was computed somewhere else — from `Date.now()`, or by hand in a message —
 *  and has no absolute behind it. Both locales' shapes are read on every page, so a TR
 *  string left in an EN page is caught too. Returns the offending text. */
export async function relativeStrings(page: Page): Promise<string[]> {
  return page.evaluate((p) => {
    const STAMP_LEAD = new RegExp(`^\\s*${p.stamp}`, 'u')
    const EN = /\b\d+\s*(?:min|mins?|minutes?|hours?|hrs?|days?|weeks?|months?|years?)\s+ago\b|\b(?:yesterday|just now)\b/i
    /* Turkish letters are not `\w` to a non-unicode `\b`, so "ödün" would read as "dün" —
       the boundaries are written out as "not a letter or digit" under the `u` flag. */
    const TR = /(?<![\p{L}\p{N}])\d+\s*(?:dk|dakika|saat|gün|hafta|ay|yıl)\s+önce(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])(?:dün|az önce)(?![\p{L}\p{N}])/iu
    const main = document.querySelector('main') ?? document.body
    const roots: Element[] = [main]
    for (const d of Array.from(document.querySelectorAll('[role="dialog"]'))) if (!roots.some((r) => r.contains(d))) roots.push(d)
    const exempt = (el: Element | null): boolean => {
      if (el?.closest('time[datetime]')) return true
      const titled = el?.closest('[title]')
      return !!titled && STAMP_LEAD.test(titled.getAttribute('title') ?? '')
    }
    const found: string[] = []
    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.textContent ?? ''
        if (!EN.test(text) && !TR.test(text)) continue
        if (n.parentElement?.closest('script,style,code,pre,samp')) continue
        if (exempt(n.parentElement)) continue
        found.push(text.replace(/\s+/g, ' ').trim().slice(0, 80))
      }
    }
    return found
  }, PATTERNS)
}
