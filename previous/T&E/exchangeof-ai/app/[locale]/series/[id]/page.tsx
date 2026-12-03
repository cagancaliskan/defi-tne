/* /[locale]/series/[id] — the published series: its current-day headline for everyone, and its
   price chart for every verified customer, every history licensee, the index and the regulator
   (05 §5 free tier; 20 §9 "what is published"; 04 §8.3; 18 §Numbers rule 5; ADR-07; charts spec
   §4.1–§4.3; founder answer 1, 25 Sep 2026: decisions/charts-audience.md §7.1).

   Exactly what the rules allow out of the barrier: value with unit, n transactions and m
   counterparties, the rank mix, the methodology version and the UTC stamp — and the word
   "assessment" when the point is below threshold. Never a single print, never a party name,
   never a percentile. Amber only for a published unflagged point. `[id]` is the series code or
   its id.

   FOUR STATES, decided on the server per request (charts spec §4.3):

     refused    `chartFor` refused (signed out, a customer below T1, a provider, a desk /
                compliance / ops seat — C10 —, a held session, an impersonation). The quiet
                page (W4, B1-R; w4-settings-front.md §6.6): the title and its code, no kicker;
                the headline Panel with its stamp, the value and the one sentence that carries
                both sample counts — the two count boxes are not drawn —; the rank mix in a
                closed fold; and the footer: `public.never` plus EXACTLY ONE access line (`accessLine`,
                lib/charts/entitlement.ts), `<p data-chart-access="<refusal>">`, with its
                `<InlineLink>` only when the reader can act on it (finish verification with
                `settings.org.write`; turn two-step on in their own account). Nothing says
                "licence": no chart is refused for want of one. No chart point reaches this
                page's payload.
     thin       fewer than six published days (C11): today's Panel, with the days as a short
                list and one sentence (<ChartThin>) where the two count rows were.
     simple     the default for every entitled reader (C15): ONE Panel whose body is the chart
                — the headline block the chart moves, the plot, the ranges and the kind legend,
                the table fold — and whose one action is the mode link "Technical chart →".
                The two count rows are not drawn (line 3 of the block carries both counts), nor
                the stamp (it is in the figure's popover and on line 2). The mix follows; the
                footer keeps `public.never` only.
     technical  `?chart=technical`, or the device remembers it (the `te-chart` cookie, written
                only by a click on the mode link): the workspace owns the screen —
                `<Shell fit width="full">`, so the document does not scroll at ≥ md (C3) — with
                its own header row (the h1), and the mix, notices and `public.never` in its
                Details panel.

   The PageHeader's title is the series' plain display name, with its code under it in muted
   mono (plan rule 7) — in every state but Technical, whose header row says the same.

   THE META LINE IS WORDS, NOT CHIPS (Round 4 · D6, 11 Oct 2026; debt #89). The kind — "Index"
   or "Assessment (few trades)" — is its FIRST word (Simple prints it on line 2 of its block, for
   the day it shows, so there it is not repeated), then the code, then the series' state when it
   is not publishing, then "Revised {date}" when the day was restated. These are attributes of
   the day, not states that ask anything of the reader (D5): a chip is for a status column. The
   rank mix names each basis in words too; its code rides in `title`.

   WHAT THE PAGE NEVER DOES
     · widen who sees history: the chart is `chartFor`'s answer for this viewer and nothing else
       (lib/charts/for.ts), and the database repeats the rule (index.v_series_history, 0706,
       0707);
     · read a compared series, the list rate or the activity counts for a refused viewer: each
       read sits behind `chart.ok`, and each is itself entitled per viewer;
     · let a URL change anybody's default mode: a shared `?chart=technical` opens Technical for
       that one page (C9).

   ITS METADATA (go-live phase 1, lane A, 18 Oct 2026; lib/site/metadata.ts): the series' display name as the title, a
   one-line description naming it (`index.meta.series`), the canonical — always `/series/<code>`, so the id form and
   `?chart=technical` canonicalise to the code's bare path — the hreflang set, and robots from the one switch. A key
   that names no published series keeps the site's `noindex`. The headline is read once per request (`headlineOf`,
   React's request cache), however many of the two ask. */
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { cache } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { KeyValueList } from '@/components/app/key-value-list'
import { PageHeader } from '@/components/app/page-header'
import { Panel, Section } from '@/components/app/panel'
import { Shell } from '@/components/app/shell'
import { ChartLink } from '@/components/charts/chart-link'
import { SeriesChart } from '@/components/charts/series-chart'
import { Facts, PanelHeading } from '@/components/charts/technical/panel/facts'
import { Figure } from '@/components/figure/figure'
import { FigureCell } from '@/components/figure/figure-cell'
import { Stamp } from '@/components/figure/stamp'
import type { Locale } from '@/i18n/routing'
import { getSession } from '@/lib/auth/session'
import { accessLine, viewerOf } from '@/lib/charts/entitlement'
import { activityFor, capabilitiesFor, chartFor, comparableFor, compareFor } from '@/lib/charts/for'
import { allPositive, availableRanges, MIN_OBSERVATIONS, observationsOf } from '@/lib/charts/shape'
import { CHART_COOKIE, RANGES, type ChartPayload, type ComparableSeries, type FixingPoint } from '@/lib/charts/types'
import { parseChartView, reconcileChartView, resolveChartMode } from '@/lib/charts/url'
import { clock } from '@/lib/clock'
import { count } from '@/lib/fmt/fmt-v0'
import { pointObservation, shareObservation } from '@/lib/index/observations'
import { authedShellData } from '@/lib/queries/auth/shell'
import { currentHeadline, type PublicPoint } from '@/lib/queries/index/public'
import { routes } from '@/lib/routes'
import { NOINDEX } from '@/lib/site/metadata'
import { publicPageMetadata } from '@/lib/site/page-metadata'

