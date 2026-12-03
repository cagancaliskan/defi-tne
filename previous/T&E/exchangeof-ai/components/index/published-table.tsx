/* <PublishedTable> — today's published series, one row each (Round 3 · Stage 2, 9 Oct 2026).

   Extracted from the front door (`app/[locale]/(landing)/page.tsx`, W4-L3) so `/` and Prices (`/series`,
   `routes.prices`) drew one table and could never name a series two ways; since 17 Oct 2026 (landing
   part 4) the front door's band is retired and Prices alone draws it:

     · three columns: the series by its name with its ticker under it, the value, one status chip.
       Every column declares its width (Round 4 · polish §1.12), so DataTable draws the table
       `table-fixed w-auto`: the three columns sit together at the left and the table ends where
       they end, instead of spreading 1,000 px between a name and its value at 1440. The value is
       as wide as the longest price with its unit; the status as wide as the longer chip
       ("Assessment (few trades)", "Değerlendirme (az işlem)");
     · the ticker line under the name is muted SANS at the caption size (Round 4: no mono on a
       list; the code is still `translate="no"`, the same in both locales);
     · the WHOLE ROW opens the series (DataTable `rowHref`, `routes.series(code)`); the name is the
       row's link, marked `data-row-link`;
     · the value is a <FigureCell> — never inside a link — with the sample, pairs and revision in
       its `title` and the method in the column header's popover (rule 1);
     · a row published on an earlier day than the newest one says so on its second line, so no row
       claims a day it was not published (`latestAsOf` is the day the page's heading names);
     · under 640 px each row is two stacked lines, never a sideways scroll, and nothing in a
       stacked row is a control.

   No chart per row: history is licensed, and a bar per series would rank series whose units are
   not comparable. Searched the 21st.dev catalog (9 Oct 2026, "market prices table list with row
   links"): #20110 Market Watchlist marks the selected row with an accent rail and draws a
   sparkline per row, #29424 and #27124 are dashboards — none fits, nothing installed.

   A server component: it builds every cell on the server and hands <SimpleTable> plain data. */
import { getTranslations } from 'next-intl/server'

import type { TableLabels } from '@/components/app/data-table'
import { InlineLink } from '@/components/app/inline-link'
import { SimpleTable, type SimpleColumn, type SimpleRow } from '@/components/auth/simple-table'
import { FigureCell } from '@/components/figure/figure-cell'
import type { FigureLabels } from '@/components/figure/labels'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { pointObservation } from '@/lib/index/observations'
import type { PublicPoint } from '@/lib/queries/index/public'
import { routes } from '@/lib/routes'

/** Every word the table prints, resolved by the page (`publishedTableLabels`). */
export type PublishedTableLabels = {
  colName: string
  colValue: string
  colState: string
  /** "As of" — the second line of a row published on an earlier day. */
  colAsOf: string
  indexGloss: string
  assessmentGloss: string
  /** `index.shared.nTransactions`, raw (an ICU plural the observation fills). */
  nTransactions: string
  /** The table's name for its scroll region and its stacked list. */
  region: string
  table: TableLabels
  figure: Pick<FigureLabels, 'n' | 'pairs' | 'method'>
  /** The locale-prefixed /method path, for the value column's provenance popover. */
  methodHref: string
  /** When the table was observed — its caption (the business clock's now). */
  observedAt: string
}

/** The words, from `landing`, `index` and `common`. */
export async function publishedTableLabels(locale: string, opts: { region: string; observedAt: string }): Promise<PublishedTableLabels> {
  const l = await getTranslations('landing')
  const t = await getTranslations('index')
  const c = await getTranslations('common')
  return {
    colName: l('colName'),
    colValue: l('colValue'),
    colState: l('colState'),
    colAsOf: l('colAsOf'),
    indexGloss: t('public.indexGloss'),
    assessmentGloss: t('public.assessmentGloss'),
    nTransactions: t.raw('shared.nTransactions') as string,
    region: opts.region,
    table: { ...(c.raw('table') as Omit<TableLabels, 'qualityLegend'>), qualityLegend: c('figure.qualityLegend') },
    figure: { n: c.raw('figure.n') as string, pairs: c.raw('figure.pairs') as string, method: c('figure.method') },
    methodHref: `/${locale}${routes.method}`,
    observedAt: opts.observedAt,
  }
}

