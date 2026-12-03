'use client'
/* <RevealEmail> — a masked address, and the one way to see it whole (25 Sep 2026, founder
   answer Q-F2; ADR-0012).

   /admin/users and /admin/orgs/[id] print every email as its first character and its domain
   (`d•••@northwind.example`, cut in SQL). Support that needs the address opens it for this one
   person and says why: <ConfirmSubmit> reveals a reason field under a sentence saying the reason
   is recorded, and `revealEmailAction` writes the audit row before it answers. The address
   comes back in this form's state and replaces the masked one, in this row only; a reload masks
   it again. A refusal (no reason, not permitted, the record could not be written) is the admin
   area's own banner, with its sentence from the server (`formLabels.refused`, SEC-019).

   `tone="default"`: seeing an address changes nothing of the person's. The ids come from
   `useId`, because a person with two memberships is two rows on /admin/users.

   `masked` is optional (lane F, 25 Sep 2026). /admin/orgs/[id] draws the masked address here,
   beside its one control. /admin/users prints it in the row's own Email cell and puts this
   control inside the row's "Open" fold — the email is revealed only by opening the row
   (founder answer Q-F2) — so there it passes none and the address is not drawn twice. */
import { useActionState, useId, useState } from 'react'

import { Banner, type AdminFormLabels } from '@/components/admin/admin-form'
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { SubmitButton } from '@/components/app/submit-button'
import { Input } from '@/components/ui/input'
import { revealEmailAction } from '@/lib/actions/admin/users'
import { IDLE } from './action-state'

export type RevealEmailLabels = {
  /** The trigger: "Show email". */
  trigger: string
  /** The question the trigger opens. */
  title: string
  /** What happens: the reason is recorded first. */
  consequence: string
  reason: string
  reasonHint: string
  /** The real submit. */
  submit: string
  pending: string
  cancel: string
}

/** The reason's bounds — the action's own (lib/actions/admin/users.ts). */
const REASON_MIN = 3
const REASON_MAX = 200

export function RevealEmail({
  userId,
  masked,
  labels,
  formLabels,
}: {
  userId: string
  /** The masked address to draw above the control; omitted where the row already prints it. */
  masked?: string
  labels: RevealEmailLabels
  formLabels: AdminFormLabels
}) {
  const [state, formAction] = useActionState(revealEmailAction, IDLE)
  const [idempotencyKey] = useState(() => crypto.randomUUID())
  const reasonId = useId()

  if (state.status === 'ok' && state.value) {
    return (
      <span data-email-revealed="" className="break-all">
        {state.value}
      </span>
    )
  }

  return (
    <form action={formAction} noValidate className="grid grid-cols-1 gap-1" data-reveal-email={userId}>
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <input type="hidden" name="userId" value={userId} />
      {masked ? <span data-email-masked="">{masked}</span> : null}
      <Banner state={state} labels={formLabels} />
      <ConfirmSubmit
        tone="default"
        testId={`show-email-${userId}`}
        labels={{ title: labels.title, consequence: labels.consequence, trigger: labels.trigger, cancel: labels.cancel }}
      >
        <div className="grid w-full grid-cols-1 gap-1 text-caption text-muted-foreground">
          <label htmlFor={reasonId}>{labels.reason}</label>
          <Input id={reasonId} name="reason" required minLength={REASON_MIN} maxLength={REASON_MAX} autoComplete="off" aria-describedby={`${reasonId}-hint`} />
          <span id={`${reasonId}-hint`}>{labels.reasonHint}</span>
        </div>
        <SubmitButton label={labels.submit} pendingLabel={labels.pending} size="sm" />
      </ConfirmSubmit>
    </form>
  )
}
