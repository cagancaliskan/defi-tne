import type { MetadataRoute } from 'next'
import { NOTES } from '@/content/notes/registry'

export const dynamic = 'force-static'

/* Six routes plus each note. §12: the canonical always points at exchangeof.ai regardless
   of which domain served the page — exchangeofai.com is meant to 301 here, and until it
   does the canonical still resolves the duplicate. */
const BASE = 'https://exchangeof.ai'

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ['', '/method', '/security', '/legal', '/notes'].map((p) => ({
    url: `${BASE}${p}`,
    lastModified: NOTES[0]?.meta.date,
  }))
  const notes = NOTES.map((n) => ({
    url: `${BASE}/notes/${n.slug}`,
    lastModified: n.meta.date,
  }))
  return [...routes, ...notes]
}
