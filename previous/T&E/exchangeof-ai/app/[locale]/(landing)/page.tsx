/* `/` — the front door.

   SIGNED IN it renders nothing of its own: it is the seat's default area (lib/auth/landing.ts
   — the first area the matrix gives the role; the shell's area switcher shows the rest). The
   login form sends a person here or straight to the same resolver's answer, so there is
   one answer to "where does this seat start?".

   SIGNED OUT it is the landing page (Round 3 · Stage 10, 10 Oct 2026; the plan the founder approved
   "as planned" — scratchpad round3/LANDING-PLAN.md — and STAGE10-SPEC's DOM contract). It is still a
   record, not a brochure: the claim is the price index, its value and its day, and the four real
   states a transfer passes through, both drawn from the frozen sample (lib/landing/sample.json, ADR-07);
   today's published values are Prices (`/series`), one header link away. Four sections, each with one
   job, each a thin file in components/landing/:

     hero       what this is, on a dark stage (part 1c, 16 Oct 2026: the founder's openhome-literal first
                screen): the h1 lighting up letter by letter, its own line (`landing.hero.lede` since the audit of
                17 Oct 2026, rank 6: a seller AND a buyer are addressed; `landing.lede` stays the closing's h2, so the
                first screen no longer repeats it), the page's ONE filled button, Request
                access, and (part 1e, the same day) the price index as a full-bleed candlestick chart drawn stick
                by stick, one canvas (components/landing/index-chart.tsx); the first scroll (part 1e) carries
                the chart into the index tile of a bento while the words fade, on one dark surface; since
                part 8 (18 Oct 2026) the bento is two tiles, the index and the providers whose commitments change
                hands — components/landing/hero-scene.tsx
     how        the four steps of a transfer (part 2, 17 Oct 2026): the first section after the hero, the same dark
                island, pinned — a big letter-reveal heading, four rows each naming its state in one word, and a dark
                product frame whose rebuilt screen changes with the step as you scroll — components/landing/how-scene.tsx
     who        people and one-person companies, teams, providers (part 3, 17 Oct 2026: moved up to directly after
                how, the first LIGHT section after the dark island, in the visitor's own theme; part 3b the same day,
                after the founder's line that the readers looked alike and the doors went unseen: three different
                shapes and compositions — a phone right of the words, a full-width desk under a band of words, a
                letter left of the words — each with its own entrance animation, and an outline door a reader —
                components/landing/who-for.tsx, its screens components/landing/who-frames/*, rendered on the server)
     closing    a still sign-off: the lockup, the message, the door and the waitlist link (part 5g, 17 Oct 2026: the
                founder — no animation) — components/landing/closing.tsx, on the third dark island. Before it, the
                same day: the page's set piece (part 5), redrawn (5b), recomposed (5d), its figure replaced (5e), and
                a dot-matrix chart that wrote the lockup on a loop (5f); docs/ui-rules.md §5 keeps the records

   THE PUBLISHED BAND IS RETIRED (17 Oct 2026, part 4): the strip of today's values after the who section
   (components/landing/published-band.tsx, band-marquee.tsx, and the catalog marquee under it) is gone. The hero's
   bento shows the price index as a tile, its value and its day, and the header's Prices link goes to /series, so
   the band repeated what the page already says. The page no longer reads `publishedSeries()` at all. The beacon's
   `band` event stays; its target is now the hero's bento (components/landing/beacon.tsx).

   "What we never do" REMOVED (17 Oct 2026, part 4): the founder — not a necessary part of a landing page; the hero's
   never line under its button carries the promise.

   Questions REMOVED (17 Oct 2026, part 5): the founder — below the readers only the closing. The five house folds
   (components/landing/questions.tsx) are deleted; the header's third link now goes to the readers (`#who`). The page
   renders hero → how → who → closing.

   THE FRAME is <LandingFrame> (components/landing/landing-frame.tsx; the landing rebuild, 14 Oct
   2026): the signed-out frame's markup attribute for attribute — `doors="signIn"`, `template="card"`,
   `landing` — with the landing's own header (the brand lockup, three in-page links). Sign in is the
   header's ghost door, so the hero owns the page's one filled button (T6, e2e/budgets.ts P01: the
   first screen is the hero). The contract's `data-landing` is on the frame's own <main>, the page's
   one landmark. `<PublishedTable>` moved off `/`; Prices draws the same rows.

   THE HERO'S TILE IS RENDERED HERE, on the server, and handed to the client scene as nodes: the
   providers tile (components/landing/hero-tiles/providers.tsx, part 8, 18 Oct 2026; the founder: "we target
   from all providers like openai, anthropic, elevenlabs and etc. all") is an async server component that
   reads its words from the messages, so it is rendered once at its desktop layout and once at its phone
   layout, and <HeroScene> shows the one the viewport needs. The four tiles before it (consent, audiences,
   ticket, quotes) are retired in part 8: the founder, "we already explain all those on our landing page
   later on". The other cell, the index, is the scene's own since part 1e: the chart's caption over the
   slot the chart lands in, so the page hands it the caption and no tile. The chart
   gets the index series of the same frozen sample as plain numbers (heights, never printed) and the
   sample's dated events inside its days as marks with their words (part 1e: the transfer's match,
   "Bought", and the provider's signed consent, "Approved" — the sample dates no offer and no
   settlement). Its caption is rendered here too, in plain words (part 1e; the founder: the series'
   code "is not making readers understand anything cuz it's technical"): what is drawn, the latest
   value through <FigureCell> in the series' unit and precision, the day through <Stamp> and the
   sample's own word, and one line on what to do with it — all inside one `[data-landing-data]`
   block. The observation is the sample's: `estimate` / `estimated` / EST, never `transacted`
   (lib/landing/sample.json is the seed's synthetic fixture, ADR-07).
   THE HOW SECTION'S FRAMES ARE RENDERED HERE TOO (part 2, 17 Oct 2026): the four rebuilt screens
   (components/landing/how-frames/*, lane L-FRAMES) are async server components, rendered once each and handed to the
   client <HowScene> with the step's words — its title and line (`landing.how.*`), the gloss of its state
   (`states.*`, the code in `HOW_STATE`) and the screen's name for the frame's top bar (`landing.how.frames.<frame>.screen`,
   lane L-FRAMES' words; the fourth step's screen is the `paid` frame), and the frame's one "Sample" word
   (`landing.tiles.sample`, part 2b: the frame's top bar carries it, no longer each screen).
   <Beacon> counts a view and the bento seen, first-party only (lib/landing/contract.ts).

   `force-dynamic` because it reads the session.

   IN ITS OWN ROUTE GROUP (go-live phase 1, lane A, 18 Oct 2026; was app/[locale]/page.tsx): `(landing)` adds no URL
   segment, so this is still `/`, and its `loading.tsx` paints only the stage ground — the shared skeleton
   (app/[locale]/loading.tsx) would flash a white ghost list in front of the dark hero. The page census does not move
   (a move, not a page). Its metadata (`generateMetadata`): the product's name as the whole title, the landing's own
   description (`landing.meta.description`), the canonical and hreflang set, and robots from the one switch
   (lib/site/metadata.ts). */
