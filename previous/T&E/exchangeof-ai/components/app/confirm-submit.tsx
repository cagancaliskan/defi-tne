'use client'
/* <ConfirmSubmit> — the confirmation step 27 irreversible actions did not have.

   Nothing in the product confirmed anything. Suspend a member, halt settlement across the
   venue, reject a KYB case, revoke a report link, delist a listing, withdraw a matched
   slice — each was a plain button: one click, done, an audit row, and no way back.
   components/ui/dialog.tsx had been installed since P0 and was imported by exactly one
   file, components/ui/command.tsx, for the ⌘K palette.

   IT IS NOT A MODAL, and that is deliberate rather than lazy. Radix's <Dialog> portals its
   content to document.body, which takes the submit button OUT of the <form> it belongs to;
   the button then submits nothing unless every caller threads a form id through the portal.
   The form wrappers here mint their ids with `useId()` internally, so there is none to
   thread. An inline confirmation keeps the real submit inside the real form, needs no id,
   and still works with JavaScript off — the step simply is not there, and the form is a
   form. For a decision this heavy that is the right trade: interrupting the reader matters
   less than never breaking the action.

   `consequence` is required and is not decoration. A confirmation that only asks "are you
   sure?" teaches nothing and trains people to click through it. Say what will happen, say
   what cannot be undone, and where the product knows it, say who else it reaches. */
import { useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'

export type ConfirmLabels = {
  /** The action, named as the reader would name it. */
  title: string
  /** What happens, and what cannot be undone. One or two plain sentences. */
  consequence: string
  /** The button that asks for the confirmation. */
  trigger: string
  /** The way out. */
  cancel: string
}

export function ConfirmSubmit({
  labels,
  tone = 'critical',
  testId,
  open,
  onCancel,
  children,
}: {
  labels: ConfirmLabels
  /** `critical` for anything that destroys or suspends; `default` for a heavy but benign step. */
  tone?: 'critical' | 'default'
  /* The trigger's test id. The trigger and the real submit deliberately carry the same WORD
     — "Withdraw" opens the question and "Withdraw" answers it — so a journey addressing them
     by accessible name would be ambiguous by design. Give the trigger an id and the two are
     separable without weakening the copy. */
  testId?: string
  /* CONTROLLED MODE (W2-L1, AM-W2-16). When `open` is given the caller owns the question: no
     trigger is drawn here (the caller draws its own, beside the SAVED state it describes), the box
     shows while `open` is true, and Cancel calls `onCancel`. The members page uses it so one
     confirm is open at a time and the grant control never shows a state the server has not
     agreed to. Omitted: the uncontrolled trigger-and-question it always was. */
  open?: boolean
  onCancel?: () => void
  /** The real submit control, rendered only once the reader has asked to see it. */
  children: ReactNode
}) {
  const [asked, setAsked] = useState(false)
  const controlled = open !== undefined
  const asking = controlled ? open : asked
  const cancel = () => (controlled ? onCancel?.() : setAsked(false))
  /** The critical mark's colour, beside the open question. */
  const colour = tone === 'critical' ? 'var(--destructive)' : 'var(--primary)'
  /* THE TRIGGER IS A STOCK OUTLINE BUTTON (Wave 1 quiet pass, 24 Sep 2026; AM-W1-5). It used
     to draw its own outline in the tone — 65 red "Block this person" boxes on /admin/users, a
     red "Remove" on every member. No house control keeps a red edge now: the edge is the
     Button's neutral hairline and the red is the INK of a critical trigger's words
     (DESIGN-DIRECTION §2.7 rule 2, "destructive is ink, never an edge"). `data-confirm` and
     `data-testid` are unchanged, so every journey still finds it. */
  const ink = tone === 'critical' ? 'text-destructive' : 'text-foreground'

  if (!asking) {
    if (controlled) return null
    return (
      <Button type="button" variant="outline" size="sm" data-testid={testId} data-confirm={tone} onClick={() => setAsked(true)} className={`self-start ${ink}`}>
        {labels.trigger}
      </Button>
    )
  }

  /* The open question is a container, so its edge is the neutral hairline (founder, 23 Sep
     2026: no coloured edge on any container). The tone lives in the content: for a critical
     step, the red mark beside the title. The title itself is foreground ink.

     THE CONFIRMING SUBMIT is the stock `default` Button (24 Sep 2026, debt #41 closed): the
     red lives in the trigger, the mark and the words. The stock `destructive` variant is red
     text on its own red tint (components/ui/button.tsx, not ours to restyle — rule 16), and it
     misses AA on most grounds (3.99:1 on the page in light), so house code never renders it;
     tests/unit/lib/contrast.test.ts pins both measurements and scans for the variant. The box
     paints no ground at all — the mark already says "critical". The trigger above is a stock
     outline Button with red words and a neutral edge. `data-confirm` names the tone on both
     the trigger and the open question, so a journey can find either. */
  return (
    <div role="group" aria-label={labels.title} data-confirm={tone} className="r self-start border border-border px-3 py-2.5">
      <p className="m-0 flex items-center gap-2 text-footnote font-semibold text-foreground">
        {tone === 'critical' ? (
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden focusable="false" className="shrink-0" style={{ color: colour }}>
            <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeWidth="1.25" />
            <path d="M7 4v3.5M7 9.6v.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        ) : null}
        {labels.title}
      </p>
      <p className="m-0 mt-1 max-w-[52ch] text-footnote text-foreground">{labels.consequence}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {children}
        <button
          type="button"
          onClick={cancel}
          className="r cursor-pointer border border-border bg-transparent px-3 py-1.5 text-footnote text-muted-foreground transition-colors hover:border-border hover:text-foreground"
        >
          {labels.cancel}
        </button>
      </div>
    </div>
  )
}
