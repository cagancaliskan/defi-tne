/* The providers' screen · THE LETTER — a consent letter on the provider's desk (Round 4 · landing part 3, lane
   L3-WHO, 17 Oct 2026; REDRAWN in part 3b, lane L3B-WHO, 17 Oct 2026 — docs/ui-rules.md §5 "Round 4 · landing part 3b
   records"; addressed to the provider BY ROLE in part 7, lane C, 17 Oct 2026 — the landing audit's rank 13).

   WHY A LETTER. The founder, on part 3 (17 Oct 2026): the three readers "cannot be easily visibly seperated" and the
   section was "repeating itself on each part". What a provider meets is a letter it signs before anything moves
   ("Nothing moves without your written consent."), so the providers' screen is a PAPER SHEET lying on a desk, on the
   LEFT of the words (who-for.tsx mirrors this row's columns), drawn with fills only:
     · NO DESK (the founder, 17 Oct 2026, on the first 3b capture: "the outer grey thing is looking bad, fix" — the
       sheet stood on a second grey panel; now the sheet is the only container); the root is `md:order-first`
       puts it in the row's left column from `md` while the words stay first in reading order (and on a phone);
     · THE SHEET: the root itself — `rounded-xl bg-muted text-foreground`, at most 560 px wide, `p-7 md:p-9` — ONE
       fill on the page, no shadow and no ring: a portrait panel where the desk is a wide one and the phone a tall
       dark shell; the letter reads from its proportions and its words, not from a second ground. Inside, in the portal's own words (components/provider/consent-documents.tsx and the request
       sheet, app/[locale]/(provider)/provider/_sheets/request.tsx):
         the bar — the inbox's title "Consent requests" (`provider.inbox.title`) at the left, "Sample"
           (`landing.tiles.sample`) at the right;
         the letter's title "Consent letter" (`provider.consents.documents.letter`, `text-title` medium) and, under it,
           the provider it is addressed to BY ROLE, "Your provider" (`landing.tiles.yourProvider`, `text-headline`
           muted) — part 7: a NAMED provider's signed approval drawn three times on the page (the bento's tile, the
           how frame, this letter) reads to that provider's counsel as a claim (the audit's rank 13), and the reader
           of this row IS a provider, so the letter is addressed to them;
         the transfer it is about, "Seller → Buyer" — the letter's own field words
           (`provider.consents.documents.field.{seller,buyer}`), never a company: the sample names no company, so the
           letter's Seller and Buyer fields cannot be drawn as label / value rows without printing "Seller  Seller"
           (CLAUDE.md rule 2 — if the sample holds no value, draw none; a deviation from the brief, recorded);
         two of the letter's own fields as <Facts>: Instrument (`…field.instrument`) and Units (`…field.units`, <Units>);
         the letter's scope sentence, "This transfer only. Consent is given per transaction."
           (`provider.consents.documents.perTransaction`), `text-body` muted;
         the action row <Act>: the portal's press "Consent" (`provider.consents.sign`) → "Provider approved"
           (`states.slice.consented`).
     · NOT part 2's consent frame (how-frames/consent.tsx, the same letter's facts in the how section's dark frame):
       this is the paper itself, light, on a desk; it carries the letter's scope sentence and the portal's own press
       word, and it is signed in front of the reader.
     · THE ANIMATION "sign" (app/globals.css, inside `prefers-reduced-motion: no-preference`; the row carries
       `data-landing-who-anim="sign"`): the letter rises with the row; then the press is PRESSED (`landing-press`, a
       0.35 s dip to 96 % at 700 ms) and the arrow and the state appear after it (`landing-enter`, 0.45 s at 950 ms).
       Under reduced motion and without JavaScript everything is there at once.
   The instrument and the units are the sample's one transfer (lib/landing/sample.json `ticket`); the units are the
   only figure, in `[data-landing-data]`. A picture: `aria-hidden`, `inert`, nothing to press. At most 44
   elements (tests/unit/landing/who-frames.test.ts). Catalog searched for a letter sheet (17 Oct 2026, part 3b):
   nothing fits — docs/ui-rules.md §5 part 3b. */
import type { CSSProperties } from 'react'
import { getTranslations } from 'next-intl/server'

import { sampleTicket } from '../hero-tiles/sample-data'
import { Act, FakeButton, Facts, StateWord, Units, type FrameProps } from '../how-frames/parts'

/** The letter rises a beat after the words (the hero's `--enter-delay` idiom). */
const SCREEN_ENTER = { '--enter-delay': '150ms' } as CSSProperties
/** The slice's state once the provider consents: the press's outcome. */
const CONSENTED = { kind: 'slice', code: 'consented' } as const

export async function ProvidersFrame({ locale }: FrameProps) {
  const k = sampleTicket()
  const [l, market, provider, states] = await Promise.all([
    getTranslations({ locale, namespace: 'landing' }),
    getTranslations({ locale, namespace: 'market-common' }),
    getTranslations({ locale, namespace: 'provider' }),
    getTranslations({ locale, namespace: 'states' }),
  ])

  return (
    <div
      data-landing-who-screen="providers"
      data-landing-who-shape="letter"
      aria-hidden="true"
      inert
      data-landing-letter-sheet=""
      className="landing-rise flex w-full max-w-[560px] min-w-0 flex-col gap-6 rounded-xl bg-muted p-7 text-foreground md:order-first md:p-9"
      style={SCREEN_ENTER}
    >
      <div data-landing-who-screen-bar="" className="flex items-baseline justify-between gap-4 text-footnote text-muted-foreground">
        <span className="min-w-0">{provider('inbox.title')}</span>
        <span data-landing-sample="" className="shrink-0">
          {l('tiles.sample')}
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <p data-landing-letter-title="" className="m-0 text-title font-medium">
          {provider('consents.documents.letter')}
        </p>
        <p data-landing-letter-to="" className="m-0 text-headline text-muted-foreground">
          {l('tiles.yourProvider')}
        </p>
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <p data-landing-letter-parties="" className="m-0 flex flex-wrap items-baseline gap-x-3 text-headline font-medium">
          <span>{provider('consents.documents.field.seller')}</span>
          <span className="font-normal text-muted-foreground">→</span>
          <span>{provider('consents.documents.field.buyer')}</span>
        </p>
        <Facts
          rows={[
            { key: 'instrument', label: provider('consents.documents.field.instrument'), value: market(`instrument.${k.instrument}`) },
            { key: 'units', label: provider('consents.documents.field.units'), value: <Units units={k.units} unitLabel={k.unitLabel} /> },
          ]}
        />
      </div>
      <p data-landing-letter-scope="" aria-hidden="true" className="m-0 text-body text-muted-foreground">
        {provider('consents.documents.perTransaction')}
      </p>
      <Act button={<FakeButton>{provider('consents.sign')}</FakeButton>} state={<StateWord code={CONSENTED.code}>{states(`${CONSENTED.kind}.${CONSENTED.code}`)}</StateWord>} />
    </div>
  )
}
