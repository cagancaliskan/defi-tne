'use client'
/* The two actions on an enquiry sheet (Round 3 · Stage 6, lane B; plan Part 5a): "Invite to apply"
   (one mail with the plain sign-up page) and "Mark handled" with an optional note. Each is a
   <DeskForm> that returns to the sheet with `done=1`, the shape every Wave 6 sheet form takes. The
   note box takes its label from the sheet, so a screen reader names it. Stock components/ui only. */
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { inviteEnquiryAction, markEnquiryHandledAction } from '@/lib/actions/desk/enquiries'
import { DeskForm, SubmitButton, type DeskFormLabels } from './desk-form'

type L = DeskFormLabels & { submitting: string }

export function InviteEnquiryButton({ leadId, doneHref, labels }: { leadId: string; doneHref: string; labels: L & { invite: string } }) {
  return (
    <DeskForm action={inviteEnquiryAction} hidden={{ leadId }} labels={labels} doneHref={doneHref}>
      {() => <SubmitButton label={labels.invite} pendingLabel={labels.submitting} size="sm" />}
    </DeskForm>
  )
}

export function MarkHandledForm({
  leadId,
  doneHref,
  primary,
  labels,
}: {
  leadId: string
  doneHref: string
  /** The sheet's one filled button when nothing else is left to do (an invited enquiry). */
  primary: boolean
  labels: L & { markHandled: string; note: string }
}) {
  return (
    <DeskForm action={markEnquiryHandledAction} hidden={{ leadId }} labels={labels} doneHref={doneHref}>
      {() => (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`enquiry-note-${leadId}`} className="text-footnote text-muted-foreground">
            {labels.note}
          </Label>
          <Textarea id={`enquiry-note-${leadId}`} name="note" rows={2} maxLength={2000} />
          <span>
            <SubmitButton label={labels.markHandled} pendingLabel={labels.submitting} size="sm" variant={primary ? 'default' : 'outline'} />
          </span>
        </div>
      )}
    </DeskForm>
  )
}
