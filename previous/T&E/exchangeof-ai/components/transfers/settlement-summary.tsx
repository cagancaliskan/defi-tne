/* <SettlementSummary> — the money, and only the money that moved (Invariant 2; 20 §6).
   Transfer price per unit (amber once settled: a transacted price), who pays and who
   receives, when the funds were collected, the payout deadline, the first-payout hold, the
   payout — the whole amount, never netted — or the refund, what still blocks the payout,
   and the T&E fee on its own line with its own invoice in the party's currency (TRY with a
   USD reference for a TR-resident party). Read-only. Server component.

   Wave C: a named title, the shared fact rows, and the fee block as a named sub-region rather
   than an h4 floating over a second bare grid. Round 4 · Part 1 (lane Y): an unboxed section
   (the `.pnl` box it used to draw is retired, §1.3 — the rows carry their own rules and the
   sheet's fold already frames it) and <KeyValueList> for the rows; `data-transfers` stays on
   this section.

   WORDS, NOT CODES (Wave 1 quiet pass, 24 Sep 2026): who pays and each invoice's side are
   words ("Buyer", "Seller", "Provider"; the code in `data-side`), and the invoice number is
   plain text — it is a number the reader quotes, not a code to decode.

   UNDER REVIEW IS A SENTENCE, NOT A REFUSAL (SECURITY-R1 SEC-008, 25 Sep 2026). A customer
   reading its own payout's blockers meets `payout_under_review` in place of a halt, a
   reconciliation break or a suspended party (lib/queries/transfers/slice.ts
   `blockersForCustomer`). It is not a rule the reader broke and there is nothing to quote
   back, so it is not drawn as a <Refusal> — no tinted box, no Details fold carrying a code
   and a rule citation, no "this refusal is recorded" line. It is the one plain sentence,
   and the code rides in `data-blocker`. Every other blocker is still a <Refusal>.

   The transfer amount is a level, not a movement: no "+" (ADR-0008; W1 closing gate). */
import { getTranslations } from 'next-intl/server'
import { Figure } from '@/components/figure/figure'
import { Money } from '@/components/figure/money'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { KeyValueList, type KeyValueItem } from '@/components/app/key-value-list'
import { Refusal } from '@/components/app/refusal'
import { corpusRule } from '@/lib/actions/lifecycle/types'
import type { Currency } from '@/lib/fmt/fmt-v0'
import type { SettlementView } from '@/lib/queries/transfers/slice'
import { settlementTone } from '@/components/figure/state-groups'
import { perUnit, reasonValues } from './labels'

/** The one neutral word a customer reads for a payout held for a reason it is not told. */
const UNDER_REVIEW = 'payout_under_review'

