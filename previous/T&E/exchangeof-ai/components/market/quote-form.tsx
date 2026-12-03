/* <QuoteForm> — a seller's signed price per unit on a Mode 2 request (20 §4), and
   <AskForm> — the Mode 3 ask on a listed listing (20 §2). Both prices are SIGNED: a
   negative price means the seller pays the buyer to assume the obligation (20 §5 "the
   sign"). The quote binds for 48 hours from reveal (ADR-12); the ask is re-screened on
   every edit (20 §5 limit i). Client components.

   ONE LAYOUT: the request sheet's (W2-L5). The `page` layout (/market/quotes) and the `ticket`
   layout (the workspace ticket) had no caller after M4 (23 Sep 2026); both were deleted with
   debt 40 (Round 4 · Part 2), and the hash pins that held them went with them. The price, units
   and tick sit in the sheet's flow, directly under the sentence that says what the seller can do
   (DESIGN-DIRECTION §0.4), no ticket padding. Round 4 (polish §1.9, 11 Oct 2026): the one button
   is the sheet's act, so it is drawn in the sheet's footer (<SheetFooter>, a portal; `form=`
   names this form) — in place when the sheet has no footer strip. The two fields are one numeric
   pair (`grid-cols-2`) in the house form width (`max-w-[28rem]`). Numbers are sans tabular
   figures (AM-W1-1), never monospace. ⌘↵ / Ctrl↵ submits from any field.

   The idempotency key needs no fix here: <MarketForm> (listing-wizard.tsx) already rotates
   on result identity (`state !== answered`), which is the rule components/market/
   idempotency.ts states for the forms that did not. */
'use client'

import type { ReactNode } from 'react'

import { SheetFooter } from '@/components/app/route-sheet'
import { Input } from '@/components/ui/input'
import { updateAskAction } from '@/lib/actions/market-seller/listing'
import { submitQuoteAction } from '@/lib/actions/market-seller/quotes'
import { submitOnCommandEnter } from './idempotency'
import { Confirm, FieldBlock, MarketBanner, MarketForm, MarketSubmit, confirmError, type BannerLabels } from './listing-wizard'

export type PriceFormLabels = { submit: string; submitting: string; banner: BannerLabels; price: string; priceHint: string; units?: string; unitsHint?: string; confirm?: string }

export function QuoteForm({
  rfqId,
  defaults,
  labels,
  lead,
}: {
  rfqId: string
  defaults: { price?: string; units?: string }
  labels: PriceFormLabels
  /** Server-rendered content above the fields — the request's facts. */
  lead?: ReactNode
}) {
  return (
    <MarketForm action={submitQuoteAction} hidden={{ rfqId }} testId={`quote-form-${rfqId}`} className="flex flex-col">
      {(state, extras) => (
        <div onKeyDown={submitOnCommandEnter} className="flex flex-col">
          {lead ? <div className="mb-3 flex flex-col gap-3">{lead}</div> : null}
          <div className="grid w-full max-w-[28rem] grid-cols-2 gap-x-3">
            <FieldBlock id={`price-${rfqId}`} label={labels.price} hint={labels.priceHint} error={state.status === 'invalid' ? state.fields.pricePerUnit : undefined}>
              <Input id={`price-${rfqId}`} name="pricePerUnit" inputMode="decimal" autoComplete="off" defaultValue={defaults.price} className="text-right tabular-nums" data-testid="quote-price" />
            </FieldBlock>
            <FieldBlock id={`units-${rfqId}`} label={labels.units ?? ''} hint={labels.unitsHint} error={state.status === 'invalid' ? state.fields.units : undefined}>
              <Input id={`units-${rfqId}`} name="units" inputMode="decimal" autoComplete="off" defaultValue={defaults.units} className="text-right tabular-nums" data-testid="quote-units" />
            </FieldBlock>
          </div>
          <Confirm label={labels.confirm ?? ''} error={confirmError(state, labels.banner)} testId="confirm-quote" />
          <div data-ticket-outcome className="*:mb-3">
            <MarketBanner state={state} labels={labels.banner} />
          </div>
          <SheetFooter>
            <MarketSubmit label={labels.submit} pendingLabel={labels.submitting} testId="submit-quote" form={extras.formId} />
          </SheetFooter>
        </div>
      )}
    </MarketForm>
  )
}

export function AskForm({ listingId, defaultAsk, labels }: { listingId: string; defaultAsk?: string; labels: PriceFormLabels }) {
  return (
    <MarketForm action={updateAskAction} hidden={{ listingId }} testId="ask-form" className="w-full max-w-[28rem]">
      {(state, extras) => (
        <>
          <MarketBanner state={state} labels={labels.banner} />
          <FieldBlock id="ask" label={labels.price} hint={labels.priceHint} error={state.status === 'invalid' ? state.fields.ask : undefined}>
            <Input id="ask" name="ask" inputMode="decimal" defaultValue={defaultAsk} className="text-right tabular-nums" />
          </FieldBlock>
          {/* Round 4 · polish §1.9: the transfer sheet's act, in its footer (in place without one). */}
          <SheetFooter>
            <MarketSubmit label={labels.submit} pendingLabel={labels.submitting} form={extras.formId} />
          </SheetFooter>
        </>
      )}
    </MarketForm>
  )
}
