'use client'
'use no memo' // DataTable's TanStack table returns unmemoisable functions (docs/adr/0001-pins.md)
/* <AdminTable> — the admin area's and the Regulator's door into the house <DataTable> (Wave 6,
   W6-L3, 26 Sep 2026; w6-staff-merges.md §6.8–§6.13, BUILD-SPEC-W3-7 V15).

   <DataTable> is a client component and a column accessor is a function, which cannot cross from
   a server page; so the page builds each row — an `AppObservation` for a count cell, a rendered
   node for everything else, the row's href and its two stacked lines — and this wrapper supplies
   the functions. The pattern of components/settings/members-table.tsx (W4) and
   components/desk/desk-table.tsx, with W3's additive props:

     · `href` — the whole row opens its record (a sheet); the row's name is then an
       `<InlineLink arrow={false} data-row-link>` the page draws;
     · `mobile` — under 640px the table gives way to two-line stacked rows, so a phone never
       scrolls sideways (A6 §1.3);
     · `emphasis` — a group row at weight 500 (the Regulator's Participants: Customers · Providers ·
       Operator · Index administrator · Regulator).

   Composed, not installed: 21st.dev was searched for this wave (A6 §11 — "admin user search table
   masked email reveal", "audit log table copy hash button compact rows csv export") and again on
   26 Sep 2026 ("roles permissions matrix table read-only": #28871 bulk-select, #24929 coloured
   permission badges, #24957 select-all checkboxes); nothing fits a read-only T2 table that the
   house DataTable does not already draw. */
import type { ReactNode } from 'react'

import { DataTable, type Column, type Density, type MobileRow, type TableLabels } from '@/components/app/data-table'
import type { AppObservation } from '@/lib/fmt/figure'
import type { Unit } from '@/lib/fmt/fmt-v0'

export type AdminColumn = {
  id: string
  header: string
  /** Present on a count column: the cell is an `AppObservation`, drawn by <FigureCell>. */
  unit?: Unit
  decimals?: number
  align?: 'left' | 'right'
  width?: string
  clip?: boolean
  hideBelowMd?: boolean
}

export type AdminRow = {
  key: string
  cells: Record<string, AppObservation | ReactNode>
  /** The record this row opens (a sheet over the page), when the reader may open it. */
  href?: string
  /** The row as two lines under 640px. */
  mobile: MobileRow
  /** A group row, drawn at weight 500. */
  emphasis?: boolean
}

export function AdminTable({
  columns,
  rows,
  labels,
  where,
  regionLabel,
  selectedKey,
  density = 'default',
}: {
  columns: AdminColumn[]
  rows: AdminRow[]
  labels: TableLabels
  /** "admin:orgs:found" — a render-time throw names the table. */
  where: string
  regionLabel?: string
  selectedKey?: string
  density?: Density
}) {
  const cols: Column<AdminRow>[] = columns.map((c) =>
    c.unit !== undefined
      ? {
          id: c.id,
          header: c.header,
          width: c.width,
          clip: c.clip,
          hideBelowMd: c.hideBelowMd,
          unit: c.unit,
          decimals: c.decimals ?? 0,
          accessor: (r: AdminRow) => r.cells[c.id] as AppObservation,
        }
      : {
          id: c.id,
          header: c.header,
          width: c.width,
          clip: c.clip,
          hideBelowMd: c.hideBelowMd,
          align: c.align,
          accessor: (r: AdminRow) => (r.cells[c.id] ?? null) as ReactNode,
        },
  )
  const linked = rows.some((r) => r.href !== undefined)
  const grouped = rows.some((r) => r.emphasis === true)
  return (
    <DataTable
      columns={cols}
      rows={rows}
      rowKey={(r) => r.key}
      labels={labels}
      where={where}
      regionLabel={regionLabel}
      selectedKey={selectedKey}
      density={density}
      rowHref={linked ? (r) => r.href : undefined}
      rowEmphasis={grouped ? (r) => r.emphasis === true : undefined}
      mobileRow={(r) => r.mobile}
      stackBelow="sm"
    />
  )
}