import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { FigureCell } from '@/components/figure/figure-cell'
import { Stamp } from '@/components/figure/stamp'
import { Beacon } from '@/components/landing/beacon'
import { Closing } from '@/components/landing/closing'
import { HeroScene, type HeroTile } from '@/components/landing/hero-scene'
import { ProvidersTile } from '@/components/landing/hero-tiles/providers'
import { HERO_SERIES_CODE, sampleConsent, sampleSeries, sampleTicket } from '@/components/landing/hero-tiles/sample-data'
import { BuyFrame } from '@/components/landing/how-frames/buy'
import { ConsentFrame } from '@/components/landing/how-frames/consent'
import { OfferFrame } from '@/components/landing/how-frames/offer'
import { PaidFrame } from '@/components/landing/how-frames/paid'
import { HowScene } from '@/components/landing/how-scene'
import { HOW_STATE, type HowStep } from '@/components/landing/how-steps'
import type { IndexChartMark } from '@/components/landing/index-chart'
import { LandingFrame } from '@/components/landing/landing-frame'
import { WhoFor } from '@/components/landing/who-for'
import { dec } from '@/domain/decimal'
import { redirect } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { landingFor } from '@/lib/auth/landing'
import { getSession } from '@/lib/auth/session'
import type { AppObservation } from '@/lib/fmt/figure'
import { seriesUnit } from '@/lib/index/observations'
import { routes } from '@/lib/routes'
import { publicPageMetadata } from '@/lib/site/page-metadata'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const l = await getTranslations({ locale, namespace: 'landing' })
  return publicPageMetadata({ locale: locale as Locale, path: routes.home, title: l('title'), description: l('meta.description'), absoluteTitle: true })
}

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await getSession()
  if (session) return redirect({ href: landingFor(session), locale: locale as Locale })

  const l = await getTranslations('landing')
  const states = await getTranslations('states')
  /* The hero: the providers tile at both layouts (part 8; the index cell is the scene's), and the index the chart draws
     (the frozen sample). */
  const lang = locale as Locale
  const tiles: HeroTile[] = [{ slug: 'providers', wide: <ProvidersTile locale={lang} layout="square" />, narrow: <ProvidersTile locale={lang} layout="portrait" /> }]
  const hero = sampleSeries(HERO_SERIES_CODE)
  /* The closes the hero's chart draws. (The closing's band drew them too in parts 5b–5d; since part 5g, 17 Oct 2026,
     the closing is still and draws no chart.) */
  const indexValues = hero.history.map((p) => dec(p.value).toNumber())
  /* The chart's marks: the sample's dated events, each on the day it happened, kept only when the event is about the
     SAME instrument as the chart's series AND that day is one of the series' days (never a date made up to fit, never
     an Azure event drawn on the OpenAI chart). The sample dates the transfer's match (its ticket's `matchedAt`) and
     the provider's signed consent (`signedOn`), both on azure_ptu; the hero series is the OpenAI one (the only one
     with enough days), so today no mark is drawn — they appear when the sample dates an event on the charted
     instrument. "Offered" and "Sold" are never dated in the sample. */
  const markWords = {
    offered: l('hero.figure.marks.offered'),
    bought: l('hero.figure.marks.bought'),
    approved: l('hero.figure.marks.approved'),
    sold: l('hero.figure.marks.sold'),
  }
  const events: { kind: keyof typeof markWords; on: string; instrument: string }[] = [
    { kind: 'approved', on: sampleConsent().signedOn, instrument: sampleConsent().instrument },
    { kind: 'bought', on: sampleTicket().matchedAt.slice(0, 10), instrument: sampleTicket().instrument },
  ]
  const indexMarks: IndexChartMark[] = events.flatMap(({ kind, on, instrument }) => {
    if (instrument !== hero.instrument) return []
    const day = hero.history.findIndex((p) => p.day === on)
    return day < 0 ? [] : [{ day, kind, word: markWords[kind] }]
  })
  /* The chart's caption, in plain words: what is drawn, its latest value, the day, and what to do with it. Since part 9
     (18 Oct 2026; the founder: "the main texts and titles are fucking small but examples and logos and etc. are fucking
     big") its words are the landing editorial scale (app/globals.css): the label and the day `landing-t-label`, the value
     `landing-t-value`, the last line `landing-t-line` in `max-w-sm` (two lines at every window; the caption's height is
     worked through in components/landing/hero-scene.tsx). */
  const unit = seriesUnit(hero.unit)
  const latestValue: AppObservation = {
    value: hero.latest.value,
    unit,
    decimals: hero.decimals,
    observedAt: hero.latest.publishedAt,
    quality: 'estimated',
    sourceKind: 'estimate',
    provenanceTag: 'EST',
    methodologyVersion: hero.methodologyVersion,
    method: '#ref-v0',
  }
  const figureCaption = (
    <div data-landing-data="" className="flex flex-col items-end gap-1 text-right">
      <span className="landing-t-label text-muted-foreground">{l('hero.figure.series')}</span>
      {/* `data-landing-index-value`: the static bento holds this value at the landing's value step too (hero-scene.tsx, rank 11). */}
      <span className="landing-t-value font-medium text-foreground" data-landing-index-value="">
        <span className="sr-only">{l('hero.figure.latest')} </span>
        <FigureCell o={latestValue} column={{ unit, decimals: hero.decimals }} where="landing:hero:figure" />
      </span>
      <span className="landing-t-label text-muted-foreground">
        <Stamp iso={hero.latest.day} mode="dateOnly" />
        {' · '}
        {l('tiles.sample')}
      </span>
      <span className="max-w-sm landing-t-line text-muted-foreground">{l('hero.figure.line')}</span>
    </div>
  )

  /* How a transfer works: the four steps, each with its words, its state's gloss, its screen's name and its frame. */
  const howSteps: HowStep[] = [
    { key: 'offer', title: l('how.offer.title'), line: l('how.offer.line'), gloss: states(HOW_STATE.offer.key), screen: l('how.frames.offer.screen'), frame: <OfferFrame locale={lang} /> },
    { key: 'buy', title: l('how.buy.title'), line: l('how.buy.line'), gloss: states(HOW_STATE.buy.key), screen: l('how.frames.buy.screen'), frame: <BuyFrame locale={lang} /> },
    { key: 'consent', title: l('how.consent.title'), line: l('how.consent.line'), gloss: states(HOW_STATE.consent.key), screen: l('how.frames.consent.screen'), frame: <ConsentFrame locale={lang} /> },
    { key: 'delivered', title: l('how.delivered.title'), line: l('how.delivered.line'), gloss: states(HOW_STATE.delivered.key), screen: l('how.frames.paid.screen'), frame: <PaidFrame locale={lang} /> },
  ]

  return (
    <LandingFrame locale={lang}>
      {/* The contract's `main[data-landing]` is the frame's own <main>; the sections are its direct
          children, so there is one landmark and no wrapper of ours. */}
      <HeroScene
        title={l('hero.title')}
        description={l('hero.lede')}
        never={l('never')}
        ctaLabel={l('requestAccess')}
        ctaHref={routes.auth.signup}
        figureLabel={l('hero.figureLabel')}
        figureCaption={figureCaption}
        indexValues={indexValues}
        indexMarks={indexMarks}
        tiles={tiles}
      />
      <HowScene title={l('how.title')} steps={howSteps} ctaLabel={l('requestAccess')} ctaHref={routes.auth.signup} sample={l('tiles.sample')} />
      <WhoFor locale={lang} />
      <Closing />
      <Beacon locale={lang} />
    </LandingFrame>
  )
}
