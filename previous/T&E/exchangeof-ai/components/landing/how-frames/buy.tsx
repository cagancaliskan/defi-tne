/* Step 2's screen · the Buy sheet, rebuilt (Round 4 · landing part 2, lane L-FRAMES, 17 Oct 2026; recomposed in part
   2b, lane L-FRAMES-2, 17 Oct 2026 — parts.tsx says how).

   What the buyer meets on the one Buy sheet (components/market/buy-sheet-form.tsx), cut to what step 2 says — "The
   buyer pays on one screen." (part 7, 17 Oct 2026, the audit's rank 15: the line was "The buyer presses Buy and
   answers one sheet.", a sheet to answer that this screen does not show):
     · FOCAL: the total, under the transfer's own "Total" (`transfers.buyerConfirm.facts.total`) — units × price
       through the sheet's own function (lib/fmt/total.ts `totalFor`, the one the server takes too), never typed,
       drawn as <Money> at display presence;
     · ROWS: what is bought, under the sheet's own "Capacity" (`market-buyer.buy.capacity`): the instrument; then the
       facts the buyer confirms, in the transfer's own labels (`transfers.buyerConfirm.facts.{units,price}`: "Units",
       "Price per unit"); then "Pay with" (`landing.how.frames.buy.payWith`), the sheet's one choice, holding the
       method in words (`landing.how.frames.buy.card`): the sample holds no payment method, and the landing draws no
       card digits;
     · ACTION: the press "Buy" (`landing.how.frames.buy.button`) and where it leads: "Buyer found"
       (`states.slice.matched`).
   Figures from the sample's one transfer (lib/landing/sample.json). Catalog search: offer.tsx. */
import { getTranslations } from 'next-intl/server'

import { totalFor } from '@/lib/fmt/total'

import { currencyOf, sampleTicket } from '../hero-tiles/sample-data'
import { Act, Amount, FakeButton, Facts, Focal, FrameScreen, StateWord, Units, type FrameProps } from './parts'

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
    <FrameScreen
      frame="buy"
      focal={<Focal label={transfers('buyerConfirm.facts.total')} figure={<Amount v={total} currency={currency} decimals={k.decimals} />} />}
      foot={
        <>
          <Facts
            rows={[
              { key: 'capacity', label: buyer('buy.capacity'), value: market(`instrument.${k.instrument}`) },
              { key: 'units', label: transfers('buyerConfirm.facts.units'), value: <Units units={k.units} unitLabel={k.unitLabel} /> },
              { key: 'price', label: transfers('buyerConfirm.facts.price'), value: <Amount v={k.pricePerUnit} currency={currency} decimals={k.decimals} /> },
              { key: 'payWith', label: l('how.frames.buy.payWith'), value: l('how.frames.buy.card'), field: true },
            ]}
          />
          <Act button={<FakeButton>{l('how.frames.buy.button')}</FakeButton>} state={<StateWord code={MATCHED.code}>{states(`${MATCHED.kind}.${MATCHED.code}`)}</StateWord>} />
        </>
      }
    />
  )
}
