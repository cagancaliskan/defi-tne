/* <Checklist> — "can I do this yet?", answered before the form (W2-L4, BUILD-SPEC §3.4; Nielsen
   5 and 9). Sell screen 1 draws it; every row is a real server guard (R5).

     every row met → ONE sentence ("Every check so far has passed.") and a closed fold,
                     "What was checked", holding each row with its state in words;
     otherwise     → the section title and ONLY the unmet rows: the sentence, then the remedy
                     link when the reader can fix it, or who can (names, never a role).

   No glyphs: a state is a word ("Passed" / "Needed"), never a ✓, ✗ or dot (DESIGN-DIRECTION
   §6), and never colour alone. The code a row stands for rides in `data-code` and `title`, for
   tests and the curious, never on the line. `data-checklist`, `data-check`, `data-met` are how
   a page, a test and the sweep read it.

   Hand-written on purpose (recorded in docs/ui-rules.md §5 through the W2 closing gate):
   21st.dev checklists 29294, 24947, 29505, 30552, 8459, 23569, 28423, 24989 strike through done
   items, draw progress bars or animated ticks, or offer "accept all". The markup follows the
   house <Preflight> (components/app/ticket.tsx) without its icons.

   Server component (no hooks); renders inside a client component too. */
import type { ReactNode } from 'react'

import { Fold } from './fold'
import { InlineLink } from './inline-link'

export type ChecklistRow = {
  /** The row's name (`seller_tier`, `verified`, …) → `data-check`. */
  key: string
  /** The requirement or its state, as a sentence. */
  sentence: ReactNode
  met: boolean
  /** The refusal code the row answers, when unmet → `data-code` / `title`. */
  code?: string
  /** Where the reader fixes it — only when this reader can. */
  remedy?: { label: string; href: string }
  /** Who can fix it, when the reader cannot ("Helen Vasquez can do this."). */
  whoActs?: ReactNode
}

export function Checklist({
  rows,
  labels,
}: {
  rows: ChecklistRow[]
  labels: { title: string; ready: string; details: string; passed: string; needed: string }
}) {
  const unmet = rows.filter((r) => !r.met)
  if (unmet.length === 0) {
    return (
      <div data-checklist="ready" className="flex flex-col gap-2">
        <p className="m-0 text-footnote">{labels.ready}</p>
        <Fold name="checks" summary={labels.details}>
          <ul className="m-0 list-none space-y-1 p-0">
            {rows.map((r) => (
              <li key={r.key} data-check={r.key} data-met="true" className="flex items-baseline justify-between gap-4 text-footnote">
                <span className="min-w-0 text-muted-foreground">{r.sentence}</span>
                <span className="shrink-0 text-caption text-muted-foreground">{labels.passed}</span>
              </li>
            ))}
          </ul>
        </Fold>
      </div>
    )
  }
  return (
    <section data-checklist="pending" aria-labelledby="checklist-title">
      <h2 id="checklist-title" className="m-0 mb-2 text-callout font-medium">
        {labels.title}
      </h2>
      <ul className="m-0 list-none space-y-3 p-0">
        {unmet.map((r) => (
          <li key={r.key} data-check={r.key} data-met="false" data-code={r.code} title={r.code} className="flex flex-col gap-1 text-footnote">
            <span className="min-w-0">
              <span className="sr-only">{labels.needed}: </span>
              {r.sentence}
            </span>
            {r.remedy ? (
              <span>
                <InlineLink href={r.remedy.href}>{r.remedy.label}</InlineLink>
              </span>
            ) : r.whoActs ? (
              <span className="text-muted-foreground">{r.whoActs}</span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
