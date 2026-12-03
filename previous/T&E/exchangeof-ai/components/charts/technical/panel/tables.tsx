'use client'
/* The two tables of the right panel, both the house <DataTable> (spec §3.3.8):

   TABLE — every published day in the VISIBLE range, newest first, 100 rows a page: the same
   columns and the same column provenance as Simple's fold (§3.2.6) — Date, Value (a
   <FigureCell> of the day's observation), Kind. The column header is the provenance trigger,
   linking the SERIES' own method section (the payload's `method`, never a fixed one); a cell
   carries its facts in `title`. Where older days exist than were sent, the last row says so
   with the page's existing `index.public.historyLicensed`.

   SERIES — the series this viewer may open (server-filtered, §7.3): Series · Last · Chg%. Each
   row's name is a LINK to that series' page keeping the chart's view (never a button: the
   direction gate fails on a direction colour inside a button). Last is a <FigureCell>; Chg% a
   solid <BadgeDelta> against the previous published day. */
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { DataTable, type Column, type TableLabels } from '@/components/app/data-table'
import { InlineLink } from '@/components/app/inline-link'
import { FigureCell } from '@/components/figure/figure-cell'
import { BadgeDelta } from '@/components/ui/badge-delta'
import { dec } from '@/domain/decimal'
import { directionOf, DIRECTION_ATTR } from '@/lib/fmt/direction'
import { withUnit } from '@/lib/fmt/fmt-v0'
import { seriesChartHref } from '@/lib/charts/url'
import type { ComparableSeries, FixingPoint } from '@/lib/charts/types'
import { METHOD_ANCHORS, type MethodAnchor } from '@/lib/report/method-anchors'
import { routes } from '@/lib/routes'
import { useWorkspace } from '../context'
import { DELTA_TYPE } from '../header-row'
import { useStore } from '../hooks'
import { daysOf } from '../model'
import { columnDecimals, dayObservation, kindKey, seriesUnit } from '../observation'
import { viewOf } from '../state'
import { Day } from '../text'
import { PanelHeading } from './facts'

const PAGE = 100

/** The payload's `#<section>` as a method anchor, or null when it names none we publish. */
function anchorOf(method: string): MethodAnchor | null {
  const id = method.replace(/^#/, '')
  return (METHOD_ANCHORS as readonly string[]).includes(id) ? (id as MethodAnchor) : null
}

function useTableLabels(): TableLabels {
  const c = useTranslations('common')
  return { ...(c.raw('table') as Omit<TableLabels, 'qualityLegend'>), qualityLegend: c('figure.qualityLegend') }
}

export function DayTable() {
  const { props, model, stores, obs, t } = useWorkspace()
  const ti = useTranslations('index')
  const labels = useTableLabels()
  const visible = useStore(stores.visible)
  const [page, setPage] = useState(1)
  const p = props.primary
  const from = visible?.from ?? 0
  const to = visible?.to ?? model.bars.length - 1
  const rows = daysOf(model, p.points, from, to).reverse()
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const current = Math.min(page, pages)
  const method = anchorOf(p.method)
  const columns: Column<FixingPoint>[] = [
    { id: 'date', header: t('table.colDate'), accessor: (r) => <Day t={r.t} /> },
    { id: 'value', header: t('table.colValue'), accessor: (r) => obs(r), unit: p.unit, decimals: p.decimals, ...(method ? { provenance: { method } } : {}) },
    { id: 'kind', header: t('table.colKind'), accessor: (r) => t(kindKey(r)), clip: true },
  ]
  const latest = rows[0]
  return (
    <div data-panel="table" className="flex flex-col gap-2">
      <PanelHeading>{t('panel.table')}</PanelHeading>
      <DataTable
        columns={columns}
        rows={rows.slice((current - 1) * PAGE, current * PAGE)}
        rowKey={(r) => r.t}
        labels={labels}
        figureLabels={props.labels}
        where="chart:technical:table"
        methodHref={props.methodHref}
        density="compact"
        caption={latest ? { observedAt: latest.publishedAt } : undefined}
        pagination={rows.length > PAGE ? { page: current, pageSize: PAGE, total: rows.length, onPageChange: setPage } : undefined}
        regionLabel={t('panel.table')}
      />
      {p.truncated ? <p className="m-0 text-caption text-muted-foreground">{ti('public.historyLicensed')}</p> : null}
    </div>
  )
}

export function SeriesTable() {
  const { props, state, t } = useWorkspace()
  const labels = useTableLabels()
  const view = { ...viewOf(state, props.view), compare: [] }
  const columns: Column<ComparableSeries>[] = [
    {
      id: 'series',
      header: t('panel.colSeries'),
      accessor: (c) => (
        <InlineLink href={seriesChartHref(routes.series(c.code), view)} arrow={false} data-primary="">
          <span className="font-mono text-caption">{c.code}</span>
        </InlineLink>
      ),
    },
    {
      // Units differ between series, and a numeric column's precision is the COLUMN's: so each
      // cell is its own <FigureCell> at its own series' unit and precision.
      id: 'last',
      header: t('panel.colLast'),
      align: 'right',
      accessor: (c) => {
        const decimals = columnDecimals(seriesUnit(c.unit))
        return <FigureCell o={dayObservation(c.last, c.unit, decimals, props.labels.nTransactions)} column={{ unit: c.unit, decimals }} where="chart:technical:series:last" labels={props.labels} />
      },
    },
    {
      id: 'chg',
      header: t('panel.colChange'),
      align: 'right',
      accessor: (c) => {
        if (!c.prev || dec(c.prev.v).lte(0)) return '—'
        const pct = dec(c.last.v).div(c.prev.v).minus(1).times(100)
        const dir = DIRECTION_ATTR[directionOf(pct, 1)]
        return <BadgeDelta variant="solid" deltaType={DELTA_TYPE[dir]} value={withUnit(pct, '%', 1, true)} data-direction={dir} />
      },
    },
  ]
  return (
    <div data-panel="series" className="flex flex-col gap-2">
      <PanelHeading>{t('panel.series')}</PanelHeading>
      {props.comparable.length ? (
        <DataTable columns={columns} rows={props.comparable} rowKey={(c) => c.code} labels={labels} figureLabels={props.labels} where="chart:technical:series" methodHref={props.methodHref} density="compact" selectedKey={props.primary.code} keyboardNavigation regionLabel={t('panel.series')} />
      ) : (
        <p className="m-0 text-footnote text-muted-foreground">{t('compare.none')}</p>
      )}
    </div>
  )
}