/** The newest publication day among the rows (YYYY-MM-DD sorts as text), or null for none. */
export function latestAsOf(series: readonly Pick<PublicPoint, 'asOf'>[]): string | null {
  return series.reduce<string | null>((d, p) => (d === null || p.asOf > d ? p.asOf : d), null)
}

/** The table. `where` prefixes every figure's and the table's own `where` (the front door's
 *  `landing:…` prefixes went with its band, 17 Oct 2026; Prices passes its own). The caller draws
 *  the empty sentence: an empty table is never drawn. */
export function PublishedTable({ series, labels, where }: { series: readonly PublicPoint[]; labels: PublishedTableLabels; where: string }) {
  const latest = latestAsOf(series)
  const figureLabels = labels.figure
  const observations = series.map((p) => pointObservation(p, p.unit, labels.nTransactions, p.publishedAt))
  /* The value column's header is its provenance trigger (rule 1: a <FigureCell>'s column facts
     live there): the method, and the source kind when every row shares it. */
  const kinds = new Set(observations.map((o) => o.sourceKind))
  const columns: SimpleColumn[] = [
    { id: 'series', header: labels.colName, width: '46ch' },
    {
      id: 'value',
      header: labels.colValue,
      width: '18ch',
      align: 'right',
      provenance: { method: 'ref-v0', quality: 'measured', ...(kinds.size === 1 && observations[0] ? { sourceKind: observations[0].sourceKind } : {}) },
    },
    { id: 'status', header: labels.colState, width: '24ch' },
  ]
  const rows: SimpleRow[] = series.map((p, i) => {
    const o = observations[i]!
    const at = `${where}:series:${p.code}`
    const status = <StateChip code={p.flagged ? 'assessment' : 'index'} gloss={p.flagged ? labels.assessmentGloss : labels.indexGloss} />
    /* Only a row whose day is older than the heading's says its own. */
    const older = latest !== null && p.asOf < latest ? <Stamp iso={p.asOf} mode="dateOnly" /> : null
    return {
      key: p.id,
      href: routes.series(p.code),
      cells: {
        series: (
          <>
            <InlineLink href={routes.series(p.code)} arrow={false} data-row-link="">
              {p.displayName}
            </InlineLink>
            <span className="mt-0.5 block text-caption text-muted-foreground">
              <span translate="no" data-ticker="">
                {p.code}
              </span>
              {older ? (
                <>
                  {' · '}
                  {labels.colAsOf} {older}
                </>
              ) : null}
            </span>
          </>
        ),
        /* A level, not a change: no "+" (DESIGN-DIRECTION §2.2). The cell form (A4 §6.1): the
           value alone, its sample, pairs and revision in `title`, the method in the column's
           header, and all of it on the series page the row opens — so a row is one control. */
        value: <FigureCell o={o} column={{ unit: o.unit, decimals: o.decimals }} where={at} labels={figureLabels} />,
        status,
      },
      /* The stacked row IS the link under 640px, so nothing in it may be a control. */
      mobile: {
        title: p.displayName,
        chip: status,
        meta: (
          <>
            <FigureCell o={o} column={{ unit: o.unit, decimals: o.decimals }} where={`${at}:stacked`} labels={figureLabels} />
            {older ? (
              <>
                {' · '}
                {labels.colAsOf} {older}
              </>
            ) : null}
          </>
        ),
      },
    }
  })

  return (
    <SimpleTable
      columns={columns}
      rows={rows}
      caption={{ observedAt: labels.observedAt }}
      labels={labels.table}
      where={`${where}:published`}
      regionLabel={labels.region}
      methodHref={labels.methodHref}
      figureLabels={figureLabels}
      stackBelow="sm"
    />
  )
}
