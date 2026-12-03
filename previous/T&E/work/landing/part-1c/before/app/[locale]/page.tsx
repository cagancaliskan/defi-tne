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

     hero       what this is, and the product itself: the page's ONE filled button, Request access
                (felipemenezes098/hero-05), over a curved band of real screens (ruixen.ui/tilted-grid-hero)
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
   <Beacon> counts a view and a band seen, first-party only (lib/landing/contract.ts).

   `force-dynamic` because it reads the session and the current day. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { publishedTableLabels, latestAsOf } from '@/components/index/published-table'
import { Beacon } from '@/components/landing/beacon'
import { Closing } from '@/components/landing/closing'
import { Hero } from '@/components/landing/hero'
import { HowItWorks } from '@/components/landing/how-it-works'
import { LandingFrame } from '@/components/landing/landing-frame'
import { NeverBand } from '@/components/landing/never-band'
import { PublishedBand } from '@/components/landing/published-band'
import { Questions } from '@/components/landing/questions'
import { WhoFor } from '@/components/landing/who-for'
import { redirect } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { landingFor } from '@/lib/auth/landing'
import { getSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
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

  return (
    <LandingFrame locale={locale as Locale}>
      {/* The contract's `main[data-landing]` is the frame's own <main>; the sections are its direct
          children, so there is one landmark and no wrapper of ours. */}
      <Hero title={l('lede')} locale={locale as Locale} />
      <PublishedBand series={series} latest={latest} labels={labels} />
      <HowItWorks />
      <WhoFor />
      <NeverBand />
      <Questions />
      <Closing />
      <Beacon locale={locale as Locale} />
    </LandingFrame>
  )
}
