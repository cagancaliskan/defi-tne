/* <RegisterTable> — the Register's door into P0's <DataTable>.

   <DataTable> is a client component and its column accessors are functions, which cannot
   cross the server → client boundary. Register pages are server components, so the page
   builds each ROW on the server — an `AppObservation` for every numeric cell (unit and
   column precision come from the column, Invariant 17), a rendered node for everything
   else — and this wrapper supplies the accessor `row => row.cells[column.id]`. The table
   still owns the caption stamp, the quality legend and the tabular figures.

   It used to forward five of <DataTable>'s properties and swallow the rest, so no Register
   table could declare a column width, clip a long cell, carry a toolbar or freeze its first
   column — which is why a single long provider name moved every column in every other row
   of an eleven-column table. The whole surface is forwarded now. */
'use client'
'use no memo' // DataTable's TanStack table returns unmemoisable functions (docs/adr/0001-pins.md)

import type { ReactNode } from 'react'

import { DataTable, type Column, type Density, type MobileRow, type TableLabels } from '@/components/app/data-table'
import type { FigureLabels } from '@/components/figure/labels'
import type { AppObservation } from '@/lib/fmt/figure'
import type { Unit } from '@/lib/fmt/fmt-v0'

export type RegisterColumn = {
  id: string
  header: string
  unit?: Unit
  decimals?: number
  align?: 'left' | 'right'
  /** A <colgroup> width, e.g. '18ch'. Without one the browser guesses per row. */
  width?: string
  /** Truncate with an ellipsis; the full value stays in `title`. */
  clip?: boolean
  sortable?: boolean
}
export type RegisterRow = {
  key: string
  cells: Record<string, AppObservation | ReactNode>
  /** The internal href of the record the whole row opens (the name link carries `data-row-link`). */
  href?: string
  /** 1 for an umbrella's member: indented 24px, no glyph, no collapse. */
  depth?: number
  /** An umbrella: the row at weight 500. */
  emphasis?: boolean
  /** The row as two lines under 640px (needs the table's `stackBelow`). */
  mobile?: MobileRow
}

export function RegisterTable({
  columns,
  rows,
  caption,
  labels,
  figureLabels,
  where,
  toolbar,
  footer,
  density,
  stickyFirst,
  scrollHeight,
  stackBelow,
  regionLabel,
}: {
  columns: RegisterColumn[]
  rows: RegisterRow[]
  caption: { observedAt: string; note?: string }
  labels: TableLabels
  figureLabels?: Partial<FigureLabels>
  where: string
  /** A <Toolbar> above the head, inside the panel, sharing its edge. */
  toolbar?: ReactNode
  /** One <tr> of <td>s — a total, a count. Every figure in it through <FigureCell>. */
  footer?: ReactNode
  density?: Density
  stickyFirst?: boolean
  scrollHeight?: string
  /** 'sm': under 640px the table gives way to each row's `mobile` two lines. */
  stackBelow?: 'sm'
  /** What this table is, prefixed to its scroll region's name (and naming the stacked list). */
  regionLabel?: string
}) {
  const cols: Column<RegisterRow>[] = columns.map((c) =>
    c.unit !== undefined
      ? {
          id: c.id,
          header: c.header,
          unit: c.unit,
          decimals: c.decimals ?? 2,
          width: c.width,
          clip: c.clip,
          sortable: c.sortable,
          accessor: (r: RegisterRow) => r.cells[c.id] as AppObservation,
        }
      : {
          id: c.id,
          header: c.header,
          align: c.align,
          width: c.width,
          clip: c.clip,
          sortable: c.sortable,
          accessor: (r: RegisterRow) => (r.cells[c.id] ?? null) as ReactNode,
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
      footer={footer}
      density={density}
      stickyFirst={stickyFirst}
      scrollHeight={scrollHeight}
      regionLabel={regionLabel}
      rowHref={rows.some((r) => r.href !== undefined) ? (r) => r.href : undefined}
      rowDepth={rows.some((r) => (r.depth ?? 0) > 0) ? (r) => r.depth ?? 0 : undefined}
      rowEmphasis={rows.some((r) => r.emphasis === true) ? (r) => r.emphasis === true : undefined}
      mobileRow={stackBelow ? (r) => r.mobile ?? { title: null } : undefined}
      stackBelow={stackBelow}
    />
  )
}
