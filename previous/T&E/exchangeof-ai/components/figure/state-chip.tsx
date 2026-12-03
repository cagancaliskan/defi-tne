/* <StateChip> — an enum state, glossed.

   THE RULE DID NOT CHANGE; THE ORDER DID (CLAUDE.md rule 10, 19 Sep 2026).

   Enum codes are still never translated. `consented` is what the CSV says, what the API
   returns, what the audit chain hashes and what a regulator will quote back — and it says
   the same thing in Turkish. What changed is which of the two the reader meets first.

   Until now the chip led with the code and put the gloss beside it: `consented · onaylandı`.
   That is the right order for a machine and the wrong one for a person. A reader scanning a
   queue of thirty rows was reading thirty snake_case identifiers and finding the words
   afterwards, in a lighter colour, at the same size — the product's own vocabulary
   competing with its explanation of that vocabulary.

   So the gloss is the visible text now, and the code travels in `title` and `data-code`.
   Nothing lost it:

     · `title` puts it one hover away and inside the accessibility tree.
     · `data-code` is what e2e and any future export read, structurally, instead of
       scraping the visible string — which is what they should have been doing anyway.
     · Every CSV, JSON payload, audit row and API response is untouched. They never read
       this component.

   `density="full"` prints `code · gloss`, the old rendering, for the report and the PDF:
   a printed page cannot be hovered, and a document a regulator reads should carry the
   record's own word on its face.

   Props
     code     the enum value, exactly as in domain/enums.ts
     gloss    the translated gloss from messages `states.<enum>.<code>`
     tone     the reader's GROUP for this state (founder, 23 Sep 2026, option a; ADR-0010 §7):
              'progress' (open; someone else moves next), 'action' (needs you — open AND this
              viewer holds the verb; only from a predicate the caller already has: yourMove,
              awaiting + maySign, a page's may*() flag), 'done', 'refused', 'neutral' (the
              default: ended without an outcome, every attribute, every chip whose gloss is not
              the state word, and every step on an EVENT TIMELINE — the transitions of one
              record: its audit trail, state history, revision list — the refused step
              included; the record's own chip carries the group). A LIST OF RECORDS is not a
              timeline, however old its rows: ingest runs, KYB checks, job runs, transfers each
              keep their own outcome group, the chip each carries where it is the subject. The
              test is the row's identity, not its age (ADR-0010 §7, docs/ui-rules.md §9).
              A painted group (needs you, done, refused — in progress is grey since Round 4 ·
              D5) is the Badge's own FILL and INK through `style` (STATE_PAINT) on the
              `secondary` variant — an inline style wins over every
              variant class whatever `cn` merges, and it draws no edge. One hue
              per group: open 330°, done 210°, refused 33°; needs you is the open hue solid. On
              paper a state is its word (the print block sets every state token to ink on
              white). The helpers in state-groups.ts return a state's own group, never 'action'.
     density  'quiet' (default; gloss visible, code in title) | 'full' (code · gloss) */
import type { CSSProperties } from 'react'

import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'

/** The founder's groups (23 Sep 2026, option a) and the uncoloured rest. The CALLER picks it,
 *  never derived from `code`; 'action' only from a predicate the caller already holds. */
export type ChipTone = 'progress' | 'action' | 'done' | 'refused' | 'neutral'

/** Fill and ink — never an edge (ADR-0010 §0). contrast.test.ts reads this map.
 *
 *  IN PROGRESS IS GREY (Round 4 · D5, 11 Oct 2026). Most chips on a page are open work someone
 *  else moves next, and a page of pale pink pills made the three states that ask something of
 *  the reader — needs you, done, refused — harder to find. So the in-progress group draws as
 *  the stock grey `secondary` chip, like `neutral`; only those three are painted. The group is
 *  unchanged: the caller still passes `tone="progress"` and the chip still carries
 *  `data-state-group="progress"`. `--state-progress*` stay in app/globals.css because the
 *  needs-you fill is the same hue. */
export const STATE_PAINT: Record<ChipTone, CSSProperties | undefined> = {
  progress: undefined,
  action: { backgroundColor: 'var(--state-action)', color: 'var(--state-action-foreground)' },
  done: { backgroundColor: 'var(--state-done)', color: 'var(--state-done-foreground)' },
  refused: { backgroundColor: 'var(--state-refused)', color: 'var(--state-refused-foreground)' },
  neutral: undefined,
}

export function StateChip({
  code,
  gloss,
  tone = 'neutral',
  density = 'quiet',
  className,
}: {
  code: string
  gloss: string
  tone?: ChipTone
  density?: 'quiet' | 'full'
  className?: string
}) {
  if (density === 'full') {
    return (
      <span data-state-chip data-code={code} className={cn('inline-flex items-baseline gap-2 font-mono text-caption', className)}>
        <code>{code}</code>
        <span className="text-muted-foreground">{gloss}</span>
      </span>
    )
  }

  return (
    <Badge
      variant="secondary"
      data-state-chip
      data-state-group={tone}
      data-code={code}
      /* The code, one hover away and in the accessibility tree. `title` and not
         `aria-label`: an aria-label would REPLACE the gloss as the accessible name, so a
         screen-reader user would hear the identifier and lose the words — the exact
         inversion this change is undoing. */
      title={code}
      style={STATE_PAINT[tone]}
      className={className}
    >
      {gloss}
    </Badge>
  )
}
