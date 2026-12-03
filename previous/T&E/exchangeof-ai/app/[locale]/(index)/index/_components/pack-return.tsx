'use client'
/* <PackReturn> — "Return…" on a proof pack (Wave 5, W5-L4, 26 Sep 2026; w5-staff-lists.md §5.7).

   The pack sheet's second button: an outline "Return…" that opens the house confirm in place
   (components/app/confirm-submit.tsx, controlled mode) with the REASON INSIDE IT — "Return this
   pack?", what happens ("It is not printed. Your reason is kept in the record."), a required
   "Why" and the real submit. The reason is asked for only once the reader has said they mean
   to return the pack, so the sheet carries two buttons, not a text box and two buttons.

   It submits the index area's own `rejectIntakeAction` unchanged — the same action the Inputs
   page's return form posts — with the index forms' client-minted idempotency key, re-minted on
   every settled answer. A refusal is the shared <Refusal> with the area's own sentence and rule;
   a missing reason is an error at its field in destructive ink, never a disabled submit. On
   `ok` the route refreshes and the sheet re-renders from the pack's new state. The reason
   stays on the index side: the desk never reads it (rule 13).

   Hand-composed, and why: the catalog's confirm controls (21st #7913 Confirmation Button, a ✅ /
   ❌ glyph pair; #24884 slide-to-confirm) carry glyphs and gestures the house bans, and none
   takes a reason. The composition is the stock Button and Textarea inside the house confirm. */
import { useActionState, useEffect, useId, useRef, useState } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Refusal } from '@/components/app/refusal'
import { IDLE, type IndexActionState } from '@/components/index/action-state'
import type { IndexFormLabels } from '@/components/index/action-form'
import { indexRefusalRule } from '@/components/index/refusals'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useRouter } from '@/i18n/navigation'
import { rejectIntakeAction } from '@/lib/actions/index/intake'

export type PackReturnLabels = {
  /** "Return…" (`index.pack.return`). */
  trigger: string
  /** "Return this pack?" */
  title: string
  /** "It is not printed. Your reason is kept in the record." */
  consequence: string
  /** "Why" (`index.pack.reason`). */
  reason: string
  /** "Return pack" (`index.pack.returnSubmit`). */
  submit: string
  cancel: string
  form: IndexFormLabels
}

/** `size`: `sm` in a sheet's body, `default` in its footer strip (polish §1.8: a sheet's act is h-8). */
export function PackReturn({ sliceId, labels, size = 'sm' }: { sliceId: string; labels: PackReturnLabels; size?: 'default' | 'sm' }) {
  const [open, setOpen] = useState(false)
  const [state, formAction, pending] = useActionState(rejectIntakeAction, IDLE)
  const [key, setKey] = useState(() => crypto.randomUUID())
  const router = useRouter()
  const handled = useRef<IndexActionState | null>(null)
  const reasonId = useId()

  useEffect(() => {
    if (state.status === 'idle' || handled.current === state) return
    handled.current = state
    setKey(crypto.randomUUID())
    // A returned pack leaves the list: the refreshed sheet draws its decided state in place of
    // this form, so the confirm needs no closing of its own.
    if (state.status === 'ok') router.refresh()
  }, [state, router])

  const reasonError = state.status === 'invalid' ? state.fields.reason : undefined

  return (
    <form action={formAction} noValidate data-index-form={`return-${sliceId}`} className="m-0 flex flex-col items-end gap-2">
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="sliceId" value={sliceId} />

      {state.status === 'refused' ? (
        <Refusal
          code={state.code}
          rule={indexRefusalRule(state.code)}
          message={labels.form.refusals[state.code]}
          fallback={labels.form.fallback}
          auditId={state.ref}
          labels={labels.form.refusal}
        />
      ) : null}
      {state.status === 'error' ? (
        <p role="alert" className="m-0 text-footnote text-destructive">
          {labels.form.fallback}
        </p>
      ) : null}

      {!open ? (
        <Button type="button" variant="outline" size={size} data-pack-return="" onClick={() => setOpen(true)}>
          {labels.trigger}
        </Button>
      ) : null}
      <ConfirmSubmit labels={{ title: labels.title, consequence: labels.consequence, trigger: labels.trigger, cancel: labels.cancel }} tone="critical" open={open} onCancel={() => setOpen(false)}>
        <div className="flex basis-full flex-col gap-1">
          <label htmlFor={reasonId} className="text-footnote font-medium">
            {labels.reason}
          </label>
          <Textarea id={reasonId} name="reason" required rows={3} aria-invalid={reasonError ? true : undefined} aria-describedby={reasonError ? `${reasonId}-error` : undefined} />
          {reasonError ? (
            <p id={`${reasonId}-error`} role="alert" className="m-0 text-caption text-destructive">
              {reasonError}
            </p>
          ) : null}
        </div>
        <Button type="submit" size={size} disabled={pending} aria-busy={pending}>
          {pending ? labels.form.submitting : labels.submit}
        </Button>
      </ConfirmSubmit>
    </form>
  )
}
