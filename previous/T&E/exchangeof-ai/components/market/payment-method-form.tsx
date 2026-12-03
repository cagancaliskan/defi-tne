'use client'
/* Verify / remove a buyer payment method. Moved here from the /market/payment-method
   route (W2-L5, BUILD-SPEC §3.5): the Buy sheet's card step and Settings share the Verify
   button, so the forms are shared by the page and the sheet. `refresh` re-reads the page on
   `ok` — the sheet moves on to the next step only once the server has seen the method.

   Three things were wrong here and are fixed together, because they are the same mistake:
   the form only ever talked when it failed.

   · The idempotency key was minted once per MOUNT and re-keyed from an effect on the add
     form only. A retry after a refusal therefore reused a spent key on Verify and Remove,
     and `withIdempotency` replayed the first attempt's stored response. The key is per
     INTENT now, bumped while rendering (react.dev "storing information from previous
     renders"), the same shape `buy-sheet-form.tsx` and `nda-form.tsx` use.
   · Verify and Remove returned `null` on success, so a row simply vanished with nothing
     said. Each now says what happened.
   · Remove is irreversible — `deactivatePaymentMethod` clears `active` and the method
     cannot be reinstated, only added again and re-verified — and it was one click.

   ROUND 4 · PART 3 (lane L3b): there is no Add form any more. A method is added on the
   PROCESSOR's own page — the anchor `/go/payment-method` (components/market/vendor-door.tsx), a
   top-level navigation out and back — and the return records what the processor says
   (lib/payments/method.ts). What stays here are the two acts on a method on file: Verify (which
   now asks the processor again) and Remove. */
import { useActionState, useEffect, useId, useRef, useState } from 'react'
import { useRouter } from '@/i18n/navigation'
import { deactivatePaymentMethod, verifyPaymentMethod } from '@/lib/actions/market-buyer/payment-method'
import { isMarketBuyerRefusalCode, marketBuyerRefusalRule } from '@/components/market/refusals'
import { IDLE, type MarketBuyerState } from '@/components/market/action-state'
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Refusal } from '@/components/app/refusal'
import { SubmitButton } from '@/components/app/submit-button'

type RefusalLabels = { label: string; rule: string; audited: string }

/** A fresh idempotency key per intent: the previous one is spent the moment the server
 *  answers, whatever it answered. Adjusted during render, never in an effect, so the form
 *  is never painted once carrying the spent key. */
function useFreshKey(status: MarketBuyerState['status']) {
  const idBase = useId()
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [prevStatus, setPrevStatus] = useState(status)
  if (status !== prevStatus) {
    setPrevStatus(status)
    if (status !== 'idle') setKey(crypto.randomUUID())
  }
  return { idBase, key }
}

/** Re-read the server view once per `ok` answer (the Buy sheet's steps). */
function useRefreshOnOk(state: MarketBuyerState, on: boolean) {
  const router = useRouter()
  const seen = useRef<MarketBuyerState | null>(null)
  useEffect(() => {
    if (!on || state.status !== 'ok' || seen.current === state) return
    seen.current = state
    router.refresh()
  }, [state, on, router])
}

function Outcome({ state, refusal, refusalRule, fallback, done }: { state: MarketBuyerState; refusal: RefusalLabels; refusalRule: Record<string, string>; fallback: string; done: string }) {
  if (state.status === 'ok') return <p role="status" className="m-0 text-caption text-foreground">{done}</p>
  if (state.status === 'refused') {
    return (
      <Refusal
        code={state.code}
        rule={isMarketBuyerRefusalCode(state.code) ? marketBuyerRefusalRule(state.code) : ''}
        message={refusalRule[state.code] ?? fallback}
        auditId={state.ref}
        labels={refusal}
      />
    )
  }
  if (state.status === 'error') return <p role="alert" className="m-0 text-caption text-destructive">{fallback}</p>
  return null
}

export function VerifyButton({
  id,
  label,
  pendingLabel,
  verified,
  refusal,
  refusalRule,
  fallback,
  refresh = false,
  size = 'sm',
  variant = 'default',
}: {
  id: string
  label: string
  pendingLabel: string
  verified: string
  refusal: RefusalLabels
  refusalRule: Record<string, string>
  fallback: string
  /** Re-read the server view on `ok` (the Buy sheet). */
  refresh?: boolean
  /** `sm` in a table row (the page); `default` as a sheet step's one button. */
  size?: 'sm' | 'default'
  variant?: 'default' | 'outline'
}) {
  const [state, action] = useActionState<MarketBuyerState, FormData>(verifyPaymentMethod, IDLE)
  const { key } = useFreshKey(state.status)
  useRefreshOnOk(state, refresh)
  return (
    <div className={`flex flex-col gap-1 ${size === 'sm' ? 'items-end' : 'items-start'}`}>
      {state.status !== 'ok' && (
        <form action={action}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="idempotencyKey" value={key} />
          <SubmitButton label={label} pendingLabel={pendingLabel} size={size} variant={variant} />
        </form>
      )}
      <Outcome state={state} refusal={refusal} refusalRule={refusalRule} fallback={fallback} done={verified} />
    </div>
  )
}

export function RemoveButton({
  id,
  label,
  pendingLabel,
  labels,
}: {
  id: string
  label: string
  pendingLabel: string
  labels: { confirmTitle: string; confirmConsequence: string; keep: string; removed: string; refusal: RefusalLabels; refusalRule: Record<string, string>; fallback: string }
}) {
  const [state, action] = useActionState<MarketBuyerState, FormData>(deactivatePaymentMethod, IDLE)
  const { key } = useFreshKey(state.status)
  return (
    <div className="flex flex-col items-end gap-1">
      {state.status !== 'ok' && (
        <form action={action}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="idempotencyKey" value={key} />
          <ConfirmSubmit labels={{ title: labels.confirmTitle, consequence: labels.confirmConsequence, trigger: label, cancel: labels.keep }}>
            <SubmitButton label={label} pendingLabel={pendingLabel} size="sm" />
          </ConfirmSubmit>
        </form>
      )}
      <Outcome state={state} refusal={labels.refusal} refusalRule={labels.refusalRule} fallback={labels.fallback} done={labels.removed} />
    </div>
  )
}
