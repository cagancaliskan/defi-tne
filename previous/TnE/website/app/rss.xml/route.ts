import { NOTES } from '@/content/notes/registry'
import { rfc822 } from '@/lib/fmt'

export const dynamic = 'force-static'

const BASE = 'https://exchangeof.ai'
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/* Generated at build time from the same registry the pages read, so the feed cannot
   describe a note that does not exist, or miss one that does.

   RFC-822 dates come from lib/fmt.ts, which builds them WITHOUT new Date(). The ESLint
   ban caught the first version of this file and the rule was right to: loosening it "just
   for the feed" is how a clock read gets back into a site whose product is provenance. */
export function GET() {
  const items = NOTES.map((n) => {
    return `    <item>
      <title>${esc(n.meta.title)}</title>
      <link>${BASE}/notes/${n.slug}</link>
      <guid isPermaLink="true">${BASE}/notes/${n.slug}</guid>
      <pubDate>${rfc822(n.meta.date)}</pubDate>
      <description>${esc(n.meta.summary)}</description>
    </item>`
  }).join('\n')

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Exchange of AI — Notes</title>
    <link>${BASE}/notes</link>
    <atom:link href="${BASE}/rss.xml" rel="self" type="application/rss+xml" />
    <description>We publish when a measurement changes or a document is filed. Not on a schedule.</description>
    <language>en</language>
${items}
  </channel>
</rss>
`
  return new Response(xml, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  })
}
