/* Step 1's screen · Sell, rebuilt (Round 4 · landing part 2, lane L-FRAMES, 17 Oct 2026; recomposed in part 2b,
   lane L-FRAMES-2, 17 Oct 2026 — parts.tsx says how).

   What the seller meets on Sell in one screen (app/[locale]/(customer)/market/transfers/new, components/market/
   sell-flow.tsx), cut to what step 1 says — "Pick the commitment and set your price.":
     · FOCAL: "Your price" (`market-seller.sell.price.lineAsk`) — the price per unit as <Money> at display presence,
       with Sell's "per <unit>" word beside it (`register.form.unit.*`, the commitment form's own);
     · ROWS: the commitment, CHOSEN: on the light location fill (a selected thing), its instrument
       (`market-common.instrument.*`) and the units it offers, labelled with Sell's own "Commitment"
       (`market-seller.sell.what.commitment`); then Sell's one origin question as a fact row, answered No
       (`market-seller.sell.unusual.question`, `market-seller.wizard.no` — the sample's transfer went on the market, so
       nothing unusual was declared); then the one tick, ticked, in the product's own words: the personal
       seller's terms tick (`market-seller.sell.terms.confirmPersonal`, "I sign these transfer terms for myself.") —
       the short signed text the product already holds, read and never reworded (a legal key,
       tests/unit/messages/legal-keys.ts);
     · ACTION: the press "Offer it" (`landing.how.frames.offer.button`) and where it leads: the offer's state, "On
       offer" (`states.listing.listed`). Since part 7 (17 Oct 2026, the audit's rank 1: "the pictures' drawn buttons
       outshine the real doors") every drawn press is one tier below the page's doors — an eight per cent ink fill
       with the foreground ink, parts.tsx <FakeButton> — so the section's real door is the stronger press.
   Every figure is the sample's (lib/landing/sample.json: the Azure transfer, 100 PTU-month at $118.00 per unit).

   CATALOG SEARCH (17 Oct 2026, `mcp__plugin_21st_21st__search`) for the four screens:
     "checkout payment sheet order summary pay button" — #7477 Payment Summary (animated card), #25322 / #25091 payment
       card forms (card number, expiry and CVC inputs: real inputs, card digits), #36084 Checkout Summary (pulled: its own
       Intl formatter where fmt-v0 is the only one, money as integer minor units in JS numbers where rule 3 wants
       Decimal, its own surface / radius tokens and an enter-fade motion helper, a `border-t` rule over the total,
       `text-sm` / `text-xs`), #29356 Order Summary Separator (pulled: hard-coded copy and figures, `text-sm`, a
       `text-success` hue on a row, a Radix Separator), #7053 Checkout Form (inputs and a Place Order button), #7478
       payment selector (radio controls, motion), #7498 (avatar stack, a clickable sub-section), #28473 invoice table
       (status badges, download buttons, more than three columns);
     "sell order form price per unit total" — #19887 Price (its own Intl formatting), #24942 add-on selector
       (checkboxes and a live total), #28324 price range input group (bordered inputs), #27098 / #28176 pricing
       sliders, #3034 / #6261 pricing plan grids, #25094 invoice builder (dialogs);
     "document approval signed letter approve" — #23595 / #26580 / #23792 approval cards (an agent's question, radio
       options, controls), #26945 Signature Pad (a drawing canvas), #12387 / #12362 / #12373 agent tool cards,
       #26522 / #8888 approve-reject button pairs (real buttons, icon motion), #24840 a requests dropdown;
     "payout received balance card paid status" — #5214 / #29187 wallet cards (card art, swipe), #7633 Withdrawal Card
       (an account selector with a layout animation), #25160 / #25169 payments tables (coloured status badges),
       #2514 Card Status List (framer-motion), #25174 billing card (a progress bar), #7759 shipment card;
     "app screen mockup inside device frame static product UI" — #29339 iPad, #6474 / #1542 iPhone mockups (an SVG
       device chassis wider than 120 px: a second image, and the frame is L-HOW's dark fill), #23322 / #23323 device
       mockups (a chat UI), #20020 phone carousel (controls, autoplay), #24478 hero with device mockups, #31173
       screenshot capture (motion), #9679 spatial showcase (framer-motion).
   Each is a live form, a control, a coloured badge, motion or a device drawing, where a frame here is a still picture
   of OUR screen in the product's own words and figures. Nothing fits without edits that would be the whole file, so
   the screens are hand-written from house type roles and the figure family (parts.tsx).

   PART 2B CATALOG SEARCH (17 Oct 2026, `mcp__plugin_21st_21st__search`, components) for the recomposition — a sheet
   with one large figure, fact rows and a pinned press, and a transfer's path as a list:
     "payment confirmation sheet large amount summary rows pay button" — #7477 Payment Summary (animated), #25091 /
       #25322 card forms (real inputs), #28473 / #22187 invoice tables (status badges, row actions), #25169 / #25160
       payments tables (coloured badges), #379 Dialog, #9038 Order Confirmation Card (framer-motion), #6492 Ticket
       Confirmation Card (already pulled in part 1c: Intl formatters, shadow, a barcode SVG);
     "vertical order status progress list dots steps tracker" — #37491 Delivery progress (pulled: a bordered card, real
       <button> rows that expand, a `role="progressbar"` line growing between the steps, `bg-emerald-500` /
       `bg-blue-500 animate-pulse` dots, `text-[10px]` uppercase tracking, an SVG), #23569 Task Steps (pulled: `motion`
       springs and a spinning arc, `text-[12.5px]`, stone / emerald / red palette hues, a live region), #28558 / #29866 /
       #29815 steppers (a connecting line, check icons, motion), #17921 dot pager (a carousel control), #3422 / #4298 /
       #29469 / #19143 progress bars (a bar is a line as a marker).
   Each is a control, a line between the steps, a hue, motion or a named size; nothing fits unmodified, so the
   recomposition stays hand-written from the same house pieces. */
