/* /index/inputs — Index › Inputs (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.16; BUILD-SPEC-W3-7
   §7.1 P36; DESIGN-DIRECTION T2). /index/intake and /index/reference retire into it at W6-R (A6 §3.4).

   ONE QUESTION: WHICH TRANSFERS AND REFERENCE POINTS FEED THE NEXT VALUE? Two views (TABS['index.inputs'],
   `?view=`; Transfers in is the default and is written as no view at all):

     Inputs
     [Transfers in]  Reference set
     Transfer                          Series                Price               Delivered    State
     Azure PTU · West Europe           Azure PTU · W. Europe $118.00 per PTU-m   12 Sep 2026  [Waiting]

   · TRANSFERS IN: every settled transfer's proof pack — the transfer, the series it feeds, its price,
     when it was delivered, and one chip (Waiting · Accepted · Rejected). The waiting ones first. The
     row opens the intake sheet (`?sheet=intake&id=<slice>`, ../_sheets/intake.tsx): the evidence,
     then Accept and Reject…. NO DECISION FROM A LIST (S3).
   · REFERENCE SET: the reference points in waterfall order — the point (its basis in words), the
     series, its value, when it was observed, and one chip (In the set · Held). A holder of
     `index.reference.hold` has one `⋯` per row in the set: "Hold…", the reason inside its confirm
     (<ReferenceHold>). A held point is released by the committee's decision (Governance › Oversight
     accepts it as an input — lib/actions/index/oversight.ts), not from this list.

   Ten rows a view, then "Show {n} more" (`?rows=all`): a reader cannot guess that what they came for
   is below a scroll region (founder, 20 Sep 2026). A value's unit differs row by row, so each price
   is drawn through <Figure> in its row, quiet (amber only for a print — ADR-07).

   WHAT WENT (A6 §6.16): the reference chart, the open "holds" section and its intro, the four count
   boxes, the decided table under the queue (a decided pack is a row with its chip now). */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { InlineLink } from '@/components/app/inline-link'
import { PageTabs } from '@/components/app/page-header'
import { Figure } from '@/components/figure/figure'
import { FigureCell } from '@/components/figure/figure-cell'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { IndexFrame, indexContext } from '@/components/index/index-frame'
import { IndexTable, type IndexRow } from '@/components/index/index-table'
import { INTAKE_STATE, REFERENCE_STATE, intakeState } from '@/components/index/inputs'
import { ReferenceHold } from '@/components/index/reference-hold'
import type { Locale } from '@/i18n/routing'
import { firstReadable } from '@/lib/auth/page-read'
import { count, dateOnly } from '@/lib/fmt/fmt-v0'
import { referenceObservation } from '@/lib/index/observations'
import { TABS } from '@/lib/nav/tabs'
import { holdReasonKeys } from '@/lib/queries/index/intake'
import { dbNow, intakeQueue, listSeries, referenceList, type IntakeRow, type ReferenceListRow, type SeriesRow } from '@/lib/queries/index/read'
import { asReader } from '@/lib/queries/index/sql'
import { routes, withQuery } from '@/lib/routes'
import { instrumentLabel, regionLabel } from '@/lib/ui/labels'
import { IntakeSheet } from '../_sheets/intake'

/** Ten rows a view before "Show {n} more" (plan §10: ≤ 10 rows on a T2 page's first screen). */
const ROWS = 10

type Search = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined): string | undefined => (typeof v === 'string' ? v : undefined)

/** The series a pack or a reference point feeds: its key, matched on the series' own parts. A pack
 *  carries its tenor bucket; a reference point spans one and matches on the other three. */
function seriesFor(list: readonly SeriesRow[], k: { instrument: string; region: string; dataClass: string; tenor?: string | null }): SeriesRow | null {
  return list.find((s) => s.instrument === k.instrument && s.region === k.region && s.dataClass === k.dataClass && (k.tenor === undefined || k.tenor === null || s.tenorBucket === k.tenor)) ?? null
}

