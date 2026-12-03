/* Step 4's screen · Money, rebuilt (Round 4 · landing part 2, lane L-FRAMES, 17 Oct 2026).

   What the seller meets in the transfer's money (the settlement facts, `transfers.settlement.*`), cut to what step 4
   says — "The provider moves it; the seller is paid.":
     · the payout (`landing.how.frames.paid.payout`): the whole transfer amount, units × price through the Buy sheet's
       own function (lib/fmt/total.ts `totalFor`) drawn as <Money> — the seller's fee is invoiced separately
       (`transfers.settlement.fees`), so the payout is the transfer amount;
     · who receives it, by role (`transfers.settlement.payee` "Receives", `transfers.settlement.side.seller`);
     · the state: "Paid to seller" (`states.slice.settled`).
   NO DAY: the sample (lib/landing/sample.json) holds no payout date — its one transfer is still waiting for the
   provider — and the landing never invents a figure (CLAUDE.md rule 2), so the screen draws none rather than a day
   nobody recorded. No press either: by this step nobody signs or confirms anything (ADR-0016). Catalog search:
   offer.tsx. */
import { getTranslations } from 'next-intl/server'

import { totalFor } from '@/lib/fmt/total'

import { currencyOf, sampleTicket } from '../hero-tiles/sample-data'
import { Amount, Facts, FrameScreen, StateWord, type FrameProps } from './parts'

/** The transfer's state once the provider has delivered and the money has moved. */
const SETTLED = { kind: 'slice', code: 'settled' } as const

export async function PaidFrame({ locale }: FrameProps) {
  const k = sampleTicket()
  const [l, states, transfers, sellerNs] = await Promise.all([
    getTranslations({ locale, namespace: 'landing' }),
    getTranslations({ locale, namespace: 'states' }),
    getTranslations({ locale, namespace: 'transfers' }),
    getTranslations({ locale, namespace: k.seller.ns }),
  ])
  const total = totalFor(k.units, k.pricePerUnit)
  if (total === null) throw new Error(`landing sample: the ticket's units ${k.units} give no total`)

  return (
    <FrameScreen frame="paid" sample={l('tiles.sample')}>
      <div className="flex flex-col gap-1">
        <span className="text-footnote text-muted-foreground">{l('how.frames.paid.payout')}</span>
        <Amount v={total} currency={currencyOf(k.currency)} decimals={k.decimals} className="text-headline font-medium" />
      </div>
      <Facts rows={[{ key: 'payee', label: transfers('settlement.payee'), value: sellerNs(k.seller.key) }]} />
      <StateWord code={SETTLED.code}>{states(`${SETTLED.kind}.${SETTLED.code}`)}</StateWord>
    </FrameScreen>
  )
}
