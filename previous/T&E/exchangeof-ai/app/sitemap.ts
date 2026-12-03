/* /sitemap.xml (go-live phase 1, lane A, 18 Oct 2026; lib/site/metadata.ts).

   Every public page (PUBLIC_ROUTES) in both locales, then `/series/<code>` for each published series, each URL with
   its hreflang set (`en`, `tr`, `x-default` → English). The series come from the stranger's own reader,
   `publishedSeries()` (lib/queries/index/public.ts: `asPublicReader`, read-only, the free current-day headline) — the
   same rows a signed-out visitor sees on Prices, nothing more; a delisted series is not listed.

   `lastModified` is DATA, never the clock (CLAUDE.md rule 4): a series' URL carries its published day (`asOf`),
   Prices carries the newest of them, and a page with no dated content (the landing, the method, contact, the legal
   texts) carries none rather than a made-up one.

   `force-dynamic`: the database is read per request, never at build time. A dotted path, so proxy.ts never sends it
   to the locale redirect. */
import type { MetadataRoute } from 'next'

import { locales } from '@/i18n/routing'
import { publishedSeries } from '@/lib/queries/index/public'
import { routes } from '@/lib/routes'
import { alternatesFor, PUBLIC_ROUTES } from '@/lib/site/metadata'

export const dynamic = 'force-dynamic'

/** One page in every locale, each URL carrying the page's hreflang set. */
function entries(path: string, lastModified?: string): MetadataRoute.Sitemap {
  return locales.map((locale) => {
    const a = alternatesFor(path, locale)
    return { url: a.canonical, ...(lastModified ? { lastModified } : {}), alternates: { languages: a.languages } }
  })
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const series = (await publishedSeries()).filter((s) => s.delistedAt === null)
  // The newest published day, as text: `YYYY-MM-DD` sorts as it reads.
  const newest = series.map((s) => s.asOf).sort().at(-1)
  return [
    ...PUBLIC_ROUTES.flatMap((path) => entries(path, path === routes.prices ? newest : undefined)),
    ...series.flatMap((s) => entries(routes.series(s.code), s.asOf)),
  ]
}
