/* Step 2's screen · the Buy sheet, rebuilt (Round 4 · landing part 2, lane L-FRAMES, 17 Oct 2026).

   What the buyer meets on the one Buy sheet (components/market/buy-sheet-form.tsx), cut to what step 2 says — "The
   buyer presses Buy and answers one sheet.":
     · what is bought, under the sheet's own "Capacity" (`market-buyer.buy.capacity`): the instrument;
     · the facts the buyer confirms, in the transfer's own labels (`transfers.buyerConfirm.facts.{units,price,total}`:
       "Units", "Price per unit", "Total"): the units, the price per unit as <Money>, and the total — units × price
       through the sheet's own function (lib/fmt/total.ts `totalFor`, the one the server takes too), never typed;
     · "Pay with" (`landing.how.frames.buy.payWith`) as a field holding the method in words
       (`landing.how.frames.buy.card`): the sample holds no payment method, and the landing draws no card digits;
     · the press "Buy" (`landing.how.frames.buy.button`) and where it leads: "Buyer found" (`states.slice.matched`).
   Figures from the sample's one transfer (lib/landing/sample.json). Catalog search: offer.tsx. */
import { getTranslations } from 'next-intl/server'

import { totalFor } from '@/lib/fmt/total'

import { currencyOf, sampleTicket } from '../hero-tiles/sample-data'
import { Act, Amount, FakeButton, Facts, Field, FrameScreen, StateWord, Units, type FrameProps } from './parts'

/** The transfer's state once the press goes through: the slice is matched. */
const MATCHED = { kind: 'slice', code: 'matched' } as const

export async function BuyFrame({ locale }: FrameProps) {
  const k = sampleTicket()
  const [l, market, buyer, transfers, states] = await Promise.all([
    getTranslations({ locale, namespace: 'landing' }),
    getTranslations({ locale, namespace: 'market-common' }),
    getTranslations({ locale, namespace: 'market-buyer' }),
    getTranslations({ locale, namespace: 'transfers' }),
    getTranslations({ locale, namespace: 'states' }),
  ])
  const currency = currencyOf(k.currency)
  const total = totalFor(k.units, k.pricePerUnit)
  if (total === null) throw new Error(`landing sample: the ticket's units ${k.units} give no total`)

  return (
    <FrameScreen frame="buy" sample={l('tiles.sample')}>
      <div className="flex flex-col gap-0.5">
        <span className="text-footnote text-muted-foreground">{buyer('buy.capacity')}</span>
        <span className="text-callout font-medium">{market(`instrument.${k.instrument}`)}</span>
      </div>
      <Facts
        rows={[
          { key: 'units', label: transfers('buyerConfirm.facts.units'), value: <Units units={k.units} unitLabel={k.unitLabel} /> },
          { key: 'price', label: transfers('buyerConfirm.facts.price'), value: <Amount v={k.pricePerUnit} currency={currency} decimals={k.decimals} /> },
          { key: 'total', label: transfers('buyerConfirm.facts.total'), value: <Amount v={total} currency={currency} decimals={k.decimals} />, strong: true },
        ]}
      />
      <Field name="payWith" label={l('how.frames.buy.payWith')}>
        {l('how.frames.buy.card')}
      </Field>
      <Act button={<FakeButton>{l('how.frames.buy.button')}</FakeButton>} state={<StateWord code={MATCHED.code}>{states(`${MATCHED.kind}.${MATCHED.code}`)}</StateWord>} />
    </FrameScreen>
  )
}
