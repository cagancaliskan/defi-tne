'use client'
/* The buyer-confirmation option's one row on Settings › People (founder decision 4, D4; J15;
   decisions/buyer-confirm.md §7.1; DESIGN-DIRECTION T5, AM-W2-16). The server half is
   ./buyer-confirmation-setting.tsx, which reads the saved state and every word.

   IT SHOWS ONLY SAVED STATE. A label, the saved state as words ("Off", "On · turned on by …"),
   and one outline `sm` button — "Turn on…" / "Turn off…" — that opens the house <ConfirmSubmit>
   in its controlled mode. No switch: a switch that flips before the server agrees shows a rule
   that does not exist (AM-W2-16). Only the server's answer changes the word: the action
   revalidates the page, which renders again from `market.buyer_confirmation_policy`.

   The change needs a fresh "Confirm it's you" (SEC-011, `requireStepUp` in the action): the
   refusal `step_up_required` carries its own sentence and the link to /account/confirm and back
   (<StateBanner>'s default). A refusal keeps the question open; an ok closes it and says "Saved."

   Hand-written glue over the stock `Button` and the house `ConfirmSubmit`/`AuthForm`, the same
   anatomy as the authority control (./authority-toggle.tsx). 21st.dev searched (25 Sep 2026):
   #28284 Item Action List and #28573 Basic Item are this row's pattern (title, description, one
   trailing action) and are composed from the stock anatomy rather than installed; #29860 Switch
   With Description is the switch AM-W2-16 rules out; #7913 Confirmation Button swaps in ✅/❌
   glyphs (rejected in BUILD-SPEC §3.5). */
import { useId, useState, type ReactNode } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Button } from '@/components/ui/button'
import { setBuyerConfirmationAction } from '@/lib/actions/transfers/buyer-confirmation'
import type { ActionState } from './action-state'
import { AuthForm } from './auth-form'
import { StateBanner, SubmitButton } from './form-parts'
import type { RefusalLabels } from './simple-forms'

export type BuyerConfirmationControlLabels = {
  /** "Confirm price and units before the provider is asked". */
  label: string
  /** "Turn on…" or "Turn off…". */
  trigger: string
  confirm: { title: string; consequence: string; submit: string; cancel: string }
  submitting: string
  /** The banner's sentences, keyed by the action's codes. */
  messages: Readonly<Record<string, string>> & { fallback: string }
  refusal: RefusalLabels
}

export function BuyerConfirmationControl({
  locale,
  required,
  state,
  labels,
}: {
  locale: 'en' | 'tr'
  /** The SAVED state: the button asks for the other one. */
  required: boolean
  /** The saved state as words (server-rendered, with its date). */
  state: ReactNode
  labels: BuyerConfirmationControlLabels
}) {
  return (
    <AuthForm action={setBuyerConfirmationAction} locale={locale} hidden={{ required: required ? 'off' : 'on' }}>
      {(result) => <Row required={required} state={state} labels={labels} result={result} />}
    </AuthForm>
  )
}

function Row({ required, state, labels, result }: { required: boolean; state: ReactNode; labels: BuyerConfirmationControlLabels; result: ActionState }) {
  const stateId = useId()
  const [open, setOpen] = useState(false)
  // An ok closes the question (the page re-renders with the new saved state); a refusal keeps it.
  // Adjusted while rendering, on the answer's arrival (react.dev, "Storing information from
  // previous renders") — never an effect that renders twice.
  const [seen, setSeen] = useState(result)
  if (result !== seen) {
    setSeen(result)
    if (result.status === 'ok') setOpen(false)
  }
  return (
    <div data-buyer-confirmation={required ? 'on' : 'off'} className="py-2.5">
      <StateBanner state={result} messages={labels.messages} refusalLabels={labels.refusal} />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <p className="m-0 text-body font-medium text-foreground">{labels.label}</p>
          <p id={stateId} data-buyer-confirmation-state={required ? 'on' : 'off'} className="m-0 max-w-[60ch] text-footnote text-muted-foreground">
            {state}
          </p>
        </div>
        {open ? null : (
          <Button type="button" variant="outline" size="sm" aria-describedby={stateId} data-testid="buyer-confirmation-trigger" onClick={() => setOpen(true)}>
            {labels.trigger}
          </Button>
        )}
      </div>
      <div className={open ? 'mt-2' : undefined}>
        <ConfirmSubmit
          open={open}
          onCancel={() => setOpen(false)}
          tone="default"
          labels={{ title: labels.confirm.title, consequence: labels.confirm.consequence, trigger: labels.trigger, cancel: labels.confirm.cancel }}
        >
          <SubmitButton label={labels.confirm.submit} pendingLabel={labels.submitting} full={false} />
        </ConfirmSubmit>
      </div>
    </div>
  )
}
