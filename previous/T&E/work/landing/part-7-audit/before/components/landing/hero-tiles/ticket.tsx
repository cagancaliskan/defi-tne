/* Hero tile 4 · one transfer, as a ticket (Round 4 · landing part 1c, lane L-TILES, 16 Oct 2026). Wide (the
   bento's 2.1:1 cell) and portrait (the phone's narrow cell, SHORTLIST §3).

   ONE FACT: a transfer goes from a seller to a buyer, at a price, and waits for the provider. Drawn from the sample's
   one ticket (db/seed/provider.ts: the Azure transfer matched two days before the epoch, the provider asked):
     · the two sides by their ROLE words, never a company or a person — the words the sample names
       (`transfers.settlement.side.seller` / `.buyer`), with an `aria-hidden` arrow between them;
     · what moves (`market-common.instrument.*`);
     · the units with the unit's own name beside them (the house idiom, components/market/rfq-form.tsx:
       <Rate unit="count" decimals={0}/> then the unit) and the price per unit as <Money> in the settlement
       currency at the sample's precision, labelled with the product's own "Units" and "Price per unit"
       (`transfers.buyerConfirm.facts.*`); both figures sit in one `[data-landing-data]` block;
     · the state word — the gloss of `slice.consent_requested` ("Waiting for provider") — on a light neutral FILL
       (`bg-accent-ui`, `rounded-md px-2`): a fill, never a border, and never a <StateChip> or `[data-state-chip]`
       (the landing draws none); `data-landing-state` carries the code.
   No control, no chart, no colour but the card's inks. "Sample" at the foot.

   LAYOUT. `wide`: the sides, the instrument and the state at the left, the two figures at the right, on one baseline,
   once the cell is 32 rem wide; narrower, it stacks. `portrait`: stacked, the instrument shown only when the cell is
   20 rem wide (the phone's ~171 px cell holds the sides, the figures and the state).

   CATALOG SEARCH (16 Oct 2026): "transaction ticket receipt card seller buyer" — #6492 Ticket Confirmation Card
   (pulled: `Intl.NumberFormat` / `Intl.DateTimeFormat` where fmt-v0 is the only formatter, `shadow-lg`, a confetti
   burst of hard-coded hex squares, `border-t-2 border-dashed` rules, uppercase labels, a card holder and a card's last
   four digits, a barcode SVG wider than 120 px that the budget would count as a second chart), #27122 Swap Ticket
   (a DEX widget: inputs and buttons), #9038 Order Confirmation Card (framer-motion, an order receipt), #22433 / #35500 /
   #31044 event tickets (3D tilt, glare, halftone art), #31601 Receipt Printer, #7759 shipment card. None draws a
   transfer without edits that would be the whole file; hand-written from house type roles and the figure family. */
import { getTranslations } from 'next-intl/server'

import { Money } from '@/components/figure/money'
import { Rate } from '@/components/figure/rate'
import { quantityDecimals, quantityUnit } from '@/lib/queries/market-seller/observations'
import { cn } from '@/lib/utils'

import { currencyOf, sampleTicket } from './sample-data'
import { SampleLabel, TILE_ROOT, type TileProps } from './sample-label'

export async function TicketTile({ locale, layout }: TileProps) {
  const k = sampleTicket()
  const [l, market, states, transfers, sellerNs, buyerNs] = await Promise.all([
    getTranslations({ locale, namespace: 'landing' }),
    getTranslations({ locale, namespace: 'market-common' }),
    getTranslations({ locale, namespace: 'states' }),
    getTranslations({ locale, namespace: 'transfers' }),
    getTranslations({ locale, namespace: k.seller.ns }),
    getTranslations({ locale, namespace: k.buyer.ns }),
  ])
  const wide = layout === 'wide'

  return (
    <div data-landing-tile="ticket" data-layout={layout} className={TILE_ROOT}>
      <p className="m-0 text-footnote text-muted-foreground">{l('tiles.ticket.title')}</p>
      <div className="mt-auto flex flex-col gap-4 pt-5">
        <div className={cn('grid gap-4', wide && '@lg:grid-cols-[minmax(0,1fr)_auto] @lg:items-end @lg:gap-x-10')}>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="m-0 flex flex-wrap items-baseline gap-x-2 text-headline font-medium">
              <span>{sellerNs(k.seller.key)}</span>
              <span aria-hidden="true" className="text-muted-foreground">
                →
              </span>
              <span>{buyerNs(k.buyer.key)}</span>
            </p>
            <p className={cn('m-0 text-footnote text-muted-foreground', !wide && 'hidden @xs:block')}>{market(`instrument.${k.instrument}`)}</p>
            <span
              data-landing-state={k.state.code}
              className="mt-2 w-fit rounded-md bg-accent-ui px-2 py-0.5 text-footnote text-accent-ui-foreground"
            >
              {states(`${k.state.kind}.${k.state.code}`)}
            </span>
          </div>
          <dl data-landing-data="" className={cn('m-0 grid gap-3', wide && '@lg:grid-flow-col @lg:gap-x-8')}>
            <div className="flex flex-col gap-0.5">
              <dt className="text-caption text-muted-foreground">{transfers('buyerConfirm.facts.units')}</dt>
              <dd className="m-0 text-body">
                <Rate v={k.units} unit={quantityUnit(k.unitLabel)} decimals={quantityDecimals(k.unitLabel)} className="text-headline font-medium" />
                {k.unitLabel !== 'USD' ? <span className="text-footnote text-muted-foreground"> {k.unitLabel}</span> : null}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-caption text-muted-foreground">{transfers('buyerConfirm.facts.price')}</dt>
              <dd className="m-0">
                <Money v={k.pricePerUnit} currency={currencyOf(k.currency)} decimals={k.decimals} className={cn('text-headline font-medium', wide && '@lg:text-display')} />
              </dd>
            </div>
          </dl>
        </div>
        <SampleLabel label={l('tiles.sample')} />
      </div>
    </div>
  )
}
