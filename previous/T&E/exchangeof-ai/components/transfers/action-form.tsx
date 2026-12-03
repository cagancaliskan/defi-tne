'use client'
/* A one-button Transfers action form: a client-generated idempotency key per mount
   (Invariant 23 — a retried post is the same intent), the slice id, and the state the
   action returns rendered as done / refusal (code + corpus rule) / error. Used for the
   buyer's funding retry and a party's settled-price signature; other packages build their
   own forms on the same actions.

   THE QUIET PASS (Wave 1, 24 Sep 2026): the sentence is what a reader sees; the outcome code
   and the error reference sit in a closed Details fold under it (the refusal's own label,
   "Details"), still in the server HTML for anyone who has to quote them. */
import { Fold } from '@/components/app/fold'
import { useActionState, useState } from 'react'
import { Refusal } from '@/components/app/refusal'
import { Button } from '@/components/ui/button'
import { newIdempotencyKey } from '@/lib/ids'
import type { TransferState } from '@/lib/actions/transfers/state'

type Out = Record<string, string | number | boolean | null>
type Action = (prev: TransferState<Out>, form: FormData) => Promise<TransferState<Out>>

export function TransferActionForm({
  action,
  sliceId,
  labels,
  reasons,
}: {
  action: Action
  sliceId: string
  labels: { submit: string; submitting: string; done: string; error: string; refusal: { label: string; rule: string; audited: string } }
  /** Reason sentences keyed by code, pre-translated by the server page. */
  reasons: Record<string, string>
}) {
  const [key, setKey] = useState(() => newIdempotencyKey())
  const [state, formAction, pending] = useActionState<TransferState<Out>, FormData>(action, { status: 'idle' })
  /* Rotate once a response settles. Without this a desk_lead refused `payout_held` kept
     replaying that refusal after compliance lifted the hold — the transfer was settleable
     and the page said it was not, until a reload. See components/auth/auth-form.tsx. */
  const [lastState, setLastState] = useState(state)
  if (state !== lastState) {
    setLastState(state)
    if (state.status !== 'idle') setKey(newIdempotencyKey())
  }
  return (
    <form action={formAction} className="grid grid-cols-1 gap-2">
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="sliceId" value={sliceId} />
      {state.status === 'ok' && (
        <div role="status" className="grid gap-1">
          <p className="m-0 text-foreground">{labels.done}</p>
          <Fold name="outcome" summary={labels.refusal.label} className="text-caption text-muted-foreground">
            <code>{state.code}</code>
          </Fold>
        </div>
      )}
      {state.status === 'refused' && (
        <Refusal code={state.code} rule={state.rule} message={reasons[state.code]} auditId={state.ref} labels={labels.refusal} />
      )}
      {state.status === 'error' && (
        <div role="alert" className="grid gap-1">
          <p className="m-0 text-destructive">{labels.error}</p>
          <Fold name="reference" summary={labels.refusal.label} className="text-caption text-muted-foreground">
            <code>{state.ref ?? state.code}</code>
          </Fold>
        </div>
      )}
      <div>
        <Button type="submit" disabled={pending || state.status === 'ok'}>
          {pending ? labels.submitting : labels.submit}
        </Button>
      </div>
    </form>
  )
}
