'use client'
/* <DeclineTransferForm> — the form of <DeclineTransfer>: "Decline this transfer…" in the transfer sheet's More fold, for a `holder`
   reader while the buyer's confirmation is pending (founder decision 4, D4; X2 medium;
   decisions/buyer-confirm.md §7.4). W2-L5 mounts it.

   The house <ConfirmSubmit>, inline: the trigger is a stock outline `sm` button in destructive
   INK (never a red edge); the open question says what happens — "The seller's units go back on
   offer and nothing is charged." — with an optional reason INSIDE it (the stock Select: the
   price, the units, the timing, something else; never free text), and the confirming submit is
   the stock `default` Button, "Decline transfer" (debt #41: house code never renders the stock
   `destructive` variant). Declining costs nothing: `matched → withdrawn` (`buyer_declined`).
   A refusal is one sentence plus the Details fold; an ok refreshes the sheet, which then ends at
   the filled "Withdrawn" station. 21st.dev: the X2 pattern is the house ConfirmSubmit; #28277
   and #26651 (dialog families) duplicate the stock dialog and were rejected (buyer-confirm.md §12).

   The client half; ./decline-transfer.tsx (server) hands it the one word no client namespace
   carries (the question's way out). */
import { useActionState, useEffect, useRef } from 'react'
import { useTranslations } from 'next-intl'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Refusal } from '@/components/app/refusal'
import { useIdempotencyKey } from '@/components/market/idempotency'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DECLINE_REASONS } from '@/domain/lifecycle/buyer-confirmation'
import { useRouter } from '@/i18n/navigation'
import { declineBuyerTermsAction } from '@/lib/actions/transfers/buyer-confirmation'
import type { TransferState } from '@/lib/actions/transfers/state'
import type { SheetConfirmation } from '@/lib/queries/market/buyer-confirmation'

type Out = Record<string, string | number | boolean | null>

export function DeclineTransferForm({ confirmation, sliceId, cancel }: { confirmation: SheetConfirmation; sliceId: string; cancel: string }) {
  const x = useTranslations('transfers')
  const c = useTranslations('common')
  const [state, action, pending] = useActionState<TransferState<Out>, FormData>(declineBuyerTermsAction, { status: 'idle' })
  const key = useIdempotencyKey(state)
  const router = useRouter()
  const answered = useRef<TransferState<Out> | null>(null)

  useEffect(() => {
    if (state.status !== 'ok' || answered.current === state) return
    answered.current = state
    router.refresh()
  }, [state, router])

  if (confirmation.reader !== 'holder' || confirmation.state !== 'pending') return null
  const reasonId = `decline-reason-${sliceId}`

  return (
    <form action={action} className="flex flex-col gap-2" data-decline-transfer={sliceId}>
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="sliceId" value={sliceId} />
      {state.status === 'refused' ? (
        <Refusal
          code={state.code}
          rule={state.rule}
          message={x.has(`reason.${state.code}`) ? x(`reason.${state.code}` as 'reason.buyer_confirmation_pending') : undefined}
          auditId={state.ref}
          labels={{ label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }}
        />
      ) : null}
      {state.status === 'error' ? (
        <p role="alert" className="m-0 text-footnote text-destructive">
          {x('action.error')}
        </p>
      ) : null}
      <ConfirmSubmit
        tone="critical"
        testId="decline-transfer-trigger"
        labels={{ title: x('buyerConfirm.decline.title'), consequence: x('buyerConfirm.decline.consequence'), trigger: x('buyerConfirm.decline.trigger'), cancel }}
      >
        <div className="flex w-full flex-col gap-1.5">
          <Label htmlFor={reasonId} className="text-footnote font-normal text-muted-foreground">
            {x('buyerConfirm.decline.reason')}
          </Label>
          <Select name="reason">
            <SelectTrigger id={reasonId} className="w-[240px]" data-testid="decline-transfer-reason">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DECLINE_REASONS.map((r) => (
                <SelectItem key={r} value={r}>
                  {x(`buyerConfirm.decline.reasons.${r}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button type="submit" disabled={pending} data-testid="decline-transfer-submit">
          {pending ? x('action.submitting') : x('buyerConfirm.decline.confirm')}
        </Button>
      </ConfirmSubmit>
    </form>
  )
}
