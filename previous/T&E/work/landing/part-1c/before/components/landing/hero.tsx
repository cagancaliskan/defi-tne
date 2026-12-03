/* The landing's hero (Round 3 · Stage 10, lane A; landing plan §3 row 1, §4 "Hero", §5. Rebuilt
   14 Oct 2026 — the landing rebuild, Part 1: the first screen shows the product).

   ITS ONE JOB is to say what this is, and since 14 Oct 2026 to show it. Two rows:

     1. THE TEXT. The catalog's `felipemenezes098/hero-05` #19075 (components/ui/hero-05.tsx, written
        verbatim but for C5 — docs/ui-rules.md §5) draws it as the author shipped it: the tagline
        bottom-left (cols 1–4), the headline, one line and the one call to action at the right
        (cols 7–12). Nothing is centred.
     2. THE PRODUCT. <ScreenBand> (components/landing/screen-band.tsx): a curved, streaming row of
        real screens of the built product (`ruixen.ui/tilted-grid-hero` #36749), a caption saying so,
        and a Pause control.

   What hero-05 is given, unchanged from Round 3 but for the title:
     · `variant="compact"`, `landscapeImage=""` (so it loads no image of its own — zero third-party
       requests, CLAUDE.md rule 8; the screens are same-origin files the band loads) and
       `animation="none"` (no entrance: it would hurt LCP and hide the page without JavaScript,
       plan §4 "Motion").
     · The secondary CTA is never enabled: its default variant is `link`, which underlines.
     · The ONE filled button of the page — "Request access" → `routes.auth.signup`. It goes through
       the catalog's own `<Cta>`, whose link is the locale `Link` (C1, ui-rules §5), and carries the
       contract's `data-landing-cta` plus the Button's `data-slot`/`data-variant` that the budget
       harness counts filled buttons by (C2). It is 44 px tall and carries the control radius:
       `className: 'h-11 rounded-lg'` and nothing else (C3, amended Round 4 · D4).
     · THE TITLE is `landing.lede` (the page passes it), rolled in by <HeroTitle> (`ibelick/text-roll`
       #56) — C5: hero-05's `title` is a `React.ReactNode`, so the rolling headline is the page's h1
       inside the catalog hero, and its accessible name is still the lede exactly. The line under it
       is `landing.never` (we are never a party).

   THE FIRST SCREEN is the hero (T6, e2e/budgets.ts P01: ≤ 5 controls, `fold: 'title'`). On a wide
   screen the wrapper fills at least the screen under the 56 px header less 40 px (Round 4, D4), as
   a two-row grid: the text in the `auto` row, the band in the `minmax(0,1fr)` row that takes what
   the text leaves — the band grows to fill it (up to 46svh) and its caption row, Pause included,
   ends inside the first screen. Measured in Round 4 (1440×810) the text is 399 px in EN and 439 px
   in TR, so with the 56 px header it ends at 455 / 495 px (Request access 40 px above that, the
   catalog's own bottom padding) and the band row takes the rest down to 770 px. Round 4's air row
   is gone: the band is what fills the screen now. In DOM order the text comes first, so on a phone
   the band (40svh) follows Request access, which still ends inside 844 px (landing.spec.ts (e)).
     · D2 (founder, 10 Oct 2026): the catalog's `font-serif` resolves to the house sans. The wrapper
       sets `--font-serif: var(--font-body)` — a theme variable on our element; the catalog file is
       untouched. `.catalog` on the wrapper lets the components keep their own type (ADR-0007).

   Server component; the catalog hero, the title and the band are client components and take plain
   strings and the locale. */
import type { CSSProperties } from 'react'
import { getTranslations } from 'next-intl/server'

import { HeroTitle } from '@/components/landing/hero-title'
import { ScreenBand } from '@/components/landing/screen-band'
import { Hero05 } from '@/components/ui/hero-05'
import type { Locale } from '@/i18n/routing'
import { HERO_SCREENS, screenAltKey, type ScreenSlug } from '@/lib/landing/screens'
import { routes } from '@/lib/routes'

const SERIF_IS_SANS = { '--font-serif': 'var(--font-body)' } as CSSProperties

/** `title` is `landing.lede`, resolved by the page: the page's one intro (tests/perimeter/quiet-pass.test.ts
 *  ALLOW `app/[locale]/page.tsx` · `landing.lede`, reason '/'). `locale` picks the band's screens. */
export async function Hero({ title, locale }: { title: string; locale: Locale }) {
  const l = await getTranslations('landing')
  const alts = Object.fromEntries(HERO_SCREENS.map((slug) => [slug, l(screenAltKey(slug))])) as Record<ScreenSlug, string>
  return (
    <section
      data-landing-section="hero"
      className="catalog lg:grid lg:min-h-[calc(100svh-6rem)] lg:grid-rows-[auto_minmax(0,1fr)]"
      style={SERIF_IS_SANS}
    >
      <Hero05
        variant="compact"
        animation="none"
        landscapeImage=""
        tagline={l('tagline')}
        title={<HeroTitle text={title} />}
        description={l('never')}
        primaryCTA={{
          ctaEnabled: true,
          text: l('requestAccess'),
          link: routes.auth.signup,
          variant: 'default',
          size: 'lg',
          className: 'h-11 rounded-lg',
          data: { 'data-landing-cta': 'request-access', 'data-slot': 'button', 'data-variant': 'default' },
        }}
      />
      <ScreenBand
        locale={locale}
        labels={{ caption: l('hero.screens.caption'), pause: l('hero.screens.pause'), play: l('hero.screens.play'), alts }}
      />
    </section>
  )
}
