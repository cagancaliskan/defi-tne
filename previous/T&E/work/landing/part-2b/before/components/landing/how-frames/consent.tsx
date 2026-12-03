/* Step 3's screen · the provider's portal, rebuilt (Round 4 · landing part 2, lane L-FRAMES, 17 Oct 2026).

   What the provider meets on a consent request (the request sheet, app/[locale]/(provider)/provider/_sheets/
   request.tsx, and its letter, components/provider/consent-documents.tsx), cut to what step 3 says — "We send the
   letter; they sign.":
     · the letter, as a short document: its name ("Consent letter", `provider.consents.documents.letter`), the line
       it is about — the two sides by their ROLE words (`transfers.settlement.side.{seller,buyer}`), never a company,
       as the hero's ticket tile draws them — and three of the letter's own fields
       (`provider.consents.documents.field.{provider,instrument,units}`): the provider the sample names
       (`common.provider.*`, Azure AI Foundry), what moves, and the units;
     · the press "Approve" (`landing.how.frames.consent.button`) and where it leads: "Provider approved"
       (`states.slice.consented`), then the day it was signed through <Stamp mode="dateOnly">, labelled with the
       product's "Signed" (`transfers.documents.col.signed`), as the hero's consent tile does.
   The provider, the state and the day are the sample's one signed consent (lib/landing/sample.json `consent`); the
   sides and the units are its one transfer (`ticket`), for the same instrument. Catalog search: offer.tsx. */
import { getTranslations } from 'next-intl/server'

import { Stamp } from '@/components/figure/stamp'

import { sampleConsent, sampleTicket } from '../hero-tiles/sample-data'
import { Act, Data, FakeButton, Facts, FrameScreen, StateWord, Units, type FrameProps } from './parts'

export async function ConsentFrame({ locale }: FrameProps) {
  const c = sampleConsent()
  const k = sampleTicket()
  const [l, common, market, provider, states, transfers, sellerNs, buyerNs] = await Promise.all([
    getTranslations({ locale, namespace: 'landing' }),
    getTranslations({ locale, namespace: 'common' }),
    getTranslations({ locale, namespace: 'market-common' }),
    getTranslations({ locale, namespace: 'provider' }),
    getTranslations({ locale, namespace: 'states' }),
    getTranslations({ locale, namespace: 'transfers' }),
    getTranslations({ locale, namespace: k.seller.ns }),
    getTranslations({ locale, namespace: k.buyer.ns }),
  ])

  return (
    <FrameScreen frame="consent" sample={l('tiles.sample')}>
      <div className="flex flex-col gap-0.5">
        <span className="text-footnote text-muted-foreground">{provider('consents.documents.letter')}</span>
        <p className="m-0 flex flex-wrap items-baseline gap-x-2 text-callout font-medium">
          <span>{sellerNs(k.seller.key)}</span>
          <span className="text-muted-foreground">→</span>
          <span>{buyerNs(k.buyer.key)}</span>
        </p>
      </div>
      <Facts
        rows={[
          { key: 'provider', label: provider('consents.documents.field.provider'), value: common(`provider.${c.provider}`) },
          { key: 'instrument', label: provider('consents.documents.field.instrument'), value: market(`instrument.${c.instrument}`) },
          { key: 'units', label: provider('consents.documents.field.units'), value: <Units units={k.units} unitLabel={k.unitLabel} /> },
        ]}
      />
      <Act
        button={<FakeButton>{l('how.frames.consent.button')}</FakeButton>}
        state={<StateWord code={c.state.code}>{states(`${c.state.kind}.${c.state.code}`)}</StateWord>}
        after={
          <span className="text-footnote text-muted-foreground">
            {transfers('documents.col.signed')}{' '}
            <Data>
              <Stamp iso={c.signedOn} mode="dateOnly" />
            </Data>
          </span>
        }
      />
    </FrameScreen>
  )
}