export async function SettlementSummary({ view, sign, methodHref }: { view: SettlementView | null; sign?: React.ReactNode; methodHref: string }) {
  const t = await getTranslations('transfers')
  const c = await getTranslations('common')
  if (!view) return null
  /** A party's side in words; a side with no word yet shows as its code. */
  const sideWord = (side: string) => (t.has(`settlement.side.${side}` as never) ? t(`settlement.side.${side}` as never) : side)
  const currency = view.currency as Currency
  const settled = ['settled', 'printed'].includes(view.sliceState)
  /* The facts, in the order a payout reads: what moved, who pays, when, and what it paid. */
  const rows: KeyValueItem[] = []
  if (view.transferAmount) {
    rows.push({ label: t('settlement.transfer'), value: <Money v={view.transferAmount} currency={currency} usdRef={view.usdRef ?? undefined} /> })
    rows.push({
      label: t(view.payerIsBuyer ? 'settlement.payer' : 'settlement.payee'),
      value: <span data-side={view.payerIsBuyer ? 'buyer' : 'seller'}>{sideWord(view.payerIsBuyer ? 'buyer' : 'seller')}</span>,
    })
    rows.push({ label: t('settlement.collectedAt'), value: view.fundsCollectedAt ? <Stamp iso={view.fundsCollectedAt} /> : '—' })
    rows.push({ label: t('settlement.deadline'), value: view.payoutDeadline ? <Stamp iso={view.payoutDeadline} /> : '—' })
    if (view.holdUntil) rows.push({ label: t('settlement.holdUntil'), value: <Stamp iso={view.holdUntil} /> })
    if (view.payoutAt) {
      rows.push({ label: t('settlement.payoutAt'), value: <Stamp iso={view.payoutAt} /> })
      rows.push({ label: t('settlement.payoutAmount'), value: <Money v={view.payoutAmount} currency={currency} /> })
    }
    if (view.refundedAt) rows.push({ label: t('settlement.refundedAt'), value: <Stamp iso={view.refundedAt} /> })
  }
  const feeRows: KeyValueItem[] = []
  if (view.fee) {
    const feeCurrency = view.fee.currency as Currency
    if (view.readerSide !== 'buyer') feeRows.push({ label: t('settlement.sellerFee'), value: <Money v={view.fee.sellerFee} currency={feeCurrency} /> })
    if (view.readerSide !== 'seller') feeRows.push({ label: t('settlement.buyerFee'), value: <Money v={view.fee.buyerFee} currency={feeCurrency} /> })
    if (view.readerSide !== 'buyer' && view.fee.waived && view.fee.wouldHaveBeen) feeRows.push({ label: t('settlement.waived'), value: <Money v={view.fee.wouldHaveBeen} currency={feeCurrency} /> })
  }
  return (
    <section data-transfers="settlement" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h3>{t('settlement.title')}</h3>
        {view.state && <StateChip code={view.state} gloss={t(`state.${view.state}`)} tone={settlementTone(view.state)} />}
      </div>
      {view.pricePerUnit !== null && (
        <Figure
          where="transfers:settlement:price"
          o={{
            value: view.pricePerUnit,
            unit: perUnit(view.unit, view.currency),
            decimals: 2,
            observedAt: view.observedAt,
            quality: 'measured',
            sourceKind: settled ? 'transacted' : 'quote',
            ...(settled ? { n: 1 } : {}),
            method: '#corridor',
          }}
          labels={{ n: t('settlement.pricePerUnit') }}
          methodHref={methodHref}
        />
      )}
      {!view.transferAmount ? <p className="m-0 text-muted-foreground">{t('settlement.none')}</p> : <KeyValueList dense items={rows} />}
      {view.blockers.length > 0 && (
        <div className="mt-1 grid gap-2">
          <h4 className="m-0">{t('settlement.blockers')}</h4>
          {view.blockers.map((code) =>
            code === UNDER_REVIEW ? (
              <p key={code} data-blocker={code} className="m-0 text-footnote">
                {t(`reason.${UNDER_REVIEW}`)}
              </p>
            ) : (
              <Refusal
                key={code}
                code={code}
                rule={corpusRule(code)}
                message={t(`reason.${code}`, reasonValues(code))}
                labels={{ label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }}
              />
            ),
          )}
        </div>
      )}
      {view.fee && (
        <div className="mt-2 flex flex-col gap-2 border-t border-border pt-3">
          <h4>{t('settlement.fees')}</h4>
          <KeyValueList dense items={feeRows} />
          {view.invoices.length === 0 ? (
            <p className="m-0 text-muted-foreground">{t('settlement.noInvoice')}</p>
          ) : (
            <ul className="m-0 list-none p-0">
              {view.invoices.map((i) => (
                <li key={i.side} className="flex flex-wrap items-baseline gap-3 border-b border-border py-1.5 last:border-b-0">
                  <span data-side={i.side}>{sideWord(i.side)}</span>
                  <span>
                    {t('settlement.invoice')} {i.number ?? '—'}
                  </span>
                  <Money v={i.amount} currency={i.currency as Currency} usdRef={i.usdRef ?? undefined} />
                  <Stamp iso={i.issuedAt} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {sign && settled && <div className="mt-1">{sign}</div>}
    </section>
  )
}
