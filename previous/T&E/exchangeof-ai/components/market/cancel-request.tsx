'use client'
/* <CancelRequest> — the buyer withdraws its own open request (the request sheet and `/market/rfq/[id]`, 05 §4.5;
   20 §4 Mode 2).

   Why it exists at all: `cancelRfq` has been in `lib/actions/market-buyer/rfq.ts` since P5-D,
   registered with the `rfq.cancel` permission (`lib/actions/market-buyer/registry.ts`) and
   granted at the database — 0023's write perimeter admits exactly one tenant UPDATE on
   `market.rfq`, `open → cancelled`, and nothing else. `messages/{en,tr}/market-buyer.json`
   has carried `rfq.cancel`, `rfq.cancelling` and `rfq.cancelled` in both locales all along.
   Only the button was missing, so the verb was unreachable: the request the buyer opened by
   mistake, or no longer needs, sat open until its deadline and pulled quotes from sellers who
   were answering nothing. A registered verb with no surface is a dead end (WAVE4.md).

   Only while the request is OPEN. After the deadline the quotes are the sellers' binding
   prices and closing the request is the broker's move, not the buyer's — the action refuses
   `rfq_not_open` if this is submitted anyway, and that refusal renders here with its rule.

   The route is refreshed after `ok` for the same reason the provider forms are (wave-4 E11):
   the action revalidates no path, so the state chip above would otherwise still read `open`. */
import { useActionState, useEffect, useRef, useState } from 'react'
import { useRouter } from '@/i18n/navigation'
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Refusal } from '@/components/app/refusal'
import { SubmitButton } from '@/components/app/submit-button'
import { IDLE, type MarketBuyerState } from '@/components/market/action-state'
import { isMarketBuyerRefusalCode, marketBuyerRefusalRule } from '@/components/market/refusals'
import { cancelRfq } from '@/lib/actions/market-buyer/rfq'

export type CancelRequestLabels = {
  cancel: string
  cancelling: string
  cancelled: string
  /** The confirmation step: what cancelling does and what cannot be undone. */
  confirmTitle: string
  confirmConsequence: string
  keep: string
  fallback: string
  refusal: { label: string; rule: string; audited: string }
  refusalRule: Record<string, string>
}

export function CancelRequest({ rfqId, labels }: { rfqId: string; labels: CancelRequestLabels }) {
  const [state, formAction] = useActionState<MarketBuyerState, FormData>(cancelRfq, IDLE)
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID())
  const router = useRouter()
  const handled = useRef<MarketBuyerState | null>(null)

  useEffect(() => {
    if (state.status === 'ok' && handled.current !== state) {
      handled.current = state
      setIdempotencyKey(crypto.randomUUID())
      router.refresh()
    }
  }, [state, router])

  if (state.status === 'ok') {
    return <p role="status" className="m-0 text-caption text-foreground">{labels.cancelled}</p>
  }

  return (
    <div className="flex flex-col gap-2">
      <form action={formAction}>
        <input type="hidden" name="id" value={rfqId} />
        <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
        {/* Cancelling is one way: `open → cancelled` is the only transition 0023's write
            perimeter admits, and sellers who have already sealed a quote against this
            request have done that work. The consequence is said before the button. */}
        <ConfirmSubmit labels={{ title: labels.confirmTitle, consequence: labels.confirmConsequence, trigger: labels.cancel, cancel: labels.keep }}>
          <SubmitButton label={labels.cancel} pendingLabel={labels.cancelling} size="sm" />
        </ConfirmSubmit>
      </form>
      {state.status === 'refused' && (
        <Refusal
          code={state.code}
          rule={isMarketBuyerRefusalCode(state.code) ? marketBuyerRefusalRule(state.code) : ''}
          message={labels.refusalRule[state.code]}
          auditId={state.ref}
          labels={labels.refusal}
        />
      )}
      {state.status === 'error' && <p className="m-0 text-caption text-destructive">{labels.fallback}</p>}
    </div>
  )
}
