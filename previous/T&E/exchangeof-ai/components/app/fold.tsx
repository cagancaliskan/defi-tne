/* <Fold> — detail one step away (Wave 1 quiet pass, BUILD-SPEC §2.2 item 10 and R12;
   DESIGN-DIRECTION principle 7).

   Hashes, ids, refusal codes, methods and history belong to the reader who asks for them, so
   they sit behind a closed fold with a summary in words. The fold is the platform's own
   `<details>/<summary>`, and that is the point of it:
     · it opens with JavaScript off, and its closed content is still in the server HTML and
       in the accessibility tree — e2e/journeys/smoke.spec.ts reads a refusal code out of the
       markup, and rule 3 (money, audit) wants the value on the page, not behind a script;
     · the installed `components/ui/collapsible.tsx` (Radix) unmounts closed content and
       needs JavaScript, and every 21st.dev disclosure searched (14029, 1660, 25016, 25011,
       19706, 24849, 9016, 6437) is an animated client component. Hand-written on purpose,
       recorded in docs/ui-rules.md §5.

   Theme tokens only: no border colour, no underline, the summary's hover is the neutral
   `bg-muted` fill, and focus is the house 2px foreground outline (`summary:focus-visible` in
   app/globals.css). `name` becomes `data-fold`, which is how a page, a test or the sweep finds
   a fold ("no 64-hex string outside `[data-fold]`").

   `hint` (optional) is a few muted words at the right of the summary ("3 items", "signed 2
   Oct") — words only, never a button and never a <Figure> inside a <summary>.

   THE CHEVRON (Round 4 · polish §1.6, 11 Oct 2026). The browser's triangle is gone
   (`summary { list-style: none }` in app/globals.css); <FoldChevron> stands before the summary
   text instead — lucide's ChevronRight at 14px, muted, a quarter turn when its fold opens,
   with no transition under reduced motion. The anatomy (a leading chevron that rotates) is 21st.dev's
   "Left Chevron Accordion" (#24876, searched 11 Oct 2026); that component is a Radix accordion
   that needs JavaScript and unmounts closed content, so it is the shape that is taken, not the
   file — the same reason this fold is hand-written (ui-rules §5). The summary is a flex row so
   the hint can sit at the far end (`ml-auto`) instead of floating. In <Fold> the chevron is
   WRITTEN after the words and DRAWN first (`order-first`), so the summary still opens with its
   words: the accessible name, and every reader of `<summary…>words`, are what they were.

   Server component; renders inside a client component too (it has no hooks). */
import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'

import { cn } from '@/lib/utils'

/** The fold marker: a direct child of a `<summary>`. It turns when ITS OWN `<details>` is open —
 *  `details[open] > summary > svg`, not `group-open:`, which matches any open ancestor and would
 *  turn a closed fold's chevron inside an open one. Decorative (`aria-hidden`): the summary's
 *  words name the fold, and `<details>` says open or closed. */
export function FoldChevron({ className }: { className?: string }) {
  return (
    <ChevronRight
      aria-hidden
      focusable="false"
      data-fold-chevron=""
      className={cn('size-3.5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none [details[open]>summary>&]:rotate-90', className)}
    />
  )
}

export function Fold({
  name,
  summary,
  hint,
  open,
  children,
  className,
}: {
  /** Rendered as `data-fold` — the fold's stable name for pages and tests. */
  name?: string
  /** What is inside, in words. */
  summary: ReactNode
  /** Right-aligned muted words beside the summary. Never a control or a figure. */
  hint?: ReactNode
  /** Open on first render. The reader can still close it. */
  open?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <details data-fold={name} open={open} className={cn('group', className)}>
      <summary className="-mx-1 flex cursor-pointer items-center gap-1.5 rounded-md px-1 text-footnote font-medium transition-colors hover:bg-muted">
        {summary}
        <FoldChevron className="order-first" />
        {/* The hint may wrap (Round 4 · Wave 2 fix E2): `shrink-0` held a sentence-long hint on one
            line, 7–19 px past a 390 phone (the record's "Price vs list" fold in Turkish). It now
            shrinks to its longest word and wraps right-aligned; where it fits, nothing moves. */}
        {hint ? <span className="ml-auto pl-3 text-right font-normal text-muted-foreground">{hint}</span> : null}
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  )
}
