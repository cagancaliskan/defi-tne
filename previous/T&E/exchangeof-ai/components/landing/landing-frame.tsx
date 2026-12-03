/* <LandingFrame> — the front door's page frame (the landing rebuild, Part 1, 14 Oct 2026; the
   header became an overlay in part 1c, 16 Oct 2026).

   <SignedOutFrame> (components/auth/auth-card.tsx) with `doors="signIn"`, `template="card"` and
   `landing`, reproduced attribute for attribute — the skip link, then the header, then the page's
   one <main> (`id="main"`, `data-landing`, the contract's landmark), then <SiteFooter> with the
   labels the frame passes — so the budget harness (e2e/budgets.ts P01, `data-template="card"`) and
   the accessibility journeys read `/` exactly as they read every signed-out page. Two things
   differ. The footer's row starts with "Sign in" and "Price index" (the audit of 17 Oct 2026, rank 12:
   the overlay header scrolls away, so past the first screen a returning customer had no Sign in, and a
   phone no link to the prices) — the header's own two words, `nav.items.login` and
   `landing.header.nav.prices`, through SiteFooter's two optional labels, which no other page passes. And
   the header: <LandingHeader> carries the brand lockup and three in-page links, and since part 1c it
   lies OVER the page (`absolute`, components/landing/landing-header.tsx), so the root is the
   positioned box it is laid against and <main> starts at the very top: the hero's dark stage runs
   under the header.

   THE FIRST SCROLL NEEDS PLAIN ANCESTORS. The hero's track (components/landing/hero-scene.tsx,
   `youcefbnm/hero-gallery-scroll-animation` #1849) pins a sticky grid and a fixed layer, which a
   `transform`, a `filter` or an `overflow` other than visible on any ancestor would break. The root
   and <main> are plain flex columns and must stay so. The signed-out frame itself is untouched
   (it is the auth lane's). */
import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'

import { SiteFooter } from '@/components/app/site-footer'
import { LandingHeader } from '@/components/landing/landing-header'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'

export async function LandingFrame({ locale, children }: { locale: Locale; children: ReactNode }) {
  const auth = await getTranslations('auth')
  const common = await getTranslations('common')
  const nav = await getTranslations('nav')
  const landing = await getTranslations('landing')
  return (
    <div className="relative flex min-h-dvh flex-col bg-background" data-template="card">
      <a
        href="#main"
        className="plain visually-hidden focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-background focus:px-3 focus:py-2"
      >
        {common('shell.skipToContent')}
      </a>
      <LandingHeader />
      <main id="main" className="flex flex-1 flex-col" data-landing="">
        {children}
      </main>
      <SiteFooter
        locale={locale}
        here={routes.home}
        legalLine={auth('shared.legalLine')}
        methodLabel={auth('shared.footerMethod')}
        contactLabel={auth('shared.footerContact')}
        signInLabel={nav('items.login')}
        pricesLabel={landing('header.nav.prices')}
      />
    </div>
  )
}
