/* <IndexTable> — the index pages' tables, through P0's <DataTable>.

   <DataTable> is a client component whose columns carry accessor FUNCTIONS, which a server
   page cannot pass across the boundary. This wrapper takes plain data instead — each cell is
   a tagged value (text, figure, chip, link, stamp, code) — and builds the accessors on the
   client. Numeric columns keep `unit` and `decimals` on the column, so precision stays a
   property of the column (fmt-v0 rule 2) and every figure renders through <FigureCell>.

   Two things it adds over passing columns straight through.

   WIDTH AND CLIP. A column without a width is a column the browser guesses, so one long
   organisation name in row 9 moves every column in every other row; a nine-column reference
   table re-laid itself on every page of rows. `width` fills <DataTable>'s <colgroup> and
   `clip` truncates with the full value kept in `title`.

   A NAME. `.pnl` without `.pnl-h` is a box; with one it is an object with a name. A table
   rendered bare had no header bar at all, so eleven tables in this area were anonymous
   rectangles stacked under a heading. `title` renders the panel's bar (a <Toolbar>, which
   is where a filter or a range control would go when this area grows one) and `aside`
   fills its right end with a count or a stamp.

   WAVE 6 (W6-L4, 26 Sep 2026; w6-staff-merges.md §6, DESIGN-DIRECTION T2). A T2 table's row opens
   its record: a row with `href` is DataTable's `rowHref` (a click anywhere on it clicks the row's
   own link), and the row's name is a `link` cell marked `row` — no arrow, weight 500, and
   `data-row-link` for the row to find. A row with `mobile` stacks under 640px as two lines (name
   and chip, one muted meta line), so a staff table never scrolls sideways at 390. A `node` cell
   carries an element the server rendered — a <Figure> in a column whose unit differs row by row
   (a series' value), a <Relative> date, a row's own `⋯` — which the tagged cells cannot express. */
'use client'

import type { ReactNode } from 'react'

import { DataTable, type Column, type Density, type MobileRow, type TableLabels } from '@/components/app/data-table'
import { Toolbar } from '@/components/app/toolbar'
import { StateChip, type ChipTone } from '@/components/figure/state-chip'
import { Stamp } from '@/components/figure/stamp'
import type { FigureLabels } from '@/components/figure/labels'
import { Link } from '@/i18n/navigation'
import type { AppObservation } from '@/lib/fmt/figure'
import type { Unit } from '@/lib/fmt/fmt-v0'

export type Cell =
  | { t: 'text'; v: string }
  | { t: 'code'; v: string }
  | { t: 'fig'; o: AppObservation }
  | { t: 'chip'; code: string; gloss: string; tone?: ChipTone }
  /** `mono` names an identifier link (a series key): since the Wave 1 quiet pass it is the
   *  body face with tabular figures, not Geist Mono — a link is read, and the key's own
   *  characters are what the reader copies from the record page. */
  | { t: 'link'; href: string; label: string; mono?: boolean; /** The row's own link (T2): `data-row-link`, no arrow. */ row?: boolean }
  /** An element the server rendered: a per-row-unit <Figure>, a <Relative>, a row's `⋯`. */
  | { t: 'node'; v: ReactNode }
  | { t: 'stamp'; iso: string; mode?: 'stamp' | 'date' | 'dateOnly' }
  | { t: 'empty' }

export type IndexColumn = {
  id: string
  header: string
  unit?: Unit
  decimals?: number
  align?: 'left' | 'right'
  /** A <colgroup> width, e.g. '18ch'. Without one the browser guesses and the grid drifts. */
  width?: string
  /** Truncate with an ellipsis; the full value stays in the cell's `title`. */
  clip?: boolean
}
export type IndexRow = {
  key: string
  cells: Record<string, Cell>
  /** The record the whole row opens (T2); its name cell is a `link` with `row: true`. */
  href?: string
  /** The row as two lines under 640px (DataTable `mobileRow`): plain text when the row has `href`. */
  mobile?: MobileRow
}

