'use client'
/* The two forms of a two-person check in a compliance sheet (Wave 5, W5-L3, 26 Sep 2026;
   w5-staff-lists.md §3.4, W5-13, W5-14; BUILD-SPEC-W3-7 V17, V28).

     [ Return… ]  [██ Approve and apply ██]        the slots of <FourEyesReview>

   · APPROVE AND APPLY is the sheet's one filled button. Pressing it asks "Apply this change?"
     inline (the house <ConfirmSubmit>, controlled: the trigger is ours, because the stock trigger
     is an outline button and this is the sheet's primary act), and the real submit posts the
     request's id to the kind's `approveAndApply…Action` (W5-S): one press, one transaction, the
     step-up first.
   · RETURN… (outline) opens the same inline confirm with a required reason — "Nothing changes.
     The request closes with your reason." — and posts to the kind's `return…Action` (0912). A kind
     with no return path passes none and draws no Return….
   · A `step_up_required` refusal reads "Confirm it's you first →" back to THIS sheet: the labels
     carry the staff remedy (components/staff/step-up.ts `withStaffStepUp`).
   · On `ok` the sheet's address gains `done=applied|returned` (./sheet-done.tsx) and the sheet says
     so, with the next row one link away. It never moves on by itself.

   Hand-composed, and why: the catalog's approval cards (A5 §12: #23595, #23792, #26580, #12387,
   #12374) are AI-agent multiple choice. This is the house <ComplianceForm>, <ConfirmSubmit>,
   <SubmitButton> and the stock `Button` and `Textarea`, unmodified. */
import { useState } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { fieldError } from './action-state'
import { ComplianceForm, SubmitButton, type ComplianceAction, type RefusalLabels } from './compliance-form'
import { useSheetDone } from './sheet-done'
import { routes } from '@/lib/routes'

export type FourEyesFormLabels = RefusalLabels & {
  approveApply: string
  applyTitle: string
  applyConsequence: string
  return: string
  returnTitle: string
  returnConsequence: string
  returnSubmit: string
  reason: string
  cancel: string
  submitting: string
  applied: string
  returned: string
}

export function ApproveAndApplyForm({
  action,
  fourEyesActionId,
  labels,
  doneHref,
}: {
  action: ComplianceAction
  fourEyesActionId: string
  labels: FourEyesFormLabels
  doneHref?: string
}) {
  const [asking, setAsking] = useState(false)
  const [done, setDone] = useState(false)
  const sheetDone = useSheetDone(doneHref)
  if (done) return <p role="status" className="m-0 text-body text-foreground">{labels.applied}</p>
  return (
    <ComplianceForm action={action} hidden={{ fourEyesActionId }} labels={labels} onDone={() => { if (!sheetDone('applied')) setDone(true) }}>
      {() => (
        <div className="flex flex-col items-end gap-2" data-four-eyes-approve>
          {asking ? null : (
            <Button type="button" onClick={() => setAsking(true)}>
              {labels.approveApply}
            </Button>
          )}
          <ConfirmSubmit
            tone="default"
            open={asking}
            onCancel={() => setAsking(false)}
            labels={{ title: labels.applyTitle, consequence: labels.applyConsequence, trigger: labels.approveApply, cancel: labels.cancel }}
          >
            <SubmitButton label={labels.approveApply} pendingLabel={labels.submitting} />
          </ConfirmSubmit>
        </div>
      )}
    </ComplianceForm>
  )
}

