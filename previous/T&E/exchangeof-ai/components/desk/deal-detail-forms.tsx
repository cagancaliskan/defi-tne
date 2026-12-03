'use client'
/* The five forms on one engagement.

   Three of them end something: freezing a baseline fixes the figure every fee on the deal is
   computed against, issuing an invoice bills it, and closing lost takes the deal off the
   board for good. All three were one click. They ask first now, and the question says what
   stops rather than "are you sure?".

   The bare boxes got names as well. `kind`, `amount`, `currency`, `occurredOn` and the
   forecast picker had a placeholder at best and nothing at all at worst, and the recovery
   `kind` options printed the enum code — `scope_changed` — as the reader-facing word. The
   codes stay the values (they are what the audit trail records); the option text is now the
   translated gloss.

   IN THE DEAL SHEET (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §6.2). Each form is the one
   action of the sheet's state, under its sentence. Given `doneHref` (the sheet's own address with
   `done=1`), a form says "Recorded." and moves the sheet there once the write goes through, so the
   server draws the deal's next state. "Close as lost…" lives in the sheet's More fold and asks for
   its reason INSIDE the confirm (<CloseLostInSheet>, the controlled ConfirmSubmit of W2 D-S3). */
import { useState } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Button } from '@/components/ui/button'
import { fieldValue } from './action-state'
import { closeLostAction, confirmRecoveryEventAction, freezeBaselineAction, generateBaselineDocumentAction, issueInvoiceAction, recordRecoveryEventAction } from '@/lib/actions/desk/deals'
import { DeskForm, SubmitButton, type DeskFormLabels } from './desk-form'

type L = DeskFormLabels & { submitting: string }
type ConfirmL = { confirmTitle: string; confirmConsequence: string; cancel: string }
/** `doneHref`: where the sheet moves once the write goes through. */
type Done = { doneHref?: string }

const box = 'r border border-border bg-background px-2 py-1 text-caption transition-colors hover:border-border'

