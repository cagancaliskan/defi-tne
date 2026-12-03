'use client'
/* The last three desk steps, as the transfer sheet draws them (Wave 5, W5-L2, 26 Sep 2026;
   w5-staff-lists.md §5.2): record the delivery, pay the seller out, complete the proof — and, in
   the sheet's More fold, report a failed delivery.

   RECORD DELIVERY is the provider's out-of-band confirmation: the three operations it confirmed
   and the buyer's provider-side reference. It asks the person to confirm it is them first
   (SEC2-025); that refusal leads back to THIS sheet (desk-form.tsx, V17).

   A FAILED DELIVERY ends the transfer and refunds the buyer, so its reason is asked INSIDE the
   confirmation (a controlled <ConfirmSubmit>, D-S3), never as a loose box beside the button.

   PAY OUT moves money and cannot be undone: the one filled button opens "Pay out $10,620.00 to
   Meridian Labs?" with "The processor pays now. This cannot be undone.", and the real submit is
   inside it. It is drawn only when no blocker stands (the sheet says which one otherwise).

   Pay out and Complete proof are Transfers-core actions (`TransferState`, not the desk's shape),
   so they go through <CoreActForm> below: one idempotency key per intent, the refusal as its
   sentence with the code in Details, `step_up_required` leading back to the sheet. */
import { useActionState, useState, type ReactNode } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Fold } from '@/components/app/fold'
import { Refusal } from '@/components/app/refusal'
import { useStaffStepUpHref } from '@/components/staff/use-staff-step-up'
import { STEP_UP_REQUIRED } from '@/components/staff/step-up'
import { Button } from '@/components/ui/button'
import { recordExecutionAction, reportFailedExecutionAction } from '@/lib/actions/desk/executions'
import type { TransferState } from '@/lib/actions/transfers/state'
import { newIdempotencyKey } from '@/lib/ids'
import { fieldChecked, fieldValue } from './action-state'
import { DeskForm, SubmitButton, type DeskFormLabels } from './desk-form'
import { SheetDone, useSheetDoneAction } from './sheet-done'

type L = DeskFormLabels & { submitting: string; cancel: string }

const box = 'r border border-border bg-background px-2 py-1 text-footnote transition-colors hover:border-border'

export function RecordDeliveryForm({
  sliceId,
  labels,
  doneHref,
}: {
  sliceId: string
  labels: L & {
    record: string
    opProvisioned: string
    opBillingReattributed: string
    opObligationNetted: string
    buyerProviderRef: string
    /** The provider's statement, entered on its behalf (lane L10; 0612): both or neither. */
    statementAmount: string
    statementUnits: string
  }
  doneHref: string
}) {
  return (
    <DeskForm action={recordExecutionAction} hidden={{ sliceId }} labels={labels} doneHref={doneHref}>
      {(state) => (
        <div className="flex flex-col gap-2">
          {(['opProvisioned', 'opBillingReattributed', 'opObligationNetted'] as const).map((name) => (
            <label key={name} className="flex min-h-[24px] items-center gap-2 py-1 text-footnote">
              <input type="checkbox" name={name} value="true" defaultChecked={fieldChecked(state, name)} className="size-4 shrink-0 accent-primary" /> {labels[name]}
            </label>
          ))}
          <input
            name="buyerProviderTenantRef"
            required
            defaultValue={fieldValue(state, 'buyerProviderTenantRef')}
            aria-label={labels.buyerProviderRef}
            placeholder={labels.buyerProviderRef}
            className={`${box} max-w-[28rem]`}
          />
          <div className="flex max-w-[28rem] flex-col gap-2 sm:flex-row" data-provider-statement="">
            {(['statementAmount', 'statementUnits'] as const).map((name) => (
              <input
                key={name}
                name={name}
                inputMode="decimal"
                defaultValue={fieldValue(state, name)}
                aria-label={labels[name]}
                placeholder={labels[name]}
                className={`${box} min-w-0 flex-1`}
              />
            ))}
          </div>
          <SubmitButton label={labels.record} pendingLabel={labels.submitting} />
        </div>
      )}
    </DeskForm>
  )
}

