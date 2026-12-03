/* <ActivitySheet> — `?i=<instrument>&sheet=activity` (W2-L5; BUILD-SPEC §3.5 "Activity sheet";
   DESIGN-DIRECTION AM-W2-13, §0.7; DECISIONS-SPEC §3.3 L5 / charts-audience §7.3).

   THE SHEET READS ITS OWN DATA from `i` and `range` (the C0 bridge — the page handing it what
   the page had read — is gone): the instrument's rule from the market board, the weekly counts
   and the k-anonymous values in the reader's own TENANT session (`weeklyActivity`,
   `weeklyValue`: app_tenant holds SELECT on the two views and on nothing behind them, so the
   grant is the enforcement), and the list rate and the published reference (`referenceFor`).

   THE HEADER, IN ORDER — what a buyer asks before they look at bars:
     1. how the instrument trades (sellers post prices / buyers ask for sealed prices / the
        desk brokers it);
     2. the provider's consent rule, in one sentence;
     3. the list rate, and its basis when it is derived;
     4. the published reference — a reference, NEVER called a last price — with the way to its
        series: "Price chart →" (`charts.link.priceChart`) for a reader who will see a chart
        there (charts-audience §7.3: chart-linkable, and a series this tenant session could
        chart), otherwise "See the series →" to the headline page;
     5. the latest full week's value per currency, or why it is withheld (<ActivityValue>).
   Then the ranges — in words, "Quarter · Half year · Year" (Round 4, S05: a tab carries no
   number; the URL keeps `12w`/`26w`/`52w`), a solid fill for the current one — the chart, the
   same weeks as a table in a closed fold, and how it is counted — the k-rule — in another.

   A CHART EARNS ITS PLACE (rule 10, AM-W1-2): fewer than six weeks with a count, or counts that
   never vary, and the sheet says "Too few transfers to chart yet." instead of drawing bars. A
   single instrument's bars are NEUTRAL (`--muted-foreground`, §0.7): the identity hue is for
   comparing two or more providers, and the founder rejected the violet it gave Azure.

   A WITHHELD COUNT (SECURITY-R1 SEC-021) is a gap in the bars and the word "withheld" in the
   legend and the table, never a zero and never "null"; when every week that executed anything
   is withheld, the one sentence (`activity.allWithheld`) — never "no transfer was executed". */
import { getTranslations } from 'next-intl/server'
import { Suspense, type ReactNode } from 'react'

import { ActivityChart } from '@/components/app/activity-chart'
import { ActivityValue } from '@/components/app/activity-value'
import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { PageTabs } from '@/components/app/page-header'
import { RouteSheet } from '@/components/app/route-sheet'
import { GhostRecord } from '@/components/app/skeleton'
import { Figure } from '@/components/figure/figure'
import { FigureCell } from '@/components/figure/figure-cell'
import { Money } from '@/components/figure/money'
import { Rate } from '@/components/figure/rate'
import { Stamp } from '@/components/figure/stamp'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { chartLinkable, viewerOf } from '@/lib/charts/entitlement'
import { clock } from '@/lib/clock'
import { dateOnly, EM_DASH } from '@/lib/fmt/fmt-v0'
import { decimalsFor, instrumentRateUnit, seriesUnit } from '@/lib/index/observations'
import { log } from '@/lib/log'
import { chartableSeriesIn } from '@/lib/queries/charts/index'
import { candidatesOf, chartSeriesFor } from '@/lib/queries/charts/pick-series'
import { publishedSeries, type PublicPoint } from '@/lib/queries/index/public'
import { instrumentBoard, referenceFor, weeklyActivity } from '@/lib/queries/market-buyer/instruments'
import { asBuyerTenant, asMarketReader } from '@/lib/queries/market-buyer/sql'
import { weeklyValue } from '@/lib/queries/market/activity'
import { RANGE_WEEKS, activityWeeks, allWithheld, fillWeeks, hasShownCount, onlyWithheldCounts, valueCurrencies, valueLine, type ValueCell } from '@/lib/queries/market/activity-weeks'
import { WORKSPACE_RANGES, type WorkspaceRange } from '@/lib/queries/market/workspace-types'
import { countObs, obs } from '@/lib/queries/market-seller/observations'
import { routes } from '@/lib/routes'
import { chartable } from '@/lib/ui/observations'
import { instrumentLabel, regionLabel } from '@/lib/ui/labels'
import { figureLabels } from '../_components/labels'
import type { MarketSheetProps } from './types'

/** Wider than RouteSheet's `sm:max-w-2xl` from lg: the catalog chart's viewBox is 960 wide and
 *  its type scales with it. Same 0-3-0 selector shape as RouteSheet's own (see its header). */
