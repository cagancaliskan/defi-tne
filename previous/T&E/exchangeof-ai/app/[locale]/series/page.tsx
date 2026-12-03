/* /[locale]/series — PRICES (Round 3 · Stage 2, 9 Oct 2026; plan Part 1). `routes.prices`.

   Why it exists: the price charts were unreachable by clicking. The only "Price chart →" was in
   the Market's capacity region, for a BUYING seat on an instrument that has a series; the ⌘K
   group nobody knew about was the rest. Now every seat's menu has Prices (lib/nav/customer.ts),
   the Market header carries a static "Prices →" for a seat with no capacity region, and a chart
   is two clicks away: Prices → the row.

   WHAT IT DRAWS — one table and nothing to read past:
     · the title "Prices", with the newest publication day as its one line of context, and the
       page's one-sentence intro ("Open a row to see its price chart") as the <PageHeader>'s
       `lede` — /series is one of the three pages the quiet pass lets keep an intro (ui-rules
       "No page intros": `/`, `/method`, `/series`; tests/perimeter/quiet-pass.test.ts ALLOW,
       reason '/series'). It is not drawn when there is no row to open;
     · <PublishedTable>, the rows the front door's band also drew until 17 Oct 2026 (landing part 4;
       components/index/published-table.tsx): every
       row opens `routes.series(code)`, its name the row's link, the value a <FigureCell>;
     · for a REFUSED viewer (signed out, held, acting, a customer below T1, a provider, staff),
       exactly ONE access line — `accessLine(audienceFor(viewer, 'index.fixing').refused, viewer)`
       (lib/charts/entitlement.ts) — with its link when the reader can act on it (finish
       verification, turn two-step on). The signed-out header already carries "Sign in". The rows
       still open: the series page says the same thing for that series.
     · no series published → the one empty sentence instead of the table (ui-rules §7).

   `data-prices-access` carries the refusal code, or `ok`, for the journeys (e2e test 20).
   `data-template="table"` is stamped ONCE: by <SignedOutFrame> for a stranger, by the content
   root inside the <Shell> for a signed-in seat — the budget gate reads exactly one
   (e2e/fixtures/measure.ts "measuring air"; gate fixes, 10 Oct 2026).

   THE FRAME follows the reader (plan Part 1: "signed out → public header/footer"):
     · a signed-in seat: `authedShellData` + <Shell>, like /series/[id] — its menu with Prices lit;
     · a stranger: <SignedOutFrame> (components/auth/auth-card.tsx), the front door's own frame —
       the same signed-out header the Shell draws (the wordmark, Sign in, Request access) and the
       public footer (the legal line, "Method", English · Türkçe). The content keeps the Shell's
       measure and gutter, so the table does not move when the reader signs in.
   Nothing here reads a chart point: the entitlement is answered from the session and the licence
   read `viewerOf` makes (cached per request).

   Its metadata (go-live phase 1, lane A, 18 Oct 2026; lib/site/metadata.ts): "Prices", a one-line description
   (`index.meta.prices`), the canonical and hreflang set, robots from the one switch. */
import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { InlineLink } from '@/components/app/inline-link'
import { PageHeader } from '@/components/app/page-header'
import { Shell } from '@/components/app/shell'
import { SignedOutFrame } from '@/components/auth/auth-card'
import { Stamp } from '@/components/figure/stamp'
import { latestAsOf, PublishedTable, publishedTableLabels } from '@/components/index/published-table'
import type { Locale } from '@/i18n/routing'
import { getSession } from '@/lib/auth/session'
import { accessLine, audienceFor, isRefused, viewerOf } from '@/lib/charts/entitlement'
import { clock } from '@/lib/clock'
import { authedShellData } from '@/lib/queries/auth/shell'
import { publishedSeries } from '@/lib/queries/index/public'
import { routes } from '@/lib/routes'
import { publicPageMetadata } from '@/lib/site/page-metadata'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'index' })
  return publicPageMetadata({ locale: locale as Locale, path: routes.prices, title: t('prices.title'), description: t('meta.prices') })
}

export default async function PricesPage({ params }: PageProps<'/[locale]/series'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('index')
  const l = await getTranslations('landing')
  const ch = await getTranslations('charts')
  const session = await getSession()

  const series = await publishedSeries()
  const latest = latestAsOf(series)

  // ── who may open a chart: one entitlement answer, the same one /series/[id] asks ─────────
  const viewer = await viewerOf(session)
  const entitled = audienceFor(viewer, 'index.fixing')
  const refused = isRefused(entitled) ? entitled.refused : null
  const access = refused ? accessLine(refused, viewer) : null

  const page = (
    <div data-template={session ? 'table' : undefined} data-prices-access={refused ?? 'ok'} className="flex flex-col">
      <PageHeader
        title={t('prices.title')}
        lede={series.length > 0 ? t('prices.note') : undefined}
        meta={latest ? <Stamp iso={latest} mode="dateOnly" className="text-footnote text-muted-foreground" /> : undefined}
        actions={
          <InlineLink href={routes.method} className="text-footnote">
            {l('howBuilt')}
          </InlineLink>
        }
      />

      {series.length === 0 ? (
        <EmptyState sentence={t('prices.empty')} />
      ) : (
        <PublishedTable
          series={series}
          labels={await publishedTableLabels(locale, { region: t('prices.title'), observedAt: clock().iso() })}
          where="prices"
        />
      )}

      {/* Exactly one, and only for a refused reader with rows to open: who sees the chart, or
          what this reader can do to see it (decisions/charts-audience.md §7.1). */}
      {access && series.length > 0 ? (
        <p data-prices-access-line="" className="mt-3 mb-0 max-w-[72ch] text-footnote text-muted-foreground">
          {ch(access.key)}
          {access.link ? (
            <>
              {' '}
              <InlineLink href={access.link.href}>{ch(access.link.key)}</InlineLink>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  )

  if (!session) {
    return (
      <SignedOutFrame locale={locale as Locale} here={routes.prices} doors="both" template="table">
        {/* The Shell's own measure and gutter (components/app/shell.tsx MEASURE.measure, `p-4 md:p-6`). */}
        <div className="mx-auto flex w-full flex-1 flex-col p-4 max-w-(--app-wrapper-max-width) md:p-6">{page}</div>
      </SignedOutFrame>
    )
  }

  const shell = await authedShellData(session, locale as Locale, routes.prices)
  return <Shell {...shell}>{page}</Shell>
}
