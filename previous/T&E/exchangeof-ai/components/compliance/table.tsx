'use client'
'use no memo' // DataTable's TanStack table returns unmemoisable functions (docs/adr/0001-pins.md)
/* <ComplianceTable> — the compliance area's door into P0's <DataTable>, the same shape as
   components/register/table.tsx and components/index/index-table.tsx: <DataTable> is a
   client component and its column accessors are functions, which cannot cross the server →
   client boundary, so the page (a server component) builds each ROW's cells first — every
   compliance queue already renders its numbers through <Money>/<Rate>/<Figure> and its
   enums through <StateChip> at the call site, so a cell here is simply the already-built
   node; this wrapper only supplies the accessor `row => row.cells[column.id]`.

   WAVE 6 (W6-L2, 26 Sep 2026; w6-staff-merges.md §6.6–6.7; DESIGN-DIRECTION T2), ADDITIVE. A row
   may carry the record it opens (`href`: DataTable's `rowHref`, the caller marking the name's link
   `data-row-link`) and its two stacked lines (`mobile`, drawn under 640px when the table passes
   `stackBelow="sm"`); a table may page by URL (`pagination` with a `baseHref`), draw 32px rows
   (`density="compact"`, the examiner views past twenty-five rows) and go without its stamp
   (`caption` omitted: A6 §6 "no date line under a table"). All of it is plain data built on the
   server, like the cells — components/auth/simple-table.tsx's shape. A caller that passes none of
   these renders exactly the markup it rendered before: the DataTable props stay undefined. */
import type { ReactNode } from 'react'

import { DataTable, type Column, type Density, type MobileRow, type TableLabels } from '@/components/app/data-table'
import type { FigureLabels } from '@/components/figure/labels'

export type ComplianceColumn = { id: string; header: string; width?: string; clip?: boolean; align?: 'left' | 'right' }
export type ComplianceRow = {
  key: string
  cells: Record<string, ReactNode>
  /** The internal href of the record the whole row opens. */
  href?: string
  /** The row as two lines under 640px (with `stackBelow`). Plain text in `title` when the row has an `href`. */
  mobile?: MobileRow
}

export function ComplianceTable({
  columns,
  rows,
  caption,
  labels,
  figureLabels,
  where,
  toolbar,
  stackBelow,
  regionLabel,
  pagination,
  density,
}: {
  columns: ComplianceColumn[]
  rows: ComplianceRow[]
  /** Omit for a table that carries no stamp under it. */
  caption?: { observedAt: string; note?: string }
  labels: TableLabels
  figureLabels?: Partial<FigureLabels>
  where: string
  /** Rendered above the head, inside the panel, sharing its edge — a search or filter row. */
  toolbar?: ReactNode
  /** Under 640px the table gives way to each row's `mobile` lines. */
  stackBelow?: 'sm'
  /** What this table is, for the scroll region's and the stacked list's names. */
  regionLabel?: string
  /** Previous / Next as links: `page=N` on `baseHref` (the URL is the state). */
  pagination?: { page: number; pageSize: number; total: number; baseHref: string }
  density?: Density
}) {
  const cols: Column<ComplianceRow>[] = columns.map((c) => ({
    id: c.id,
    header: c.header,
    width: c.width,
    clip: c.clip,
    align: c.align,
    accessor: (r: ComplianceRow) => r.cells[c.id] ?? null,
  }))
  const linked = rows.some((r) => r.href !== undefined)
  return (
    <DataTable
      columns={cols}
      rows={rows}
      rowKey={(r) => r.key}
      caption={caption}
      labels={labels}
      figureLabels={figureLabels}
      where={where}
      toolbar={toolbar}
      regionLabel={regionLabel}
      pagination={pagination}
      density={density}
      rowHref={linked ? (r) => r.href : undefined}
      mobileRow={stackBelow ? (r) => r.mobile ?? { title: null } : undefined}
      stackBelow={stackBelow}
    />
  )
}
