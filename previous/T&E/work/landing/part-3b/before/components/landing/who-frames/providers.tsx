/* The providers' screen · a consent request in the provider's inbox, rebuilt (Round 4 · landing part 3, lane L3-WHO,
   17 Oct 2026).

   ITS ONE JOB, beside "AI providers" and "Nothing moves without your written consent." in "Who it is for"
   (components/landing/who-for.tsx): show a provider the request it answers before anything moves. Rebuilt from the
   provider portal's request (app/[locale]/(provider)/provider/_sheets/request.tsx, whose list is titled
   `provider.inbox.title` "Consent requests", the panel's bar), in the portal's own words:
     · FOCAL: the request (`provider.consents.detailTitle`, "Consent request") and the line it is about — the two sides
       by their ROLE words, the letter's own field words (`provider.consents.documents.field.{seller,buyer}`), never a
       company — at the landing's display clamp, with the provider the sample names under it (`common.provider.*`,
       Azure AI Foundry);
     · ROWS: two of the letter's own fields (`provider.consents.documents.field.{instrument,units}`): what moves and the
       units; then the request's status — the landing's column word "Status" (`landing.colState`) and the portal's own
       gloss of a request still open, "Waiting for an answer" (`provider.states.consentRequestState.sent`), as a state
       word on the light fill (`data-landing-frame-state="sent"`). The sample's ticket stands at
       `slice.consent_requested` — the provider was asked and has not answered — which is that request, sent;
     · ACTION: the portal's press "Consent" (`provider.consents.sign`) and where it leads, "Provider approved"
       (`states.slice.consented`).
   NOT part 2's consent frame (how-frames/consent.tsx, the provider portal's signed LETTER): this is the INBOX — its bar
   names the list, its focal label the request, its third row the open status where the letter shows the signed day,
   and its press is the portal's own "Consent" where part 2's says "Approve". The sides, the instrument, the units and
   the provider are the sample's one transfer (lib/landing/sample.json `ticket`); its units are the only figure, inside
   `[data-landing-data]`. Catalog search: who-for.tsx and docs/ui-rules.md §5 part 3 records. */
import { getTranslations } from 'next-intl/server'

import { sampleTicket } from '../hero-tiles/sample-data'
import { Act, FakeButton, Facts, Focal, FrameScreen, StateWord, Units, type FrameProps } from '../how-frames/parts'

/** The request is still open: the portal's `consentRequestState` code for a request sent and not yet answered. */
const SENT = 'sent'
/** The slice's state once the provider consents: the press's outcome, as part 2's consent frame names it. */
const CONSENTED = { kind: 'slice', code: 'consented' } as const

export async function ProvidersFrame({ locale }: FrameProps) {
  const k = sampleTicket()
  const [l, common, market, provider, states] = await Promise.all([
    getTranslations({ locale, namespace: 'landing' }),
    getTranslations({ locale, namespace: 'common' }),
    getTranslations({ locale, namespace: 'market-common' }),
    getTranslations({ locale, namespace: 'provider' }),
    getTranslations({ locale, namespace: 'states' }),
  ])

  return (
    <FrameScreen
      frame="providers"
      focal={
        <Focal
          label={provider('consents.detailTitle')}
          figure={
            <>
              <span>{provider('consents.documents.field.seller')}</span>
              <span className="font-normal text-muted-foreground">→</span>
              <span>{provider('consents.documents.field.buyer')}</span>
            </>
          }
          under={common(`provider.${k.provider}`)}
        />
      }
      foot={
        <>
          <Facts
            rows={[
              { key: 'instrument', label: provider('consents.documents.field.instrument'), value: market(`instrument.${k.instrument}`) },
              { key: 'units', label: provider('consents.documents.field.units'), value: <Units units={k.units} unitLabel={k.unitLabel} /> },
              {
                key: 'status',
                label: l('colState'),
                /* A flex box round the word, so its fill's padding counts in the row's height (an inline fill would
                   spill over the row's rhythm). */
                value: (
                  <span className="inline-flex">
                    <StateWord code={SENT}>{provider(`states.consentRequestState.${SENT}`)}</StateWord>
                  </span>
                ),
              },
            ]}
          />
          <Act button={<FakeButton>{provider('consents.sign')}</FakeButton>} state={<StateWord code={CONSENTED.code}>{states(`${CONSENTED.kind}.${CONSENTED.code}`)}</StateWord>} />
        </>
      }
    />
  )
}
