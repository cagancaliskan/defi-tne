'use client'
/* The clear/reject decision on `/compliance/provenance` (08 §2.3). */
import { useState } from 'react'
import { ComplianceForm, SubmitButton, type RefusalLabels } from './compliance-form'
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { decideProvenanceAction } from '@/lib/actions/compliance/provenance'
import { useSheetDone } from './sheet-done'

/* `rejectConfirm*`: rejecting a provenance declaration refuses the tenant's whole credit
   line for this declaration and the record is retained for years. It was a plain button. */
type Labels = RefusalLabels & {
  clear: string; reject: string; submitting: string; note: string; cleared: string; rejected: string
  cancel: string; rejectConfirmTitle: string; rejectConfirmConsequence: string
}

export function DecideProvenanceForm({ declarationId, labels, doneHref }: { declarationId: string; labels: Labels; doneHref?: string }) {
  const [done, setDone] = useState<'cleared' | 'rejected' | null>(null)
  const sheetDone = useSheetDone(doneHref)
  if (done === 'cleared') return <p className="m-0 text-foreground">{labels.cleared}</p>
  if (done === 'rejected') return <p className="m-0 text-destructive">{labels.rejected}</p>
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <ComplianceForm action={decideProvenanceAction} hidden={{ declarationId, decision: 'cleared' }} onDone={() => { if (!sheetDone('cleared')) setDone('cleared') }} labels={labels}>
        {() => (
          <div className="grid grid-cols-1 gap-2">
            <textarea name="note" rows={2} placeholder={labels.note} className="r w-full border border-border bg-background px-2 py-1.5 text-caption" />
            <SubmitButton label={labels.clear} pendingLabel={labels.submitting} />
          </div>
        )}
      </ComplianceForm>
      <ComplianceForm action={decideProvenanceAction} hidden={{ declarationId, decision: 'rejected' }} onDone={() => { if (!sheetDone('provenance_rejected')) setDone('rejected') }} labels={labels}>
        {() => (
          <div className="grid grid-cols-1 gap-2">
            <textarea name="note" rows={2} placeholder={labels.note} className="r w-full border border-border bg-background px-2 py-1.5 text-caption" />
            <ConfirmSubmit labels={{ title: labels.rejectConfirmTitle, consequence: labels.rejectConfirmConsequence, trigger: labels.reject, cancel: labels.cancel }}>
              <SubmitButton label={labels.reject} pendingLabel={labels.submitting} />
            </ConfirmSubmit>
          </div>
        )}
      </ComplianceForm>
    </div>
  )
}
