'use client'
/* <ComplianceForm> — the client half of every compliance form. Mints the idempotency key
   (Invariant 23 — client-generated), holds the `useActionState` result, renders the
   refusal/error banner through the shared pattern. Mirrors components/desk/desk-form.tsx's
   shape, owned here per docs/ownership.json H-compliance.

   `onDone` is a side effect (every caller's implementation is `() => { setDone(true); return
   null }`), not a render substitute: it is fired from the action once its answer is in (see THE
   ANSWER SETTLES IT, below), never from the render body. Calling it inline during render — as this
   file and its siblings (components/desk/desk-form.tsx, components/auth/auth-form.tsx,
   components/provider/provider-form.tsx) used to — calls the ANCESTOR's `setState` from
   inside THIS component's own render pass, which React rejects with "Cannot update a
   component while rendering a different component" and which does not reliably land before
   the next paint (e2e/journeys/compliance.spec.ts:92,104,114,124, wave-4 P5H#1). It fires
   exactly once per `ok` answer. */
import { useActionState, useId, useState, type ReactNode } from 'react'

import { Fold } from '@/components/app/fold'
import { Refusal } from '@/components/app/refusal'
import { IDLE, type ComplianceActionState } from './action-state'
import { anyRefusalRule } from './refusals'

/* The four strings every refusal in this area needs, and the one thing it was missing.

   A refusal here named the code and the rule and stopped. `already_decided`,
   `tm_alert_already_disposed`, `ladder_step_out_of_sequence`, `four_eyes_not_requested` and
   `not_found` all mean the same practical thing — the row moved on while this page was
   open — and the officer was told none of that and given nowhere to go. `remedy` is the
   next step, in the caller's words: normally the queue this row came from.

   Every decision component in this package intersects it into its own `Labels`, so the
   four field names are declared once instead of nine times. */
export type RefusalLabels = {
  refusalLabel: string
  refusalRule: string
  refusalAudited: string
  fallback: string
  remedy?: { label: string; href: string }
  /** Every refusal sentence the area words, by code (`compliance.shared.refused.*`, its
   *  `fallback` included), rendered on the SERVER by components/compliance/refusal-labels.ts.
   *  The banner used to look them up with `useTranslations('compliance')`, which shipped the
   *  sub-tree to every browser (SECURITY-R1 SEC-019, i18n/client-messages.ts). */
  refused: Readonly<Record<string, string>>
  /** A refusal's own next step, by code, ahead of `remedy`: `step_up_required` → "Confirm it's
   *  you" at /account/confirm?next=<this page> (SEC-011), from where the officer comes back
   *  and submits again. */
  remedies?: Readonly<Record<string, { label: string; href: string }>>
}

export type ComplianceAction = (prev: ComplianceActionState, form: FormData) => Promise<ComplianceActionState>

