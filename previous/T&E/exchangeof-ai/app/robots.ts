/* /robots.txt (go-live phase 1, lane A, 18 Oct 2026; lib/site/metadata.ts).

   One switch decides (`SITE_INDEXING=on`): off — the default this build ships — disallows everything; on allows
   everything else. Either way every always-noindex prefix is disallowed by name (the token pages, the mid-flow
   sign-in steps, the person's own pages, every signed-in area, the dev surfaces, the vendor doors, the report link,
   the API), and the sitemap is named. A dotted path, so proxy.ts never sends it to the locale redirect.

   `force-dynamic`: read per request, never frozen into the build, so the switch is the deployment's environment. */
import type { MetadataRoute } from 'next'

import { disallowedPrefixes, indexable, siteUrl } from '@/lib/site/metadata'

export const dynamic = 'force-dynamic'

export default function robots(): MetadataRoute.Robots {
  const always = disallowedPrefixes()
  return {
    rules: indexable() ? [{ userAgent: '*', allow: '/', disallow: always }] : [{ userAgent: '*', disallow: ['/', ...always] }],
    sitemap: `${siteUrl()}/sitemap.xml`,
  }
}
