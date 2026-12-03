/* <BuySheetForm> — the "Before you buy" sheet's ONE form (Round 3 · Stage 5, lane B). It lived in
   components/market/bid-button.tsx beside `BidButton`, the inline bid/lift whose `row` and `ticket`
   layouts the workspace and /market/browse once drew; neither has a caller since the sheets took
   over (M4, 23 Sep 2026), so BidButton was deleted (debt 40, Round 4 · Part 2) and this file kept
   only the sheet.

   The sheet is ONE submit to `buyAction` (lib/actions/market-buyer/buy.ts) that takes the missing
   steps (payment method, own-use pledge, confidentiality agreement) and lifts the offer. What it
   keeps from the W2-L5 sheet layout (BUILD-SPEC §3.5, AM-W2-9, AM-W2-12): the Units field;
   "Total for {units} {unit}" in the sheet's footer, outside the scroll area (<SheetFooter>), beside
   [Buy] — units × the total per unit with the server's own function (lib/fmt/total.ts `totalFor`),
   so the amount next to Buy is the amount for the units typed; `expectedAsk` and `maxTotal`
   (SEC-026: the lift binds at the ask that was on the screen, never at whatever the ask is when the
   click lands — units × the ask shown, rounded up, `maxTotalFor`; `createMatch` refuses
   `ask_changed` when the seller moved it in between); the button naming its form (`form=`), because
   the footer is not inside it; on `ok` the sheet becomes the new transfer's sheet. Every catalog
   checkout searched for it (21st.dev "checkout sheet", "one-step checkout": #7053 Checkout Form,
   #36084 Checkout Summary, #8339, #109, #25010, #26142) is a card of fixed sections with
   integer-cent money; the shape taken from them is #7053's sections-then-footer-total and #36084's
   rule that an amount not known yet is said in words, never a false zero (a total the agreement
   still withholds). Hand-written in the house components for the money and the tick.

   ONE PRESS (walk loop 2, E5). The press takes every missing step and then buys; the button says
   so — the page passes "Agree and buy" while a pledge or the agreement is in the sheet
   (`buyButtonOf`), "Buy" otherwise. A REFUSAL KEEPS WHAT WAS TYPED: React 19 resets a
   `<form action>` after its action returns, which emptied the card's last digits and put the brand
   back to its default under the refusal. The form's submit handler dispatches the action itself,
   inside a transition, so there is no reset; the units and the ticks are state and survive the
   re-read too.

   THE CARD STEP IS A HOP (Round 4 · Part 3, lane L3b). The payment method is added on the
   PROCESSOR's own page: the section is a sentence and a plain anchor to `/go/payment-method?id=<offer>`
   (components/market/vendor-door.tsx), and `/back/payment-method` lands on this sheet again. No card
   digits are typed here any more, and the press never takes the payment method: `buyAction` refuses
   `payment_method_missing` while it is missing.

   THE KEY ROTATES ON RESULT IDENTITY (components/market/idempotency.ts): refused → refused rotates,
   which the status compare it replaced did not. ⌘↵ / Ctrl↵ submits from any field. */
'use client'

import { Fragment, startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useRouter } from '@/i18n/navigation'
import { withQuery } from '@/lib/routes'
import { buyAction } from '@/lib/actions/market-buyer/buy'
import { isMarketBuyerRefusalCode, marketBuyerRefusalRule } from '@/components/market/refusals'
import { IDLE, fieldError, type MarketBuyerState } from '@/components/market/action-state'
import { submitOnCommandEnter, useIdempotencyKey } from '@/components/market/idempotency'
import { ActTick, useActTick } from '@/components/market/act-tick'
import { Fold } from '@/components/app/fold'
import { Refusal } from '@/components/app/refusal'
import { SheetFooter } from '@/components/app/route-sheet'
import { Money } from '@/components/figure/money'
import { Rate } from '@/components/figure/rate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { VendorDoor } from '@/components/market/vendor-door'
import { Label } from '@/components/ui/label'
import type { Currency, Unit } from '@/lib/fmt/fmt-v0'
import { maxTotalFor, totalFor } from '@/lib/fmt/total'