const WIDER = 'data-[side=right]:data-[slot=sheet-content]:lg:max-w-4xl data-[side=right]:data-[slot=sheet-content]:xl:max-w-5xl'

const isRange = (r: string | null): r is WorkspaceRange => r !== null && (WORKSPACE_RANGES as readonly string[]).includes(r)

/** Each range's word (`market-common.chart.ranges.*`): 12, 26 and 52 ISO weeks read as a quarter,
 *  a half year and a year — the tab carries no number (budgets S05, rule 9). */
const RANGE_WORD: Record<WorkspaceRange, 'quarter' | 'halfYear' | 'year'> = { '12w': 'quarter', '26w': 'halfYear', '52w': 'year' }

/** The page's URL with this sheet open on another range — every other parameter kept, the
 *  range and the sheet set once (never appended twice). */
function rangeHref(closeHref: string, i: string, range: WorkspaceRange): string {
  const at = new URL(closeHref, 'http://market.invalid')
  at.searchParams.set('i', i)
  at.searchParams.set('sheet', 'activity')
  at.searchParams.set('range', range)
  at.searchParams.delete('id')
  return `${at.pathname}${at.search}`
}

export async function ActivitySheet(p: MarketSheetProps) {
  const w = await getTranslations('market-common')
  const c = await getTranslations('common')
  const root = await getTranslations()
  const range: WorkspaceRange = isRange(p.range) ? p.range : '12w'
  const title = p.i ? instrumentLabel(root, p.i) : w('chart.title')
  return (
    <RouteSheet kind="activity" id="" closeHref={p.closeHref} title={title} description={w('chart.title')} descriptionHidden closeLabel={c('sheet.close')} className={WIDER}>
      <Suspense key={`activity:${p.i ?? ''}:${range}`} fallback={<GhostRecord rows={6} cols={1} />}>
        <ActivityBody {...p} range={range} />
      </Suspense>
    </RouteSheet>
  )
}

/* DOCUMENTED DEGRADE (debt 37, Round 4 · Part 2): the index's published series only decides whether
   "Price chart →" is drawn. When it cannot be read the sheet still opens, without that link (an absent
   link says nothing false), and the failure is logged rather than swallowed silently. */
function unreadChartSeries(e: unknown): PublicPoint[] {
  log.warn('market.activity.chart_link_unread', { error: e })
  return []
}

