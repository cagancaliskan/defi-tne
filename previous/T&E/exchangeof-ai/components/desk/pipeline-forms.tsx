'use client'
/* The listing's three desk verbs, as the transfer sheet draws them (Wave 5, W5-L2, 26 Sep 2026;
   w5-staff-lists.md §5.2): Check capacity (attest), the provider's answer (precheck) and — in the
   sheet's More fold — Reject this offer….

   NO DECISION FROM A LIST. These forms used to sit in every pipeline row, three buttons deep; they
   live in the sheet now, beside the record they change, and a row only links there (A5 W5-3).

   THE REASON IS INSIDE THE QUESTION (D-S3). Reject ends a listing for good and its reason goes to
   the seller, so the reason box is part of the confirmation, not a loose input in the row: the
   reader presses "Reject", the question opens with the reason field and the real submit inside it
   (a controlled <ConfirmSubmit>), and Cancel closes both. Each form reports its outcome through
   <DeskForm doneHref> (useSheetDoneAction, <SheetDone>), which re-reads the sheet. */
import { useState } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Button } from '@/components/ui/button'
import { attestListingAction, precheckListingAction, rejectListingAction } from '@/lib/actions/desk/pipeline'
import { fieldValue } from './action-state'
import { DeskForm, SubmitButton, type DeskFormLabels } from './desk-form'

type L = DeskFormLabels & { submitting: string; cancel: string }

/** The one filled button of the `check` step: the capacity exists (attest). */
export function CheckCapacityForm({ listingId, label, labels, doneHref }: { listingId: string; label: string; labels: L; doneHref: string }) {
  return (
    <DeskForm action={attestListingAction} hidden={{ listingId }} labels={labels} doneHref={doneHref}>
      {() => <SubmitButton label={label} pendingLabel={labels.submitting} />}
    </DeskForm>
  )
}

/** The one filled button of the `ask` step: the provider says it can consent (precheck). */
export function ProviderAnswerForm({ listingId, label, labels, doneHref }: { listingId: string; label: string; labels: L; doneHref: string }) {
  return (
    <DeskForm action={precheckListingAction} hidden={{ listingId }} labels={labels} doneHref={doneHref}>
      {() => <SubmitButton label={label} pendingLabel={labels.submitting} />}
    </DeskForm>
  )
}

/** More › Reject this offer…: the reason is asked inside the confirmation. */
export function RejectListingForm({
  listingId,
  labels,
  doneHref,
}: {
  listingId: string
  labels: L & { reject: string; rejectReason: string; confirmTitle: string; confirmConsequence: string }
  doneHref: string
}) {
  const [asking, setAsking] = useState(false)
  return (
    <DeskForm action={rejectListingAction} hidden={{ listingId }} labels={labels} doneHref={doneHref}>
      {(state) => (
        <>
          {!asking ? (
            <Button type="button" variant="outline" size="sm" className="self-start text-destructive" data-confirm="critical" onClick={() => setAsking(true)}>
              {labels.reject}
            </Button>
          ) : null}
          <ConfirmSubmit
            open={asking}
            onCancel={() => setAsking(false)}
            labels={{ title: labels.confirmTitle, consequence: labels.confirmConsequence, trigger: labels.reject, cancel: labels.cancel }}
          >
            <input
              name="reason"
              required
              defaultValue={fieldValue(state, 'reason')}
              aria-label={labels.rejectReason}
              placeholder={labels.rejectReason}
              className="r border border-border bg-background px-2 py-1 text-footnote transition-colors hover:border-border"
            />
            <SubmitButton label={labels.reject} pendingLabel={labels.submitting} size="sm" />
          </ConfirmSubmit>
        </>
      )}
    </DeskForm>
  )
}
