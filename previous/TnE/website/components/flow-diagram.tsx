import { Fragment } from 'react'

/* THE ORDER OF OPERATIONS, DRAWN ON ONE LINE.

   §04's argument is that the sequence is not the obvious one — a venue with no price is an
   empty room, so the register comes first and the index comes last, if it comes at all. That
   is a claim about ORDER, which is the one thing prose is worst at and a diagram is best at.

   NOT THREE CARDS. Three labelled boxes in a row with a glyph each IS the three-column
   feature grid, forbidden aesthetic #3 in BUILD.md §1.5 — "harmless and completely
   forgettable, which for a company whose asset is being remembered as the reference is its
   own failure". So the nodes are not cards. They sit on a continuous rule that runs through
   the diagram, the way stages sit on a process line in an engineering drawing, and the legs
   between them are labelled with what actually travels — which is the content a feature grid
   has nowhere to put and the reason this says something.

   The last node is drawn empty, dashed, in ghost — the same treatment as §05's slot, because
   there is no index. CLAUDE.md rule 7 reserves amber for transacted figures and §05's slot is
   the one place it appears on this site; a second amber moment would cost the first one its
   meaning. So the mark here is mut inside a ghost frame, which is also rule 4 of the contrast
   note: --ghost never carries a glyph.

   Borders, not SVG, so the whole thing reflows to a vertical line on a phone without a
   second drawing. */

const NODES = [
  { k: 'Register', note: 'What a company holds' },
  { k: 'Desk', note: 'What it does not need' },
  { k: 'Index', note: null },
]

const LEGS = [
  'Read-only. Four numbers, in writing, with the method attached.',
  'One closed transaction is one observation.',
]

export function FlowDiagram() {
  return (
    <figure
      className="fl"
      role="group"
      aria-label="The order of operations: register, then desk, then index — which does not exist yet."
    >
      <div className="fl-line">
        {NODES.map((n, i) => (
          <Fragment key={n.k}>
            <div className={n.note ? 'fl-node' : 'fl-node fl-node-empty'}>
              <span className="fl-k">{n.k}</span>
              {n.note ? (
                <span className="fl-note">{n.note}</span>
              ) : (
                <span className="fl-dash" aria-label="does not exist yet">
                  &mdash;
                </span>
              )}
            </div>
            {i < LEGS.length && (
              <div className="fl-leg">
                <span className="fl-rule" aria-hidden="true" />
                <span className="fl-leg-t">{LEGS[i]}</span>
              </div>
            )}
          </Fragment>
        ))}
      </div>
    </figure>
  )
}
