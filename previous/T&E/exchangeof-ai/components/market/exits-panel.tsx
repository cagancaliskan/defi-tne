/* <ExitsPanel> — only the exits `domain/lifecycle` allows from the current state, each with
   its money consequence (20 §3 table of exits). Nothing else is offered, and after
   `executed` the panel says there is no exit — there is no reversal at the provider, so
   there is none here.

   The seller's own exit is withdraw: free from `listed`; from `matched` the [EST] buyer's
   documented costs (a `fee_schedule` row, ADR-18) are shown and must be confirmed before
   the action writes anything. Every other exit is shown with who takes it, not as a button.

   Wave C: the box gained a header bar, so "Exits" reads as the name of a module rather than
   the first line inside it. Since Round 4 · Part 1 (lane Y) the box is gone (the `.pnl` shim is
   retired, §1.3: the rows carry their own rules) and the title is the module's first line; not
   a <Panel> because `data-testid="exits-panel"` has to stay on this section.

   THE QUIET PASS (Wave 1, 24 Sep 2026). Each row led with its `kind` as a code — `listing` or
   `slice` — and `legalExits()` returns exits of ONE kind at a time (the slice's when there is
   a slice, the listing's otherwise), so the word was the same on every row: a constant column
   says nothing. It rides in `data-kind`. The buyer's costs lost the uppercase mono provenance
   box beside the amount — no provenance mark beside a number (CLAUDE.md rule 1); the tag is
   in `data-provenance-tag` and the words after the amount say where the amount comes from.

   NOT FINAL (W1 closing gate V2-F4, 25 Sep 2026). An [EST] amount is a founder input that is
   not settled yet, and that one fact is said the way every other unsettled number says it:
   <NotFinal> ("Not final", `common.figure.founderInput`) after the amount — a word, not a
   box. The words after it (`exits.costsTag`) say only where the amount comes from; the
   interim "not final" they carried is gone from them. */
'use client'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { NotFinal } from '@/components/figure/figure'
import { Money } from '@/components/figure/money'
import { StateChip } from '@/components/figure/state-chip'
import { withdrawListingAction } from '@/lib/actions/market-seller/listing'
import { countersignAction } from '@/lib/actions/market-seller/signatures'
import type { LegalExit } from '@/lib/actions/market-seller/rules'
import { Confirm, MarketBanner, MarketForm, MarketSubmit, confirmError, type BannerLabels } from './listing-wizard'

export type ExitsLabels = {
  title: string
  none: string
  final: string
  money: Record<string, string>
  gloss: Record<string, string>
  withdraw: string
  /** The confirming submit's words, when they differ from the trigger's ("Withdraw this
   *  offer…" asks, "Withdraw offer" answers — AM-W2-11). Defaults to `withdraw`. */
  withdrawConfirm?: string
  withdrawing: string
  /** The confirmation step: what withdrawing does and what cannot be undone. */
  confirmTitle: string
  confirmConsequence: string
  cancel: string
  costsTitle: string
  costsConfirm: string
  costsTag: string
  /** `common.figure.founderInput` — "Not final", after an [EST] amount. */
  notFinal: string
  banner: BannerLabels
}

export function ExitsPanel({
  listingId,
  exits,
  final,
  canWithdraw,
  buyerCosts,
  labels,
  bare = false,
}: {
  listingId: string
  exits: LegalExit[]
  final: boolean
  canWithdraw: boolean
  buyerCosts: { amount: string; currency: 'USD'; provenanceTag: string } | null
  labels: ExitsLabels
  /** Inside the transfer sheet's More fold (W2-L5): no panel frame and no title bar — the
   *  fold's summary names it. The test ids are the same. */
  bare?: boolean
}) {
  const withdraw = exits.find((e) => e.sellerAction && e.to === 'withdrawn') ?? null
  return (
    <section className="flex flex-col gap-3" data-testid="exits-panel" aria-labelledby={bare ? undefined : 'exits-title'} aria-label={bare ? labels.title : undefined}>
      {bare ? null : <h3 id="exits-title">{labels.title}</h3>}
      <div>
      {final ? <p className="m-0 text-footnote" data-testid="no-exit-after-executed">{labels.final}</p> : null}
      {!final && exits.length === 0 ? <p className="m-0 text-footnote text-muted-foreground">{labels.none}</p> : null}
      {exits.length > 0 ? (
        <ul className="m-0 mb-3 list-none p-0">
          {exits.map((e) => (
            <li key={`${e.kind}-${e.to}`} className="flex flex-wrap items-baseline gap-3 border-b border-border py-2 last:border-b-0" data-testid={`exit-${e.kind}-${e.to}`} data-kind={e.kind}>
              <StateChip code={e.to} gloss={labels.gloss[`${e.kind}:${e.to}`] ?? e.to} />
              <span className="text-footnote">{labels.money[e.money] ?? e.money}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {withdraw && canWithdraw ? (
        <MarketForm action={withdrawListingAction} hidden={{ listingId }} testId="withdraw-form">
          {(state) => (
            <>
              <MarketBanner state={state} labels={labels.banner} />
              {withdraw.kind === 'slice' && buyerCosts ? (
                <div className="mb-3" data-testid="buyer-costs">
                  <p className="m-0 mb-1 text-footnote" data-provenance-tag={buyerCosts.provenanceTag}>
                    {labels.costsTitle} <Money v={buyerCosts.amount} currency={buyerCosts.currency} decimals={2} />{' '}
                    {buyerCosts.provenanceTag === 'EST' ? (
                      <>
                        <NotFinal label={labels.notFinal} />{' '}
                      </>
                    ) : null}
                    <span className="text-caption text-muted-foreground">{labels.costsTag}</span>
                  </p>
                  <Confirm name="confirmCosts" label={labels.costsConfirm} error={confirmError(state, labels.banner, 'confirmCosts')} testId="confirm-costs" />
                </div>
              ) : null}
              {/* Withdrawing was one click with nothing between it and the audit row. A
                  listing does not come back: re-offering the slice is a new listing from
                  step one, and from `matched` it costs the seller the buyer's documented
                  costs. The step says so before the button appears. */}
              <ConfirmSubmit
                testId="ask-withdraw"
                labels={{ title: labels.confirmTitle, consequence: labels.confirmConsequence, trigger: labels.withdraw, cancel: labels.cancel }}
              >
                <MarketSubmit label={labels.withdrawConfirm ?? labels.withdraw} pendingLabel={labels.withdrawing} testId="submit-withdraw" />
              </ConfirmSubmit>
            </>
          )}
        </MarketForm>
      ) : null}
      </div>
    </section>
  )
}

/** Sign or countersign one envelope (critic C17: the click is the event). Lives beside the
 *  withdraw form because both are single-intent confirmations. `variant="default"` on the
 *  document page, where it is the page's one filled button, after the bytes (W2-L5). */
export function CountersignButton({
  envelopeId,
  labels,
  variant = 'outline',
}: {
  envelopeId: string
  labels: { submit: string; submitting: string; banner: BannerLabels }
  variant?: 'default' | 'outline'
}) {
  return (
    <MarketForm action={countersignAction} hidden={{ envelopeId }} testId={`countersign-${envelopeId}`}>
      {(state) => (
        <>
          <MarketBanner state={state} labels={labels.banner} />
          <MarketSubmit label={labels.submit} pendingLabel={labels.submitting} variant={variant} testId="submit-countersign" />
        </>
      )}
    </MarketForm>
  )
}