/** The Buy sheet's footer total: the total per unit it follows, and how to word and format it. */
export type SheetTotal = {
  /** The offer's total per unit (price + provider billing + buyer fee), a decimal string — or
   *  null while the confidentiality agreement withholds it (then `pending` is said instead). */
  perUnit: string | null
  /** Said in place of the amount while `perUnit` is null ("Shown after the agreement"). */
  pending: string
  currency: Currency
  /** "Total for {units} {unit}" — `market-buyer.buy.confirm.totalFor`, unfilled. */
  template: string
  /** The Units field's number format (lib/queries/market-seller/observations quantityUnit). */
  unitsUnit: Unit
  unitsDecimals: number
  /** The instrument unit as a word ("PTU-month"); empty for a dollar-denominated instrument. */
  unitWord: string
  /** While the agreement withholds `perUnit` (walk loop 3): the bound the sheet can say before
   *  the press — the list rate per unit the offer's corridor was computed on, in the settlement
   *  currency, and "You pay at most {total} ({units} × the {rate} list rate)." Absent: `pending`. */
  ceiling?: { listRate: string; template: string; rateDecimals: number }
}

/* ── the "Before you buy" sheet (Round 3 · Stage 5) ─────────────────────────────────────── */

/** One missing step, drawn as a short section above the units. The server decides which are
 *  missing (lib/queries/market-buyer/eligibility.ts `buySheetSteps`) and words them. */
export type BuySheetSection =
  | {
      kind: 'payment_method'
      title: string
      /** One sentence: why, or — a method on file the processor declined — which one and what to do. */
      why: ReactNode
      /** Round 4 · Part 3 (lane L3b): the processor's own page — a plain anchor to
       *  `/go/payment-method?id=<offer>` (components/market/vendor-door.tsx), out and back to this sheet. The method
       *  is never typed here; the sheet re-reads with this section gone once the processor holds one. */
      door: { href: string; label: string; hop: string }
    }
  | {
      kind: 'pledge' | 'nda'
      title: string
      /** The tick's words: "I sign this pledge for {company}." */
      tick: string
      /** The full legal text, read where it is (R27), shown in a closed fold. */
      body: string
      /** "Signing as {name}, {role}, for {org}." */
      signingAs: string
    }

export type BuySheetLabels = {
  readText: string
  tickFirst: string
  units: string
  unitsHint: string
  /** Under the fixed units of an indivisible offer: "This offer is sold whole." */
  unitsWhole: string
  invalidUnits: string
  submit: string
  submitting: string
  done: string
  refusal: { label: string; rule: string; audited: string }
  refusalRule: Record<string, string>
  fallback: string
}

/** The Buy sheet's ONE form: the missing steps, the units, the offer's summary lines, and — in the
 *  sheet's footer — the total for the units typed beside the one button, Buy. Posts to `buyAction`. */
