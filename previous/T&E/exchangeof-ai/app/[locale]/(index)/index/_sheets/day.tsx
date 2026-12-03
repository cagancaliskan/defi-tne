/* <DaySheet> — one published day of a series, opened over the series page
   (`/index/series/<id>?sheet=day&date=YYYY-MM-DD`) (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.15,
   BUILD-SPEC-W3-7 §7.2 S32–S45 "day"; DESIGN-DIRECTION T3). It replaces /index/publications/[series]/[date],
   which answers 308 here from W6-R (A6 §3.4).

   THE RECORD, TOP TO BOTTOM (T3):
     · the title is the day alone; under it the sheet's status line says its kind in words — an
       index point, or an assessment below threshold — and "Revised {date}" when it was restated
       (Round 4 · D6: attributes are words, never chips; §1.9 the name-only title);
       Previous / Next step through the published days, newest first (V10);
     · ONE number: the day's value, quiet (amber only when it is an index point — ADR-07), and the
       basis line, "Based on 7 transactions from 12 counterparties.";
     · a revision footnote when the day was revised — "Revised", its stamp and its published
       reason, in words;
     · the next-step sentence: the revision rule when this seat may still correct the day, or
       "Nothing for you to do.";
     · closed folds: Composition · Attribution · Input trail (the reference ids stay here) · How this
       value is built (the methodology version and, for a flagged day, why in words);
     · More: "Revise this value…" — `revisePointAction`, once, inside the window, for a data error.

   Every read is the index role's (`asReader`) through the page's gated context; the sheet opens no
   session and reads no URL of its own. */
import { getTranslations } from 'next-intl/server'
import { cache, Suspense } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { GhostRecord } from '@/components/app/skeleton'
import { Figure } from '@/components/figure/figure'
import { FigureCell } from '@/components/figure/figure-cell'
import { Stamp } from '@/components/figure/stamp'
import { IndexActionForm } from '@/components/index/action-form'
import type { IndexContext } from '@/components/index/index-frame'
import { IndexTable } from '@/components/index/index-table'
import { SheetStepper } from '@/components/staff/sheet-stepper'
import { revisionAllowed } from '@/domain/index'
import type { Locale } from '@/i18n/routing'
import { revisePointAction } from '@/lib/actions/index/publication'
import type { AppSession } from '@/lib/auth/session'
import { count, dateOnly } from '@/lib/fmt/fmt-v0'
import { attributionObservation, countObservation, decimalsFor, pointObservation, seriesUnit, shareObservation } from '@/lib/index/observations'
import { dbNow, inputTrail, pointFor, seriesPoints, type PointRow, type SeriesRow } from '@/lib/queries/index/read'
import { asReader } from '@/lib/queries/index/sql'
import { routes } from '@/lib/routes'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export type DaySheetProps = {
  series: SeriesRow
  /** `?date=` — any string the URL carried; a malformed or unpublished day reads its one sentence. */
  date: string
  /** The published days, newest first: Previous / Next step through them. */
  days: readonly string[]
  locale: Locale
  ctx: IndexContext
  closeHref: string
}

/** One read per day: the title and the body share it. */
const readDay = cache(async (session: AppSession, seriesId: string, date: string) =>
  ISO_DATE.test(date)
    ? asReader(session, async (tx) => {
        const point = await pointFor(tx, seriesId, date)
        if (!point || !point.publishedAt) return null
        return {
          point,
          clock: await dbNow(tx),
          revisions: (await seriesPoints(tx, seriesId, 200)).filter((p) => p.asOf === date),
          trail: await inputTrail(tx, point.id),
        }
      })
    : null,
)

export async function DaySheet({ series, date, days, locale, ctx, closeHref }: DaySheetProps) {
  const [t, root] = await Promise.all([getTranslations('index'), getTranslations()])
  const c = await getTranslations('common')
  const at = days.indexOf(date)
  // Newest first: "Previous" is the newer day, "Next" the older — the table's own order.
  const prev = at > 0 ? routes.index.sheet.day(series.id, days[at - 1]!) : null
  const next = at >= 0 && at < days.length - 1 ? routes.index.sheet.day(series.id, days[at + 1]!) : null
  // The status line only when the day reads (the read is cached: title and body share it).
  const day = ctx.session ? await readDay(ctx.session, series.id, date) : null
  return (
    <RouteSheet
      kind="day"
      id=""
      closeHref={closeHref}
      title={<DayTitle series={series} date={date} session={ctx.session} />}
      status={day ? <DayStatus point={day.point} revisions={day.revisions} /> : undefined}
      description={t('publication.title')}
      descriptionHidden
      closeLabel={c('sheet.close')}
      stepper={
        <SheetStepper
          prevHref={prev}
          nextHref={next}
          labels={{ group: root('common.staff.stepper.label'), previous: root('common.staff.stepper.previous'), next: root('common.staff.stepper.next') }}
        />
      }
    >
      <Suspense key={`day:${series.id}:${date}`} fallback={<GhostRecord rows={6} cols={1} />}>
        <DayBody series={series} date={date} days={days} locale={locale} ctx={ctx} closeHref={closeHref} />
      </Suspense>
    </RouteSheet>
  )
}

