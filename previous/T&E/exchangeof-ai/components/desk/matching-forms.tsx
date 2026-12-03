'use client'
/* The match, one per ready buyer, as the transfer sheet draws it at its match step (Wave 5, W5-L2,
   26 Sep 2026; w5-staff-lists.md §5.2).

   A buyer row carries one button, "Match" — filled on the first ready buyer, outline on the rest —
   and nothing else. Pressing it opens the question over that row: "Match Buyer 1 Ltd?", what
   happens next (the buyer is told, the provider is asked; or, when this buyer confirms first, that
   it confirms price and units before the provider is asked), and INSIDE it the units and the
   agreed price with the real submit (a controlled <ConfirmSubmit>, D-S3). One question is open at
   a time within a row; Cancel closes it. The price and the units are decimal strings to the
   action (rule 3), and each input keeps its translated name — a placeholder is not one. */
import { useState } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Button } from '@/components/ui/button'
import { createMatchAction } from '@/lib/actions/desk/matching'
import { fieldValue } from './action-state'
import { DeskForm, SubmitButton, type DeskFormLabels } from './desk-form'

type L = DeskFormLabels & { submitting: string; cancel: string }

const box = 'r border border-border bg-background px-2 py-1 text-footnote transition-colors hover:border-border'

export function MatchBuyerForm({
  listingId,
  buyerTenantId,
  first,
  labels,
  doneHref,
}: {
  listingId: string
  buyerTenantId: string
  /** The first ready buyer carries the sheet's one filled button. */
  first: boolean
  labels: L & { match: string; confirmTitle: string; confirmConsequence: string; units: string; agreedPrice: string }
  doneHref: string
}) {
  const [asking, setAsking] = useState(false)
  return (
    <DeskForm action={createMatchAction} hidden={{ listingId, buyerTenantId }} labels={labels} doneHref={doneHref}>
      {(state) => (
        <>
          {!asking ? (
            <Button type="button" variant={first ? 'default' : 'outline'} size="sm" className="self-end" data-match-buyer={buyerTenantId} onClick={() => setAsking(true)}>
              {labels.match}
            </Button>
          ) : null}
          <ConfirmSubmit
            tone="default"
            open={asking}
            onCancel={() => setAsking(false)}
            labels={{ title: labels.confirmTitle, consequence: labels.confirmConsequence, trigger: labels.match, cancel: labels.cancel }}
          >
            <input name="units" inputMode="decimal" required defaultValue={fieldValue(state, 'units')} aria-label={labels.units} placeholder={labels.units} className={`${box} w-28`} />
            <input name="pricePerUnit" inputMode="decimal" required defaultValue={fieldValue(state, 'pricePerUnit')} aria-label={labels.agreedPrice} placeholder={labels.agreedPrice} className={`${box} w-40`} />
            <SubmitButton label={labels.match} pendingLabel={labels.submitting} size="sm" />
          </ConfirmSubmit>
        </>
      )}
    </DeskForm>
  )
}
