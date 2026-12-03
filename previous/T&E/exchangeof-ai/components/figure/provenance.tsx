/* <Provenance> — where the provenance row went on 19 Sep 2026, and what opens it since
   24 Sep 2026.

   CLAUDE.md rule 1: provenance is required DATA and is no longer required INK.
   `assertObservation` still refuses a figure without a quality, a source kind, an ISO-Z
   `observedAt`, a method anchor, or an `n` on anything transacted or published. Nothing was
   relaxed. This component is the place the facts are drawn.

   THE TRIGGER IS THE VALUE (24 Sep 2026, ADR-0005 amendment). There is no glyph, dot or icon
   beside a number any more — the founder: "these gray dots … are looking bad and useless".
   The caller hands in `face` (the number itself, or a column's header text) and the
   <button> wraps it, so the number IS the control: hover, focus or tap on it opens the panel.

   ITS NAME COMES FROM ITS CONTENT (WCAG 2.5.3, label in name). There is no `aria-label`: an
   aria-label would replace the number as the accessible name, and a speech-input user saying
   the number they can see would miss. The name is the number, then the translated `label`
   ("Provenance" / "Kaynak bilgisi") in a visually hidden span, so a screen reader hears what
   the control is as well as what it says.

   THE TAP TARGET IS THE WHOLE NUMBER (WCAG 2.2 SC 2.5.8): a 2px/4px padding cancelled by the
   same negative margin, so the target grows and no line of text moves.

   WHY A BUTTON AND A CLIPPED PANEL RATHER THAN A LIBRARY POPOVER

   1. <Figure> is a server component, and tests/golden renders it through
      renderToStaticMarkup outside every provider. A client island would make the golden
      bytes depend on a hydration id, and the byte gate is the thing that proves both
      locales render the same number.
   2. The panel is CLIPPED when closed — never `display:none`, never `visibility:hidden`.
      Both of those take it out of the accessibility tree. It stays in, and the trigger
      carries `aria-describedby`, so a screen reader is read the provenance whether or not
      it is drawn. That is the whole bargain of the change: the sighted reader asks, the
      screen-reader user is simply told.
   3. Hover, focus AND tap, from `:hover` and `:focus-within` in app/globals.css. A tap
      focuses the button (Safari, which does not, is made to by
      components/figure/provenance-dismiss.tsx), which is focus-within; Tab reveals it; Tab
      away closes it. It works with JavaScript off, which is this package's standard.

   Escape dismisses it (WCAG 2.2 SC 1.4.13) through one document-level listener,
   components/figure/provenance-dismiss.tsx — no state here, and no state per figure.

   WHY THE CLOSED GEOMETRY, THE TRIGGER'S RESET AND THE HIDDEN NAME ARE INLINE STYLES
   (19 Sep 2026, second pass; widened 24 Sep 2026)

   The regression that forced it: on the dev server the provenance row was back inline under
   every figure on /register, /register/price and /market. The markup was right and the
   stylesheet in the page was not the stylesheet on disk — a long-lived tab whose Turbopack
   update channel had dropped was still holding a build that predates `.prov-panel`. A
   <span> with no rules is `position: static; width: auto`, so the panel printed itself, and
   every figure grew its eleven-fact row back.

   That failure DIRECTION is the bug. A stylesheet that is stale, missing, blocked or
   overridden must not be able to un-do a CLAUDE.md rule: the safe failure is a fact the
   reader has to ask for, never a rule silently reverted. So the closed geometry lives in
   the `style` attribute, which no author stylesheet can lose, and app/globals.css OPENS the
   panel with `!important` — that is the only reason those rules carry it. With no CSS at
   all the panel is clipped, quiet and still in the accessibility tree; with CSS it opens on
   hover, focus and tap exactly as before.

   The same direction holds for the trigger now that it holds the number: with no
   stylesheet a bare <button> draws a grey bevelled box in the system font, so the reset is
   inline too and the value reads as a plain number; and the hidden name is inline so it
   can never print " Provenance" after every figure. */
import type { CSSProperties, ReactNode } from 'react'

/** The closed panel, in the one place a stylesheet cannot take it away. `left`/`right` is
 *  the caller's `align`, because an inline `left` would beat any `.prov-end` class rule. */
function closed(align: 'start' | 'end'): CSSProperties {
  return {
    position: 'absolute',
    top: '100%',
    left: align === 'end' ? 'auto' : '0',
    right: align === 'end' ? '0' : 'auto',
    zIndex: 40,
    width: '1px',
    height: '1px',
    margin: '0',
    padding: '0',
    overflow: 'hidden',
    clipPath: 'inset(50%)',
    whiteSpace: 'nowrap',
    border: '0',
  }
}

/** The trigger's reset: with no stylesheet the value reads as the plain number it wraps.
 *  The padding widens the tap target to the whole number; the equal negative margin keeps
 *  every line where it was. app/globals.css adds only the radius and the hover/focus fill. */
const TRIGGER: CSSProperties = {
  appearance: 'none',
  background: 'transparent',
  border: 0,
  margin: '-2px -4px',
  padding: '2px 4px',
  font: 'inherit',
  color: 'inherit',
  letterSpacing: 'inherit',
  textAlign: 'inherit',
  textTransform: 'inherit',
  cursor: 'help',
}

/** Visually hidden, present in the accessibility tree: the second half of the name. */
const HIDDEN: CSSProperties = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  margin: '-1px',
  padding: 0,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
  border: 0,
}

export function Provenance({
  id,
  label,
  face,
  parts,
  children,
  align = 'start',
}: {
  /** Stable, derived from the figure's `where`; no hook, so the markup is byte-stable. */
  id: string
  /** The second half of the trigger's accessible name, translated
   *  (`common.figure.provenance`, or `common.table.columnProvenance` in a table header).
   *  Visually hidden; the first half is `face`. */
  label: string
  /** What the trigger shows: the value itself (phrasing content only — it sits inside a
   *  <button>). Never a glyph. */
  face: ReactNode
  /** The facts, already formatted, in reading order. */
  parts: string[]
  /** The method link, and anything else that must be operable inside the panel. */
  children?: ReactNode
  /** `end` opens the panel leftwards, for a figure near the right edge. */
  align?: 'start' | 'end'
}) {
  return (
    <span className={`prov${align === 'end' ? ' prov-end' : ''}`}>
      <button type="button" className="prov-trigger" aria-describedby={id} data-provenance-trigger style={TRIGGER}>
        {face}
        <span data-provenance-label style={HIDDEN}> {label}</span>
      </button>
      <span role="note" id={id} className="prov-panel" style={closed(align)} data-provenance={id}>
        {parts.map((c, i) => (
          <span key={c}>
            {i > 0 ? ' · ' : null}
            {c}
          </span>
        ))}
        {children}
      </span>
    </span>
  )
}
