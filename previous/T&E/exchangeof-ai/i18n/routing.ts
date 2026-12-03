/* Locale routing. Pattern from Desktop/fc/website/lib/i18n/routing.ts, with the app's
   choices: English is the default, BOTH locales are always prefixed (`/en/…`, `/tr/…`),
   no IP or Accept-Language detection and no locale cookie — the URL is the only source of
   language, so a shared link opens in the language it was shared in. No translated
   slugs: routes are stable identifiers (lib/routes.ts) in both languages. */
import { defineRouting } from 'next-intl/routing'

export const locales = ['en', 'tr'] as const
export type Locale = (typeof locales)[number]
export const defaultLocale: Locale = 'en'

export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: 'always',
  localeDetection: false,
  localeCookie: false,
  alternateLinks: false,
})
