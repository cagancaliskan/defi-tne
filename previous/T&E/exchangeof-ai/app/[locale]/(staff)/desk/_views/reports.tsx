/* Desk › Reports, its four views (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §6.5; BUILD-SPEC-W3-7
   V18, V34, V36). "How did the week go, and what does not add up?"

     Weekly review        one table in three groups, "Last four weeks", and one fold of the monthly
                          figures — the sixteen number boxes, the four "EDIT" chips, the legend and
                          the note repeated per box are gone (the note is the group's name now).
                          "Last week" stands beside every group's figures and the fill rate: the
                          hand-entered ones from their own week, the rest from the Monday snapshot
                          (desk.weekly_figure; debt register #66)
     Reconciliation       the open breaks; "Show resolved" (the history switch) shows the rest
     Renewals             the renewal observations, newest first
     Customer registers   the customers whose billing data has a problem, and nobody else; the
                          internal alerts in one fold (the desk-filtered read, V18)

   Each view calls the one read its old page called, with the same verbs (`needOf`), and only the
   view drawn is read. Numbers reach the page through <FigureCell>, <Money>, <Rate> and <Stamp>;
   nothing here is a box, a chart or a date line under a table.

   Server components. None opens a session or reads the URL: the page gates, reads the URL and
   hands in the session and what the URL said. */
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { DeskTable, type DeskColumn, type DeskRow } from '@/components/desk/desk-table'
import { deskFigureLabels, deskTableLabels } from '@/components/desk/table-labels'
import { SentenceCase } from '@/components/desk/sentence-case'
import { pageOf } from '@/components/desk/views'
import { weeklyGroups } from '@/components/desk/weekly-review'
import { FigureCell } from '@/components/figure/figure-cell'
import { Money } from '@/components/figure/money'
import { Rate } from '@/components/figure/rate'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { reconTone } from '@/components/figure/state-groups'
import { Table, TableBody, TableCell, TableHead, TableRow } from '@/components/ui/table'
import { dec } from '@/domain/decimal'
import type { AppSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { count, dateOnly } from '@/lib/fmt/fmt-v0'
import type { AppObservation } from '@/lib/fmt/figure'
import { fridaySheet, type SnapshotCode } from '@/lib/queries/desk/friday'
import { internalAlerts, reconciliationRuns, registerOpsHealth, renewalObservations } from '@/lib/queries/desk/ops'
import { withQuery } from '@/lib/routes'
import { providerLabel } from '@/lib/ui/labels'

// ── Weekly review ──────────────────────────────────────────────────────────────────────

export async function WeeklyView({ session }: { session: AppSession }) {
  const [t, rt, labels, figureLabels] = await Promise.all([getTranslations('desk'), getTranslations(), deskTableLabels(), deskFigureLabels()])
  const data = await fridaySheet(session)
  const groups = weeklyGroups(data)
  const width = Math.max(...groups.map((g) => g.columnKeys.length))
  const cell = (o: AppObservation, where: string) => <FigureCell o={o} column={{ unit: o.unit, decimals: o.decimals }} where={where} labels={figureLabels} />

  const head = t('reports.weekly.head', {
    week: dateOnly(data.roadmap.weekStart),
    days: data.roadmap.daysToFiling.value === null ? '—' : count(dec(data.roadmap.daysToFiling.value)),
  })

  /* "Last four weeks": Week · Provider · Delivered · Face value · Median days to consent. The old
     "prints" column is the group's "Complete" row now. Nothing to list, nothing drawn. */
  const weekColumns: DeskColumn[] = [
    { id: 'week', header: t('reports.col.week'), width: '16ch' },
    { id: 'provider', header: t('reports.col.provider'), width: '22ch', clip: true },
    { id: 'delivered', header: rt('states.slice.executed'), unit: 'count', decimals: 0, width: '14ch' },
    { id: 'face', header: t('reports.col.faceValue'), align: 'right', width: '18ch' },
    { id: 'median', header: t('reports.weekly.medianDays'), unit: 'days', decimals: 0, width: '22ch' },
  ]
  const weekRows: DeskRow[] = data.weeklyFour.map((r) => ({
    key: `${r.weekStart}:${r.provider}`,
    cells: {
      week: <Stamp iso={r.weekStart} mode="dateOnly" />,
      provider: <span title={r.provider}>{providerLabel(rt, r.provider)}</span>,
      delivered: { value: String(r.slicesExecuted), unit: 'count', decimals: 0, observedAt: data.asOf, quality: 'measured', sourceKind: 'derived', method: '#desk-friday-v0' },
      face: <Money v={r.executedFaceValue} currency={r.currency === 'TRY' ? 'TRY' : 'USD'} />,
      median: {
        value: r.medianDaysToConsent === null ? null : String(r.medianDaysToConsent),
        unit: 'days',
        decimals: 0,
        observedAt: data.asOf,
        quality: r.medianDaysToConsent === null ? 'unmeasurable' : 'derived',
        sourceKind: 'derived',
        method: '#desk-friday-v0',
      },
    },
    mobile: { title: providerLabel(rt, r.provider), meta: <Stamp iso={r.weekStart} mode="dateOnly" /> },
  }))

  /* The monthly figures: the measured ones as rows, then one sentence naming the rest. Which is
     which is read off the observations (`unmeasurable`), so a figure whose table starts answering
     moves up by itself. */
  const monthly = [
    ['friday.monthlyFillRate', data.monthly.fillRate, 'fill-rate'],
    ['friday.monthlyTimeToFill', data.monthly.timeToFillDays, 'time-to-fill'],
    ['friday.monthlyBuySellRatio', data.monthly.buySellRatio, 'buy-sell'],
    ['friday.monthlyQuoteDispersion', data.monthly.quoteDispersion, 'dispersion'],
    ['friday.monthlyHoursToClose', data.monthly.hoursToCloseTrend, 'hours-to-close'],
    ['friday.monthlyCostToOnboard', data.monthly.costToOnboardTrend, 'cost-to-onboard'],
    ['friday.monthlyMembersVsVolume', data.monthly.membersVsVolume, 'members-volume'],
    ['friday.monthlyTwoSidedCoverage', data.monthly.twoSidedCoverage, 'coverage'],
  ] as const
  /* "Last week" beside a monthly figure (debt register #66): the figures the snapshot job saves are
     the ones with a code here — today the fill rate alone, the only monthly figure that is measured.
     When nothing was saved for last week there is nothing beside it (the page says so once, below the
     table); when something was and this figure has no row, it is the em dash, never a zero. */
  const savedCode: Record<string, SnapshotCode> = { 'fill-rate': 'monthly.fill_rate' }
  const lastWeekOf = (where: string): AppObservation | null => {
    const code = savedCode[where]
    return code && data.lastWeekFigures ? data.lastWeekFigures.figures[code] : null
  }
  const measured = monthly.filter(([, o]) => o.quality !== 'unmeasurable')
  const pending = monthly.filter(([, o]) => o.quality === 'unmeasurable')

  return (
    <div className="flex max-w-[60rem] flex-col gap-5" data-weekly-review="">
      <p className="m-0 text-body text-foreground" data-weekly-head="">
        {head}
      </p>

      <div className="overflow-hidden">
        <Table data-weekly-table="">
          {groups.map((g) => (
            <TableBody key={g.id} data-weekly-group={g.id}>
              <TableRow className="hover:bg-transparent">
                <TableHead scope="colgroup" className="text-body font-medium text-foreground">
                  {rt(g.nameKey as never)}
                </TableHead>
                {g.columnKeys.map((k) => (
                  <TableHead key={k} scope="col" className="text-right">
                    {rt(k as never)}
                  </TableHead>
                ))}
                {Array.from({ length: width - g.columnKeys.length }, (_, i) => (
                  <TableHead key={`pad-${i}`} aria-hidden />
                ))}
              </TableRow>
              {g.rows.map((r) => (
                <TableRow key={r.id} data-weekly-row={r.id}>
                  <TableHead scope="row" className="font-normal text-foreground">
                    {rt(r.labelKey as never)}
                  </TableHead>
                  {r.values.map((o, i) => (
                    <TableCell key={i} className="text-right tabular-nums">
                      {cell(o, `desk:weekly:${g.id}:${r.id}:${i}`)}
                    </TableCell>
                  ))}
                  {Array.from({ length: width - r.values.length }, (_, i) => (
                    <TableCell key={`pad-${i}`} aria-hidden />
                  ))}
                </TableRow>
              ))}
            </TableBody>
          ))}
        </Table>
      </div>

      {/* NOTHING SAVED FOR LAST WEEK (debt register #66). The "Last week" columns of the last two groups
          and the one beside the fill rate come from the Monday snapshot; until a week has one, the
          page says so once instead of drawing columns of em dashes. */}
      {data.lastWeekFigures ? null : (
        <p className="m-0 text-footnote text-muted-foreground" data-last-week-none="">
          {t('reports.weekly.lastWeekNone')}
        </p>
      )}

      {/* THE WEEK-BY-WEEK TABLE IS A FOLD (Round 4 · Part 1, P26, 11 Oct 2026). Five columns —
          week, provider, delivered, face value, median days — are a second table under the first;
          the budget allows three on the screen, and the reader who asks for the four weeks gets
          all five, one step away. */}
      {weekRows.length > 0 ? (
        <div className="border-t" data-weekly-four="">
          <Fold name="weekly-four" summary={t('friday.weeklyFour')} className="py-3">
            <DeskTable
              where="desk:reports:weekly-four"
              columns={weekColumns}
              rows={weekRows}
              caption={{ observedAt: data.asOf }}
              labels={labels}
              figureLabels={figureLabels}
              stackBelow="sm"
              regionLabel={t('friday.weeklyFour')}
            />
          </Fold>
        </div>
      ) : null}

      <div className="border-t">
        <Fold
          name="monthly"
          summary={t('reports.weekly.monthly')}
          hint={t('reports.weekly.monthlyHint', { measured: count(measured.length), pending: count(pending.length) })}
          className="py-3"
        >
          <div className="flex flex-col gap-3">
            {measured.length > 0 ? (
              <KeyValueList
                bordered={false}
                items={measured.map(([key, o, where]) => {
                  const before = lastWeekOf(where)
                  return {
                    label: <SentenceCase>{t(key)}</SentenceCase>,
                    value: (
                      <>
                        {cell(o, `desk:weekly:monthly:${where}`)}
                        {before ? (
                          <span className="ml-3 text-footnote text-muted-foreground" data-last-week="">
                            {t('reports.weekly.lastWeekLabel')} {cell(before, `desk:weekly:monthly:${where}:last-week`)}
                          </span>
                        ) : null}
                      </>
                    ),
                  }
                })}
              />
            ) : null}
            {pending.length > 0 ? (
              <p className="m-0 text-footnote text-muted-foreground" data-monthly-pending="">
                {t('friday.monthlyPendingHeading')}: {pending.map(([key]) => t(key)).join(' · ')}
              </p>
            ) : null}
          </div>
        </Fold>
      </div>
    </div>
  )
}

// ── Reconciliation ─────────────────────────────────────────────────────────────────────

export async function ReconciliationView({ session, history, here, page }: { session: AppSession; history: boolean; here: string; page: number }) {
  const [t, x, labels, figureLabels] = await Promise.all([getTranslations('desk'), getTranslations('transfers'), deskTableLabels(), deskFigureLabels()])
  const runs = await reconciliationRuns(session)
  if (runs.length === 0) return <EmptyState sentence={x('recon.empty')} />
  const rows = history ? runs : runs.filter((r) => r.status === 'breaks_open')
  if (rows.length === 0) return <EmptyState sentence={t('reports.reconciliation.allClear')} />
  const now = clock().iso()
  const { shown, pagination } = pageOf(rows, page, here)
  const kind = (k: string) => (x.has(`recon.kindName.${k}` as never) ? x(`recon.kindName.${k}` as never) : k)
  const status = (s: string) => (x.has(`state.${s}` as never) ? x(`state.${s}` as never) : s)

  const columns: DeskColumn[] = [
    { id: 'ran', header: x('recon.ranAt'), width: '20ch' },
    { id: 'kind', header: x('recon.kind'), width: '32ch', clip: true },
    { id: 'status', header: x('recon.status'), width: '18ch' },
    { id: 'breaks', header: x('recon.breaks'), unit: 'count', decimals: 0, width: '12ch' },
    { id: 'max', header: x('recon.maxBreak'), align: 'right', width: '18ch' },
  ]
  const chip = (s: string) => <StateChip code={s} gloss={status(s)} tone={reconTone(s)} />
  const deskRows: DeskRow[] = shown.map((r) => ({
    key: r.id,
    cells: {
      ran: <Stamp iso={r.ranAt} mode="date" />,
      kind: <span title={r.kind}>{kind(r.kind)}</span>,
      status: chip(r.status),
      breaks: { value: String(r.breakCount), unit: 'count', decimals: 0, observedAt: r.ranAt || now, quality: 'measured', sourceKind: 'derived', method: '#reconciliation' },
      max: <Money v={r.maxBreakAbs} currency={r.currency === 'TRY' ? 'TRY' : 'USD'} />,
    },
    mobile: { title: kind(r.kind), chip: chip(r.status), meta: <Stamp iso={r.ranAt} mode="date" /> },
  }))
  return (
    <DeskTable
      where="desk:reports:reconciliation"
      columns={columns}
      rows={deskRows}
      caption={{ observedAt: now }}
      labels={labels}
      figureLabels={figureLabels}
      stackBelow="sm"
      regionLabel={t('reports.views.reconciliation')}
      pagination={pagination}
    />
  )
}

// ── Renewals ───────────────────────────────────────────────────────────────────────────

export async function RenewalsView({ session, here, page }: { session: AppSession; here: string; page: number }) {
  const [t, rt, labels] = await Promise.all([getTranslations('desk'), getTranslations(), deskTableLabels()])
  const list = await renewalObservations(session)
  if (list.length === 0) return <EmptyState sentence={t('renewals.empty')} />
  const { shown, pagination } = pageOf(list, page, here)
  const cohort = (c: string) => (t.has(`states.cohort.${c}` as never) ? t(`states.cohort.${c}` as never) : c)
  const rate = (v: string | null) => (v === null ? '—' : <Rate v={dec(v).times(100).toString()} unit="%" decimals={1} />)

  const columns: DeskColumn[] = [
    { id: 'provider', header: t('reports.col.provider'), width: '22ch', clip: true },
    { id: 'cohort', header: t('reports.col.cohort'), width: '28ch', clip: true },
    { id: 'date', header: t('rates.col.date'), width: '16ch' },
    { id: 'treated', header: t('reports.col.withDesk'), align: 'right', width: '16ch' },
    { id: 'control', header: t('reports.col.withoutDesk'), align: 'right', width: '16ch' },
  ]
  const rows: DeskRow[] = shown.map((r) => ({
    key: r.id,
    cells: {
      provider: <span title={r.provider}>{providerLabel(rt, r.provider)}</span>,
      cohort: <span title={r.cohort}>{cohort(r.cohort)}</span>,
      date: <Stamp iso={r.asOf} mode="dateOnly" />,
      treated: rate(r.treatedRenewalRate),
      control: rate(r.controlRenewalRate),
    },
    mobile: { title: providerLabel(rt, r.provider), meta: <>{cohort(r.cohort)} · <Stamp iso={r.asOf} mode="dateOnly" /></> },
  }))
  return (
    <DeskTable
      where="desk:reports:renewals"
      columns={columns}
      rows={rows}
      caption={{ observedAt: clock().iso() }}
      labels={labels}
      stackBelow="sm"
      regionLabel={t('reports.views.renewals')}
      pagination={pagination}
    />
  )
}

// ── Customer registers ─────────────────────────────────────────────────────────────────

export async function RegistersView({ session, here, page }: { session: AppSession; here: string; page: number }) {
  const [t, labels] = await Promise.all([getTranslations('desk'), deskTableLabels()])
  const [health, alerts] = await Promise.all([registerOpsHealth(session), internalAlerts(session)])
  const severity = t.raw('states.severity') as Record<string, string>

  /* PROBLEMS ONLY. A customer whose billing data never arrived by its deadline (the first-number
     clock, ten business days from the first run: the earlier of the two), or whose months do not
     reconcile with its invoices. A healthy customer is not a row. */
  const problems = health
    .map((h) => {
      const noData = h.firstNumberSlaBreached || h.scanSlaBreached
      const mismatch = (h.blockedMonthsPct ?? 0) > 0
      if (!noData && !mismatch) return null
      return {
        id: h.tenantId,
        name: h.tenantName,
        lastIngestAt: h.lastIngestAt,
        problem: noData ? t('reports.registers.problem.noData') : t('reports.registers.problem.mismatch'),
        since: noData ? (h.firstNumberSlaDeadline ?? h.scanSlaDeadline) : null,
      }
    })
    .filter((p): p is NonNullable<typeof p> => p !== null)
  const { shown, pagination } = pageOf(problems, page, here)

  const columns: DeskColumn[] = [
    { id: 'customer', header: t('deals.col.customer'), width: '28ch', clip: true },
    { id: 'updated', header: t('providers.col.updated'), width: '18ch' },
    { id: 'problem', header: t('reports.registers.col.problem'), width: '40ch', clip: true },
    { id: 'since', header: t('reports.registers.col.since'), width: '16ch' },
  ]
  const rows: DeskRow[] = shown.map((p) => ({
    key: p.id,
    cells: {
      customer: p.name,
      updated: p.lastIngestAt ? <Stamp iso={p.lastIngestAt} mode="date" /> : '—',
      problem: p.problem,
      since: p.since ? <Stamp iso={p.since} mode="dateOnly" /> : '—',
    },
    mobile: { title: p.name, meta: p.problem },
  }))

  return (
    <div className="flex flex-col gap-4" data-registers="">
      {problems.length === 0 ? (
        <EmptyState sentence={t('reports.registers.allClear')} />
      ) : (
        <DeskTable
          where="desk:reports:registers"
          columns={columns}
          rows={rows}
          caption={{ observedAt: clock().iso() }}
          labels={labels}
          stackBelow="sm"
          regionLabel={t('reports.views.registers')}
          pagination={pagination}
        />
      )}
      {alerts.length > 0 ? (
        <div className="border-t">
          <Fold name="alerts" summary={t('reports.registers.alerts')} className="py-3">
            <ul className="m-0 list-none p-0" data-internal-alerts="">
              {alerts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b py-2 text-footnote last:border-b-0">
                  <span className="font-medium text-foreground" data-sev={a.severity} title={`sev${a.severity}`}>
                    {severity[`sev${a.severity}`] ?? '—'}
                  </span>
                  <span className="text-foreground">{a.title}</span>
                  <span className="text-muted-foreground">{a.body}</span>
                  <Stamp iso={a.pagedAt} className="ml-auto text-muted-foreground" />
                </li>
              ))}
            </ul>
          </Fold>
        </div>
      ) : null}
    </div>
  )
}

/** A view's address with its sheet (the two forms). */
export function sheetOn(here: string, sheet: string): string {
  return withQuery(here, { sheet })
}
