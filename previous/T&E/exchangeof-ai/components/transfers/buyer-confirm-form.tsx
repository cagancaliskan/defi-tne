'use client'
/* The buyer's confirmation — the form half of the legal act (X1, AM-W2-10; founder decision 4).
   The server half, ./buyer-confirm-act.tsx, draws the box, the three money lines, the exact words
   and the signing-as line; this is what the reader operates: the tick directly before the one
   button, which is NEVER disabled while idle — an unticked press puts "Tick the box to sign." at
   the checkbox in destructive ink and moves focus there (`ActTick`, components/market/act-tick.tsx).

   Hidden with the submit: the terms and the words' version and sha256 the reader saw, the locale
   they were shown in, and a fresh idempotency key per answer. The action compares every one of
   them again (`terms_changed`, `confirmation_text_changed`), so what is signed is what was shown.
   A refusal is one sentence plus the Details fold (<Refusal>); an ok refreshes the sheet, whose
   next render reads the confirmation as confirmed ("Confirmed by …"). */
import { useActionState, useEffect, useRef } from 'react'

import { Refusal } from '@/components/app/refusal'
import { ActTick, useActTick } from '@/components/market/act-tick'
import { useIdempotencyKey } from '@/components/market/idempotency'
import { Button } from '@/components/ui/button'
import { useRouter } from '@/i18n/navigation'
import { confirmBuyerTermsAction } from '@/lib/actions/transfers/buyer-confirmation'
import type { TransferState } from '@/lib/actions/transfers/state'

type Out = Record<string, string | number | boolean | null>

export type BuyerConfirmFormLabels = {
  /** The act's last line — the tick's own words. */
  tick: string
  tickFirst: string
  submit: string
  submitting: string
  error: string
  refusal: { label: string; rule: string; audited: string }
  /** Reason sentences keyed by code (`transfers.reason.*`). */
  reasons: Readonly<Record<string, string>>
}

export function BuyerConfirmForm({
  sliceId,
  expected,
  labels,
}: {
  sliceId: string
  expected: { price: string; units: string; currency: string; textVersion: string; textSha256: string; locale: 'en' | 'tr' }
  labels: BuyerConfirmFormLabels
}) {
  const [state, action, pending] = useActionState<TransferState<Out>, FormData>(confirmBuyerTermsAction, { status: 'idle' })
  const key = useIdempotencyKey(state)
  const tick = useActTick()
  const router = useRouter()
  const answered = useRef<TransferState<Out> | null>(null)

  useEffect(() => {
    if (state.status !== 'ok' || answered.current === state) return
    answered.current = state
    router.refresh()
  }, [state, router])

  return (
    <form action={action} onSubmit={tick.guard} className="flex flex-col gap-3" data-buyer-confirm-form={sliceId}>
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="sliceId" value={sliceId} />
      <input type="hidden" name="expectedPrice" value={expected.price} />
      <input type="hidden" name="expectedUnits" value={expected.units} />
      <input type="hidden" name="expectedCurrency" value={expected.currency} />
      <input type="hidden" name="textVersion" value={expected.textVersion} />
      <input type="hidden" name="textSha256" value={expected.textSha256} />
      <input type="hidden" name="locale" value={expected.locale} />
      {tick.ticked ? <input type="hidden" name="tick" value="on" /> : null}

      {state.status === 'refused' ? (
        <Refusal code={state.code} rule={state.rule} message={labels.reasons[state.code]} auditId={state.ref} labels={labels.refusal} />
      ) : null}
      {state.status === 'error' ? (
        <p role="alert" className="m-0 text-footnote text-destructive">
          {labels.error}
        </p>
      ) : null}
      {/* The server's own answer to an unticked submit (a script that skipped the guard). */}
      {state.status === 'invalid' && !tick.missing ? (
        <p role="alert" className="m-0 text-caption text-destructive">
          {labels.tickFirst}
        </p>
      ) : null}

      <ActTick label={labels.tick} tickFirst={labels.tickFirst} tick={tick} testId="buyer-confirm-tick" />
      <div>
        <Button type="submit" disabled={pending} data-testid="buyer-confirm-submit">
          {pending ? labels.submitting : labels.submit}
        </Button>
      </div>
    </form>
  )
}
