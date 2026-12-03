'use client'
/* The delivery forms on the provider request sheet (`/provider?sheet=request&id=…`; Wave 5,
   W5-L4, 26 Sep 2026; w5-staff-lists.md §5.10) — the three-operations checklist under
   "Record delivery", and the failed-delivery report under More. They were the forms of
   `/provider/executions/[sliceId]`, which now answers 308 into that sheet. Both submit P5-E's
   own `recordExecutionAction` / `reportExecutionFailureAction` (lib/actions/transfers/
   execution.ts) unchanged.

   "Record delivery" IS THE SHEET'S FOOTER ACT (Round 4 · Part 1, S31/S31a, 11 Oct 2026): the three
   ticks and the reference stay in the body, the one filled button is drawn into the footer strip
   (<FooterAct> in <SheetFooter>, naming its form with `form=`), so it is docked on a phone. The
   failed-delivery report stays under "More", inline. */
import { useId, useState } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { SheetFooter } from '@/components/app/route-sheet'
import { Input } from '@/components/ui/input'
import { recordExecutionAction, reportExecutionFailureAction } from '@/lib/actions/transfers/execution'
import { FooterAct, ProviderForm, SubmitButton, type ProviderFormLabels } from './provider-form'

type L = ProviderFormLabels & { submitting: string }

type DeliveryLabels = L & {
  confirm: string
  opProvisioned: string
  opBillingReattributed: string
  opObligationNetted: string
  /** The reference field's visible label ("Your delivery reference") and the one sentence under
   *  it saying what it is for (walk loop 2, P2). */
  deliveryRef: string
  deliveryRefHelp: string
  allThree: string
  /** The provider's statement (Round 4 · Part 3, lane L10; 0612): what it bills the buyer for these units, the units,
   *  and the one sentence saying what it is checked against. Optional on the form: both or neither. */
  statementAmount: string
  statementUnits: string
  statementHelp: string
}

export function ConfirmExecutionForm({
  sliceId,
  buyerProviderTenantRefDefault,
  labels,
}: {
  sliceId: string
  /** What the provider's own system already holds for the buyer's account: the buyer's one live
   *  account reference with this provider, read through `market.v_provider_delivery_ref` (0804,
   *  debt #88; lib/queries/provider/requests.ts `deliveryRefOf`). Null when the buyer holds none
   *  or more than one: the field starts empty. Either way it stays editable. */
  buyerProviderTenantRefDefault?: string | null
  labels: DeliveryLabels
}) {
  return (
    <ProviderForm action={recordExecutionAction} hidden={{ sliceId }} labels={labels}>
      {(_state, formId) => <DeliveryFields formId={formId} labels={labels} refDefault={buyerProviderTenantRefDefault ?? ''} />}
    </ProviderForm>
  )
}

/* The fields are controlled: React 19 resets an uncontrolled form once its action returns, so a
   refused press (`execution_three_operations`, a missing reference) used to wipe the three ticks
   and the reference the engineer had just entered. */
function DeliveryFields({ formId, labels, refDefault }: { formId: string; labels: DeliveryLabels; refDefault: string }) {
  const refId = useId()
  const amountId = useId()
  const unitsId = useId()
  const [ticks, setTicks] = useState({ opProvisioned: false, opBillingReattributed: false, opObligationNetted: false })
  const [ref, setRef] = useState(refDefault)
  const [statement, setStatement] = useState({ statementAmount: '', statementUnits: '' })
  return (
    <div className="grid max-w-[28rem] grid-cols-1 gap-3">
      {/* `recordExecution` refuses `execution_three_operations` unless all three are
          ticked (lib/actions/transfers/core/execution.ts). That was knowable before the
          round trip and the form said nothing, so the rule arrived as a refusal. */}
      <p className="m-0 text-caption text-muted-foreground">{labels.allThree}</p>
      <div className="grid grid-cols-1 gap-1">
        {(['opProvisioned', 'opBillingReattributed', 'opObligationNetted'] as const).map((name) => (
          <label key={name} className="flex min-h-6 items-center gap-2 py-1 text-footnote">
            <input
              type="checkbox"
              name={name}
              value="true"
              checked={ticks[name]}
              onChange={(e) => setTicks((t) => ({ ...t, [name]: e.target.checked }))}
              className="size-4 shrink-0 accent-primary"
            />{' '}
            {labels[name]}
          </label>
        ))}
      </div>
      <div className="flex flex-col gap-1.5" data-delivery-reference="">
        <label htmlFor={refId} className="text-footnote font-medium">
          {labels.deliveryRef}
        </label>
        <Input
          id={refId}
          name="buyerProviderTenantRef"
          required
          value={ref}
          onChange={(e) => setRef(e.target.value)}
          aria-describedby={`${refId}-help`}
          autoComplete="off"
        />
        <p id={`${refId}-help`} className="m-0 text-caption text-muted-foreground">
          {labels.deliveryRefHelp}
        </p>
      </div>
      {/* The provider's statement (0612): what it bills the buyer for these units — the obligation leg of the
          reconciliation reads it against the buyer's own connector. Two plain fields, both or neither. */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-provider-statement="">
        {(
          [
            ['statementAmount', amountId, labels.statementAmount],
            ['statementUnits', unitsId, labels.statementUnits],
          ] as const
        ).map(([name, id, label]) => (
          <div key={name} className="flex flex-col gap-1.5">
            <label htmlFor={id} className="text-footnote font-medium">
              {label}
            </label>
            <Input
              id={id}
              name={name}
              inputMode="decimal"
              value={statement[name]}
              onChange={(e) => setStatement((st) => ({ ...st, [name]: e.target.value }))}
              aria-describedby={`${amountId}-help`}
              autoComplete="off"
            />
          </div>
        ))}
        <p id={`${amountId}-help`} className="m-0 text-caption text-muted-foreground sm:col-span-2">
          {labels.statementHelp}
        </p>
      </div>
      <SheetFooter>
        <FooterAct formId={formId} label={labels.confirm} pendingLabel={labels.submitting} />
      </SheetFooter>
    </div>
  )
}

/* Reporting a failed execution ends the transfer on the failed path: the buyer is refunded,
   the seller is paid nothing, and the failure is written against this provider's record where
   the desk and the supervisor both read it. It was a plain button beside a free-text box —
   one click, done, no way back. The confirmation reveals the real submit inline, inside this
   same form (components/app/confirm-submit.tsx), so it still works with JavaScript off. */
export function ReportFailedExecutionForm({
  sliceId,
  labels,
}: {
  sliceId: string
  labels: L & { failedPath: string; reasonPlaceholder: string; confirmTitle: string; confirmConsequence: string; confirmTrigger: string; cancel: string }
}) {
  return (
    <ProviderForm action={reportExecutionFailureAction} hidden={{ sliceId }} labels={labels}>
      {() => (
        <div className="grid grid-cols-1 gap-2">
          <input
            name="reason"
            required
            placeholder={labels.reasonPlaceholder}
            className="r border border-border bg-background px-2 py-1 text-caption outline-none transition-colors hover:border-border focus-visible:border-primary"
          />
          <ConfirmSubmit
            labels={{ title: labels.confirmTitle, consequence: labels.confirmConsequence, trigger: labels.confirmTrigger, cancel: labels.cancel }}
          >
            <SubmitButton label={labels.failedPath} pendingLabel={labels.submitting} />
          </ConfirmSubmit>
        </div>
      )}
    </ProviderForm>
  )
}