export const dynamic = 'force-dynamic'

/** The current-day headline, read once per request: `generateMetadata` and the page both ask. */
const headlineOf = cache((key: string) => currentHeadline(key))

export async function generateMetadata({ params }: { params: Promise<{ locale: string; id: string }> }): Promise<Metadata> {
  const { locale, id } = await params
  const t = await getTranslations({ locale, namespace: 'index' })
  const p = await headlineOf(decodeURIComponent(id))
  if (!p) return { title: t('prices.title'), robots: NOINDEX }
  return publicPageMetadata({ locale: locale as Locale, path: routes.series(p.code), title: p.displayName, description: t('meta.series', { name: p.displayName }) })
}

type IndexT = Awaited<ReturnType<typeof getTranslations<'index'>>>

/** The rank mix — today's record under the headline, and the Technical Details panel's last
 *  block. Every share is a <FigureCell> of the publication's own observation; each basis is its
 *  word (an attribute, never a chip — D6), the code in `title`. */
function mixItems(p: PublicPoint, t: IndexT) {
  return Object.entries(p.basisComposition ?? {}).map(([basis, share]) => ({
    key: basis,
    label: (
      <span title={basis} data-basis={basis}>
        {t.has(`basis.${basis}` as never) ? t(`basis.${basis}` as never) : basis}
      </span>
    ),
    value: <FigureCell o={shareObservation(share, p.publishedAt)} column={{ unit: '%', decimals: 1 }} where={`public/series:basis:${basis}`} />,
  }))
}

