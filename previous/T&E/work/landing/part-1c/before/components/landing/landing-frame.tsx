/* <LandingFrame> — the front door's page frame (the landing rebuild, Part 1, 14 Oct 2026).

   <SignedOutFrame> (components/auth/auth-card.tsx) with `doors="signIn"`, `template="card"` and
   `landing`, reproduced attribute for attribute — the skip link, then the header, then the page's
   one <main> (`id="main"`, `data-landing`, the contract's landmark), then <SiteFooter> with the
   labels the frame passes — so the budget harness (e2e/budgets.ts P01, `data-template="card"`) and
   the accessibility journeys read `/` exactly as they read every signed-out page. Only the header
   differs: <LandingHeader> carries the brand lockup and three in-page links, which the sign-in and
   sign-up cards do not need. The signed-out frame itself is untouched (it is the auth lane's). */
import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'

import { SiteFooter } from '@/components/app/site-footer'
import { LandingHeader } from '@/components/landing/landing-header'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'

export async function LandingFrame({ locale, children }: { locale: Locale; children: ReactNode }) {
  const auth = await getTranslations('auth')
  const common = await getTranslations('common')
  return (
    <div className="flex min-h-dvh flex-col bg-background" data-template="card">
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
      />
    </div>
  )
}
