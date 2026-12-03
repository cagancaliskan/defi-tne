/* <SimpleTable> — the door into P0's <DataTable> for a page whose rows are plain ReactNode
   cells: no numeric <Figure> column of the wave's own (Register's RegisterTable already
   solves that case for register/**). <DataTable> is a client component and its column
   accessors are functions, which cannot cross the server → client boundary — auth/onboarding
   /settings/provider pages are server components, so the page builds each row's cells on
   the server and this wrapper supplies the accessor `row => row.cells[column.id]`.

   THE WHOLE ROW, AND THE ROW AT 390 (W4-L3, 26 Sep 2026; w4-settings-front.md §6.1–6.2). A row
   may carry the record it opens (`href`: DataTable's `rowHref`, the caller marking the name's
   link `data-row-link`) and its two stacked lines (`mobile`, used when the table passes
   `stackBelow="sm"`). Both are data built on the server, like the cells. A column whose cells are
   <FigureCell>s may carry what is true of the whole column (`provenance`, DataTable's header
   popover, which needs the table's `methodHref`) — plain data too. A caller that passes none of
   these renders the markup it rendered before, byte for byte: the DataTable props stay
   undefined. */
'use client'
'use no memo' // DataTable's TanStack table returns unmemoisable functions (docs/adr/0001-pins.md)

import type { ReactNode } from 'react'

import { DataTable, type Column, type ColumnProvenance, type MobileRow, type TableLabels } from '@/components/app/data-table'
import type { FigureLabels } from '@/components/figure/labels'

export type SimpleColumn = {
  id: string
  header: string
  /** A <colgroup> width, e.g. '18ch'. Without one the browser guesses per row. */
  width?: string
  /** Truncate with an ellipsis; the full value stays in `title`. */
  clip?: boolean
  align?: 'left' | 'right'
  /** What is true of the whole column, in one popover in its header (needs `methodHref`). */
  provenance?: ColumnProvenance
}
export type SimpleRow = {
  key: string
  cells: Record<string, ReactNode>
  /** The internal href of the record the whole row opens. */
  href?: string
  /** The row as two lines under 640px (with `stackBelow`). Plain text in `title` when the row has an `href`. */
  mobile?: MobileRow
}

export function SimpleTable({
  columns,
  rows,
  caption,
  labels,
  where,
  toolbar,
  stackBelow,
  regionLabel,
  methodHref,
  figureLabels,
}: {
  columns: SimpleColumn[]
  rows: SimpleRow[]
  /** Omit for a table of live state the business clock cannot date (see DataTable). */
  caption?: { observedAt: string; note?: string }
  labels: TableLabels
  where: string
  /** A <Toolbar> above the head, inside the panel, sharing its edge. */
  toolbar?: ReactNode
  /** Under 640px the table gives way to each row's `mobile` lines. */
  stackBelow?: 'sm'
  /** What this table is, for the scroll region's and the stacked list's names. */
  regionLabel?: string
  /** The locale-prefixed /method path, for a column's `provenance`. */
  methodHref?: string
  /** `common.figure` — the method link's word in a column's provenance popover. */
  figureLabels?: Partial<FigureLabels>
}) {
  const cols: Column<SimpleRow>[] = columns.map((c) => ({
    id: c.id,
    header: c.header,
    width: c.width,
    clip: c.clip,
    align: c.align,
    provenance: c.provenance,
    accessor: (r: SimpleRow) => r.cells[c.id] ?? null,
  }))
  const linked = rows.some((r) => r.href !== undefined)
  return (
    <DataTable
      columns={cols}
      rows={rows}
      rowKey={(r) => r.key}
      caption={caption}
      labels={labels}
      where={where}
      toolbar={toolbar}
      regionLabel={regionLabel}
      methodHref={methodHref}
      figureLabels={figureLabels}
      rowHref={linked ? (r) => r.href : undefined}
      mobileRow={stackBelow ? (r) => r.mobile ?? { title: null } : undefined}
      stackBelow={stackBelow}
    />
  )
}