export function GenerateBaselineForm({
  dealId,
  forecasts,
  labels,
  doneHref,
}: {
  dealId: string
  forecasts: { id: string; label: string }[]
  labels: L & { generateBaseline: string; forecastRow: string }
} & Done) {
  return (
    <DeskForm action={generateBaselineDocumentAction} hidden={{ dealId }} labels={labels} doneHref={doneHref}>
      {(state) => (
        <span className="flex flex-wrap items-center gap-2">
          <select name="forecastId" required defaultValue={fieldValue(state, 'forecastId')} aria-label={labels.forecastRow} className={box}>
            {forecasts.map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </select>
          <SubmitButton label={labels.generateBaseline} pendingLabel={labels.submitting} size="sm" />
        </span>
      )}
    </DeskForm>
  )
}

export function FreezeBaselineForm({ dealId, labels, doneHref }: { dealId: string; labels: L & ConfirmL & { freezeBaseline: string } } & Done) {
  return (
    <DeskForm action={freezeBaselineAction} hidden={{ dealId }} labels={labels} doneHref={doneHref}>
      {() => (
        <ConfirmSubmit tone="default" labels={{ title: labels.confirmTitle, consequence: labels.confirmConsequence, trigger: labels.freezeBaseline, cancel: labels.cancel }}>
          <SubmitButton label={labels.freezeBaseline} pendingLabel={labels.submitting} size="sm" />
        </ConfirmSubmit>
      )}
    </DeskForm>
  )
}

export const RECOVERY_KINDS = ['reallocated', 'exchanged', 'scope_changed', 'repointed', 'renegotiated', 'reassigned'] as const
export type RecoveryKind = (typeof RECOVERY_KINDS)[number]

export function RecoveryEventForm({
  dealId,
  labels,
  kinds,
  doneHref,
}: {
  dealId: string
  labels: L & { recordRecovery: string; recoveryKind: string; recoveryAmount: string; recoveryEvidence: string; recoveryOccurredOn: string; currency: string }
  /** code → translated gloss. The value posted is always the code (CLAUDE.md rule 10). */
  kinds: Readonly<Record<RecoveryKind, string>>
} & Done) {
  return (
    <DeskForm action={recordRecoveryEventAction} hidden={{ dealId }} labels={labels} doneHref={doneHref}>
      {(state) => (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
          <select name="kind" required defaultValue={fieldValue(state, 'kind')} aria-label={labels.recoveryKind} className={box}>
            {RECOVERY_KINDS.map((k) => (
              <option key={k} value={k}>{kinds[k]}</option>
            ))}
          </select>
          <input name="amount" type="number" step="0.000001" min="0" required defaultValue={fieldValue(state, 'amount')} aria-label={labels.recoveryAmount} placeholder={labels.recoveryAmount} className={box} />
          <input name="currency" defaultValue={fieldValue(state, 'currency') ?? 'USD'} maxLength={3} required aria-label={labels.currency} className={`${box} w-16 uppercase`} />
          <input name="occurredOn" type="date" required defaultValue={fieldValue(state, 'occurredOn')} aria-label={labels.recoveryOccurredOn} className={box} />
          <input name="evidenceUri" required defaultValue={fieldValue(state, 'evidenceUri')} aria-label={labels.recoveryEvidence} placeholder={labels.recoveryEvidence} className={`${box} md:col-span-2`} />
          <SubmitButton label={labels.recordRecovery} pendingLabel={labels.submitting} size="sm" />
        </div>
      )}
    </DeskForm>
  )
}

/** SEC-009 — a recovery counts toward the fee only once a second desk person, other than
 *  the one who recorded it, confirms it (`confirmRecoveryEventAction`; `recovery_second_
 *  person` otherwise). The page renders this only to someone else; the action holds the
 *  rule itself either way. Plain submit, not <ConfirmSubmit>: confirming is an insert, not
 *  an ending, and a second confirmation of the same event changes nothing. */
export function ConfirmRecoveryForm({
  recoveryEventId,
  labels,
  doneHref,
  filled = false,
}: { recoveryEventId: string; labels: L & { confirmRecovery: string }; /** The sheet's one action: the filled button. */ filled?: boolean } & Done) {
  return (
    <DeskForm action={confirmRecoveryEventAction} hidden={{ recoveryEventId }} labels={labels} doneHref={doneHref}>
      {() => <SubmitButton label={labels.confirmRecovery} pendingLabel={labels.submitting} variant={filled ? 'default' : 'outline'} size="sm" />}
    </DeskForm>
  )
}

export function IssueInvoiceForm({ dealId, labels, doneHref }: { dealId: string; labels: L & ConfirmL & { issueInvoice: string } } & Done) {
  return (
    <DeskForm action={issueInvoiceAction} hidden={{ dealId }} labels={labels} doneHref={doneHref}>
      {() => (
        <ConfirmSubmit tone="default" labels={{ title: labels.confirmTitle, consequence: labels.confirmConsequence, trigger: labels.issueInvoice, cancel: labels.cancel }}>
          <SubmitButton label={labels.issueInvoice} pendingLabel={labels.submitting} size="sm" />
        </ConfirmSubmit>
      )}
    </DeskForm>
  )
}

export function CloseLostForm({ dealId, labels }: { dealId: string; labels: L & ConfirmL & { closeLost: string; rejectReason: string } }) {
  return (
    <DeskForm action={closeLostAction} hidden={{ dealId }} labels={labels}>
      {(state) => (
        <span className="flex flex-wrap items-center gap-2">
          <input name="reason" required defaultValue={fieldValue(state, 'reason')} aria-label={labels.rejectReason} placeholder={labels.rejectReason} className={box} />
          <ConfirmSubmit labels={{ title: labels.confirmTitle, consequence: labels.confirmConsequence, trigger: labels.closeLost, cancel: labels.cancel }}>
            <SubmitButton label={labels.closeLost} pendingLabel={labels.submitting} size="sm" />
          </ConfirmSubmit>
        </span>
      )}
    </DeskForm>
  )
}

/** More › "Close as lost…": the reason is asked inside the confirm, and the sheet moves to the deal's
 *  closed state once it is recorded. */
export function CloseLostInSheet({
  dealId,
  labels,
  doneHref,
}: {
  dealId: string
  labels: L & ConfirmL & { trigger: string; closeLost: string; rejectReason: string }
  doneHref: string
}) {
  const [asking, setAsking] = useState(false)
  return (
    <DeskForm action={closeLostAction} hidden={{ dealId }} labels={labels} doneHref={doneHref}>
      {(state) => (
        <>
          {!asking ? (
            <Button type="button" variant="outline" size="sm" className="self-start text-destructive" data-confirm="critical" onClick={() => setAsking(true)}>
              {labels.trigger}
            </Button>
          ) : null}
          <ConfirmSubmit
            open={asking}
            onCancel={() => setAsking(false)}
            labels={{ title: labels.confirmTitle, consequence: labels.confirmConsequence, trigger: labels.trigger, cancel: labels.cancel }}
          >
            <input
              name="reason"
              required
              defaultValue={fieldValue(state, 'reason')}
              aria-label={labels.rejectReason}
              placeholder={labels.rejectReason}
              className="r border border-border bg-background px-2 py-1 text-footnote transition-colors hover:border-border"
            />
            <SubmitButton label={labels.closeLost} pendingLabel={labels.submitting} size="sm" />
          </ConfirmSubmit>
        </>
      )}
    </DeskForm>
  )
}
