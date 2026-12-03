/* Hero tile 5 · a quote board (Round 4 · landing part 1c, lane L-TILES, 16 Oct 2026). Wide (the bento's 2.1:1 cell)
   and portrait (the phone's narrow cell).

   ONE FACT: prices are posted and agreed in the open, per unit. The sample holds four prices for one instrument
   (Azure provisioned throughput, per PTU-month): two ASKS (an offer's posted price — one on offer, one whose company
   is verified and not yet on offer) and two MATCHED prices (what a buyer and a seller agreed — one just matched, "Buyer
   found", one waiting for the provider). So the board is titled "Offers and agreed prices" (until the audit of 17 Oct
   2026, rank 13, "Asks and agreed prices": "asks" is trading slang), not "Asks right now": two of its four rows are
   not asks, and the front door says what its rows are.

     · the instrument and its "per <unit>" word (`register.form.unit.*`) are said ONCE above the rows when every row shares
       them, as they do in the sample; a row then carries only what differs;
     · a row: the units with the unit's own name (the house idiom: <Rate unit="count" decimals={0}/> then the unit),
       the state word in muted ink (`states.<kind>.<code>`, `data-landing-state`; wide only), and the price as <Money>
       in the row's own settlement currency at its precision, right-aligned in tabular figures. Each figure sits in its
       own `[data-landing-data]` span; the dollar and lira rows keep their own marks (ADR-06), never converted;
     · flex rows with `divide-y` hairlines between them (structure, §11) and none around the tile; no <table>.

   LAYOUT. `wide`: four rows, the state word beside the units. `portrait`: the first three rows, the price over its
   units, no state word (the phone's ~171 px cell). A wide tile in a cell under 28 rem drops the state word too.

   CATALOG SEARCH (16 Oct 2026): "order book quote board rows asks price", "order book bids asks list trading" —
   #29968 Depth Chart (a chart: the landing has one, the hero's canvas chart), #27124 Trade Journal Table (win / loss colour on
   rows, a lit open position), #20110 Market Watchlist (a sparkline per row and an accent rail), #28470 / #20107 market
   and candle charts, #16240 a prediction market, #26309 Receipt Pricing and the pricing cards (#28378, #8374, #3034,
   #8282 …: plans and sliders, not prices). None draws a list of prices without a chart or a coloured rail;
   hand-written from house type roles and the figure family. */
import { getTranslations } from 'next-intl/server'

import { Money } from '@/components/figure/money'
import { Rate } from '@/components/figure/rate'
import { quantityDecimals, quantityUnit } from '@/lib/queries/market-seller/observations'
import { cn } from '@/lib/utils'

import { currencyOf, perUnitKey, sampleQuotes, type SampleQuote } from './sample-data'
import { SampleLabel, TILE_ROOT, type TileProps } from './sample-label'

/** Rows a portrait cell holds; a wide one holds them all (the sample has four). */
const PORTRAIT_ROWS = 3

export async function QuotesTile({ locale, layout }: TileProps) {
  const [l, market, states, register] = await Promise.all([
    getTranslations({ locale, namespace: 'landing' }),
    getTranslations({ locale, namespace: 'market-common' }),
    getTranslations({ locale, namespace: 'states' }),
    getTranslations({ locale, namespace: 'register' }),
  ])
  const all = sampleQuotes()
  const portrait = layout !== 'wide'
  const rows = portrait ? all.slice(0, PORTRAIT_ROWS) : all
  const first = rows[0]
  const sharedInstrument = first !== undefined && rows.every((q) => q.instrument === first.instrument) ? first.instrument : null
  const sharedUnit = first !== undefined && rows.every((q) => q.unitLabel === first.unitLabel) ? first.unitLabel : null
  const perUnit = sharedUnit !== null ? perUnitKey(sharedUnit) : null

  const units = (q: SampleQuote) => (
    <span className="text-footnote text-muted-foreground">
      <span data-landing-data="">
        <Rate v={q.units} unit={quantityUnit(q.unitLabel)} decimals={quantityDecimals(q.unitLabel)} className="text-body text-foreground" />
      </span>
      {q.unitLabel !== 'USD' ? ` ${q.unitLabel}` : null}
    </span>
  )

  return (
    <div data-landing-tile="quotes" data-layout={layout} className={TILE_ROOT}>
      <p className="m-0 text-footnote text-muted-foreground">{l('tiles.quotes.title')}</p>
      {sharedInstrument !== null ? (
        <p className="m-0 mt-1 text-body font-medium">
          {market(`instrument.${sharedInstrument}`)}
          {perUnit !== null ? <span className="font-normal text-muted-foreground"> · {register(perUnit)}</span> : null}
        </p>
      ) : null}
      <ul className="m-0 mt-auto flex list-none flex-col divide-y divide-border p-0 pt-4">
        {rows.map((q, i) => (
          <li
            key={`${q.kind}:${q.state.code}:${i}`}
            data-landing-quote={q.kind}
            className={cn('flex min-w-0 py-2', portrait ? 'flex-col gap-0.5' : 'items-baseline justify-between gap-4')}
          >
            {portrait ? (
              <>
                <span data-landing-data="" className="text-body font-medium">
                  <Money v={q.price} currency={currencyOf(q.currency)} decimals={q.decimals} />
                </span>
                {units(q)}
              </>
            ) : (
              <>
                <span className="flex min-w-0 flex-wrap items-baseline gap-x-3">
                  {units(q)}
                  <span data-landing-state={q.state.code} className="hidden text-footnote text-muted-foreground @md:inline">
                    {states(`${q.state.kind}.${q.state.code}`)}
                  </span>
                  {sharedInstrument === null ? <span className="text-footnote text-muted-foreground">{market(`instrument.${q.instrument}`)}</span> : null}
                </span>
                <span data-landing-data="" className="shrink-0 text-headline font-medium">
                  <Money v={q.price} currency={currencyOf(q.currency)} decimals={q.decimals} />
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="pt-3">
        <SampleLabel label={l('tiles.sample')} />
      </div>
    </div>
  )
}
