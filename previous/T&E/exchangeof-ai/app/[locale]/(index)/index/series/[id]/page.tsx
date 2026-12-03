/* /index/series/[id] — a series (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.15, §0.3 item 1;
   BUILD-SPEC-W3-7 §7.1 A4; DESIGN-DIRECTION T3 anatomy on a page).

   ONE QUESTION: WHAT IS THIS SERIES WORTH, AND IS TODAY'S VALUE READY TO PUBLISH? It stays a page
   (A6 §0.3 item 1, V32): it hosts the Technical chart workspace and the publication decision, and a
   published day is the sheet over it (`?sheet=day&date=`, ../../_sheets/day.tsx) — a sheet cannot
   sit on a sheet.

     ← Series
     OpenAI capacity commitment · US-East · 6–12 months        [█ Publish today's value… █]
     TE.openai_gc.us-east.D2.6-12                         (a confirm: the value and the day)
     $0.6244 per unit   [Index]                      ← the page's one full figure, and one chip
     Published 13 Sep 2026 18:00 UTC · from 7 transfers
     (chart, Simple)                                                  Technical chart →
     Today's value
     $0.6251 per unit · Based on 8 transactions from 12 counterparties.
     (what the act would do, or what stops it: the draft sentence, a halt, the entity record)
     Published days   Day · Value · Basis · Revised     (the row opens the day sheet)
     ▸ How this value is built   ▸ Series key   ▸ Overrides waiting   ▸ More

   ONE ACT, CHECKED AGAINST WHAT YOU SAW (Round 4 · Part 2, debt register #65; it was two — "Record
   today's calculation", then "Publish…", A6 debt row 1). Today's value is computed live and nothing
   is written; "Publish today's value…" asks first — the value, the day, that it can be revised once
   — and `publishTodayAction` then computes, records and publishes in one index transaction. The
   page sends the hash of the window it showed (lib/index/preview.ts); if the window moved since,
   the action refuses `preview_changed` and writes nothing. A suspended or de-listed series offers
   no act and says why; an open publication halt and the missing entity record (GOV1) are said
   under the value, where the act would stop.

   THE FOLDS hold what used to be the console's regions: the window's four thresholds and its
   exclusions (How this value is built), the series' standing facts (Series key), a restore waiting
   for its second member (Overrides waiting — where Today's "Restore · {series}" row lands, so the
   approval is here), and the rare acts (More: "Suspend this series…", "Ask to restore…"). A fold
   with nothing in it is not drawn.

   THE PRICE CHART is unchanged in mechanism (charts spec §4.1, §4.3): the house <SeriesChart> on the
   Index surface with the window's band (C6, this side of the barrier only), "Technical chart →" for
   six published days or more, and `?chart=technical` gives the workspace the whole screen — the
   header row and the chart ALONE, none of the console's reads. The URL decides the mode, never the
   device's memory (critique 1 D5). */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { Panel } from '@/components/app/panel'
