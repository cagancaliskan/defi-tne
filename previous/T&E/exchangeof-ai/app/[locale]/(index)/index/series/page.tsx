/* /index/series — Index › Series (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.14; BUILD-SPEC-W3-7
   §7.1 P35; DESIGN-DIRECTION T2).

   ONE QUESTION: WHAT DID EACH SERIES PUBLISH LAST, AND IS ANY HELD? One table, and the row opens the
   series:

     Series                                     Last value          Published    Status
     OpenAI capacity commitment · US-East       $0.6244 per unit    2 days ago   [Index]
       TE.openai_gc.us-east.D2.6-12

   · SERIES is the plain name, the ticker under it (<SeriesName>: 12px mono, muted, an allowed code).
   · LAST VALUE is the latest published day's value through <Figure>, quiet — amber only when it is an
     index point, because only a transacted value may carry the signal (ADR-07); an assessment is
     plain ink. Units differ series by series, so the figure is drawn per row, not by the column.
   · PUBLISHED is relative ("2 days ago"), the stamp in its `title`.
   · STATUS is one chip (components/index/series-rows.ts): Index · Assessment (few trades) · Suspended
     · Ended · Draft.

   WHAT WENT (A6 §6.14): the points-per-day chart and the "Series" heading above the table — the h1
   is the heading, and a staff list page carries no chart (plan rule 8). The flagged-days count and
   the series key are the series page's own facts.

   A5 §6.14 ASKED FOR A FIFTH COLUMN, "Next: Publishes today at 18:00", AND IT IS NOT DRAWN. Nothing
   in the database schedules a publication: a day is published when an administrator publishes it
   (`publishTodayAction`, #65), and no job does it at a fixed time (lib/jobs/index.ts). A time in that
   column would be invented (CLAUDE.md rule 2). What the column was for — a day computed and not yet
   published — is the Draft chip.

   THE N+1 STAYS, AND SMALLER. `listSeries()` then the last four points of each series: the latest
   published day and whether a draft is waiting are all this page needs from them.

   NEW SERIES (Round 3 · Stage 6, plan Part 4d). For the seat that holds `index.series.create`
   (the index administrator), the header carries one OUTLINE button, "New series" (Round 4 ·
   P35: a bootstrap door, not the page's act — the list has none; its sheet holds the one filled
   submit), which opens
   `?sheet=new-series` over the list: a flow sheet with the name, the 2·1 key (instrument, region,
   data class, tenor), the unit and the cessation fallback, and one button (`createSeriesAction`).
   The action refuses a key with no instrument rule in force (`no_instrument_rule`) and a key or
   code that exists (`series_exists`); their sentences ride in the form's labels from
   `index.refusal.*`. The 21st.dev catalog was searched ("create organization form in a side
   sheet") — the results are the stock shadcn Sheet with labelled inputs, which <IndexFormSheet>
   already is; nothing was installed. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { Relative, type RelativeLabels } from '@/components/app/relative'
import { Figure } from '@/components/figure/figure'
import { FigureCell } from '@/components/figure/figure-cell'
import { StateChip } from '@/components/figure/state-chip'
import { IndexFrame, indexContext } from '@/components/index/index-frame'
import { IndexTable, type IndexColumn, type IndexRow } from '@/components/index/index-table'
import { SeriesName } from '@/components/index/series-name'
import { SERIES_STATUS_GLOSS, latestPublished, seriesStatus } from '@/components/index/series-rows'
import { pointObservation } from '@/lib/index/observations'
import { dbNow, listSeries, seriesPoints } from '@/lib/queries/index/read'
import { asReader } from '@/lib/queries/index/sql'
import { routes, withQuery } from '@/lib/routes'
import { IndexActionForm } from '@/components/index/action-form'
import { IndexFormSheet } from '@/components/index/form-sheet'
import { Button } from '@/components/ui/button'
import { INSTRUMENT_KIND } from '@/domain/enums'
import { Link } from '@/i18n/navigation'
import { createSeriesAction } from '@/lib/actions/index/series'
import { instrumentLabel } from '@/lib/ui/labels'

/** The four tenor buckets of the 2·1 key (domain/index `tenorBucket`). */
const TENORS = ['0-3', '3-6', '6-12', '12+'] as const
/** Each bucket's word (`index.series.create.tenors.*`); the bucket itself is the series code's. */
const TENOR_WORD: Record<(typeof TENORS)[number], string> = { '0-3': 'upToThree', '3-6': 'threeToSix', '6-12': 'sixToTwelve', '12+': 'overTwelve' }

