'use client'
/* The Simple chart's accessible twin (charts spec §3.2.6): every plotted day, newest first, in the
   house <DataTable> inside a closed fold ("Every published day", or "Last published day of each
   week" when the range is sampled weekly).

     Date    <Stamp mode="dateOnly">
     Value   a <FigureCell> of the day's observation, at the column's unit and precision; the
             column's header is its provenance trigger (unit, precision, the method link) and each
             cell carries its own facts in `title` — no Tab stop per row
     Kind    the legend's word

   It reads the same days the slider walks (the provider's), so a step of the slider and a row of
   the table always say the same date, value and kind (e2e test 3). A closed <details> is still in
   the DOM, so the column-provenance sweep reads it. Client only because DataTable is. */
import { DataTable, type Column, type TableLabels } from '@/components/app/data-table'
import type { FigureLabels } from '@/components/figure/labels'
import { Stamp } from '@/components/figure/stamp'
import type { Unit } from '@/lib/fmt/fmt-v0'
import type { ScrubPoint } from './model'
import { useScrubPoints } from './scrub'
import { kindWord, type SimpleWords } from './words'

export type TableWords = Pick<SimpleWords, 'colDate' | 'colValue' | 'colKind' | 'kindIndex' | 'kindAssessment'> & { table: TableLabels; region: string }

export function ChartTable({ unit, decimals, words, figureLabels, methodHref }: { unit: Unit; decimals: number; words: TableWords; figureLabels: FigureLabels; methodHref: string }) {
  const rows = [...useScrubPoints()].reverse()
  const columns: Column<ScrubPoint>[] = [
    { id: 'date', header: words.colDate, width: '9rem', accessor: (r) => <Stamp iso={r.t} mode="dateOnly" /> },
    { id: 'value', header: words.colValue, width: '11rem', accessor: (r) => r.o, unit, decimals, provenance: { method: 'ref-v0' } },
    { id: 'kind', header: words.colKind, accessor: (r) => kindWord(words, r.kind) },
  ]
  const latest = rows[0]
  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(r) => r.t}
      labels={words.table}
      figureLabels={figureLabels}
      where="series:chart:table"
      methodHref={methodHref}
      density="compact"
      caption={latest ? { observedAt: latest.o.observedAt } : undefined}
      scrollHeight="24rem"
      regionLabel={words.region}
    />
  )
}