async function DayTitle({ series, date, session }: { series: SeriesRow; date: string; session: AppSession | null }) {
  const t = await getTranslations('index')
  const data = session ? await readDay(session, series.id, date) : null
  if (!data) return <>{t('publication.title')}</>
  return <>{dateOnly(date)}</>
}

/** The status line under the name-only title: the day's kind, then "Revised {date}" — words. */
async function DayStatus({ point, revisions }: { point: PointRow; revisions: readonly PointRow[] }) {
  const t = await getTranslations('index')
  const flagged = point.flagged
  const revised = revisions.find((r) => r.revisionNo > 0 && r.revisedAt) ?? null
  return (
    <>
      <span data-day-kind={flagged ? 'assessment' : 'index'} className="font-medium text-foreground">
        {t(flagged ? 'public.assessmentGloss' : 'public.indexGloss')}
      </span>
      {revised?.revisedAt ? (
        <span data-day-revised={revised.revisionNo}>
          {t('public.revised')} <Stamp iso={revised.revisedAt} mode="date" />
        </span>
      ) : null}
    </>
  )
}

async function DayBody({ series: s, date, locale, ctx }: DaySheetProps) {
  const [t, x] = await Promise.all([getTranslations('index'), getTranslations('transfers')])
  const methodHref = `/${locale}${routes.method}`
  const data = ctx.session ? await readDay(ctx.session, s.id, date) : null
  if (!data) return <EmptyState sentence={t('publication.notFound')} />

  const p = data.point
  const now = data.clock.now
  const unit = seriesUnit(s.unit)
  const when = p.publishedAt ?? p.createdAt
  const original = data.revisions.find((r) => r.revisionNo === 0) ?? p
  const windowOpen = !!original.publishedAt && !p.lockedAt && data.revisions.length === 1 && revisionAllowed({ revisionNo: 0, publishedAt: original.publishedAt }, now, false)
  const mayRevise = windowOpen && ctx.can('index.point.revise')
  /* Why a day is flagged, in words: the codes are comma-joined (lib/queries/index/write.ts), each
     has a phrase under `publication.flag`, and one without falls back to itself. */
  const flagWords = (p.flagReason ?? '')
    .split(',')
    .filter(Boolean)
    .map((code) => (t.has(`publication.flag.${code}` as never) ? t(`publication.flag.${code}` as never) : code))
    .join(', ')
  const revised = data.revisions.filter((r) => r.revisionNo > 0)

  return (
    <div className="flex flex-col gap-5" data-template="record" data-day-sheet={p.id} data-as-of={date}>
      <div data-sheet-number="">
        <div className="text-display font-semibold">
          <Figure o={pointObservation(p, s.unit, t.raw('shared.nTransactions') as string, now)} where="index:sheet:day:value" labels={ctx.figureLabels} methodHref={methodHref} />
        </div>
        <p className="m-0 mt-0.5 text-footnote text-muted-foreground" data-sample-line="">
          {t('shared.basedOn', { n: count(p.nTx), m: count(p.counterparties) })}
        </p>
      </div>

      {revised.map((r) => (
        /* A note is a tinted box, never a rail (founder, 24 Sep 2026: no marker line anywhere). */
        <p key={r.id} className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-muted px-3 py-2 text-footnote" data-revision={r.revisionNo}>
          <span className="font-medium">{t('public.revised')}</span>
          {r.revisedAt ? <Stamp iso={r.revisedAt} className="text-muted-foreground" /> : null}
          <span>{r.revisionReason}</span>
        </p>
      ))}

      {mayRevise ? (
        <p className="m-0 max-w-[60ch] text-body" data-sheet-next="">
          {t('publication.revisionLede')}
        </p>
      ) : (
        <p className="m-0 max-w-[60ch] text-body" data-sheet-nothing="">
          {x('sheet.nothing')}
        </p>
      )}

      <div className="flex flex-col divide-y border-t [&>details]:py-3">
        <Fold name="composition" summary={t('publication.composition')}>
          <KeyValueList
            bordered={false}
            items={[
              { label: t('publication.nTx'), value: <FigureCell o={countObservation(p.nTx, when)} column={{ unit: 'count', decimals: 0 }} where="index:sheet:day:nTx" /> },
              { label: t('publication.nPairs'), value: <FigureCell o={countObservation(p.nPairs, when)} column={{ unit: 'count', decimals: 0 }} where="index:sheet:day:nPairs" /> },
              { label: t('publication.contributors'), value: <FigureCell o={countObservation(p.counterparties, when)} column={{ unit: 'count', decimals: 0 }} where="index:sheet:day:contributors" /> },
              { label: t('publication.maxPair'), value: <FigureCell o={shareObservation(p.maxPairShare, when)} column={{ unit: '%', decimals: 1 }} where="index:sheet:day:maxPair" /> },
              { label: t('publication.maxContributor'), value: <FigureCell o={shareObservation(p.maxContributorShare, when)} column={{ unit: '%', decimals: 1 }} where="index:sheet:day:maxContributor" /> },
              ...Object.entries(p.basisComposition ?? {}).map(([basis, share]) => ({
                label: <span title={basis}>{t.has(`basis.${basis}` as never) ? t(`basis.${basis}` as never) : basis}</span>,
                value: <FigureCell o={shareObservation(share, when)} column={{ unit: '%', decimals: 1 }} where={`index:sheet:day:basis:${basis}`} />,
              })),
            ]}
          />
        </Fold>
        <Fold name="attribution" summary={t('publication.attribution')}>
          <KeyValueList
            bordered={false}
            items={(['pricing', 'mix', 'composition'] as const).map((k) => ({
              label: t(`publication.${k}`),
              value: <FigureCell o={attributionObservation(p.attribution?.[k], s.unit, when)} column={{ unit, decimals: decimalsFor(unit) }} where={`index:sheet:day:attribution:${k}`} />,
            }))}
          />
          <p className="mt-2 mb-0 text-caption text-muted-foreground">
            {p.attribution?.previous_as_of ? t('publication.attributionBase', { date: dateOnly(p.attribution.previous_as_of) }) : t('publication.attributionFirst')}
          </p>
        </Fold>
        <Fold name="trail" summary={t('publication.trail')}>
          <IndexTable
            where="index:sheet:day:trail"
            columns={[
              { id: 'reference', header: t('reference.col.id'), width: '30%' },
              { id: 'included', header: t('publication.included'), width: '30%' },
              { id: 'weight', header: t('publication.weight'), unit: '%', decimals: 2, width: '20%' },
              { id: 'at', header: t('publication.decidedAt'), width: '20%' },
            ]}
            rows={data.trail.map((r) => ({
              key: r.referenceId,
              cells: {
                // An identifier for the reader who quotes it back: copy-verbatim, in this fold only.
                reference: {
                  t: 'node',
                  v: (
                    <span className="flex min-w-0 flex-col">
                      <code translate="no" className="break-all text-caption">{r.referenceId}</code>
                      {r.exclusionReason ? (
                        <code translate="no" className="text-caption text-muted-foreground" data-exclusion={r.exclusionReason}>
                          {r.exclusionReason}
                        </code>
                      ) : null}
                    </span>
                  ),
                },
                included: { t: 'chip', code: r.included ? 'included' : 'excluded', gloss: t(r.included ? 'states.included' : 'states.excluded') },
                weight: { t: 'fig', o: shareObservation(r.weight, r.at, 2) },
                at: { t: 'stamp', iso: r.at, mode: 'date' },
              },
            }))}
            caption={{ observedAt: when, note: t('publication.trailCaption') }}
            labels={ctx.tableLabels}
            figureLabels={ctx.figureLabels}
            regionLabel={t('publication.trail')}
          />
        </Fold>
        <Fold name="method" summary={t('series.fold.method')}>
          <KeyValueList
            bordered={false}
            items={[
              { label: t('series.methodology'), value: <span translate="no">{p.methodologyVersion}</span> },
              ...(p.publishedAt ? [{ label: t('series.col.published'), value: <Stamp iso={p.publishedAt} /> }] : []),
              ...(p.flagReason ? [{ label: t('series.col.label'), value: <span title={p.flagReason} data-flag-reason={p.flagReason}>{flagWords}</span> }] : []),
            ]}
          />
        </Fold>
        {mayRevise ? (
          <Fold name="more" summary={x('sheet.fold.more')}>
            <IndexActionForm
              id="revise"
              action={revisePointAction}
              hidden={{ pointId: original.id }}
              fields={[
                { kind: 'text', name: 'newValue', label: t('publication.newValue'), required: true, hint: t('publication.newValueHint') },
                { kind: 'textarea', name: 'reason', label: t('publication.reason'), required: true, rows: 3 },
                { kind: 'checkbox', name: 'dataError', label: t('publication.dataError'), required: true },
              ]}
              labels={ctx.form(t('publication.reviseValue'))}
              variant="outline"
            />
          </Fold>
        ) : null}
      </div>
    </div>
  )
}