import { Refusal } from '@/components/app/refusal'
import { ChartLink } from '@/components/charts/chart-link'
import { SeriesChart } from '@/components/charts/series-chart'
import { Figure } from '@/components/figure/figure'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { IndexActionForm } from '@/components/index/action-form'
import { IndexFrame, Section, indexContext } from '@/components/index/index-frame'
import { IndexTable, type IndexRow } from '@/components/index/index-table'
import { indexRefusalRule } from '@/components/index/refusals'
import { Ticker } from '@/components/index/series-name'
import { SERIES_STATUS_GLOSS, draftOf, latestPublished, seriesStatus } from '@/components/index/series-rows'
import { ThresholdPanel } from '@/components/index/threshold-panel'
import type { Locale } from '@/i18n/routing'
import { decStr } from '@/lib/index/assessment'
import { previewHash } from '@/lib/index/preview'
import type { AppObservation } from '@/lib/fmt/figure'
import { count, dateOnly, display, stamp } from '@/lib/fmt/fmt-v0'
import { countObservation, decimalsFor, pointObservation, seriesUnit } from '@/lib/index/observations'
import { approveRestoreAction, publishTodayAction, requestRestoreAction, suspendSeriesAction } from '@/lib/actions/index/series'
import { viewerOf } from '@/lib/charts/entitlement'
import { capabilitiesFor, chartFor, comparableFor, compareFor, indexOverlaysFor } from '@/lib/charts/for'
import { allPositive, availableRanges, observationsOf } from '@/lib/charts/shape'
import { RANGES, type ComparableSeries } from '@/lib/charts/types'
import { parseChartView, reconcileChartView, resolveChartMode } from '@/lib/charts/url'
import { clock as appClock } from '@/lib/clock'
import { consecutiveFlagged, dbNow, entityRecords, gov1Satisfied, openPublicationHalt, pendingOverrides, seriesByIdOrCode, seriesPoints, type PointRow } from '@/lib/queries/index/read'
import { asReader } from '@/lib/queries/index/sql'
import { computeWindow } from '@/lib/queries/index/write'
import { routes } from '@/lib/routes'
import { DaySheet } from '../../_sheets/day'

/** The published days the table lists; older days are the chart's and the Technical workspace's. */
const DAYS = 10

/** One row per published day: its latest revision (points arrive as_of desc, revision desc). */
function publishedDays(points: readonly PointRow[]): PointRow[] {
  const seen = new Set<string>()
  const out: PointRow[] = []
  for (const p of points) {
    if (!p.publishedAt || seen.has(p.asOf)) continue
    seen.add(p.asOf)
    out.push(p)
  }
  return out
}