export default async function IndexInputsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const { locale } = await params
  setRequestLocale(locale)
  const sp = await searchParams
  const t = await getTranslations('index')
  const root = await getTranslations()
  const x = await getTranslations('transfers')
  const ctx = await indexContext()
  const methodHref = `/${locale}${routes.method}`

  const tabs = TABS['index.inputs']!
  const asked = one(sp.view)
  const view = asked && tabs.values.includes(asked) ? asked : (firstReadable(routes.index.inputs, 'view', tabs.values, ctx.can) ?? tabs.default)
  const all = one(sp.rows) === 'all'

  const data = ctx.allowed && ctx.session
    ? await asReader(ctx.session, async (tx) => ({
        now: (await dbNow(tx)).now,
        series: await listSeries(tx),
        intake: view === 'intake' ? await intakeQueue(tx) : ([] as IntakeRow[]),
        refs: view === 'reference' ? await referenceList(tx) : ([] as ReferenceListRow[]),
      }))
    : null

  const seriesName = (s: SeriesRow | null) => s?.displayName ?? null
  const place = (r: { instrument: string; region: string }) => `${instrumentLabel(root, r.instrument)} · ${regionLabel(root, r.region)}`

  /* ── Transfers in ─────────────────────────────────────────────────────────────────────── */
  const intakeOrdered = data ? [...data.intake].sort((a, b) => (intakeState(b) === 'waiting' ? 1 : 0) - (intakeState(a) === 'waiting' ? 1 : 0)) : []
  const intakeRows: IndexRow[] = intakeOrdered.map((r) => {
    const state = intakeState(r)
    const href = routes.index.sheet.intake(r.sliceId)
    const name = place(r)
    const series = seriesName(seriesFor(data!.series, { instrument: r.instrument, region: r.region, dataClass: r.dataClass, tenor: r.remainingTermBucket }))
    const price = r.effectiveAllInPerUnit ?? r.pricePerUnit
    const priceObs = price ? referenceObservation({ rate: price, unit: r.unit ?? '', currency: r.priceCurrency ?? 'USD', basis: 'desk_brokered', nInputs: 1, observedAt: r.settledAt ?? data!.now }) : null
    const priceNode = priceObs ? <Figure o={priceObs} where="index/inputs:price" labels={ctx.figureLabels} methodHref={methodHref} /> : null
    /* The stacked row (under 640px) is the row's link and its meta line a <p>: the price goes there
       as <FigureCell>, never a quiet <Figure> — whose <div>, <button> and method <a> the parser
       re-nests out of an <a> and a <p>, and hydration then refuses (React #418). As on `/`. */
    const priceStacked = priceObs ? <FigureCell o={priceObs} column={{ unit: priceObs.unit, decimals: priceObs.decimals }} where="index/inputs:price:stacked" labels={ctx.figureLabels} /> : null
    const chip = <StateChip code={state} gloss={t(INTAKE_STATE[state].gloss as never)} tone={INTAKE_STATE[state].tone} />
    return {
      key: r.sliceId,
      href,
      cells: {
        transfer: { t: 'link', href, label: name, row: true },
        series: series ? { t: 'text', v: series } : { t: 'empty' },
        price: priceNode ? { t: 'node', v: priceNode } : { t: 'empty' },
        delivered: r.settledAt ? { t: 'stamp', iso: r.settledAt, mode: 'date' } : { t: 'empty' },
        state: { t: 'node', v: chip },
      },
      mobile: {
        title: name,
        chip,
        meta: (
          <>
            {series ?? '—'}
            {priceStacked ? <> · {priceStacked}</> : null}
            {r.settledAt ? <> · <Stamp iso={r.settledAt} mode="date" /></> : null}
          </>
        ),
      },
    }
  })

  /* ── Reference set ────────────────────────────────────────────────────────────────────── */
  const mayHold = ctx.can('index.reference.hold')
  // Waterfall order (rank), newest first within a rank: the table's order is the methodology's.
  const refsOrdered = data ? [...data.refs].sort((a, b) => a.rank - b.rank || (a.observedAt < b.observedAt ? 1 : -1)) : []
  const refRows: IndexRow[] = refsOrdered.map((r) => {
    const held = r.heldForReview ? REFERENCE_STATE.held : REFERENCE_STATE.inSet
    const basis = t.has(`basis.${r.basis}` as never) ? t(`basis.${r.basis}` as never) : r.basis
    const observed = dateOnly(r.observedAt.slice(0, 10))
    const series = seriesName(seriesFor(data!.series, r)) ?? place(r)
    const refObs = referenceObservation(r)
    const value = <Figure o={refObs} where="index/inputs:reference" labels={ctx.figureLabels} methodHref={methodHref} />
    // The stacked meta line is a <p>: the value as <FigureCell> there, never the <Figure>'s block.
    const valueStacked = <FigureCell o={refObs} column={{ unit: refObs.unit, decimals: refObs.decimals }} where="index/inputs:reference:stacked" labels={ctx.figureLabels} />
    const chip = <StateChip code={held.code} gloss={t(held.gloss as never)} tone={held.tone} />
    // Why a held row is held, in words — only for the intake's own holds (1004 §2: an unchecked
    // commitment, the outlier band); an administrator's typed reason stays on the Governance queue.
    const because = r.heldForReview ? holdReasonKeys(r.holdReason).map((k) => t(k)).join(' ') : ''
    const state = because ? (
      <div className="flex flex-col gap-1">
        <div>{chip}</div>
        <p className="m-0 text-caption text-muted-foreground" data-held-because="">
          {because}
        </p>
      </div>
    ) : (
      chip
    )
    return {
      key: r.id,
      cells: {
        point: { t: 'text', v: basis },
        series: { t: 'text', v: series },
        value: { t: 'node', v: value },
        observed: { t: 'stamp', iso: r.observedAt, mode: 'date' },
        state: { t: 'node', v: state },
        more:
          mayHold && !r.heldForReview
            ? {
                t: 'node',
                v: (
                  <ReferenceHold
                    referenceId={r.id}
                    direction="hold"
                    labels={{
                      menu: `${x('sheet.fold.more')} · ${basis} · ${observed}`,
                      item: t('inputs.hold'),
                      title: t('reference.hold'),
                      consequence: t('reference.holdsLede'),
                      reason: t('reference.holdReason'),
                      submit: t('reference.hold'),
                      cancel: t('shared.cancel'),
                      form: ctx.form(t('reference.hold')),
                    }}
                  />
                ),
              }
            : { t: 'text', v: '' },
      },
      mobile: {
        title: basis,
        chip,
        meta: (
          <>
            {series} · {valueStacked} · <Stamp iso={r.observedAt} mode="date" />
            {because ? <> · {because}</> : null}
          </>
        ),
      },
    }
  })

  const rows = view === 'intake' ? intakeRows : refRows
  const shown = all ? rows : rows.slice(0, ROWS)
  const more = rows.length - shown.length
  const viewHref = (v: string) => routes.index.sheet.inputs(v)

  const sheetId = one(sp.sheet) === 'intake' ? (one(sp.id) ?? null) : null
  const closeHref = viewHref('intake')

  return (
    <IndexFrame locale={locale} current={routes.index.inputs} ctx={ctx} title={t('inputs.title')} width="wide">
      {data ? (
        <div className="flex flex-col gap-4" data-template="table" data-view={view}>
          <PageTabs
            label={t('inputs.title')}
            scroll={false}
            items={tabs.values.map((v) => ({ label: root(tabs.labelKey(v) as never), href: viewHref(v), current: v === view }))}
          />
          {rows.length === 0 ? (
            <EmptyState sentence={view === 'intake' ? t('intake.empty') : t('reference.empty')} />
          ) : (
            <>
              <IndexTable
                where={`index/inputs:${view}`}
                columns={
                  view === 'intake'
                    ? [
                        { id: 'transfer', header: x('sheet.title'), width: '26%' },
                        { id: 'series', header: t('series.title'), width: '26%', clip: true },
                        { id: 'price', header: x('sheet.price'), align: 'right', width: '18%' },
                        { id: 'delivered', header: t('intake.settledAt'), width: '14%' },
                        { id: 'state', header: t('intake.state'), width: '16%' },
                      ]
                    : [
                        { id: 'point', header: t('reference.col.basis'), width: '20%' },
                        { id: 'series', header: t('series.title'), width: '28%', clip: true },
                        { id: 'value', header: t('series.col.value'), align: 'right', width: '18%' },
                        { id: 'observed', header: t('series.col.observed'), width: '14%' },
                        { id: 'state', header: t('intake.state'), width: '14%' },
                        { id: 'more', header: '', align: 'right', width: '6%' },
                      ]
                }
                rows={shown}
                caption={{ observedAt: data.now, note: view === 'reference' ? t('reference.tableCaption') : undefined }}
                labels={ctx.tableLabels}
                figureLabels={ctx.figureLabels}
                regionLabel={root(tabs.labelKey(view) as never)}
              />
              {more > 0 ? (
                <p className="m-0 text-footnote">
                  <InlineLink href={withQuery(routes.index.inputs, { view: view === 'intake' ? undefined : view, rows: 'all' })}>{root('common.staff.rowsMore', { n: count(more) })}</InlineLink>
                </p>
              ) : null}
            </>
          )}
          {view === 'intake' && sheetId !== null ? (
            <IntakeSheet
              id={sheetId}
              locale={locale as Locale}
              ctx={ctx}
              order={intakeOrdered.map((r) => r.sliceId)}
              waiting={intakeOrdered.filter((r) => intakeState(r) === 'waiting').map((r) => r.sliceId)}
              closeHref={closeHref}
            />
          ) : null}
        </div>
      ) : null}
    </IndexFrame>
  )
}
