'use client'
/* The gallery's DataTable with local paging state, a density switcher, a frozen first
   column and an aggregate footer row. Dev only. The caller constrains this demo to a
   narrow box (app/[locale]/dev/components/page.tsx) so the three widened columns overflow
   on purpose — the point is to show the sticky head and the frozen column actually doing
   their job, not just to declare the props. */
import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Chip, Toolbar } from '@/components/app/toolbar'
import { DataTable, type Column, type Density, type TableLabels } from '@/components/app/data-table'
import { FigureCell } from '@/components/figure/figure-cell'
import type { FigureLabels } from '@/components/figure/labels'
import type { AppObservation } from '@/lib/fmt/figure'

export type DemoRow = { id: string; name: string; rate: AppObservation; amount: AppObservation }

const DENSITIES: Density[] = ['compact', 'default', 'relaxed']
const DENSITY_KEY = { compact: 'densityCompact', default: 'densityDefault', relaxed: 'densityRelaxed' } as const

/* The sum of the four MEASURED rows. The fifth (aws_bedrock) is fixtured unmeasured on
   purpose (CLAUDE.md rule 2: a missing observation is left out, never treated as zero), so
   the footer total is not "all five rows" — it is what is actually known. */
const TOTAL: AppObservation = { value: '1250000', unit: 'USD', decimals: 2, observedAt: '2026-09-14T09:00:00Z', quality: 'measured', sourceKind: 'derived', method: '#spread-v0.1' }

export function TableDemo({ rows, headers, labels, figureLabels, observedAt }: { rows: DemoRow[]; headers: { name: string; rate: string; amount: string }; labels: TableLabels; figureLabels: Partial<FigureLabels>; observedAt: string }) {
  const t = useTranslations('dev.table')
  const [page, setPage] = useState(1)
  const [sorting, setSorting] = useState<{ id: string; desc: boolean } | null>(null)
  const [density, setDensity] = useState<Density>('default')
  const pageSize = 3
  const columns: Column<DemoRow>[] = [
    { id: 'name', header: headers.name, accessor: (r) => <code>{r.name}</code>, sortable: true, width: '180px' },
    { id: 'rate', header: headers.rate, accessor: (r) => r.rate, unit: '$/M dTok', decimals: 2, sortable: true, width: '200px' },
    { id: 'amount', header: headers.amount, accessor: (r) => r.amount, unit: 'USD', decimals: 2, width: '200px' },
  ]
  const sorted = sorting ? [...rows].sort((a, b) => (a.name < b.name ? -1 : 1) * (sorting.desc ? -1 : 1)) : rows
  const slice = sorted.slice((page - 1) * pageSize, page * pageSize)
  return (
    <DataTable
      columns={columns}
      rows={slice}
      rowKey={(r) => r.id}
      caption={{ observedAt }}
      pagination={{ page, pageSize, total: rows.length, onPageChange: setPage }}
      sorting={sorting}
      onSortingChange={setSorting}
      labels={labels}
      figureLabels={figureLabels}
      where="dev:components:table"
      density={density}
      stickyFirst
      scrollHeight="86px"
      toolbar={
        <Toolbar>
          <span className="label mr-1">{t('density')}</span>
          {DENSITIES.map((d) => (
            <Chip key={d} pressed={density === d} onClick={() => setDensity(d)}>
              {t(DENSITY_KEY[d])}
            </Chip>
          ))}
        </Toolbar>
      }
      footer={
        <tr>
          <td className="stick">{t('total')}</td>
          <td />
          <td className="num">
            <FigureCell o={TOTAL} column={{ unit: TOTAL.unit, decimals: TOTAL.decimals }} where="dev:components:table:total" labels={figureLabels} />
          </td>
        </tr>
      }
    />
  )
}