function render(c: Cell | undefined): ReactNode {
  if (!c || c.t === 'empty') return <span className="text-muted-foreground">—</span>
  switch (c.t) {
    case 'text':
      return c.v
    case 'code':
      return <code className="font-mono text-caption">{c.v}</code>
    case 'chip':
      return <StateChip code={c.code} gloss={c.gloss} tone={c.tone} />
    case 'node':
      return c.v
    case 'link':
      if (c.row) {
        return (
          <Link href={c.href} data-row-link="" className="rounded-sm font-medium text-foreground transition-colors hover:bg-muted">
            {c.label}
          </Link>
        )
      }
      return (
        /* A cell whose primary thing is the link (24 Sep 2026, no underline anywhere): weight
           500 in the foreground ink, a muted ink on hover; the row's hover fill is the rest. */
        <Link href={c.href} className={`font-medium text-foreground transition-colors hover:text-muted-foreground${c.mono ? ' tabular-nums' : ''}`}>
          {c.label}
        </Link>
      )
    case 'stamp':
      return <Stamp iso={c.iso} mode={c.mode} />
    case 'fig':
      return null
  }
}

export function IndexTable({
  columns,
  rows,
  caption,
  labels,
  figureLabels,
  where,
  title,
  aside,
  density,
  stickyFirst,
  scrollHeight,
  regionLabel,
}: {
  columns: IndexColumn[]
  rows: IndexRow[]
  caption: { observedAt: string; note?: string }
  labels: TableLabels
  figureLabels?: Partial<FigureLabels>
  where: string
  /** The panel's header bar. Omit only for a table that already sits under one. */
  title?: string
  /** The right end of that bar: a stamp, a count, a legend. */
  aside?: ReactNode
  density?: Density
  stickyFirst?: boolean
  scrollHeight?: string
  /** What this table is — its scroll region's and its stacked list's name. */
  regionLabel?: string
}) {
  const cols: Column<IndexRow>[] = columns.map((c) =>
    c.unit !== undefined
      ? {
          id: c.id,
          header: c.header,
          unit: c.unit,
          decimals: c.decimals ?? 2,
          width: c.width,
          clip: c.clip,
          accessor: (r: IndexRow) => {
            const cell = r.cells[c.id]
            if (cell?.t === 'fig') return cell.o
            throw new Error(`<IndexTable> ${where}: column ${c.id} is numeric and row ${r.key} has no figure`)
          },
        }
      : { id: c.id, header: c.header, align: c.align, width: c.width, clip: c.clip, accessor: (r: IndexRow) => render(r.cells[c.id]) },
  )
  /* <DataTable> now owns the scroll region: it is tabbable, named from `labels.scrollRegion`
     and carries the max-height the sticky head needs (axe `scrollable-region-focusable`,
     wcag2a/2.1.1 — the roster and decisions tables on /index/oversight, wave-3 gate item 1).
     This wrapper used to be a SECOND region around it, which left two nested tabbable
     scrollers on every index table. What still has to happen here is neutralising the
     `data-slot="table-container"` div inside the shadcn <Table> (components/ui/table.tsx,
     not ours), whose own `overflow-x-auto` would otherwise be a third, unreachable one. */
  const opens = rows.some((r) => r.href !== undefined)
  const stacks = rows.some((r) => r.mobile !== undefined)
  return (
    <div className="[&_[data-slot=table-container]]:overflow-visible">
      <DataTable
        columns={cols}
        rows={rows}
        rowKey={(r) => r.key}
        caption={caption}
        labels={labels}
        figureLabels={figureLabels}
        where={where}
        density={density}
        stickyFirst={stickyFirst}
        scrollHeight={scrollHeight}
        regionLabel={regionLabel}
        rowHref={opens ? (r) => r.href : undefined}
        mobileRow={stacks ? (r) => r.mobile ?? { title: r.key } : undefined}
        stackBelow={stacks ? 'sm' : undefined}
        toolbar={title ? <Toolbar aside={aside}><span className="label">{title}</span></Toolbar> : undefined}
      />
    </div>
  )
}
