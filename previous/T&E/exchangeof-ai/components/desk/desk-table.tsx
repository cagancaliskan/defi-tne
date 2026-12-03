'use client'
'use no memo' // DataTable's TanStack table returns unmemoisable functions (docs/adr/0001-pins.md)
/* <DeskTable> — the desk's door into P0's <DataTable>, the same shape Register uses
   (components/register/table.tsx).

   <DataTable> is a client component and a column accessor is a function, which cannot cross
   the server → client boundary. Every desk page is a server component, so the PAGE builds
   each row — an `AppObservation` for a numeric cell, a rendered node for everything else,
   including the inline action forms that live in a desk table's last column — and this
   wrapper supplies the accessor `row => row.cells[column.id]`.

   What the nine hand-rolled `<table className="dt">` blocks it replaces did not have: a
   `<colgroup>` width on every column (without one a long provider name in row 4 moves every
   column in every other row), `clip` on the text columns that can run long, the caption with
   its stamp and quality legend, a named scroll region a keyboard can reach, and a toolbar
   rail inside the panel for the row count and the section's own name.

   WAVE 6 (W6-L1, 26 Sep 2026; w6-staff-merges.md §6, DESIGN-DIRECTION T2). The merged desk pages
   are T2 lists: the whole row opens its record (`href`, the name cell carries `data-row-link`),
   ten rows a page with Previous / Next as links (`pagination.baseHref`), and under 640px the table
   gives way to each row's two stacked lines (`mobile` + `stackBelow`) instead of scrolling
   sideways. All of it is <DataTable>'s own W3 API, forwarded; a caller that passes none of it
   renders what it rendered before. */
import type { ReactNode } from 'react'

import { DataTable, type Column, type Density, type MobileRow, type Pagination, type TableLabels } from '@/components/app/data-table'
import type { FigureLabels } from '@/components/figure/labels'
import type { AppObservation } from '@/lib/fmt/figure'
import type { Unit } from '@/lib/fmt/fmt-v0'

export type DeskColumn = {
  id: string
  header: string
  /** Present on a numeric column: the cell goes through <FigureCell> at this precision. */
  unit?: Unit
  decimals?: number
  align?: 'left' | 'right'
  /** A <colgroup> width, e.g. '18ch'. Give every column one. */
  width?: string
  /** Truncate with an ellipsis rather than let one long value destroy the row rhythm. */
  clip?: boolean
}
export type DeskRow = {
  key: string
  cells: Record<string, AppObservation | ReactNode>
  /** The internal href of the record the whole row opens (its name link carries `data-row-link`). */
  href?: string
  /** The row as two lines under 640px (needs the table's `stackBelow`). */
  mobile?: MobileRow
}

export function DeskTable({
  columns,
  rows,
  caption,
  labels,
  figureLabels,
  where,
  toolbar,
  density = 'default',
  stickyFirst = false,
  scrollHeight,
  pagination,
  stackBelow,
  regionLabel,
  selectedKey,
}: {
  columns: DeskColumn[]
  rows: DeskRow[]
  caption: { observedAt: string; note?: string }
  labels: TableLabels
  figureLabels?: Partial<FigureLabels>
  where: string
  toolbar?: ReactNode
  density?: Density
  stickyFirst?: boolean
  scrollHeight?: string
  /** Ten rows a page, the page in the URL (`baseHref` + `page=N`). */
  pagination?: Pagination
  /** 'sm': under 640px the table gives way to each row's `mobile` two lines. */
  stackBelow?: 'sm'
  /** What this table is, prefixed to its scroll region's name (and naming the stacked list). */
  regionLabel?: string
  /** The row whose record is open in a sheet over the page. */
  selectedKey?: string
}) {
  const cols: Column<DeskRow>[] = columns.map((c) =>
    c.unit !== undefined
      ? {
          id: c.id,
          header: c.header,
          width: c.width,
          clip: c.clip,
          unit: c.unit,
          decimals: c.decimals ?? 2,
          accessor: (r: DeskRow) => r.cells[c.id] as AppObservation,
        }
      : {
          id: c.id,
          header: c.header,
          width: c.width,
          clip: c.clip,
          align: c.align,
          accessor: (r: DeskRow) => (r.cells[c.id] ?? null) as ReactNode,
        },
  )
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
      density={density}
      stickyFirst={stickyFirst}
      scrollHeight={scrollHeight}
      pagination={pagination}
      regionLabel={regionLabel}
      selectedKey={selectedKey}
      rowHref={rows.some((r) => r.href !== undefined) ? (r) => r.href : undefined}
      mobileRow={stackBelow ? (r) => r.mobile ?? { title: null } : undefined}
      stackBelow={stackBelow}
    />
  )
}