export default async function PublicSeriesPage({ params, searchParams }: PageProps<'/[locale]/series/[id]'>) {
  const { locale, id } = await params
  setRequestLocale(locale)
  const t = await getTranslations('index')
  const c = await getTranslations('common')
  const ch = await getTranslations('charts')
  const session = await getSession()
  const shell = await authedShellData(session, locale as Locale, routes.series(id))
  const key = decodeURIComponent(id)
  const p = await headlineOf(key)
  if (!p) {
    return (
      <Shell {...shell}>
        <EmptyState sentence={t('public.notFound')} />
      </Shell>
    )
  }

  const methodHref = `/${locale}${routes.method}`
  const hrefBase = routes.series(p.code)
  const today = clock().today()
  const figureLabels = { n: c.raw('figure.n') as string, pairs: c.raw('figure.pairs') as string, method: c('figure.method'), provenance: c('figure.provenance') }

  // ── the chart: entitlement first, and nothing else is read for a refused viewer ─────────────
  const viewer = await viewerOf(session)
  const chart = await chartFor(viewer, { id: 'index.fixing', key: p.code })
  const primary: ChartPayload<FixingPoint> | null = chart.ok ? chart.payload : null
  const days = primary ? observationsOf(primary.points) : 0
  const capabilities = capabilitiesFor(viewer, chart, { surface: 'series' })
  // A refused reader's one sentence, and its link when they can act on it; null for an entitled
  // reader and for a refusal with nothing to say (not_found, barrier, area).
  const access = chart.ok ? null : accessLine(chart.refused, viewer)
  const parsed = parseChartView(await searchParams)
  const mode = resolveChartMode({ param: parsed.chart, cookie: (await cookies()).get(CHART_COOKIE)?.value ?? null, technicalAvailable: capabilities.technical })

  /* What survives a mode switch lives in the URL, so the view is reconciled in both modes: the
     Simple page's "Technical chart →" carries the compared codes a Technical link brought, and
     they are re-checked against what THIS viewer may compare (never echoed unchecked). */
  const comparable: ComparableSeries[] = primary && capabilities.technical ? await comparableFor(viewer, primary) : []
  const view = primary
    ? reconcileChartView(parsed, {
        primaryCode: primary.code,
        primaryUnit: primary.unit,
        primaryCurrency: primary.currency,
        ranges: availableRanges(primary.points, today, RANGES),
        logAllowed: allPositive(primary.points),
        comparable,
      }).view
    : parsed
  const technical = primary !== null && mode === 'technical' && capabilities.technical
  // The list rate is Simple's line 4 and a Technical overlay (customer tenants that see the
  // chart only, §3.2.5);
  // compared series and the activity pane are Technical's alone.
  const listRate = primary ? await chartFor(viewer, { id: 'ref.list_rate', key: p.code }) : undefined
  const compare = technical ? await compareFor(viewer, view.compare, comparable) : []
  const activity = technical && primary ? await activityFor(viewer, primary) : undefined

  /* D6: words. The kind leads (foreground, it is a claim about the number); the state and the
     revision follow it, muted, at the footnote size. */
  const kindWord = (
    <span data-series-kind={p.flagged ? 'assessment' : 'index'} className="text-footnote font-medium text-foreground">
      {p.flagged ? t('public.assessmentGloss') : t('public.indexGloss')}
    </span>
  )
  const stateWord =
    p.seriesState !== 'published' ? (
      <span data-series-state={p.seriesState} className="text-footnote text-muted-foreground">
        {t.has(`public.state.${p.seriesState}` as never) ? t(`public.state.${p.seriesState}` as never) : t(`states.${p.seriesState}` as never)}
      </span>
    ) : null
  const revisedWord =
    p.revisionNo > 0 ? (
      <span data-series-revised={p.revisionNo} className="text-footnote text-muted-foreground">
        {t('public.revised')}
        {p.revisedAt ? (
          <>
            {' '}
            <Stamp iso={p.revisedAt} mode="date" />
          </>
        ) : null}
      </span>
    ) : null
  const code = <code className="font-mono text-caption text-muted-foreground">{p.code}</code>
  const mix = mixItems(p, t)

  const seriesChart = primary ? (
    <SeriesChart
      chart={chart}
      mode={technical ? 'technical' : 'simple'}
      view={view}
      surface="series"
      overlays={{ listRate, activity }}
      compare={compare.map((payload) => ({ ok: true as const, payload }))}
      comparable={comparable}
      capabilities={capabilities}
      today={today}
      locale={locale as Locale}
      methodHref={methodHref}
      hrefBase={hrefBase}
      details={
        mix.length ? (
          <section className="flex flex-col">
            <PanelHeading>{t('public.mixHeading')}</PanelHeading>
            <Facts rows={mix} />
          </section>
        ) : undefined
      }
    />
  ) : null

  // ── Technical: the workspace owns the screen ────────────────────────────────────────────
  if (technical) {
    return (
      <Shell {...shell} fit width="full">
        <article data-public-series={p.code} data-template="card" className="flex min-h-0 min-w-0 flex-col md:h-full">
          {seriesChart}
        </article>
      </Shell>
    )
  }

  // ── Simple, thin and refused ────────────────────────────────────────────────────────────
  const drawsChart = primary !== null && days >= MIN_OBSERVATIONS
  const thin = primary !== null && !drawsChart
  return (
    <Shell {...shell}>
      <article data-public-series={p.code} data-template="card">
        <PageHeader
          title={p.displayName}
          /* No lede in any state (W4, B1-R): the title already names the instrument, the region
             and the class, and the code under it names the tenor. */
          meta={
            <>
              {/* Simple prints the kind on line 2 of its block, for the day it shows. */}
              {drawsChart ? null : kindWord}
              {code}
              {stateWord}
              {revisedWord}
            </>
          }
        />

        {drawsChart ? (
          <Panel title={t('publication.headline')} actions={<ChartLink to="technical" hrefBase={hrefBase} view={view} label={ch('mode.toTechnical')} />} className="mb-6">
            {seriesChart}
          </Panel>
        ) : (
          <Panel
            title={t('publication.headline')}
            actions={
              <span data-published-at className="text-caption text-muted-foreground">
                <Stamp iso={p.publishedAt} />
              </span>
            }
            className="mb-6"
          >
            <Figure o={pointObservation(p, p.unit, t.raw('shared.nTransactions') as string, p.publishedAt)} size="display" where="public/series:value" labels={figureLabels} methodHref={methodHref} />
            <p className="mt-4 mb-5 text-callout" data-sample-line>
              {t('shared.basedOn', { n: count(p.nTx), m: count(p.counterparties) })}
            </p>
            {/* The sentence above carries both counts; the two count boxes it repeated are gone
                (W4, B1-R). A thin series draws its short list here. */}
            {thin ? seriesChart : null}
            {p.flagged ? (
              /* The word "assessment" is a legal claim about this number, not a caption: it
                 sits in a tinted box so it cannot be read past — never a rail (founder, 24 Sep
                 2026: no marker line anywhere). The Simple chart draws the same box itself. */
              <p className="mt-5 mb-0 max-w-[72ch] rounded-md bg-muted px-3 py-2 text-footnote">{t('public.assessmentNote')}</p>
            ) : null}
          </Panel>
        )}

        {mix.length ? (
          drawsChart || thin ? (
            <Section title={t('public.mixHeading')}>
              <KeyValueList items={mix.map(({ label, value }) => ({ label, value }))} />
            </Section>
          ) : (
            /* Refused: how the value was built is one step away, never on the first screen. */
            <Fold name="mix" summary={t('public.mixHeading')} className="mb-6">
              <KeyValueList items={mix.map(({ label, value }) => ({ label, value }))} />
            </Fold>
          )
        ) : null}

        <div className="border-t border-border pt-4">
          <p className="m-0 max-w-[72ch] text-footnote text-muted-foreground">{t('public.never')}</p>
          {/* For a refused reader only, and exactly one: who sees the chart, or what this reader
              can do to see it (decisions/charts-audience.md §7.1). An entitled reader already has
              every day; the Simple table says so itself when its history is truncated. */}
          {access ? (
            <p data-chart-access={chart.ok ? undefined : chart.refused} className="mt-1 mb-0 max-w-[72ch] text-footnote text-muted-foreground">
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
      </article>
    </Shell>
  )
}
