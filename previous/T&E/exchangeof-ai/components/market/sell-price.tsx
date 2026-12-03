/* WHAT THE SELLER'S PRICE MEANS — the server half (the transfer walk, Z9, 10 Oct 2026: "Nothing
   tells the seller what the number means. Zeynep's $120 became $270 to buyers").

   Two reads of `sellPreview` the Sell screen (app/[locale]/(customer)/market/transfers/new/
   _screens/sell.tsx) hands to its form and its summary, each built here so the screen stays a
   list of parts:

     sellBuyerSide  the buyer's side of the price, for <SellForm>'s `money.buyer`: the provider
                    bill the buyer takes over and the buyer fee (added to the typed price as the
                    seller types — "What the buyer pays"), the list rate it is compared with, and
                    the ceiling above which the client says "nobody buys" before the press and
                    `sellAction` refuses `price_outside_corridor` after it. The sentences that
                    carry a fixed number (the bill, the fee, the ceiling) are rendered here; the
                    figure that moves with the price is the client's. Walk loop 2 (S4) adds two
                    honest lines: the cheapest offer on the Market now, as its buyer pays it (one
                    <Figure>, `cheapestOfferNow`; absent when there is none), so the seller sees
                    what she competes with; and, when the ceiling is at or below zero (the
                    committed rate at or above the list rate), the one sentence saying a buyer
                    only gains if the seller pays them.
     sellPaidLine   "How it is paid": the commitment's entered term, or — while that term is "Not
                    entered yet" — the structure its kind gives (`sellStructureOf`), said out loud
                    ("— from the commitment kind (reserved throughput)") instead of stated as if
                    the commitment had said it.

   Server-only (next-intl/server). No numbers are computed here beyond reading the corridor's own
   facts: the arithmetic is domain/corridor's, through `corridorFor` (lib/queries/market-seller/
   sell.ts). */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { Figure, type FigureLabels } from '@/components/figure/figure'
import { Money } from '@/components/figure/money'
import type { SellFormProps } from '@/components/market/sell-flow'
import { dec } from '@/domain/decimal'
import { obs } from '@/lib/queries/market-seller/observations'
import type { SellPreview } from '@/lib/queries/market-seller/sell'

type Rich = { (key: string, values?: Record<string, string | number>): string; rich: (key: string, values: Record<string, unknown>) => ReactNode; raw: (key: string) => string }

/** The cheapest offer on the Market now (`cheapestOfferNow`): its buyer price per unit in the
 *  settlement currency, when it was read, and what its <Figure> needs. */
export type CheapestOffer = { value: string; observedAt: string; labels: Partial<FigureLabels>; methodHref: string }

export async function sellBuyerSide(
  p: SellPreview,
  o: { currency: 'USD' | 'TRY'; decimals: number; unit: string; cheapest?: CheapestOffer | null },
): Promise<SellFormProps['money']['buyer']> {
  const b = p.buyer
  const t = (await getTranslations('market-seller')) as unknown as Rich
  const money = (v: string) => <Money v={v} currency={o.currency} decimals={o.decimals} />
  const c = o.cheapest
  const cheapest = c ? (
    <Figure
      o={obs(c.value, { unit: o.currency, decimals: o.decimals, observedAt: c.observedAt, sourceKind: 'posted', quality: 'measured', method: '#corridor' })}
      where="sell:cheapest"
      labels={c.labels}
      methodHref={c.methodHref}
    />
  ) : undefined
  const labels = { pays: t('sell.price.buyerPays'), listRate: t('sell.price.listRate'), cheapest: t('sell.price.cheapest') }
  if (!b) {
    // The commitment's rate is still to be typed: the form finishes the arithmetic (`byRate`).
    const r = p.byRate
    if (!r) return undefined
    return {
      listRate: r.listRate,
      labels,
      byRate: { structure: r.structure === 'prepaid' ? 'prepaid' : 'take_or_pay', buyerRate: r.buyerRate, factor: r.factor, above: t.raw('sell.price.above') },
      cheapest,
    }
  }
  return {
    billing: b.billing,
    fee: b.fee,
    listRate: b.listRate,
    ceiling: b.ceiling,
    labels,
    takesOver: dec(b.billing).gt(0) ? t.rich('sell.price.takesOver', { unit: o.unit, bill: () => money(b.billing) }) : undefined,
    buyerFee: dec(b.fee).gt(0) ? t.rich('sell.price.buyerFee', { unit: o.unit, fee: () => money(b.fee) }) : undefined,
    above: t.rich('sell.price.above', { ceiling: () => money(b.ceiling) }),
    cheapest,
    atList: dec(b.ceiling).lte(0) ? t('sell.price.atList') : undefined,
  }
}

export async function sellPaidLine(p: SellPreview, structure: 'paidUpFront' | 'paidAnyway'): Promise<string> {
  const t = await getTranslations('market-seller')
  const paid = t(`sell.what.${structure}`)
  const kind = p.commitment?.kind
  if (p.structureFrom !== 'kind' || !kind) return paid
  const r = await getTranslations('register')
  return t('sell.what.paidFromKind', { paid, kind: r(`enum.kind.${kind}`) })
}
