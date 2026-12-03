/* `/r/[id]?t=<token>` — the ten-block report, server-rendered from the frozen results of
   one `report_run` (16 §8; Invariant 18). The token is verified against the stored peppered
   sha256, the expiry against the business clock, revocation honoured, the attempt logged
   in `report_access` and rate-limited (16 §10.8). Every failure is the same not-found page:
   a stranger learns nothing about which check failed. `X-Robots-Tag: noindex` is set by the
   proxy-free header below and by the route metadata.

   No `loading.tsx` here, on purpose: a loading boundary makes Next commit `200 OK` before
   the token check resolves, and a refused link must answer a real 404 (Next streaming guide,
   "The HTTP contract"; tests/unit/report/link-status.test.ts). */
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { ReportDocument } from '@/components/report/document'
import { reportT } from '@/lib/report/i18n'
import { clientIp, openReport } from '@/lib/report/link'
import { present } from '@/lib/report/present'
import { routes } from '@/lib/routes'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { robots: { index: false, follow: false, nocache: true } }

export default async function ReportPage({ params, searchParams }: PageProps<'/r/[id]'>) {
  const { id } = await params
  const sp = await searchParams
  const token = typeof sp.t === 'string' ? sp.t : null
  const h = await headers()
  const { verdict, vm } = await openReport({ id, token, ip: clientIp(h), ua: h.get('user-agent'), surface: 'html' })
  /* THE THROTTLE IS NOT A LINK VERDICT (21 Sep 2026).

     Every non-ok verdict became the 404 page — "the link is not valid" — including
     `rate_limited`. But the report_link bucket is keyed on the REPORT ID and taken before
     the row is read (lib/report/link.ts), capacity shared across this page and the PDF/CSV/
     JSON downloads, so a report circulated to a few people throttles on a link that is
     perfectly valid. Its reader concluded it had been revoked and stopped trying.

     Naming the throttle discloses nothing about existence, token, revocation or expiry —
     the bucket is taken before any of those are known, which is why lib/report/token.ts
     carves `rate_limited` out of the one-404-for-everything rule and answers 429 for it on
     the machine routes (token.ts:87). The HTML page was the one surface that did not.

     Both languages, for the same reason not-found.tsx gives: with no row read, the report's
     own language is exactly what cannot be known.

     THE STATUS IS 200 AND THAT IS A KNOWN COMPROMISE. `statusOf` answers 429 for this
     verdict and the three machine routes send it (lib/report/token.ts:87), but a React
     Server Component page has no way to set a status short of `notFound()` / `redirect()`,
     and neither of those is true here. The alternatives were a 404 that says the link is
     dead when it is not — the bug this replaces — or moving the HTML surface to a route
     handler and losing the rendering. The reader of this surface is a person with a browser,
     the page is `noindex`, and what they need is the sentence. The 404 contract for
     revoked / expired / wrong-token / unknown is untouched below and still gates everything
     else; tests/unit/report/link-status.test.ts holds both halves. */
  if (verdict === 'rate_limited') {
    const langs = ['en', 'tr'] as const
    return (
      <main data-report-rate-limited className="mx-auto max-w-[640px] px-6 py-16">
        {langs.map((l) => {
          const rt = reportT(l)
          return (
            <section key={l} lang={l} className="border-t border-border py-6">
              <h1 className="m-0 font-sans text-[24px] font-normal">{rt('page.rateLimitedTitle')}</h1>
              <p className="m-0 mt-2 text-[14px] text-muted-foreground">{rt('page.rateLimited')}</p>
            </section>
          )
        })}
      </main>
    )
  }
  if (verdict !== 'ok' || !vm) notFound()

  const t = reportT(vm.lang)
  const q = `?t=${encodeURIComponent(token ?? '')}`
  return (
    <ReportDocument
      p={present(vm, t)}
      t={t}
      methodHref={`/${vm.lang}${routes.method}`}
      downloads={{ pdf: `${routes.outside.reportPdf(vm.id)}${q}`, csv: `${routes.outside.reportCsv(vm.id)}${q}`, json: `${routes.outside.reportJson(vm.id)}${q}` }}
    />
  )
}
