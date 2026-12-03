/* Step 4's screen · Money, rebuilt (Round 4 · landing part 2, lane L-FRAMES, 17 Oct 2026; recomposed in part 2b, lane
   L-FRAMES-2, 17 Oct 2026 — parts.tsx says how).

   What the seller meets in the transfer's money (the settlement facts, `transfers.settlement.*`), cut to what step 4
   says — "A licensed payment firm pays the seller." (part 7, 17 Oct 2026, the audit's rank 5: the line was "The
   provider moves it; the seller is paid.", and nothing said who holds the money in between):
     · FOCAL: the payout (`landing.how.frames.paid.payout`): the whole transfer amount, units × price through the Buy
       sheet's own function (lib/fmt/total.ts `totalFor`) drawn as <Money> at display presence — the seller's fee is
       invoiced separately (`transfers.settlement.fees`), so the payout is the transfer amount;
     · ROWS: who receives it, by role (`transfers.settlement.payee` "Receives", `transfers.settlement.side.seller`);
     · THE FOOT: the transfer's path, four lines — the glosses of the four states the steps name (`states.listing.listed`,
       `states.slice.{matched,consented,settled}`: On offer, Buyer found, Provider approved, Paid to seller), each with
       a small filled dot, the earlier ones muted and the last, where the money stands, in foreground on the light
       fill (`data-landing-frame-state="settled"`). No press: by this step nobody signs or confirms anything
       (ADR-0016), so the path is the screen's foot where the others draw a press.
   NO DAY (part 2b asked for one through <Stamp>; not drawn): the sample (lib/landing/sample.json) holds no payout date
   — its one transfer is still waiting for the provider — and the landing never invents a figure (CLAUDE.md rule 2),
   so the screen draws none rather than a day nobody recorded. Catalog search: offer.tsx. */
import { getTranslations } from 'next-intl/server'

import { HOW_STATE, HOW_STEPS } from '@/components/landing/how-steps'
import { totalFor } from '@/lib/fmt/total'

import { currencyOf, sampleTicket } from '../hero-tiles/sample-data'
import { Amount, Facts, Focal, FrameScreen, Progress, type FrameProps } from './parts'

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
    <FrameScreen
      frame="paid"
      focal={<Focal label={l('how.frames.paid.payout')} figure={<Amount v={total} currency={currencyOf(k.currency)} decimals={k.decimals} />} />}
      foot={
        <>
          <Facts rows={[{ key: 'payee', label: transfers('settlement.payee'), value: sellerNs(k.seller.key) }]} />
          <Progress steps={HOW_STEPS.map((s) => ({ code: HOW_STATE[s].code, gloss: states(HOW_STATE[s].key) }))} />
        </>
      }
    />
  )
}
