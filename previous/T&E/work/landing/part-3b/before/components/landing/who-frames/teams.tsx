/* The teams' screen · a seller's transfer in "Your transfers", rebuilt (Round 4 · landing part 3, lane L3-WHO,
   17 Oct 2026).

   ITS ONE JOB, beside "Finance and platform teams" in "Who it is for" (components/landing/who-for.tsx): show a finance
   team what it watches after offering a commitment — where the transfer stands. Rebuilt from the Market's own list of
   the seat's transfers (app/[locale]/(customer)/market/_regions/mine.tsx, titled `market-common.views.label` "Your
   transfers", the panel's bar) and the transfer sheet's facts, in the product's own words:
     · FOCAL: the transfer's state, under the list's own column word "Status" (`market-common.rows.col.status`): the
       sample's ticket stands at `slice.consent_requested` — "Waiting for provider" (`states.slice.consent_requested`) —
       drawn at the landing's display clamp (`FOCAL_SIZE`, weight 500). Not a money figure: the price and the total
       are part 2's Sell and Buy screens already, and a team's first question after offering is "where is it?";
     · ROWS: what moves and on what terms, in the labels the Buy frame reads (how-frames/buy.tsx): "Capacity"
       (`market-buyer.buy.capacity`) the instrument (`market-common.instrument.*`), "Units"
       (`transfers.buyerConfirm.facts.units`) through <Units>, "Price per unit" (`transfers.buyerConfirm.facts.price`)
       through <Amount>; then the day a buyer was found, under the transfer sheet's own "Matched"
       (`market-seller.detail.matchedAt`, app/[locale]/(customer)/market/_sheets/transfer.tsx), through <Stamp
       mode="date"> — the sample's `matchedAt` (12 Sep 2026) IS recorded, so it may be drawn (CLAUDE.md rule 2);
     · THE FOOT: the transfer's path so far as <Progress> draws it on Money (how-frames/paid.tsx) — On offer, Buyer
       found, and the state it stands at, last, in foreground on the light fill (`data-landing-frame-state=
       "consent_requested"`). No press: nothing waits on the team here (ADR-0016, no paperwork), the provider answers.
       The state is said twice — large at the top, and as the end of the path — on purpose (the brief: the path shows
       the team where the transfer stands); a founder's line may drop the path.
   Every figure is the sample's (lib/landing/sample.json: 100 PTU-month at $118.00 per unit, matched 12 Sep 2026), each
   inside `[data-landing-data]`. Catalog search: who-for.tsx and docs/ui-rules.md §5 part 3 records. */
import { getTranslations } from 'next-intl/server'

import { Stamp } from '@/components/figure/stamp'
import { HOW_STATE } from '@/components/landing/how-steps'

import { currencyOf, sampleTicket } from '../hero-tiles/sample-data'
import { Amount, Data, Facts, Focal, FrameScreen, Progress, Units, type FrameProps } from '../how-frames/parts'

export async function TeamsFrame({ locale }: FrameProps) {
  const k = sampleTicket()
  const [market, buyer, seller, transfers, states] = await Promise.all([
    getTranslations({ locale, namespace: 'market-common' }),
    getTranslations({ locale, namespace: 'market-buyer' }),
    getTranslations({ locale, namespace: 'market-seller' }),
    getTranslations({ locale, namespace: 'transfers' }),
    getTranslations({ locale, namespace: 'states' }),
  ])
  const now = { code: k.state.code, gloss: states(`${k.state.kind}.${k.state.code}`) }
  /* The path the ticket has travelled: the two states before it (part 2's steps one and two), then where it stands. */
  const path = [...[HOW_STATE.offer, HOW_STATE.buy].map((s) => ({ code: s.code, gloss: states(s.key) })), now]

  return (
    <FrameScreen
      frame="teams"
      focal={<Focal label={market('rows.col.status')} figure={now.gloss} />}
      foot={
        <>
          <Facts
            rows={[
              { key: 'capacity', label: buyer('buy.capacity'), value: market(`instrument.${k.instrument}`) },
              { key: 'units', label: transfers('buyerConfirm.facts.units'), value: <Units units={k.units} unitLabel={k.unitLabel} /> },
              { key: 'price', label: transfers('buyerConfirm.facts.price'), value: <Amount v={k.pricePerUnit} currency={currencyOf(k.currency)} decimals={k.decimals} /> },
              {
                key: 'matched',
                label: seller('detail.matchedAt'),
                value: (
                  <Data>
                    <Stamp iso={k.matchedAt} mode="date" />
                  </Data>
                ),
              },
            ]}
          />
          <Progress steps={path} />
        </>
      }
    />
  )
}
