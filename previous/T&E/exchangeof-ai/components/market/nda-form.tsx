'use client'
/* The confidentiality agreement's accept form, and the legal act's tick (W2-L5).

   Moved here from the /market/nda route (BUILD-SPEC §3.5): the Buy sheet's `nda` step is this
   form too, as a legal act (DESIGN-DIRECTION X1, AM-W2-10) — the full text above it, the
   signing-as line, then the tick directly before the button (./act-tick.tsx). `variant="act"`
   draws the tick;
   `variant="page"` (default) is /market/nda as it was. `submitVariant` is the button's look:
   the act's one button is the sheet's filled button.

   THE TICK (X1). The button is never disabled. An unticked press puts "Tick the box to sign."
   in destructive INK at the checkbox (no coloured edge: the stock checkbox's own invalid ring
   is a control's edge, §0.11) and moves focus there; nothing is sent. The server's own guard
   is the permission and the audit row; the tick is the reader's confirmation that they read
   the text — the same act the Sell screens ask for.

   The idempotency key is minted with crypto.randomUUID(), NOT useId().

   This used to be `useId()`. `useId` is deterministic from the component's position in the
   render tree, so every buyer in every tenant got the SAME key — and `withIdempotency`
   (lib/queries/auth/idempotency.ts) looks a key up on `key` + `action` alone, against a
   table whose primary key is `key`. Two tenants accepting the NDA therefore collided: the
   second one was handed the first one's stored `ok` response, no row was written for them,
   and they met `nda_not_accepted` everywhere afterwards with nothing to explain it.
   Invariant 23's key exists to survive a lost response; a shared key inverted it into
   cross-tenant replay. The key must be unique per intent, per person.

   The form used to render `null` on success. The button vanished, the "Not yet accepted"
   chip at the top of the page stayed exactly as it was — the action revalidates no path —
   and the reader was left to guess which of the two was telling the truth. It says what
   happened and re-reads the page. */
import { useActionState, useEffect, useRef, useState } from 'react'

import { Refusal } from '@/components/app/refusal'
import { SubmitButton } from '@/components/app/submit-button'
import { ActTick, useActTick } from '@/components/market/act-tick'
import { IDLE, type MarketBuyerState } from '@/components/market/action-state'
import { isMarketBuyerRefusalCode, marketBuyerRefusalRule } from '@/components/market/refusals'
import { useRouter } from '@/i18n/navigation'
import { acceptNda } from '@/lib/actions/market-buyer/nda'

export function NdaForm({
  label,
  pendingLabel,
  accepted,
  fallback,
  refusalLabels,
  refusalRule,
  variant = 'page',
  submitVariant = 'default',
  act,
}: {
  label: string
  pendingLabel: string
  accepted: string
  fallback: string
  refusalLabels: { label: string; rule: string; audited: string }
  refusalRule: Record<string, string>
  /** `page` (default): /market/nda. `act`: the Buy sheet's legal act, with the tick. */
  variant?: 'page' | 'act'
  submitVariant?: 'default' | 'outline'
  /** `act` only: the tick's words and the sentence an unticked press puts at it. */
  act?: { tick: string; tickFirst: string }
}) {
  const [state, action] = useActionState<MarketBuyerState, FormData>(acceptNda, IDLE)
  const [key, setKey] = useState(() => crypto.randomUUID())
  const router = useRouter()
  const refreshed = useRef<MarketBuyerState | null>(null)
  const tick = useActTick()
  // Derived-during-render key bump, not an effect (see idempotency.ts `useIdempotencyKey` for the same shape):
  // a fresh key per INTENT, so a retry after a refusal is a new intent and not a replay.
  const [prevStatus, setPrevStatus] = useState(state.status)
  if (state.status !== prevStatus) {
    setPrevStatus(state.status)
    if (state.status !== 'idle') setKey(crypto.randomUUID())
  }

  useEffect(() => {
    if (state.status === 'ok' && refreshed.current !== state) {
      refreshed.current = state
      router.refresh()
    }
  }, [state, router])

  if (state.status === 'ok') {
    return <p role="status" className="m-0 text-footnote text-foreground">{accepted}</p>
  }

  const outcome = (
    <>
      {state.status === 'refused' && (
        <Refusal
          code={state.code}
          rule={isMarketBuyerRefusalCode(state.code) ? marketBuyerRefusalRule(state.code) : ''}
          message={refusalRule[state.code] ?? fallback}
          auditId={state.ref}
          labels={refusalLabels}
        />
      )}
      {state.status === 'error' && <p role="alert" className="m-0 text-footnote text-destructive">{fallback}</p>}
    </>
  )

  if (variant === 'act' && act) {
    return (
      <form action={action} onSubmit={tick.guard} className="flex flex-col gap-3" data-nda-form="">
        {outcome}
        <input type="hidden" name="idempotencyKey" value={key} />
        <ActTick label={act.tick} tickFirst={act.tickFirst} tick={tick} testId="confirm-nda" />
        <SubmitButton label={label} pendingLabel={pendingLabel} variant={submitVariant} />
      </form>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      {outcome}
      <form action={action}>
        <input type="hidden" name="idempotencyKey" value={key} />
        <SubmitButton label={label} pendingLabel={pendingLabel} variant={submitVariant} />
      </form>
    </div>
  )
}
