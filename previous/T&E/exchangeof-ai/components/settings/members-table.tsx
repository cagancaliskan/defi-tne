/* <SettingsTable> — the one boxed list a Settings section draws: People's members and
   Connections' billing sources (W4-L2, 26 Sep 2026; w4-settings-front.md §4.4, §4.6, §7.2).

   The house <DataTable> (components/app/data-table.tsx), with W3's additive props: the whole row
   opens its sheet (`rowHref`), and under 640px the table gives way to two-line stacked rows
   (`mobileRow`, `stackBelow="sm"`), so a phone never scrolls sideways. The column set is 21st
   #25166 "Members Table Block"'s (Person, Role, Joined; Invite at the top right), composed, not
   installed: its payload overwrites `button`, `table` and `avatar`, and it draws avatars and role
   icons beside names (DESIGN-DIRECTION §2.8) and ISO dates — searched again 26 Sep 2026 with
   #24929 (coloured permission badges), #24862 (an avatar accordion) and #28474/#28596 (avatar
   rows), none of which fits.

   <DataTable> is a client component whose accessors are functions, which cannot cross from a
   server section; so the section builds each row's cells, its href and its two stacked lines on
   the server, and this wrapper supplies the functions — the pattern of components/auth/
   simple-table.tsx. A row that opens a sheet renders its name as `<InlineLink arrow={false}
   data-row-link>`; its stacked title is then plain text (a link inside the stacked link is
   invalid). A seat that may not open a row's sheet gets plain names and no `href`: no hover, no
   click, nothing that promises a record it cannot read. */
'use client'
'use no memo' // DataTable's TanStack table returns unmemoisable functions (docs/adr/0001-pins.md)

import type { ReactNode } from 'react'

import { DataTable, type Column, type MobileRow, type TableLabels } from '@/components/app/data-table'

export type SettingsColumn = {
  id: string
  header: string
  width?: string
  clip?: boolean
  align?: 'left' | 'right'
  hideBelowMd?: boolean
}

export type SettingsTableRow = {
  key: string
  cells: Record<string, ReactNode>
  /** The sheet this row opens, when the reader may open it. */
  href?: string
  /** The row as two lines under 640px. */
  mobile: MobileRow
}

export function SettingsTable({
  columns,
  rows,
  labels,
  where,
  regionLabel,
  selectedKey,
}: {
  columns: SettingsColumn[]
  rows: SettingsTableRow[]
  labels: TableLabels
  /** "settings:people:members" — a render-time throw names the table. */
  where: string
  regionLabel?: string
  /** The row whose sheet is open. */
  selectedKey?: string
}) {
  const cols: Column<SettingsTableRow>[] = columns.map((c) => ({
    id: c.id,
    header: c.header,
    width: c.width,
    clip: c.clip,
    align: c.align,
    hideBelowMd: c.hideBelowMd,
    accessor: (r: SettingsTableRow) => r.cells[c.id] ?? null,
  }))
  const linked = rows.some((r) => r.href !== undefined)
  return (
    <DataTable
      columns={cols}
      rows={rows}
      rowKey={(r) => r.key}
      labels={labels}
      where={where}
      regionLabel={regionLabel}
      selectedKey={selectedKey}
      rowHref={linked ? (r) => r.href : undefined}
      mobileRow={(r) => r.mobile}
      stackBelow="sm"
    />
  )
}
