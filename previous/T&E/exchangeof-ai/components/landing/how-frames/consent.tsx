/* Step 3's screen · the provider's portal, rebuilt (Round 4 · landing part 2, lane L-FRAMES, 17 Oct 2026; recomposed
   in part 2b, lane L-FRAMES-2, 17 Oct 2026 — parts.tsx says how).

   What the provider meets on a consent request (the request sheet, app/[locale]/(provider)/provider/_sheets/
   request.tsx, and its letter, components/provider/consent-documents.tsx), cut to what step 3 says — "We send the AI
   provider a letter to sign." (part 7, 17 Oct 2026, the audit's rank 15: it was "We send the letter; they sign.", and
   "the letter" referred to nothing earlier):
     · FOCAL: the letter ("Consent letter", `provider.consents.documents.letter`) and the line it is about — the two
       sides by their ROLE words (`transfers.settlement.side.{seller,buyer}`), never a company, as the hero's ticket
       tile draws them — at display presence, with the provider under it BY ITS ROLE (`landing.tiles.yourProvider`,
       "Your provider", TR "Sağlayıcınız"), as the hero's consent tile and the who letter name it (part 7, 17 Oct 2026,
       the audit's rank 13: a named provider's dated, signed approval on the front door reads as a claim to that
       provider's counsel; until then it printed `common.provider.<code>`, "Azure AI Foundry");
     · ROWS: two of the letter's own fields (`provider.consents.documents.field.{instrument,units}`): what moves and
       the units; then the day it was signed through <Stamp mode="dateOnly">, labelled with the product's "Signed"
       (`transfers.documents.col.signed`), as the hero's consent tile does;
     · ACTION: the press "Sign" (`landing.how.frames.consent.button`; "Approve" until part 7 — the step line now
       asks the provider "to sign", so the letter's press is the same verb) and where it leads: "Provider approved"
       (`states.slice.consented`). The press is drawn one tier below the page's doors (parts.tsx <FakeButton>).
   The state and the day are the sample's one signed consent (lib/landing/sample.json `consent`); the sides and the
   units are its one transfer (`ticket`), for the same instrument. Catalog search: offer.tsx. */
import { getTranslations } from 'next-intl/server'

import { Stamp } from '@/components/figure/stamp'

import { sampleConsent, sampleTicket } from '../hero-tiles/sample-data'
import { Act, Data, FakeButton, Facts, Focal, FrameScreen, StateWord, Units, type FrameProps } from './parts'

export async function ConsentFrame({ locale }: FrameProps) {
  const c = sampleConsent()
  const k = sampleTicket()
  const [l, market, provider, states, transfers, sellerNs, buyerNs] = await Promise.all([
    getTranslations({ locale, namespace: 'landing' }),
    getTranslations({ locale, namespace: 'market-common' }),
    getTranslations({ locale, namespace: 'provider' }),
    getTranslations({ locale, namespace: 'states' }),
    getTranslations({ locale, namespace: 'transfers' }),
    getTranslations({ locale, namespace: k.seller.ns }),
    getTranslations({ locale, namespace: k.buyer.ns }),
  ])

  return (
    <FrameScreen
      frame="consent"
      focal={
        <Focal
          label={provider('consents.documents.letter')}
          figure={
            <>
              <span>{sellerNs(k.seller.key)}</span>
              <span className="font-normal text-muted-foreground">→</span>
              <span>{buyerNs(k.buyer.key)}</span>
            </>
          }
          under={l('tiles.yourProvider')}
        />
      }
      foot={
        <>
          <Facts
            rows={[
              { key: 'instrument', label: provider('consents.documents.field.instrument'), value: market(`instrument.${c.instrument}`) },
              { key: 'units', label: provider('consents.documents.field.units'), value: <Units units={k.units} unitLabel={k.unitLabel} /> },
              {
                key: 'signed',
                label: transfers('documents.col.signed'),
                value: (
                  <Data>
                    <Stamp iso={c.signedOn} mode="dateOnly" />
                  </Data>
                ),
              },
            ]}
          />
          <Act button={<FakeButton>{l('how.frames.consent.button')}</FakeButton>} state={<StateWord code={c.state.code}>{states(`${c.state.kind}.${c.state.code}`)}</StateWord>} />
        </>
      }
    />
  )
}
