/* The single root layout. `[locale]` sits at the top of app/, so `/en/…` and `/tr/…`
   render here and the locale-less report link `/r/[id]` (package J) gets its own
   app/r/layout.tsx. `lang` fixes Turkish upper-casing (i → İ) in CSS and screen readers.
   The theme is re-read from the `te-theme` cookie on the server so the render already
   carries data-theme and there is no flash. An absent cookie depends on who is asking
   (founder, 14 Oct 2026, the landing rebuild): a SIGNED-IN person gets the dark ground, as
   since 18 Sep 2026, and following the operating system stays the named choice `system`
   (components/theme-switch.tsx); a STRANGER — no Better Auth session cookie on the request
   (`SESSION_COOKIE_NAMES`, lib/http/action-body-cap.ts) — gets the system: no stamp, so light
   unless the operating system asks for dark (the `dark` variant's second arm, app/globals.css).
   The cookie's presence is the whole test: the stamp is a paint decision, never a permission.
   `/r/[id]` keeps its own root layout and stays light, because a finance signatory prints it.

   THE SITE'S METADATA (go-live phase 1, lane A, 18 Oct 2026; lib/site/metadata.ts): `metadataBase` from the app URL,
   the title template, the description (the hero's own line, `landing.hero.lede`, in the page's locale), the Open
   Graph and Twitter cards (one locale-neutral image, `/og/landing.png`), the icons — and `noindex`, always. A public
   page lifts it in its own `generateMetadata` through `robotsFor(path)`, which says `index` only when
   `SITE_INDEXING=on` and the path is not always-noindex; every other page keeps this default (default-deny). */
import { hasLocale } from 'next-intl'
import { getMessages, getTimeZone, getTranslations, setRequestLocale } from 'next-intl/server'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'

import '@/app/globals.css'
import { fontVariables } from '@/app/fonts'
import { SESSION_COOKIE_NAMES } from '@/lib/http/action-body-cap'
import { readTheme, themeStamp } from '@/lib/theme'
import { ProvenanceDismiss } from '@/components/figure/provenance-dismiss'
import { TooltipProvider } from '@/components/ui/tooltip'
import { routing } from '@/i18n/routing'
import { isProductionEnv, pickClientMessages } from '@/i18n/client-messages'
import { IntlClientProvider } from '@/components/app/intl-client-provider'
import { siteMetadata } from '@/lib/site/metadata'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: asked } = await params
  const locale = hasLocale(routing.locales, asked) ? asked : routing.defaultLocale
  const l = await getTranslations({ locale, namespace: 'landing' })
  return siteMetadata({ locale, description: l('hero.lede'), ogAlt: l('meta.ogAlt') })
}

export default async function LocaleLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params
  if (!hasLocale(routing.locales, locale)) notFound()
  setRequestLocale(locale)

  const jar = await cookies()
  const signedOut = !SESSION_COOKIE_NAMES.some((name) => jar.has(name))
  const dataTheme = themeStamp(readTheme(jar.get('te-theme')?.value, signedOut ? 'system' : 'dark')) ?? undefined
  // SEC-019: the browser gets the namespaces client components read, never the whole
  // catalogue (staff procedures, the TM rules). i18n/client-messages.ts has the list.
  const clientMessages = pickClientMessages(await getMessages())
  // #30: the provider is a client wrapper so a client component's missing message follows the
  // server's rule (throw outside production, never a key path in it). Functions cannot be
  // handed across from here, so it gets the data and builds its own onError/fallback.
  const timeZone = await getTimeZone()

  return (
    <html lang={locale} data-theme={dataTheme} className={fontVariables}>
      <body>
        <IntlClientProvider locale={locale} messages={clientMessages} timeZone={timeZone} production={isProductionEnv()}>
          {/* One listener for every provenance popover in the document (SC 1.4.13).
              It renders nothing and touches no figure's markup. */}
          <ProvenanceDismiss />
          <TooltipProvider>{children}</TooltipProvider>
        </IntlClientProvider>
      </body>
    </html>
  )
}