import { getTranslations } from 'next-intl/server'

import { currencyOf, perUnitKey, sampleTicket } from '../hero-tiles/sample-data'
import { Act, Amount, FakeButton, Facts, Focal, FrameScreen, StateWord, Tick, Units, type FrameProps } from './parts'

/** The offer's state once the press goes through: the sample quote board's own "On offer". */
const LISTED = { kind: 'listing', code: 'listed' } as const

export async function OfferFrame({ locale }: FrameProps) {
  const k = sampleTicket()
  const [l, market, seller, register, states] = await Promise.all([
    getTranslations({ locale, namespace: 'landing' }),
    getTranslations({ locale, namespace: 'market-common' }),
    getTranslations({ locale, namespace: 'market-seller' }),
    getTranslations({ locale, namespace: 'register' }),
    getTranslations({ locale, namespace: 'states' }),
  ])
  const perUnit = perUnitKey(k.unitLabel)

  return (
    <FrameScreen
      frame="offer"
      focal={
        <Focal
          label={seller('sell.price.lineAsk')}
          figure={<Amount v={k.pricePerUnit} currency={currencyOf(k.currency)} decimals={k.decimals} />}
          unit={perUnit !== null ? register(perUnit) : undefined}
        />
      }
      foot={
        <>
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex min-w-0 flex-col gap-2">
              <span className="text-body text-muted-foreground">{seller('sell.what.commitment')}</span>
              <div
                data-landing-frame-chosen=""
                className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 rounded-lg bg-accent-ui px-4 py-3.5 text-body text-accent-ui-foreground"
              >
                <span className="font-medium">{market(`instrument.${k.instrument}`)}</span>
                <Units units={k.units} unitLabel={k.unitLabel} />
              </div>
            </div>
            <Facts rows={[{ key: 'unusual', label: seller('sell.unusual.question'), value: seller('wizard.no') }]} />
            <Tick>{seller('sell.terms.confirmPersonal')}</Tick>
          </div>
          <Act button={<FakeButton>{l('how.frames.offer.button')}</FakeButton>} state={<StateWord code={LISTED.code}>{states(`${LISTED.kind}.${LISTED.code}`)}</StateWord>} />
        </>
      }
    />
  )
}
