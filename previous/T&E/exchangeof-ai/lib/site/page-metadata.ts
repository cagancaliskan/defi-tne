/* A public page's metadata, with its one translated string read here (go-live phase 1, lane A, 18 Oct 2026).

   lib/site/metadata.ts is pure; this is the server half every public page's `generateMetadata` calls with its own
   title, description and path. It reads the Open Graph image's alt text (`landing.meta.ogAlt`, the one image the
   site has) in the page's locale, so no page binds the landing namespace for it. Only the public pages call this;
   every other page keeps the root layout's `noindex` (the default-deny rule, lib/site/metadata.ts). */
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

import type { Locale } from '@/i18n/routing'

import { pageMetadata } from './metadata'

export async function publicPageMetadata(page: { locale: Locale; path: string; title: string; description: string; absoluteTitle?: boolean }): Promise<Metadata> {
  const l = await getTranslations({ locale: page.locale, namespace: 'landing' })
  return pageMetadata({ ...page, ogAlt: l('meta.ogAlt') })
}