export function BuySheetForm({
  listingId,
  expectedAsk,
  maxUnits,
  divisible = true,
  sections,
  lead,
  sheetTotal,
  sheetBase,
  locale,
  labels,
}: {
  listingId: string
  /** The posted ask the reader was shown, as the server's decimal string (SEC-026). */
  expectedAsk: string
  maxUnits: string
  /** False: the offer is sold whole (20 §2) — the units are the lot, stated and not editable, so
   *  no submit can take the card or the pledge and then be refused `mode_one_slice_only`. */
  divisible?: boolean
  sections: readonly BuySheetSection[]
  /** Server-rendered under the units: the summary lines and the consequence sentence. */
  lead: ReactNode
  sheetTotal: SheetTotal
  /** The workspace URL the sheet opens over; the transfer sheet opens on it after the buy. */
  sheetBase: string
  /** The language the sheet is read in: posted so the order is signed under these very words. */
  locale: 'en' | 'tr'
  labels: BuySheetLabels
}) {
  const [state, action, pending] = useActionState<MarketBuyerState, FormData>(buyAction, IDLE)
  const idBase = useId()
  const [typed, setUnits] = useState(maxUnits)
  // An indivisible offer is bought whole: the units are the lot the server sent, never typed.
  const units = divisible ? typed : maxUnits
  const router = useRouter()
  const answered = useRef<MarketBuyerState | null>(null)
  const key = useIdempotencyKey(state)
  const pledgeTick = useActTick()
  const ndaTick = useActTick()
  const has = (k: BuySheetSection['kind']) => sections.some((x) => x.kind === k)

  // `ok` with the new slice: the sheet becomes the transfer's (the existing navigation). Any other
  // answer re-reads the sheet: a refusal after an earlier step succeeded reopens it with fewer
  // sections — the steps the submit already took are on file, and the refusal stays said under them.
  useEffect(() => {
    if (state.status === 'idle' || answered.current === state) return
    answered.current = state
    if (state.status === 'ok' && state.ref) router.replace(withQuery(sheetBase, { sheet: 'transfer', id: state.ref }), { scroll: false })
    else router.refresh()
  }, [state, router, sheetBase])

  // The ticks guard the submit: an unticked act sends nothing and says so at its tick. A press
  // that passes is dispatched here, not by the form: React 19 resets a `<form action>` after the
  // action returns, and a refusal must find every value where the buyer left it (walk loop 2).
  const submit = (e: FormEvent<HTMLFormElement>) => {
    if (has('pledge') && !pledgeTick.ticked) pledgeTick.guard(e)
    else if (has('nda') && !ndaTick.ticked) ndaTick.guard(e)
    if (e.defaultPrevented) return
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    startTransition(() => action(data))
  }

  const bought = state.status === 'ok' && Boolean(state.ref)
  const unitsError = fieldError(state, 'units') ? labels.invalidUnits : undefined
  const hintId = `${idBase}-units-hint`
  const errorId = `${idBase}-units-error`
  const formId = `${idBase}-buy`
  const total = sheetTotal.perUnit === null ? null : totalFor(units, sheetTotal.perUnit)
  /** The field holds a units value the door would read (the same test `totalFor` makes). */
  const unitsRead = totalFor(units, '1') !== null
  const agreed = maxTotalFor(units, expectedAsk)
  const [before, after = ''] = sheetTotal.template.split('{units}')

  return (
    <>
      <form id={formId} action={action} onSubmit={submit} onKeyDown={submitOnCommandEnter} className="flex flex-col gap-5" data-lift-form={listingId} data-buy-form="">
        {sections.map((x) =>
          x.kind === 'payment_method' ? (
            <section key={x.kind} data-buy-step="pay" aria-labelledby={`${idBase}-pay`} className="flex flex-col gap-3 border-t pt-4">
              <h3 id={`${idBase}-pay`} className="m-0 text-callout font-medium">
                {x.title}
              </h3>
              <p className="m-0 max-w-[60ch] text-footnote text-muted-foreground">{x.why}</p>
              <p className="m-0 max-w-[60ch] text-footnote text-muted-foreground">{x.door.hop}</p>
              <div>
                <VendorDoor href={x.door.href} purpose="payment-method">
                  {x.door.label}
                </VendorDoor>
              </div>
            </section>
          ) : (
            <section key={x.kind} data-buy-step={x.kind} data-legal-act={x.kind} aria-labelledby={`${idBase}-${x.kind}`} className="flex flex-col gap-2 border-t pt-4">
              <h3 id={`${idBase}-${x.kind}`} className="m-0 text-callout font-medium">
                {x.title}
              </h3>
              <Fold name={`text-${x.kind}`} summary={labels.readText}>
                <p className="m-0 max-w-[68ch] text-body">{x.body}</p>
              </Fold>
              <p className="m-0 text-footnote text-muted-foreground" data-signing-as="">
                {x.signingAs}
              </p>
              <ActTick
                label={x.tick}
                tickFirst={labels.tickFirst}
                tick={x.kind === 'pledge' ? pledgeTick : ndaTick}
                testId={x.kind === 'pledge' ? 'confirm-mirror_intermediation_ban' : 'confirm-nda'}
              />
              {(x.kind === 'pledge' ? pledgeTick : ndaTick).ticked ? <input type="hidden" name={x.kind} value="yes" /> : null}
            </section>
          ),
        )}

        <div className={`flex max-w-[280px] flex-col gap-1.5 ${sections.length > 0 ? 'border-t pt-4' : ''}`}>
          <Label htmlFor={`${idBase}-units`} className="text-footnote font-medium">
            {labels.units}
          </Label>
          <Input
            id={`${idBase}-units`}
            name="units"
            inputMode="decimal"
            autoComplete="off"
            value={units}
            onChange={divisible ? (e) => setUnits(e.target.value) : undefined}
            readOnly={!divisible}
            aria-invalid={unitsError ? true : undefined}
            aria-describedby={[hintId, unitsError ? errorId : null].filter(Boolean).join(' ')}
            className="text-right tabular-nums"
            data-testid="buy-units"
            data-units-fixed={divisible ? undefined : ''}
          />
          <p id={hintId} className="m-0 text-caption text-muted-foreground">
            {divisible ? labels.unitsHint : labels.unitsWhole}
          </p>
          {unitsError ? (
            <p id={errorId} role="alert" className="m-0 text-caption text-destructive">
              {unitsError}
            </p>
          ) : null}
        </div>
        {lead}
        <input type="hidden" name="listingId" value={listingId} />
        <input type="hidden" name="expectedAsk" value={expectedAsk} />
        {agreed ? <input type="hidden" name="maxTotal" value={agreed} /> : null}
        <input type="hidden" name="idempotencyKey" value={key} />
        <input type="hidden" name="locale" value={locale} />
        <div data-ticket-outcome>
          {bought ? (
            <p role="status" className="m-0 text-footnote text-foreground">
              {labels.done}
            </p>
          ) : null}
          {state.status === 'refused' ? (
            <Refusal
              code={state.code}
              rule={isMarketBuyerRefusalCode(state.code) ? marketBuyerRefusalRule(state.code) : ''}
              message={labels.refusalRule[state.code] ?? labels.fallback}
              auditId={state.ref}
              labels={labels.refusal}
            />
          ) : null}
          {state.status === 'error' ? (
            <p role="alert" className="m-0 text-footnote text-destructive">
              {labels.fallback}
            </p>
          ) : null}
        </div>
      </form>
      {/* After the buy there is nothing left to press: the navigation is in flight, and a second
          press would be a second lift. */}
      {bought ? null : (
        <SheetFooter>
          <div className="flex w-full items-center justify-between gap-3" data-buy-footer="">
            {sheetTotal.perUnit === null && sheetTotal.ceiling ? (
              <p className="m-0 min-w-0 max-w-[60ch] text-footnote" data-buy-ceiling="">
                {fill(sheetTotal.ceiling.template, {
                  total: (
                    <span data-figure="market:sheet:buy:ceiling" className="text-body font-semibold">
                      <Money v={totalFor(units, sheetTotal.ceiling.listRate)} currency={sheetTotal.currency} decimals={2} />
                    </span>
                  ),
                  units: <Rate v={unitsRead ? units.trim() : null} unit={sheetTotal.unitsUnit} decimals={sheetTotal.unitsDecimals} />,
                  rate: <Money v={sheetTotal.ceiling.listRate} currency={sheetTotal.currency} decimals={sheetTotal.ceiling.rateDecimals} />,
                })}
              </p>
            ) : (
            <p className="m-0 flex min-w-0 flex-wrap items-baseline gap-x-2 text-footnote">
              <span className="text-muted-foreground">
                {before}
                {/* Only a value the door would read is formatted; anything else is the em dash. */}
                <Rate v={unitsRead ? units.trim() : null} unit={sheetTotal.unitsUnit} decimals={sheetTotal.unitsDecimals} />
                {after.replace('{unit}', sheetTotal.unitWord)}
              </span>
              {sheetTotal.perUnit === null ? (
                <span data-buy-total-pending="" className="text-footnote text-muted-foreground">
                  {sheetTotal.pending}
                </span>
              ) : (
                <span data-figure="market:sheet:buy:total" className="text-body font-semibold">
                  <Money v={total} currency={sheetTotal.currency} decimals={2} />
                </span>
              )}
            </p>
            )}
            <Button type="submit" form={formId} size="lg" disabled={pending} aria-busy={pending} data-testid="buy-submit">
              {pending ? labels.submitting : labels.submit}
            </Button>
          </div>
        </SheetFooter>
      )}
    </>
  )
}

/** A sentence from the locale with `{name}` placeholders filled by nodes (the numbers stay
 *  <Money>/<Rate>; the words around them stay the locale's). An unknown name is left as written. */
function fill(template: string, nodes: Record<string, ReactNode>): ReactNode {
  return template.split(/(\{\w+\})/).map((part, i) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1]
    return name !== undefined && name in nodes ? <Fragment key={i}>{nodes[name]}</Fragment> : part
  })
}
