/* The strings every Wave 6 admin page and the Regulator share (W6-L3, 26 Sep 2026): the
   <DataTable> labels from `common.table` (the `{placeholder}` templates passed raw; DataTable fills
   them), the <Refusal> labels, the relative-date words and the sheet's close word. Server-only —
   the shape of components/compliance/table-labels.ts and components/settings/section-kit.tsx
   `commonLabels`. */
import { getTranslations } from 'next-intl/server'

import type { TableLabels } from '@/components/app/data-table'
import type { RelativeLabels } from '@/components/app/relative'

export type AdminCommonLabels = {
  table: TableLabels
  refusal: { label: string; rule: string; audited: string }
  relative: RelativeLabels
  close: string
  /** The "⋯" trigger's name. */
  more: string
}

export async function adminCommonLabels(): Promise<AdminCommonLabels> {
  const [c, r] = await Promise.all([getTranslations('common'), getTranslations('register')])
  return {
    table: { ...(c.raw('table') as Omit<TableLabels, 'qualityLegend'>), qualityLegend: c('figure.qualityLegend') },
    refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
    relative: c.raw('relative') as RelativeLabels,
    close: c('sheet.close'),
    more: r('commitments.more.label'),
  }
}

/** One query value of the URL: the first string, or null for an absent or empty one. */
export function one(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v
  return typeof s === 'string' && s !== '' ? s : null
}
