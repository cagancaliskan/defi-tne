/* The <DataTable> strings for the compliance pages, from messages `common.table` and
   `common.figure` (the `{placeholder}` templates are passed raw; DataTable fills them).
   Server-only — mirrors components/transfers/table-labels.ts's `transfersTableLabels`. */
import { getTranslations } from 'next-intl/server'
import type { TableLabels } from '@/components/app/data-table'
import type { FigureLabels } from '@/components/figure/labels'

export async function complianceTableLabels(): Promise<TableLabels> {
  const c = await getTranslations('common')
  return {
    empty: c('table.empty'),
    previous: c('table.previous'),
    next: c('table.next'),
    sortAscending: c('table.sortAscending'),
    sortDescending: c('table.sortDescending'),
    scrollRegion: c('table.scrollRegion'),
    sortNone: c('table.sortNone'),
    qualityLegend: c.raw('figure.qualityLegend') as string,
    page: c.raw('table.page') as string,
    rowsShown: c.raw('table.rowsShown') as string,
  }
}

/* The <Figure> chip words, for the compliance pages that render a figure outside a table.

   `<Figure labels>` is optional and falls back to DEFAULT_FIGURE_LABELS, which is English
   prose — so a Turkish officer on /tr/compliance/concentration read the literal words
   "SUPPRESSED", "DRAFT", "FOUNDER INPUT" and "method ↗" under every number, on a page that
   was otherwise entirely Turkish. The translations existed the whole time; nothing passed
   them. Same shape components/register/frame.tsx already uses. */
export async function complianceFigureLabels(): Promise<FigureLabels> {
  const c = await getTranslations('common')
  return c.raw('figure') as FigureLabels
}
