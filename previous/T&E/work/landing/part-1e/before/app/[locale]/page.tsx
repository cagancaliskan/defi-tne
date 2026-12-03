/* `/` — the front door.

   SIGNED IN it renders nothing of its own: it is the seat's default area (lib/auth/landing.ts
   — the first area the matrix gives the role; the shell's area switcher shows the rest). The
   login form sends a person here or straight to the same resolver's answer, so there is
   one answer to "where does this seat start?".

   SIGNED OUT it is the landing page (Round 3 · Stage 10, 10 Oct 2026; the plan the founder approved
   "as planned" — scratchpad round3/LANDING-PLAN.md — and STAGE10-SPEC's DOM contract). It is still a
   published record, not a brochure: the claim is today's published values, read through
   `publishedSeries()` — the same view, role and values as Prices and /series/[id] — and the four
   real states a transfer passes through. Seven sections, each with one job, each a thin file in
   components/landing/:

     hero       what this is, on a dark stage (part 1c, 16 Oct 2026: the founder's openhome-literal first
                screen): the h1 lighting up letter by letter, the lede, the page's ONE filled button, Request
                access, and (part 1d, the same day) the price index as a full-bleed price chart grown from the
                Open mark, one canvas (components/landing/index-chart.tsx); the first scroll shrinks the stage
                away into a bento of five live tiles drawn from the frozen sample
                (youcefbnm/hero-gallery-scroll-animation) — components/landing/hero-scene.tsx
     published  today's values moving across the page, dated (kevingirelli/marquee)
     how        the four steps, each with the state chip the Market shows (danielpetho/stacking-cards)
     who        people and one-person companies, teams, providers — one link each
     never      what we never do — the single inverted band
     questions  five house folds in mohammadshehadeh/faq-05's two-column layout
     closing    one calm repeat of Request access (outline), and the waitlist line

   THE FRAME is <LandingFrame> (components/landing/landing-frame.tsx; the landing rebuild, 14 Oct
   2026): the signed-out frame's markup attribute for attribute — `doors="signIn"`, `template="card"`,
   `landing` — with the landing's own header (the brand lockup, three in-page links). Sign in is the
   header's ghost door, so the hero owns the page's one filled button (T6, e2e/budgets.ts P01: the
   first screen is the hero). The contract's `data-landing` is on the frame's own <main>, the page's
   one landmark. `<PublishedTable>` moved off `/`; Prices draws the same rows.

   THE HERO'S TILES ARE RENDERED HERE, on the server, and handed to the client scene as nodes: the five
   tile components (components/landing/hero-tiles/*) are async server components that read their words
   from the messages, so each is rendered once at its desktop layout and once at its phone layout
   (cells 2 and 3 are hidden below `md`), and <HeroScene> shows the one the viewport needs. The chart
   gets the index series of the same frozen sample as plain numbers (heights, never printed), and its
   caption is rendered here too, the index tile's way: the series' name, the latest value through
   <FigureCell> in the series' unit and precision, the kind word and the day through <Stamp>, and the
   sample's own word — all inside one `[data-landing-data]` block, because the name carries digits
   ("D2", "6-12"). The observation is the sample's: `estimate` / `estimated` / EST, never `transacted`
   (lib/landing/sample.json is the seed's synthetic fixture, ADR-07).
   <Beacon> counts a view and a band seen, first-party only (lib/landing/contract.ts).

   `force-dynamic` because it reads the session and the current day. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { FigureCell } from '@/components/figure/figure-cell'
import { Stamp } from '@/components/figure/stamp'
import { publishedTableLabels, latestAsOf } from '@/components/index/published-table'
import { Beacon } from '@/components/landing/beacon'
import { Closing } from '@/components/landing/closing'
import { HeroScene, type HeroTile } from '@/components/landing/hero-scene'
import { AudiencesTile } from '@/components/landing/hero-tiles/audiences'
import { ConsentTile } from '@/components/landing/hero-tiles/consent'
import { IndexTile } from '@/components/landing/hero-tiles/index'
import { QuotesTile } from '@/components/landing/hero-tiles/quotes'
import { HERO_SERIES_CODE, sampleSeries } from '@/components/landing/hero-tiles/sample-data'
import { TicketTile } from '@/components/landing/hero-tiles/ticket'
import { HowItWorks } from '@/components/landing/how-it-works'
import { LandingFrame } from '@/components/landing/landing-frame'
import { NeverBand } from '@/components/landing/never-band'
import { PublishedBand } from '@/components/landing/published-band'
import { Questions } from '@/components/landing/questions'
import { WhoFor } from '@/components/landing/who-for'
import { dec } from '@/domain/decimal'
import { redirect } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { landingFor } from '@/lib/auth/landing'
import { getSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import type { AppObservation } from '@/lib/fmt/figure'
import { seriesUnit } from '@/lib/index/observations'
import { routes } from '@/lib/routes'
import { publishedSeries } from '@/lib/queries/index/public'

export const dynamic = 'force-dynamic'

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const session = await getSession()
  if (session) return redirect({ href: landingFor(session), locale: locale as Locale })

  const l = await getTranslations('landing')
  const series = await publishedSeries()
  /* The day the band's heading names: the latest `asOf` among today's rows. */
  const latest = latestAsOf(series)
  /* The figure words the Prices table prints, so a value reads the same on both pages. */
  const labels = await publishedTableLabels(locale, { region: l('bandLabel'), observedAt: clock().iso() })
  /* The hero: five tiles at both layouts, and the index the chart draws (the frozen sample). */
  const lang = locale as Locale
  const tiles: HeroTile[] = [
    { slug: 'index', wide: <IndexTile locale={lang} layout="wide" />, narrow: <IndexTile locale={lang} layout="portrait" /> },
    { slug: 'consent', wide: <ConsentTile locale={lang} layout="square" />, narrow: null },
    { slug: 'audiences', wide: <AudiencesTile locale={lang} layout="square" />, narrow: null },
    { slug: 'ticket', wide: <TicketTile locale={lang} layout="wide" />, narrow: <TicketTile locale={lang} layout="portrait" /> },
    { slug: 'quotes', wide: <QuotesTile locale={lang} layout="wide" />, narrow: <QuotesTile locale={lang} layout="portrait" /> },
  ]
  const hero = sampleSeries(HERO_SERIES_CODE)
  const indexValues = hero.history.map((p) => dec(p.value).toNumber())
  /* The chart's caption: the latest value of the series it draws, as the index tile states it. */
  const ix = await getTranslations('index')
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
      <span className="text-footnote text-muted-foreground">{hero.displayName}</span>
      <span className="text-title font-medium text-foreground">
        <span className="sr-only">{l('hero.figure.latest')} </span>
        <FigureCell o={latestValue} column={{ unit, decimals: hero.decimals }} where="landing:hero:figure" />
      </span>
      <span className="text-footnote text-muted-foreground">
        {hero.latest.kind === 'assessment' ? ix('public.assessmentGloss') : ix('public.indexGloss')}
        {' · '}
        <Stamp iso={hero.latest.day} mode="dateOnly" />
        {' · '}
        {l('tiles.sample')}
      </span>
    </div>
  )

  return (
    <LandingFrame locale={lang}>
      {/* The contract's `main[data-landing]` is the frame's own <main>; the sections are its direct
          children, so there is one landmark and no wrapper of ours. */}
      <HeroScene
        title={l('hero.title')}
        description={l('lede')}
        never={l('never')}
        ctaLabel={l('requestAccess')}
        ctaHref={routes.auth.signup}
        figureLabel={l('hero.figureLabel')}
        figureCaption={figureCaption}
        indexValues={indexValues}
        tiles={tiles}
      />
      <PublishedBand series={series} latest={latest} labels={labels} />
      <HowItWorks />
      <WhoFor />
      <NeverBand />
      <Questions />
      <Closing />
      <Beacon locale={lang} />
    </LandingFrame>
  )
}