export function ComplianceForm({
  action,
  hidden,
  children,
  onDone,
  labels,
}: {
  action: ComplianceAction
  hidden?: Readonly<Record<string, string>>
  /** The form's fields. `formId` is the <form>'s own id, for a submit drawn in a sheet's footer
   *  strip (<SheetFooter>), which names its form with `form=` (the terms check's Confirm, S27k). */
  children: (state: ComplianceActionState, formId: string) => ReactNode
  /** A side effect run once per `ok` answer, as the answer arrives and before it commits. Any
   *  return value is ignored — this is never used to produce rendered output. */
  onDone?: (state: ComplianceActionState) => void
  labels: RefusalLabels
}) {
  /* THE ANSWER SETTLES IT, NOT THE COMMIT (final gate, 27 Sep 2026). `onDone` ran from an effect
     after this form committed its `ok`. Every decision revalidates the page it is on, and Next
     hands the re-read page back IN THE SAME RESPONSE: the sheet re-renders at the record's new
     state ("This item changed or no longer exists.", the requester's "waits for …"), this form
     is no longer in it and unmounts in the very commit that carried `ok` — so the effect never
     ran, `done=<outcome>` never reached the address, and the decision was recorded while the
     sheet said it was gone. `onDone` now runs from the action itself, once the answer is in.
     Every ComplianceForm sits in a sheet, which is drawn on the client (<RouteSheet> portals it),
     so none ever posted before hydration; one without `onDone` keeps the Server Action itself. */
  const settled = onDone
    ? async (prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> => {
        const next = await action(prev, form)
        if (next.status === 'ok') onDone(next)
        return next
      }
    : action
  const [state, formAction] = useActionState(settled, IDLE)
  const formId = useId()
  const [idempotencyKey] = useState(() => crypto.randomUUID())

  if (state.status === 'ok' && onDone) return null

  return (
    <form action={formAction} id={formId} noValidate className="grid grid-cols-1 gap-3">
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {hidden ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
      <Banner state={state} labels={labels} />
      {children(state, formId)}
    </form>
  )
}

/* A REFUSAL IS ONE SENTENCE AND A DETAILS FOLD (Wave 1 quiet pass, 24 Sep 2026; BUILD-SPEC
   §2.3 W1-L6, X3). This banner used to open with an uppercase tracked "REF · code" line and
   the corpus citation under it, and its remedy was a hand-rolled link with a red edge. It is
   the house <Refusal> now: the sentence says what happened, the remedy is the stock outline
   Button, and the code, the rule and the audit id sit in the closed fold — still in the
   server HTML and the accessibility tree, still matched by e2e/journeys/smoke.spec.ts.

   The SENTENCE comes from `compliance.shared.refused.<code>` — handed in as `labels.refused`
   by the one server helper every page calls (components/compliance/refusal-labels.ts), so a
   page cannot forget it and bring back what this printed before: the action's raw `detail` —
   an English engineering note, or a permission slug. A code with no sentence of its own reads
   the area's fallback. The detail still reaches the audit row. */
export function Banner({
  state,
  labels,
}: {
  state: ComplianceActionState
  labels: RefusalLabels
}) {
  if (state.status === 'refused') return <ComplianceRefusal code={state.code} auditId={state.ref} labels={labels} />
  if (state.status === 'error') {
    return (
      <div role="alert" className="grid gap-1">
        <p className="m-0 text-destructive">{labels.fallback}</p>
        {/* The audit reference is for the person who quotes it back to us: one step away. */}
        {state.ref && (
          <Fold name="reference" summary={labels.refusalLabel} className="text-caption text-muted-foreground">
            <code>{state.ref}</code>
          </Fold>
        )}
      </div>
    )
  }
  /* A rejected input is an ANSWER, not silence (COMMON §9: an error is never turned into
     an empty result). Before this branch existed, a schema that refused the form — a blank
     optional field the officer never touched, say — came back `invalid` and rendered
     nothing at all: the button looked like it had done nothing, no row was written and no
     audit row existed to ask about. Same shape as components/provider/provider-form.tsx.
     The offending field is named in `state.fields`, which the children render. */
  if (state.status === 'invalid') {
    return (
      <p role="alert" className="m-0 text-destructive">
        {labels.fallback}
      </p>
    )
  }
  return null
}

/** The refusal itself: the server's sentence for the code, else the area's fallback, and the
 *  refusal's own remedy when it has one. */
function ComplianceRefusal({ code, auditId, labels }: { code: string; auditId?: string; labels: RefusalLabels }) {
  return (
    <Refusal
      code={code}
      rule={anyRefusalRule(code)}
      message={labels.refused[code]}
      fallback={labels.refused.fallback}
      auditId={auditId}
      action={labels.remedies?.[code] ?? labels.remedy}
      labels={{ label: labels.refusalLabel, rule: labels.refusalRule, audited: labels.refusalAudited }}
    />
  )
}

/* One appearance for "commit this form", from components/app/submit-button.tsx. The four
   copies of this that lived in desk-form / admin-form / provider-form / compliance-form were
   byte-identical and had already started to drift. Re-exported rather than moved so no call
   site in this area changes. */
export { SubmitButton } from '@/components/app/submit-button'
