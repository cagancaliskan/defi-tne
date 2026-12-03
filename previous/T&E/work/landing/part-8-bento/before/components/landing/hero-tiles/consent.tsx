/* Hero tile 2 · a provider's written consent, as a typographic composition (Round 4 · landing part 1c, lane L-TILES,
   16 Oct 2026). Square only: the bento's near-square cell, desktop only (SHORTLIST §3 hides it below `md`).

   ONE FACT: nothing moves without the provider's written yes. The line says it (`landing.tiles.consent.line`), and
   under it the sample's one signed consent proves it in the product's own words — the provider BY ITS ROLE
   (`landing.tiles.yourProvider`, "Your provider"; the audit of 17 Oct 2026, rank 13: a named provider's dated, signed
   approval on the front door reads as a claim to that provider's counsel, so the tile names no provider; until then it
   printed `common.provider.<code>`, "Azure AI Foundry"), what it consented to (`market-common.instrument.*`), the state
   word (the gloss of `slice.consented` in
   messages/<locale>/states.json, "Provider approved": the word the Market's chip carries, drawn as a word with
   `data-landing-state`, as how-scene.tsx (the how section since part 2; how-it-works.tsx before it) draws its steps — never a <StateChip>, never `[data-state-chip]`) and the
   day it was signed through <Stamp mode="dateOnly">, labelled with the product's "Signed"
   (`transfers.documents.col.signed`). The date is the only digit and sits in `[data-landing-data]`. "Sample" at the
   foot: the consent is the seed's (db/seed/provider.ts, Azure's standing carve-out), not a live record.

   CATALOG SEARCH (16 Oct 2026): "signed consent approval document card" — #29982 OAuth Consent Card (scopes,
   redirect URI, allow / deny buttons: a form, and two more controls), #23595 / #36498 / #23792 / #26580 approval
   cards (an agent asking a question, radio options, a pager: controls again), #24989 a consent checkbox gate, #7325 a
   camera permission card, #6492 Ticket Confirmation Card (see ticket.tsx). Each is an interactive request, where this
   is a record already signed; none fits, so the tile is hand-written from house type roles. */
import { getTranslations } from 'next-intl/server'

import { Stamp } from '@/components/figure/stamp'

import { sampleConsent } from './sample-data'
import { SampleLabel, TILE_ROOT, type TileProps } from './sample-label'

export async function ConsentTile({ locale, layout }: TileProps) {
  const [l, market, states, transfers] = await Promise.all([
    getTranslations({ locale, namespace: 'landing' }),
    getTranslations({ locale, namespace: 'market-common' }),
    getTranslations({ locale, namespace: 'states' }),
    getTranslations({ locale, namespace: 'transfers' }),
  ])
  const c = sampleConsent()

  return (
    <div data-landing-tile="consent" data-layout={layout} className={TILE_ROOT}>
      <p className="m-0 text-footnote text-muted-foreground">{l('tiles.consent.title')}</p>
      <p className="m-0 mt-3 max-w-[24ch] text-title font-medium">{l('tiles.consent.line')}</p>
      <div className="mt-auto flex flex-col gap-4 pt-6">
        <div className="flex flex-col gap-1">
          <span className="text-headline font-medium" data-landing-provider-role="">
            {l('tiles.yourProvider')}
          </span>
          <span className="text-footnote text-muted-foreground">{market(`instrument.${c.instrument}`)}</span>
          <span className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span data-landing-state={c.state.code} className="text-body font-medium">
              {states(`${c.state.kind}.${c.state.code}`)}
            </span>
            <span className="text-footnote text-muted-foreground">
              {transfers('documents.col.signed')}{' '}
              <span data-landing-data="">
                <Stamp iso={c.signedOn} mode="dateOnly" />
              </span>
            </span>
          </span>
        </div>
        <SampleLabel label={l('tiles.sample')} />
      </div>
    </div>
  )
}