async function ActivityBody({ i, range: rawRange, session, tenant, locale, closeHref }: MarketSheetProps) {
  const w = await getTranslations('market-common')
  const b = await getTranslations('market-buyer')
  const ch = await getTranslations('charts')
  const root = await getTranslations()
  const fl = await figureLabels()
  const methodHref = `/${locale}${routes.method}`
  const range: WorkspaceRange = isRange(rawRange) ? rawRange : '12w'
  const now = clock().iso()
  const today = now.slice(0, 10)

  const card = i ? ((await asMarketReader((tx) => instrumentBoard(tx, now))).find((x) => x.instrument === i) ?? null) : null
  if (!card) return <EmptyState sentence={b('activitySheet.unknown')} />

  const n = RANGE_WEEKS[range]
  const viewer = await viewerOf(session)
  const [weekly, value, reference, published] = await Promise.all([
    weeklyActivity(tenant, card.provider, n),
    weeklyValue(tenant, card.provider, n),
    asBuyerTenant(tenant, async (tx) => (await referenceFor(tx, [card])).get(card.instrument) ?? null),
    chartLinkable(viewer) ? publishedSeries().catch(unreadChartSeries) : Promise.resolve([] as PublicPoint[]),
  ])
  /* "Price chart →" (charts-audience §7.3): only for a reader who will see a chart there — a
     chart-linkable seat, and a series its OWN tenant session could chart. */
  const chartCard = { instrument: card.instrument, region: card.region, dataClass: card.dataClass, referenceCode: reference?.headline?.seriesCode ?? null }
  const candidates = published.length > 0 ? candidatesOf(chartCard, published) : []
  const chartCode = candidates.length > 0 ? chartSeriesFor(chartCard, published, await asBuyerTenant(tenant, (tx) => chartableSeriesIn(tx, candidates))) : null

  const points = fillWeeks(weekly.points, n, today)
  const counts = points.map((pt) => pt.slicesExecuted)
  const weeks = activityWeeks(weekly.points, value.points, n, today)
  const shown = hasShownCount(counts)
  const withheld = onlyWithheldCounts(counts)
  const observedAt = weekly.refreshedAt ?? now
  const currencies = valueCurrencies(weeks)

  /* ── the header facts ────────────────────────────────────────────────────────────── */
  const rate = reference?.listRate ?? null
  const headline = reference?.headline ?? null
  const facts: ReactNode[] = [
    <p key="how" className="m-0" data-activity-how={card.priceMode}>{b(`activitySheet.how.${card.priceMode}`)}</p>,
    <p key="consent" className="m-0" data-activity-consent={card.consentStatus}>{b(`activitySheet.consent.${card.consentStatus}`)}</p>,
  ]
  if (rate) {
    const unit = instrumentRateUnit(rate.unit, rate.currency)
    facts.push(
      <div key="rate" className="m-0 flex flex-wrap items-baseline gap-x-2" data-activity-list-rate={rate.rateBasis}>
        <span className="text-muted-foreground">{b('activitySheet.listRate')}</span>
        <Figure
          o={obs(rate.rate, { unit, decimals: decimalsFor(unit), observedAt: rate.observedAt, sourceKind: rate.rateBasis === 'list' ? 'posted' : 'derived', quality: rate.rateBasis === 'list' ? 'measured' : 'derived', method: '#corridor' })}
          where="market:sheet:activity:list-rate"
          labels={fl}
          methodHref={methodHref}
        />
        {rate.rateBasis === 'derived' ? <span className="text-footnote text-muted-foreground">{b('activitySheet.listRateDerived')}</span> : null}
      </div>,
    )
  }
  if (headline && headline.nTx > 0) {
    const unit = seriesUnit(headline.unit)
    facts.push(
      <div key="reference" className="m-0 flex flex-wrap items-baseline gap-x-2" data-activity-reference="">
        <span className="text-muted-foreground">{b('activitySheet.reference')}</span>
        <Figure
          o={{ value: headline.value, unit, decimals: decimalsFor(unit), observedAt: `${headline.asOf}T00:00:00.000Z`, quality: 'measured', sourceKind: 'transacted', n: headline.nTx, published: true, method: '#ref-v0' }}
          where="market:sheet:activity:reference"
          labels={fl}
          methodHref={methodHref}
        />
        {chartCode ? (
          <InlineLink href={routes.series(chartCode)} data-chart-link="">
            {ch('link.priceChart')}
          </InlineLink>
        ) : (
          <InlineLink href={routes.series(headline.seriesId)} data-series-link="">
            {b('activitySheet.referenceLink')}
          </InlineLink>
        )}
      </div>,
    )
  }
  if (shown) {
    facts.push(
      <ActivityValue
        key="value"
        line={valueLine(weeks)}
        labels={{
          lastWeek: w('activity.lastWeek'),
          withheldIn: { USD: w('activity.withheldIn', { currency: 'USD' }), TRY: w('activity.withheldIn', { currency: 'TRY' }) },
          noneExecuted: w('activity.noneExecuted'),
          allWithheldShort: w('activity.allWithheldShort'),
          allWithheld: w('activity.allWithheld'),
          withheldWeek: w('activity.withheldWeek'),
          countWithheld: w('activity.countWithheld'),
        }}
      />,
    )
  }

  /* ── the chart, or the sentence ──────────────────────────────────────────────────── */
  /** A value cell: the money, the withheld words, or the em dash — never a zero. */
  const valueNode = (cell: ValueCell, withheldWord: string, open: boolean): ReactNode =>
    cell.withheld ? (
      <span className="text-muted-foreground">{withheldWord}</span>
    ) : cell.faceValue !== null ? (
      <Money v={cell.faceValue} currency={cell.currency} decimals={2} />
    ) : (
      <span className="text-muted-foreground" title={open ? w('activity.openWeekValue') : undefined}>
        {EM_DASH}
      </span>
    )
  const countWithheld = (
    <span data-count-withheld="" className="text-muted-foreground">
      {w('activity.withheld')}
    </span>
  )
  /* The week still open has no count until it closes (SECURITY-R2 SEC2-043, 0051): it is not
     withheld, so it never reads "withheld" — the em dash, and the sentence that says when. */
  const openCount = (
    <span data-open-week-count="" className="text-muted-foreground" title={w('activity.openWeekCount')}>
      {EM_DASH}
    </span>
  )
  const lastOpen = weeks[weeks.length - 1]?.open ?? false
  const openUncounted = lastOpen && weeks[weeks.length - 1]?.executed === null

  let chart: ReactNode
  if (!shown) {
    chart = withheld ? (
      <p data-activity-withheld="" className="m-0 text-footnote text-muted-foreground">
        {w('activity.allWithheld')}
      </p>
    ) : (
      <p data-activity-empty="" className="m-0 text-footnote text-muted-foreground">
        {w('chart.empty', { provider: instrumentLabel(root, card.instrument) })}
      </p>
    )
  } else if (!chartable(counts)) {
    chart = (
      <p data-activity-too-few="" className="m-0 text-footnote text-muted-foreground">
        {b('activitySheet.tooFew')}
      </p>
    )
  } else {
    chart = (
      <ActivityChart
        weeks={weeks.map((wk) => wk.weekStart)}
        dayLabels={weeks.map((wk) => w('activity.weekOf', { date: dateOnly(wk.weekStart) }))}
        tickLabels={weeks.map((wk) => dateOnly(wk.weekStart).split(' ').slice(0, 2).join(' '))}
        values={weeks.map((wk) => wk.executed)}
        display={weeks.map((wk) => (
          <span key={wk.weekStart} className="flex flex-col items-end gap-0.5 text-right">
            {wk.executed === null ? (wk.open ? openCount : countWithheld) : <Rate v={String(wk.executed)} unit="count" decimals={0} />}
            {wk.values.map((cell) => (
              <span key={cell.currency} className="text-caption font-normal">
                {valueNode(cell, w('activity.withheldIn', { currency: cell.currency }), wk.open)}
              </span>
            ))}
          </span>
        ))}
        // Neutral: one instrument, one series (DESIGN-DIRECTION §0.7, §2.7 rule 1).
        color="var(--muted-foreground)"
        label={w('chart.series')}
        ariaLabel={w('chart.svgTitle', { provider: instrumentLabel(root, card.instrument) })}
        regionLabel={w('chart.tableLabel')}
        note={allWithheld(weeks) ? w('activity.allWithheld') : w('activity.perCurrency')}
        partialLast={lastOpen}
        partialNote={openUncounted ? w('activity.openWeekCount') : w('chart.partialWeek')}
      />
    )
  }

  return (
    <div data-activity-sheet="" data-range={range} data-template="record" className="flex flex-col gap-5">
      <div className="flex flex-col gap-2 text-body" data-activity-facts="">
        <p className="m-0 text-footnote text-muted-foreground">{card.region ? regionLabel(root, card.region) : null}</p>
        {facts}
      </div>

      <div className="flex flex-col gap-3 border-t pt-4">
        <PageTabs
          label={w('chart.ranges.label')}
          scroll={false}
          items={WORKSPACE_RANGES.map((r) => ({ label: w(`chart.ranges.${RANGE_WORD[r]}`), href: rangeHref(closeHref, card.instrument, r), current: r === range }))}
        />
        {chart}
      </div>

      {shown ? (
        <div className="flex flex-col gap-3 border-t pt-3">
          {/* THE TABLE VIEW: the same weeks, newest first, readable without sight or a pointer. */}
          <Fold name="weeks" summary={w('chart.table')}>
            <div role="region" tabIndex={0} aria-label={w('chart.tableLabel')} className="overflow-x-auto" data-activity-table="">
              <Table>
                <TableCaption>{w('activity.perCurrency')}</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>{w('chart.col.week')}</TableHead>
                    <TableHead className="text-right">{w('chart.series')}</TableHead>
                    {currencies.map((cur) => (
                      <TableHead key={cur} className="text-right">
                        {w('activity.valueIn', { currency: cur })}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...weeks].reverse().map((wk) => (
                    <TableRow key={wk.weekStart} data-week={wk.weekStart}>
                      <TableCell>
                        <span className="inline-flex items-center gap-2">
                          <Stamp iso={wk.weekStart} mode="dateOnly" />
                          {wk.open ? <span className="text-caption text-muted-foreground">{w('chart.partialWeek')}</span> : null}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        {wk.executed === null ? (
                          wk.open ? openCount : countWithheld
                        ) : (
                          <FigureCell o={countObs(wk.executed, observedAt, '#market-activity-v0')} column={{ unit: 'count', decimals: 0 }} where={`market:activity:${wk.weekStart}:executed`} labels={fl} />
                        )}
                      </TableCell>
                      {currencies.map((cur) => {
                        const cell = wk.values.find((x) => x.currency === cur)
                        return (
                          <TableCell key={cur} className="text-right">
                            {cell ? valueNode(cell, w('activity.withheld'), wk.open) : <span className="text-muted-foreground">{EM_DASH}</span>}
                          </TableCell>
                        )
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Fold>
          <Fold name="rule" summary={w('chart.method')}>
            <p className="m-0 max-w-[68ch] text-footnote text-muted-foreground" data-activity-rule="">
              {w('activity.rule')}
            </p>
            <p className="m-0 mt-2 text-footnote">
              <InlineLink href={`${methodHref}#market-activity-v0`} native arrow="↗">
                {w('chart.method')}
              </InlineLink>
            </p>
          </Fold>
        </div>
      ) : null}
    </div>
  )
}