export function ReturnRequestForm({
  action,
  fourEyesActionId,
  labels,
  doneHref,
}: {
  action: ComplianceAction
  fourEyesActionId: string
  labels: FourEyesFormLabels
  doneHref?: string
}) {
  const [asking, setAsking] = useState(false)
  const [done, setDone] = useState(false)
  const sheetDone = useSheetDone(doneHref)
  if (done) return <p role="status" className="m-0 text-body text-foreground">{labels.returned}</p>
  return (
    <ComplianceForm action={action} hidden={{ fourEyesActionId }} labels={labels} onDone={() => { if (!sheetDone('returned')) setDone(true) }}>
      {(state) => (
        <div className="flex flex-col items-end gap-2" data-four-eyes-return>
          {asking ? null : (
            <Button type="button" variant="outline" onClick={() => setAsking(true)}>
              {labels.return}
            </Button>
          )}
          <ConfirmSubmit
            tone="default"
            open={asking}
            onCancel={() => setAsking(false)}
            labels={{ title: labels.returnTitle, consequence: labels.returnConsequence, trigger: labels.return, cancel: labels.cancel }}
          >
            <label className="grid w-full min-w-[16rem] gap-1.5 text-footnote text-muted-foreground">
              {labels.reason}
              <Textarea name="reason" required minLength={3} maxLength={1000} rows={3} aria-invalid={fieldError(state, 'reason') ? true : undefined} />
            </label>
            <SubmitButton label={labels.returnSubmit} pendingLabel={labels.submitting} />
          </ConfirmSubmit>
        </div>
      )}
    </ComplianceForm>
  )
}

export type AskFourEyesLabels = RefusalLabels & { ask: string; title: string; consequence: string; reason: string; cancel: string; submitting: string; requested: string }

/** The first person's half of any two-person check that starts on a sheet: one button, the reason inside the
 *  confirm, the kind and the subject posted as hidden fields to the kind's `request…Action`. On `ok` the sheet's
 *  address gains `done=<outcome>` (`requested` for a halt restore, `refund_requested` for a refund now). */
export function AskFourEyesForm({
  action,
  kind,
  subjectRef,
  revalidate,
  outcome,
  labels,
  doneHref,
  marker,
}: {
  action: ComplianceAction
  kind: string
  subjectRef: string
  /** The path the action revalidates (RequestFourEyesInput.revalidate). */
  revalidate: string
  /** The `done=` word the sheet says afterwards (app/[locale]/(staff)/compliance/_sheets/done.ts). */
  outcome: string
  labels: AskFourEyesLabels
  doneHref?: string
  /** The W7 marker on the form's root (`data-ask-restore`, `data-ask-refund`). */
  marker: string
}) {
  const [done, setDone] = useState(false)
  const sheetDone = useSheetDone(doneHref)
  if (done) return <p role="status" className="m-0 text-body text-foreground">{labels.requested}</p>
  return (
    <ComplianceForm
      action={action}
      hidden={{ kind, subjectRef, revalidate }}
      labels={labels}
      onDone={() => { if (!sheetDone(outcome)) setDone(true) }}
    >
      {() => (
        <div {...{ [marker]: '' }}>
          <ConfirmSubmit tone="default" labels={{ title: labels.title, consequence: labels.consequence, trigger: labels.ask, cancel: labels.cancel }}>
            <label className="grid w-full min-w-[16rem] gap-1.5 text-footnote text-muted-foreground">
              {labels.reason}
              <Textarea name="note" required minLength={3} maxLength={1000} rows={3} />
            </label>
            <SubmitButton label={labels.ask} pendingLabel={labels.submitting} />
          </ConfirmSubmit>
        </div>
      )}
    </ComplianceForm>
  )
}

/** "Ask to restore…" — the first person's half of a halt restore, with the reason inside the confirm. */
export function AskRestoreForm({
  action,
  haltId,
  labels,
  doneHref,
}: {
  action: ComplianceAction
  haltId: string
  labels: AskFourEyesLabels
  doneHref?: string
}) {
  return (
    <AskFourEyesForm
      action={action}
      kind="halt_restore"
      subjectRef={`halt:${haltId}`}
      revalidate={routes.compliance.records}
      outcome="requested"
      labels={labels}
      doneHref={doneHref}
      marker="data-ask-restore"
    />
  )
}

/** "Ask to refund…" — the first person's half of a two-person refund now (Round 4 · Part 3, lane L3a; F7). */
export function AskRefundForm({
  action,
  sliceId,
  labels,
  doneHref,
}: {
  action: ComplianceAction
  sliceId: string
  labels: AskFourEyesLabels
  doneHref?: string
}) {
  return (
    <AskFourEyesForm
      action={action}
      kind="refund_now"
      subjectRef={`slice:${sliceId}`}
      revalidate={routes.compliance.root}
      outcome="refund_requested"
      labels={labels}
      doneHref={doneHref}
      marker="data-ask-refund"
    />
  )
}