/** More › Report a failed delivery…: the reason is asked inside the confirmation. */
export function FailedDeliveryForm({
  sliceId,
  labels,
  doneHref,
}: {
  sliceId: string
  labels: L & { failedPath: string; rejectReason: string; confirmTitle: string; confirmConsequence: string }
  doneHref: string
}) {
  const [asking, setAsking] = useState(false)
  return (
    <DeskForm action={reportFailedExecutionAction} hidden={{ sliceId }} labels={labels} doneHref={doneHref}>
      {(state) => (
        <>
          {!asking ? (
            <Button type="button" variant="outline" size="sm" className="self-start text-destructive" data-confirm="critical" onClick={() => setAsking(true)}>
              {labels.failedPath}
            </Button>
          ) : null}
          <ConfirmSubmit
            open={asking}
            onCancel={() => setAsking(false)}
            labels={{ title: labels.confirmTitle, consequence: labels.confirmConsequence, trigger: labels.failedPath, cancel: labels.cancel }}
          >
            <input name="reason" required defaultValue={fieldValue(state, 'reason')} aria-label={labels.rejectReason} placeholder={labels.rejectReason} className={box} />
            <SubmitButton label={labels.failedPath} pendingLabel={labels.submitting} size="sm" />
          </ConfirmSubmit>
        </>
      )}
    </DeskForm>
  )
}

type Out = Record<string, string | number | boolean | null>
type CoreAction = (prev: TransferState<Out>, form: FormData) => Promise<TransferState<Out>>

export type CoreActLabels = {
  /** The button (and the confirmation's submit). */
  submit: string
  submitting: string
  done: string
  error: string
  refusal: { label: string; rule: string; audited: string }
  /** "Confirm it's you first" (`common.staff.fourEyes.stepUpFirst`). */
  stepUp: string
  /** Set when the act asks first: the question, what happens, and the way out. */
  confirm?: { title: string; consequence: string; cancel: string }
}

/** A Transfers-core act on one slice from the sheet: Pay out (asks first), Complete proof, or the
 *  desk lead's Re-freeze (asks first, with its written reason as `fields` inside the question —
 *  Round 4 · Part 2, #59). */
export function CoreActForm({
  action,
  sliceId,
  labels,
  reasons,
  doneHref,
  fields,
}: {
  action: CoreAction
  sliceId: string
  labels: CoreActLabels
  /** Reason sentences keyed by code (`transfers.reason.*`), pre-translated on the server. */
  reasons: Readonly<Record<string, string>>
  doneHref: string
  /** Inputs the act also posts (server-rendered), drawn inside the confirmation when it asks first. */
  fields?: ReactNode
}) {
  const [key, setKey] = useState(() => newIdempotencyKey())
  // The move to `doneHref` is the answer's (useSheetDoneAction): the re-read sheet no longer draws this form.
  const settled = useSheetDoneAction(action, doneHref)
  const [state, formAction, pending] = useActionState<TransferState<Out>, FormData>(settled, { status: 'idle' })
  const [lastState, setLastState] = useState(state)
  const [asking, setAsking] = useState(false)
  const stepUpHref = useStaffStepUpHref()
  // A settled response ends one intent; the next submit is a new one (Invariant 23).
  if (state !== lastState) {
    setLastState(state)
    if (state.status !== 'idle') setKey(newIdempotencyKey())
  }
  if (state.status === 'ok') return <SheetDone status={labels.done} />

  const submit: ReactNode = (
    <Button type="submit" size={labels.confirm ? 'sm' : 'default'} disabled={pending} aria-busy={pending} className="self-start">
      {pending ? labels.submitting : labels.submit}
    </Button>
  )
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="sliceId" value={sliceId} />
      {state.status === 'refused' ? (
        <Refusal
          code={state.code}
          rule={state.rule}
          message={reasons[state.code]}
          auditId={state.ref}
          action={state.code === STEP_UP_REQUIRED ? { label: labels.stepUp, href: stepUpHref } : undefined}
          labels={labels.refusal}
        />
      ) : null}
      {state.status === 'error' || state.status === 'invalid' ? (
        <div role="alert" className="flex flex-col gap-1">
          <p className="m-0 text-destructive">{labels.error}</p>
          {state.status === 'error' ? (
            <Fold name="reference" summary={labels.refusal.label} className="text-caption text-muted-foreground">
              <code>{state.ref ?? state.code}</code>
            </Fold>
          ) : null}
        </div>
      ) : null}
      {labels.confirm ? (
        <>
          {!asking ? (
            <Button type="button" className="self-start" onClick={() => setAsking(true)}>
              {labels.submit}
            </Button>
          ) : null}
          <ConfirmSubmit open={asking} onCancel={() => setAsking(false)} labels={{ ...labels.confirm, trigger: labels.submit }}>
            {fields}
            {submit}
          </ConfirmSubmit>
        </>
      ) : (
        <>
          {fields}
          {submit}
        </>
      )}
    </form>
  )
}