export default async function SeriesListPage({ params, searchParams }: PageProps<'/[locale]/index/series'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const sp = await searchParams
  const t = await getTranslations('index')
  const c = await getTranslations('common')
  const ctx = await indexContext()
  const methodHref = `/${locale}${routes.method}`
  /* `?sheet=new-series` has its own read rule (`index.series.create`, lib/auth/page-read.ts): a
     seat that reads the list but may not open a series — an oversight member — is REFUSED at it,
     with the REF and its audit row (the frame's gate asks the whole href), never shown the list
     as if it had not asked. Nothing is read for that refusal. Gate fixes, 10 Oct 2026. */
  const mayCreate = ctx.can('index.series.create')
  const askedNew = sp.sheet === 'new-series'
  const newSeriesHref = withQuery(routes.index.seriesList, { sheet: 'new-series' })
  const newSeries = mayCreate && askedNew
  const data = ctx.allowed && ctx.session && (!askedNew || mayCreate)
    ? await asReader(ctx.session, async (tx) => {
        const series = await listSeries(tx)
        return { now: (await dbNow(tx)).now, summaries: await Promise.all(series.map(async (s) => ({ series: s, points: await seriesPoints(tx, s.id, 4) }))) }
      })
    : null

  const relative = c.raw('relative') as RelativeLabels
  const nLabel = t.raw('shared.nTransactions') as string
  const columns: IndexColumn[] = [
    { id: 'series', header: t('series.title'), width: '46%' },
    { id: 'value', header: t('series.col.value'), align: 'right', width: '20%' },
    { id: 'published', header: t('series.col.published'), width: '14%' },
    { id: 'status', header: t('series.col.state'), width: '20%' },
  ]

  const rows: IndexRow[] = (data?.summaries ?? []).map(({ series: s, points }) => {
    const last = latestPublished(points)
    const status = seriesStatus(s, points)
    const href = routes.index.series(s.id)
    const o = last ? pointObservation(last, s.unit, nLabel, data!.now) : null
    const value = o ? <Figure o={o} where="index/series:last" labels={ctx.figureLabels} methodHref={methodHref} /> : null
    /* The stacked row IS the link under 640px and its meta line is a <p>, so nothing in it may be a
       control or a block: the value as <FigureCell> (its facts in `title`), as on `/` — a quiet
       <Figure> there put a <div>, a <button> and the method <a> inside an <a> and a <p>, which the
       parser re-nests and hydration then refuses (React #418). */
    const stacked = o ? <FigureCell o={o} column={{ unit: o.unit, decimals: o.decimals }} where="index/series:last:stacked" labels={ctx.figureLabels} /> : null
    const when = last?.publishedAt ? <Relative iso={last.publishedAt} now={data!.now} labels={relative} /> : null
    const chip = status ? <StateChip code={status.code} gloss={t(SERIES_STATUS_GLOSS[status.code] as never)} tone={status.tone} /> : null
    return {
      key: s.id,
      href,
      cells: {
        series: { t: 'node', v: <SeriesName name={s.displayName} code={s.code} href={href} /> },
        value: value ? { t: 'node', v: value } : { t: 'empty' },
        published: when ? { t: 'node', v: when } : { t: 'empty' },
        status: chip ? { t: 'node', v: chip } : { t: 'empty' },
      },
      mobile: {
        title: s.displayName,
        chip: chip ?? undefined,
        meta: stacked || when ? (
          <>
            {stacked}
            {stacked && when ? ' · ' : null}
            {when}
          </>
        ) : undefined,
      },
    }
  })

  return (
    <IndexFrame
      locale={locale}
      current={routes.index.seriesList}
      gate={askedNew ? newSeriesHref : undefined}
      ctx={ctx}
      title={t('series.title')}
      width="wide"
      actions={
        mayCreate ? (
          <Button asChild variant="outline">
            <Link href={newSeriesHref} scroll={false} className="plain" data-new-series="">
              {t('series.create.open')}
            </Link>
          </Button>
        ) : undefined
      }
    >
      {data ? (
        <div data-template="table">
          {rows.length === 0 ? (
            <EmptyState sentence={t('overview.seriesEmpty')} action={{ label: t('nav.inputs'), href: routes.index.inputs }} />
          ) : (
            <IndexTable
              where="index/series:list"
              columns={columns}
              rows={rows}
              caption={{ observedAt: data.now, note: t('overview.caption') }}
              labels={ctx.tableLabels}
              figureLabels={ctx.figureLabels}
              regionLabel={t('series.title')}
            />
          )}
        </div>
      ) : null}
      {newSeries ? <NewSeriesSheet ctx={ctx} closeHref={routes.index.seriesList} /> : null}
    </IndexFrame>
  )
}

/** "New series" — the 2·1 key, the unit and the cessation fallback, one button. */
async function NewSeriesSheet({ ctx, closeHref }: { ctx: Awaited<ReturnType<typeof indexContext>>; closeHref: string }) {
  const t = await getTranslations('index')
  const rt = await getTranslations()
  const labels = ctx.form(t('series.create.submit'))
  return (
    <IndexFormSheet kind="new-series" title={t('series.create.title')} closeHref={closeHref}>
      <div data-template="flow" data-index-form-sheet="new-series">
        <IndexActionForm
          id="new-series"
          action={createSeriesAction}
          fields={[
            { kind: 'text', name: 'name', label: t('series.create.name'), required: true },
            { kind: 'select', name: 'instrument', label: rt('register.form.field.instrument'), required: true, options: INSTRUMENT_KIND.map((i) => ({ value: i, label: instrumentLabel(rt, i) })) },
            { kind: 'text', name: 'region', label: rt('register.form.field.region'), required: true, defaultValue: 'global' },
            { kind: 'text', name: 'dataClass', label: rt('register.form.field.dataClass'), required: true, defaultValue: 'D2' },
            { kind: 'select', name: 'tenor', label: t('series.create.tenor'), required: true, defaultValue: '6-12', options: TENORS.map((v) => ({ value: v, label: t(`series.create.tenors.${TENOR_WORD[v]}` as never) })) },
            { kind: 'text', name: 'unit', label: t('series.unit'), required: true },
            { kind: 'text', name: 'fallback', label: t('series.fallback'), required: true, hint: t('series.create.fallbackHint') },
          ]}
          labels={labels}
        />
      </div>
    </IndexFormSheet>
  )
}
