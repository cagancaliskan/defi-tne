import type { MetadataRoute } from 'next'

export const dynamic = 'force-static'

/* Allows everything. There is nothing here that is not meant to be read, and a page whose
   job is to be checked has no reason to hide from the people checking it. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/' }],
    sitemap: 'https://exchangeof.ai/sitemap.xml',
  }
}