export default async function SeriesPage({ params, searchParams }: PageProps<'/[locale]/index/series/[id]'>) {
  const { locale, id } = await params
  // Locale-prefixed: <Figure>'s `methodHref` used to default to a bare '/method', which
  // threw a Turkish reader into the English methodology page (CLAUDE.md rule 11).
  const methodHref = `/${locale}${routes.method}`
  setRequestLocale(locale)
  const t = await getTranslations('index')
  const c = await getTranslations('common')
  const ch = await getTranslations('charts')
  const x = await getTranslations('transfers')
  const ctx = await indexContext()
  const sp = await searchParams
  // Nothing is read for a seat the frame is about to refuse: every read below needs `allowed`.
  const found = ctx.allowed && ctx.session ? await asReader(ctx.session, (tx) => seriesByIdOrCode(tx, id)) : null

  // ── the chart (charts spec §4.3): the entitlement decides, the reader never widens it ─────
  const hrefBase = routes.index.series(id)
  const today = appClock().today()
  const parsed = parseChartView(sp)
  const viewer = found && ctx.session ? await viewerOf(ctx.session) : null
  const chart = found && viewer ? await chartFor(viewer, { id: 'index.fixing', key: found.id }) : null
  const primary = chart?.ok ? chart.payload : null
  const overlays = primary && viewer && found ? await indexOverlaysFor(viewer, found.id) : null
  const capabilities = viewer && chart ? capabilitiesFor(viewer, chart, { surface: 'index', band: overlays?.staff.ok === true }) : null
  const technicalAvailable = capabilities?.technical === true
  const mode = resolveChartMode({ param: parsed.chart, cookie: null, technicalAvailable })
  const comparable: ComparableSeries[] = primary && viewer && technicalAvailable ? await comparableFor(viewer, primary) : []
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
  const technical = mode === 'technical' && technicalAvailable
  const compare = technical && viewer ? await compareFor(viewer, view.compare, comparable) : []
  const days = primary ? observationsOf(primary.points) : 0
  const seriesChart =
    chart && capabilities && primary && days > 0 ? (
      <SeriesChart
        chart={chart}
        mode={technical ? 'technical' : 'simple'}
        view={view}
        surface="index"
        overlays={overlays ?? undefined}
        compare={compare.map((payload) => ({ ok: true as const, payload }))}
        comparable={comparable}
        capabilities={capabilities}
        today={today}
        locale={locale as Locale}
        methodHref={methodHref}
        hrefBase={hrefBase}
      />
    ) : null

  // Technical: the header row and the workspace alone — no compute, publish or restore form.
  if (technical && found) {
    return (
      <IndexFrame locale={locale} current={routes.index.series(id)} ctx={ctx} title={found.displayName} fit>
        <div className="flex min-h-0 min-w-0 flex-col md:h-full">{seriesChart}</div>
      </IndexFrame>
    )
  }

  const data = found && ctx.session
    ? await asReader(ctx.session, async (tx) => {
        const series = found
        const clock = await dbNow(tx)
        const preview = await computeWindow(tx, series)
        return {
          series,
          clock,
          points: await seriesPoints(tx, series.id, 90),
          preview,
          // What "Publish today's value…" is checked against (#65, lib/index/preview.ts).
          previewHash: previewHash(preview),
          entities: await entityRecords(tx),
          halt: await openPublicationHalt(tx),
          overrides: (await pendingOverrides(tx)).filter((o) => o.subjectRef === `series:${series.id}`),
        } as const
      })
    : ctx.allowed && ctx.session
      ? ({ series: null } as const)
      : null

  const s = data?.series ?? null
  const title = s ? s.displayName : t('series.title')
  const sheetDate = sp.sheet === 'day' && typeof sp.date === 'string' ? sp.date : null
  const page = data && data.series && s ? (() => {
        const now = data.clock.now
        const nLabel = t.raw('shared.nTransactions') as string
        const d = data.preview.assessment.draft
        const unit = seriesUnit(s.unit)
        const flaggedDays = consecutiveFlagged(data.points)
        const last = latestPublished(data.points)
        const draft = draftOf(data.points)
        const status = seriesStatus(s, data.points)
        const firstUnflagged = !data.points.some((p) => p.publishedAt && !p.flagged)
        // Today's value would publish unflagged as the series' first: the entity record must exist.
        const gov1Blocks = !d.flagged && firstUnflagged && !gov1Satisfied(data.entities)
        const pendingRestore = data.overrides.find((o) => !o.approvedAt) ?? null
        /* 04 §8.3; 08 §11 CB9. A suspended or de-listed series does not publish: the rule is said
           once, where the first control of the flow would have been, and neither control is
           offered. */
        const publishable = !s.suspendedAt && !s.delistedAt
        const mayPublish = ctx.can('index.point.publish')
        const suspendShown = publishable && ctx.can('index.series.suspend')
        const restoreShown = !!s.suspendedAt && !s.delistedAt && ctx.can('index.override') && !pendingRestore
        const approveShown = !!pendingRestore && ctx.can('index.override')
        const dayRows = publishedDays(data.points)
        /* Walk loop 2 (I2, 10 Oct 2026): the calculation records the day the database says it is
           (`computeWindow` → `dbNow().today`). Once that day is published, pressing the button
           only ever answered `already_published`, so the page says the sentence instead and offers
           no button; the next day brings the button back. A correction is the day's own revision
           (the row in the list opens its sheet). */
        const todayPublished = data.points.some((p) => p.publishedAt !== null && p.asOf === data.preview.asOf)
        /* Today's value as the reader sees it — the figure under "Today's value" and the confirm's
           question are this one observation, so the confirm can never name another number. */
        const previewObs: AppObservation = {
          value: d.nTx > 0 ? decStr(d.value) : null,
          unit,
          decimals: decimalsFor(unit),
          observedAt: now,
          quality: 'derived',
          sourceKind: 'derived',
          n: d.nTx,
          nLabel,
          pairs: Math.min(d.nPairs, d.nTx),
          methodologyVersion: data.preview.params.version,
          method: '#ref-v0',
        }

        const rows: IndexRow[] = dayRows.slice(0, DAYS).map((p) => {
          const href = routes.index.sheet.day(s.id, p.asOf)
          const basis = t('shared.nTransactions', { n: count(p.nTx) })
          return {
            key: p.id,
            href,
            cells: {
              day: { t: 'link', href, label: dateOnly(p.asOf), row: true },
              value: { t: 'fig', o: pointObservation(p, s.unit, nLabel, now) },
              basis: { t: 'text', v: basis },
              revised: p.revisionNo > 0 && p.revisedAt ? { t: 'stamp', iso: p.revisedAt } : { t: 'empty' },
            },
            mobile: { title: dateOnly(p.asOf), meta: basis },
          }
        })

        /* THE ACT IS THE HEADER'S (Round 4 · A4, 11 Oct 2026), and it is one act (#65): "Publish
           today's value…" sits in the page header's actions, against the title, so the one thing
           this page exists to do is on the first screen at 1440 and at 390. It asks first — the
           value and the day from the same observation the page shows — and carries the hash of the
           window it showed (`preview_changed` if the window moved). What it would publish, and what
           stops it (a halt, the missing entity record), is said in Today's value, under the figure. */
        const actions =
          publishable && mayPublish && !todayPublished ? (
            <IndexActionForm
              id="publish"
              action={publishTodayAction}
              hidden={{ seriesId: s.id, previewHash: data.previewHash }}
              labels={ctx.form(d.flagged ? t('series.publishFlagged') : t('series.publishUnflagged'), t('series.publishTodayDone'))}
              tone="default"
              size="default"
              confirm={{
                title: t('series.publishQuestion', { value: display(previewObs), day: dateOnly(data.preview.asOf) }),
                consequence: t('series.publishTodayConsequence'),
                trigger: t('series.publishToday'),
                cancel: t('shared.cancel'),
              }}
            />
          ) : undefined

        return { actions, body: (
          <div className="flex flex-col gap-8" data-template="record" data-series={s.id}>
            {/* THE HEAD: the value this page is about — its one full figure — and one chip, then
                one line: when it was published and from how many transfers. */}
            <div className="flex flex-col gap-1" data-series-head="">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {last ? (
                  <div className="text-display font-semibold">
                    <Figure o={pointObservation(last, s.unit, nLabel, now)} density="full" where="index/series:value" labels={ctx.figureLabels} methodHref={methodHref} />
                  </div>
                ) : null}
                {status ? <StateChip code={status.code} gloss={t(SERIES_STATUS_GLOSS[status.code] as never)} tone={status.tone} /> : null}
              </div>
              {last?.publishedAt ? (
                <p className="m-0 text-footnote text-muted-foreground" data-basis-line="">
                  {t('series.basisLine', { when: stamp(last.publishedAt), count: count(last.nTx) })}
                </p>
              ) : null}
              {!last && !draft ? <p className="m-0 text-footnote text-muted-foreground">{t('series.pointsEmpty')}</p> : null}
            </div>

            {seriesChart ? (
              /* The published history as the house chart, with the band (C6: this side of the
                 barrier only). The one action is the mode link, and only where Technical is
                 offered — six published days or more (C11). */
              <Panel actions={technicalAvailable ? <ChartLink to="technical" hrefBase={hrefBase} view={view} label={ch('mode.toTechnical')} /> : undefined}>
                <div data-series-chart-region="">{seriesChart}</div>
              </Panel>
            ) : null}

            <Section title={t('series.today')}>
              <div className="flex flex-col gap-3" data-today-value="">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-callout">
                  <Figure where="index/series:preview" labels={ctx.figureLabels} o={previewObs} methodHref={methodHref} />
                  <span className="text-footnote text-muted-foreground" data-sample-line="">
                    {t('shared.basedOn', { n: count(d.nTx), m: count(data.preview.assessment.counterparties) })}
                  </span>
                </div>
                {!publishable ? (
                  <Refusal code="series_suspended" rule={indexRefusalRule('series_suspended')} message={t('refusal.series_suspended')} labels={ctx.refusalLabels} />
                ) : !mayPublish ? (
                  /* A seat without `index.point.publish` (the analyst, both oversight seats) reads the
                     value; a computed day waiting for its decision is said, and nothing is drawn to press. */
                  draft ? (
                    <p className="m-0 max-w-[60ch] text-body" data-sheet-nothing="">
                      {t('today.row.publish')}
                    </p>
                  ) : null
                ) : todayPublished ? (
                  <p className="m-0 max-w-[60ch] text-body" data-day-published="">
                    {t('series.dayPublished')}
                  </p>
                ) : (
                  <>
                    <p className="m-0 max-w-[60ch] text-body" data-sheet-next="" data-preview-flagged={String(d.flagged)}>
                      {d.flagged ? t('series.draftFlagged') : t('series.draftUnflagged')}
                    </p>
                    {data.halt ? <Refusal code="publication_halted" rule={indexRefusalRule('publication_halted')} message={t('refusal.publication_halted')} labels={ctx.refusalLabels} /> : null}
                    {gov1Blocks ? (
                      <Refusal
                        code="gov1_entity_missing"
                        rule={indexRefusalRule('gov1_entity_missing')}
                        message={t('refusal.gov1_entity_missing')}
                        labels={ctx.refusalLabels}
                        action={ctx.can('index.entity.write') ? { label: t('nav.entity'), href: routes.index.sheet.governanceOpen('entity') } : undefined}
                      />
                    ) : null}
                  </>
                )}
              </div>
            </Section>

            <Section title={t('series.days')}>
              {rows.length === 0 ? (
                <EmptyState sentence={t('series.pointsEmpty')} />
              ) : (
                <IndexTable
                  where="index/series:days"
                  columns={[
                    { id: 'day', header: t('series.col.asOf'), width: '30%' },
                    { id: 'value', header: t('series.col.value'), unit, decimals: decimalsFor(unit), width: '26%' },
                    { id: 'basis', header: t('reference.col.basis'), width: '24%' },
                    { id: 'revised', header: t('publication.revision'), width: '20%' },
                  ]}
                  rows={rows}
                  caption={{ observedAt: now, note: t('series.pointsCaption') }}
                  labels={ctx.tableLabels}
                  figureLabels={ctx.figureLabels}
                  regionLabel={t('series.days')}
                />
              )}
            </Section>

            <div className="flex flex-col divide-y border-t [&>details]:py-3" data-series-folds="">
              <Fold name="method" summary={t('series.fold.method')}>
                <div className="flex flex-col gap-3">
                  <p className="m-0 max-w-[68ch] text-footnote text-muted-foreground">{t('series.windowLede')}</p>
                  <p className="m-0 text-footnote text-muted-foreground">{t('series.candidates', { value: count(data.preview.candidates), days: count(data.preview.params.windowDays) })}</p>
                  <ThresholdPanel
                    input={{ nTx: d.nTx, nPairs: d.nPairs, maxPairShare: decStr(d.maxPairShare), maxContributorShare: decStr(d.maxContributorShare), flagged: d.flagged }}
                    labels={{
                      title: c('threshold.title'),
                      nTx: c('threshold.nTx'),
                      nPairs: c('threshold.nPairs'),
                      maxPairShare: c('threshold.maxPairShare'),
                      maxContributorShare: c('threshold.maxContributorShare'),
                      flagged: c('threshold.flagged'),
                      pass: c('threshold.pass'),
                      fail: c('threshold.fail'),
                      assessment: c('threshold.assessment'),
                      check: t('series.col.check'),
                      observed: t('series.col.observed'),
                      threshold: t('series.col.threshold'),
                      result: t('series.col.result'),
                    }}
                  />
                </div>
              </Fold>
              <Fold name="key" summary={t('series.fold.key')}>
                <KeyValueList
                  bordered={false}
                  items={[
                    { label: t('series.col.key'), value: <span translate="no">{`${s.instrument} · ${s.region} · ${s.dataClass} · ${s.tenorBucket}`}</span> },
                    { label: t('series.unit'), value: s.unit },
                    {
                      label: t('series.flaggedDays'),
                      value: <Figure o={countObservation(flaggedDays, now)} where="index/series:flaggedDays" labels={ctx.figureLabels} methodHref={methodHref} />,
                    },
                    { label: t('series.fallback'), value: s.cessationFallback ?? '—' },
                    ...(s.suspendedReason ? [{ label: t('series.controlsHeading'), value: s.suspendedReason }] : []),
                    ...(last ? [{ label: t('series.methodology'), value: <span translate="no">{last.methodologyVersion}</span> }] : []),
                  ]}
                />
              </Fold>
              {pendingRestore ? (
                /* Today's "Restore · {series}" row lands here (lib/queries/staff/index-today.ts): the
                   request, and for a second member the approval with the committee's minutes. The
                   action refuses the requester and a revenue owner itself (four-eyes). */
                <Fold name="overrides" summary={t('series.fold.overrides')} open>
                  <div className="flex flex-col gap-3">
                    <p className="m-0 flex flex-wrap items-baseline gap-x-2 text-footnote">
                      {t('series.restorePending')} <Stamp iso={pendingRestore.requestedAt} className="text-caption text-muted-foreground" />
                    </p>
                    {approveShown ? (
                      <IndexActionForm
                        id="restore-approve"
                        action={approveRestoreAction}
                        hidden={{ seriesId: s.id }}
                        fields={[{ kind: 'textarea', name: 'minutes', label: t('oversight.minutes'), required: true, hint: t('oversight.minutesHint') }]}
                        labels={ctx.form(t('series.restoreApprove'))}
                      />
                    ) : null}
                  </div>
                </Fold>
              ) : null}
              {suspendShown || restoreShown ? (
                <Fold name="more" summary={x('sheet.fold.more')}>
                  <div className="flex flex-col gap-4">
                    {suspendShown ? (
                      <IndexActionForm
                        id="suspend"
                        action={suspendSeriesAction}
                        hidden={{ seriesId: s.id }}
                        fields={[{ kind: 'text', name: 'reason', label: t('series.suspendReason'), required: true }]}
                        labels={ctx.form(t('series.suspend'))}
                        tone="critical"
                        confirm={{
                          title: t('series.suspendConfirmTitle'),
                          consequence: t('series.suspendConfirmConsequence'),
                          trigger: t('series.more.suspend'),
                          cancel: t('shared.cancel'),
                        }}
                      />
                    ) : null}
                    {restoreShown ? (
                      <IndexActionForm
                        id="restore-request"
                        action={requestRestoreAction}
                        hidden={{ seriesId: s.id }}
                        fields={[{ kind: 'text', name: 'note', label: t('series.restoreNote') }]}
                        labels={ctx.form(t('series.more.restore'))}
                        variant="outline"
                      />
                    ) : null}
                  </div>
                </Fold>
              ) : null}
            </div>

            {sheetDate !== null ? (
              <DaySheet series={s} date={sheetDate} days={dayRows.map((p) => p.asOf)} locale={locale as Locale} ctx={ctx} closeHref={routes.index.series(id)} />
            ) : null}
          </div>
        ) }
      })() : null

  return (
    <IndexFrame locale={locale} current={routes.index.series(id)} ctx={ctx} title={title} meta={s ? <Ticker code={s.code} /> : undefined} actions={page?.actions}>
      {data && !data.series ? <EmptyState sentence={t('series.notFound')} action={{ label: t('nav.series'), href: routes.index.seriesList }} /> : null}
      {page?.body ?? null}
    </IndexFrame>
  )
}
