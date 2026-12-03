'use client'
/* `/compliance/ladder` — step forward (compliance alone), then request/approve/apply the
   four-eyes lift (08 §3.4/§6). */
import { useState } from 'react'
import { ComplianceForm, SubmitButton, type RefusalLabels } from './compliance-form'
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { stepLadderAction, requestLadderLiftAction } from '@/lib/actions/compliance/ladder'
import { useSheetDone } from './sheet-done'
import { routes } from '@/lib/routes'

type Labels = RefusalLabels & {
  step: string; submitting: string; trigger: string; publicFlag: string; stepped: string; requestLift: string; requested: string; approveLift: string; approved: string; applyLift: string; lifted: string
  /* Stepping the ladder suspends or delists a member's listings the moment it is written,
     and only a four-eyes lift takes it back. It was one click with nothing said. */
  cancel: string; stepConfirmTitle: string; stepConfirmConsequence: string
}

const field = 'r w-full border border-border bg-background px-2 py-1.5 text-caption'

export function StepLadderForm({
  tenantId,
  step,
  labels,
  stepWord,
  doneHref,
}: {
  tenantId: string
  step: 'warning' | 'suspended' | 'delisted'
  labels: Labels
  /** The step in words (Wave 5 sheet): the code stays the posted value, never the visible text. */
  stepWord?: string
  doneHref?: string
}) {
  const [done, setDone] = useState(false)
  const sheetDone = useSheetDone(doneHref)
  const shown = stepWord ?? step
  if (done) return <p className="m-0 text-destructive">{labels.stepped}</p>
  return (
    <ComplianceForm action={stepLadderAction} hidden={{ tenantId, step }} onDone={() => { if (!sheetDone('stepped')) setDone(true) }} labels={labels}>
      {() => (
        <div className="grid grid-cols-1 gap-2">
          <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">{labels.trigger}<textarea name="trigger" required rows={2} className={field} /></label>
          <label className="flex min-h-[24px] items-center gap-2 py-1 text-caption text-muted-foreground"><input type="checkbox" name="publicFlag" value="true" className="size-4 shrink-0 accent-primary" /> {labels.publicFlag}</label>
          <ConfirmSubmit labels={{ title: `${labels.stepConfirmTitle} · ${shown}`, consequence: labels.stepConfirmConsequence, trigger: `${labels.step} · ${shown}`, cancel: labels.cancel }}>
            <SubmitButton label={`${labels.step} · ${shown}`} pendingLabel={labels.submitting} />
          </ConfirmSubmit>
        </div>
      )}
    </ComplianceForm>
  )
}

export function RequestLiftForm({ sanctionEventId, labels, doneHref }: { sanctionEventId: string; labels: Labels; doneHref?: string }) {
  const [done, setDone] = useState(false)
  const sheetDone = useSheetDone(doneHref)
  if (done) return <p className="m-0 text-muted-foreground">{labels.requested}</p>
  return (
    <ComplianceForm action={requestLadderLiftAction} hidden={{ kind: 'lift_suspension', subjectRef: `sanction_event:${sanctionEventId}`, revalidate: routes.compliance.records }} onDone={() => { if (!sheetDone('lift_requested')) setDone(true) }} labels={labels}>
      {() => <SubmitButton label={labels.requestLift} pendingLabel={labels.submitting} />}
    </ComplianceForm>
  )
}
