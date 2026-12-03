/* The <DataTable> strings for the Transfers pages, from messages `common.table` and
   `common.figure` (the `{placeholder}` templates are passed raw; DataTable fills them).
   Server-only: the client table components import `./labels`, never this file. */
import { getTranslations } from 'next-intl/server'
import type { TableLabels } from '@/components/app/data-table'

export async function transfersTableLabels(): Promise<TableLabels> {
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

/** Labels and the reason sentences for a one-button <TransferActionForm>. The sentences are
 *  passed raw (ICU placeholders such as `{tier}` stay unfilled; the chip carries the code). */
export async function transferActionLabels(submit: string): Promise<{
  labels: { submit: string; submitting: string; done: string; error: string; refusal: { label: string; rule: string; audited: string } }
  reasons: Record<string, string>
}> {
  const c = await getTranslations('common')
  const x = await getTranslations('transfers')
  return {
    labels: {
      submit,
      submitting: x('action.submitting'),
      done: x('action.done'),
      error: x('action.error'),
      refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
    },
    reasons: x.raw('reason') as Record<string, string>,
  }
}
