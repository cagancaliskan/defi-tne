'use client'
/* `/compliance/ladder/appeals` — 08 §3.5: decide upheld/overturned; overturned carries an
   optional fee credit and retroactively restores (the action lifts the sanction). */
import { useState } from 'react'
import { ComplianceForm, SubmitButton, type RefusalLabels } from './compliance-form'
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { decideAppealAction, requestAppealLiftAction } from '@/lib/actions/compliance/appeals'
import { useSheetDone } from './sheet-done'
import { routes } from '@/lib/routes'

type Labels = RefusalLabels & {
  uphold: string; overturn: string; submitting: string; note: string; feeCreditAmount: string; feeCreditCurrency: string; upheld: string; overturned: string
  requestLift: string; liftRequestedNotice: string; approveLift: string; liftApprovedNotice: string; liftReady: string
  /* 08 §3.5 — an appeal is decided ONCE and then published. Both buttons were one click
     with nothing said about that, and the second click answers `appeal_already_decided`. */
  cancel: string
  upholdConfirmTitle: string; upholdConfirmConsequence: string
  overturnConfirmTitle: string; overturnConfirmConsequence: string
  /* 08 §6 — `decideAppealAction` refuses "overturned" unless an APPROVED `lift_suspension`
     four-eyes action already exists (`four_eyes_required`). The page knows that before it
     draws anything, so the button is no longer offered ahead of the verdict. */
  overturnNeedsLift: string
}

const field = 'r w-full border border-border bg-background px-2 py-1.5 text-caption'

export function DecideAppealForm({ appealId, liftApproved, labels, doneHref }: { appealId: string; liftApproved: boolean; labels: Labels; doneHref?: string }) {
  const [done, setDone] = useState<'upheld' | 'overturned' | null>(null)
  const sheetDone = useSheetDone(doneHref)
  if (done === 'upheld') return <p className="m-0 text-muted-foreground">{labels.upheld}</p>
  if (done === 'overturned') return <p className="m-0 text-foreground">{labels.overturned}</p>
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <ComplianceForm action={decideAppealAction} hidden={{ appealId, decision: 'upheld' }} onDone={() => { if (!sheetDone('upheld')) setDone('upheld') }} labels={labels}>
        {() => (
          <div className="grid grid-cols-1 gap-2">
            <textarea name="note" rows={2} placeholder={labels.note} className={field} />
            <ConfirmSubmit labels={{ title: labels.upholdConfirmTitle, consequence: labels.upholdConfirmConsequence, trigger: labels.uphold, cancel: labels.cancel }}>
              <SubmitButton label={labels.uphold} pendingLabel={labels.submitting} />
            </ConfirmSubmit>
          </div>
        )}
      </ComplianceForm>
      {!liftApproved ? (
        <p className="m-0 max-w-[48ch] text-footnote text-muted-foreground">{labels.overturnNeedsLift}</p>
      ) : (
      <ComplianceForm action={decideAppealAction} hidden={{ appealId, decision: 'overturned' }} onDone={() => { if (!sheetDone('overturned')) setDone('overturned') }} labels={labels}>
        {() => (
          <div className="grid grid-cols-1 gap-2">
            <textarea name="note" rows={2} placeholder={labels.note} className={field} />
            <div className="flex gap-2">
              <input name="feeCreditAmount" placeholder={labels.feeCreditAmount} className={field} />
              <input name="feeCreditCurrency" placeholder={labels.feeCreditCurrency} maxLength={3} className={`${field} w-20`} />
            </div>
            <ConfirmSubmit tone="default" labels={{ title: labels.overturnConfirmTitle, consequence: labels.overturnConfirmConsequence, trigger: labels.overturn, cancel: labels.cancel }}>
              <SubmitButton label={labels.overturn} pendingLabel={labels.submitting} />
            </ConfirmSubmit>
          </div>
        )}
      </ComplianceForm>
      )}
    </div>
  )
}

/* The `lift_suspension` four-eyes pair for the sanction event under appeal (08 §6) —
   request, then a DIFFERENT compliance/head_compliance person approves. Once approved,
   `decideAppealAction`'s own "overturn" (above) both publishes the decision and lifts the
   sanction; these two only get the approved verdict on file. */
export function RequestAppealLiftForm({ sanctionEventId, labels, doneHref }: { sanctionEventId: string; labels: Labels; doneHref?: string }) {
  const [done, setDone] = useState(false)
  const sheetDone = useSheetDone(doneHref)
  if (done) return <p className="m-0 text-muted-foreground">{labels.liftRequestedNotice}</p>
  return (
    <ComplianceForm
      action={requestAppealLiftAction}
      hidden={{ kind: 'lift_suspension', subjectRef: `sanction_event:${sanctionEventId}`, revalidate: routes.compliance.root }}
      onDone={() => { if (!sheetDone('lift_requested')) setDone(true) }}
      labels={labels}
    >
      {() => <SubmitButton label={labels.requestLift} pendingLabel={labels.submitting} />}
    </ComplianceForm>
  )
}
