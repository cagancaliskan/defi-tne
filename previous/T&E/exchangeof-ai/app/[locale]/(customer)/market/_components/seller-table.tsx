/* <SellerTable> — the seller pages' bridge to P0's <DataTable>.

   <DataTable> is a client component whose column accessors are FUNCTIONS, and a server
   component cannot pass a function across the boundary. So the server builds serialisable
   cells (an AppObservation for a figure, an enum code + gloss for a chip, a stamp, a link)
   and this client wrapper supplies the accessors. Numeric columns still carry `unit` and
   `decimals`, so precision stays a property of the column (fmt-v0 rule 2).

   Wave C widened it into the ONE table of the market area. Six files hand-rolled a parallel
   `py-2 pr-4` grid that re-typed `.dt`'s header CSS inline at the wrong size and put a
   `border-b` on every row — the exact rule `.dt` exists to remove. They now come through
   here, which needed three things the wrapper did not carry:

     · `width` and `clip` per column, so a long value in one row cannot move every column
       in every other row (/market/listings renders fifteen of them);
     · `toolbar`, so a board with filters has the bar the design system puts inside the
       panel rather than floating above it;
     · a `node` cell, for the one thing a serialisable cell cannot describe — a per-row
       client control (the bid button, the accept/decline pair). A React element crosses the
       server → client boundary; a function does not, which is why the rest stays declarative.

   The workspace blotter (22 Sep 2026, plan v4.1 §1.1) needed four more, all passed straight
   through to <DataTable> and all serialisable: `pagination` (with `baseHref`, so a server
   page can page — `onPageChange` is a function and cannot cross), `selectedKey`,
   `keyboardNavigation` with `primary` on the link cell that names the row, and a column's
   `provenance` with the table's `methodHref`. Callers that pass none of them render exactly
   what they rendered before.

   And `fill` (M2 addendum C): the workspace's board and blotter tables spend exactly the
   height of their region — rows scroll inside, the head sticks, the page bar stays pinned.
   Passed straight through; absent, the markup is byte-identical. */
'use client'
'use no memo' // React Compiler: DataTable's TanStack table returns unmemoisable functions (docs/adr/0001-pins.md)

import type { ReactNode } from 'react'

import { DataTable, type Column, type ColumnProvenance, type Density, type Pagination, type TableLabels } from '@/components/app/data-table'
import type { FigureLabels } from '@/components/figure/labels'
import { StateChip, type ChipTone } from '@/components/figure/state-chip'
import { Stamp } from '@/components/figure/stamp'
import { Link } from '@/i18n/navigation'
import type { AppObservation } from '@/lib/fmt/figure'
import type { Unit } from '@/lib/fmt/fmt-v0'

export type Cell =
  | { kind: 'obs'; o: AppObservation }
  /** `mono` only for a string a person copies character by character (a card's last four). */
  | { kind: 'text'; text: string; mono?: boolean; muted?: boolean }
  | { kind: 'chip'; code: string; gloss: string; tone?: ChipTone }
  | { kind: 'stamp'; iso: string | null; mode?: 'stamp' | 'date' | 'dateOnly' }
  /** `primary`: the link that NAMES the row — `data-primary`, the stop DataTable's
   *  `keyboardNavigation` roves over. One per row. */
  | { kind: 'link'; href: string; text: string; testId?: string; primary?: boolean }
  | { kind: 'chips'; items: { code: string; gloss: string; tone?: ChipTone }[] }
  /** An already-rendered element: a per-row form, a suppression slot, a stack of chips. */
  | { kind: 'node'; node: ReactNode }

export type SellerColumn = {
  id: string
  header: string
  unit?: Unit
  decimals?: number
  /** A <colgroup> width, e.g. '18ch'. Without one the browser guesses per row. */
  width?: string
  /** Truncate with an ellipsis; the full value stays in `title`. */
  clip?: boolean
  align?: 'left' | 'right'
  /** What is true of the whole column, in one popover in its header — needs `methodHref`. */
  provenance?: ColumnProvenance
  /** Not drawn below `md` (DataTable `hideBelowMd`). */
  hideBelowMd?: boolean
}

export type SellerRow = { key: string; cells: Record<string, Cell> }

const EM_DASH = '—'

function render(cell: Cell | undefined): ReactNode {
  if (!cell) return EM_DASH
  switch (cell.kind) {
    case 'text':
      // `title` unconditionally: a `clip` column truncates in CSS, and <DataTable> can only
      // carry the full value in `title` when the accessor returned a string — ours returns
      // a node, so the cell carries its own.
      return (
        <span title={cell.text} className={[cell.mono ? 'font-mono' : '', cell.muted ? 'text-muted-foreground' : ''].filter(Boolean).join(' ') || undefined}>
          {cell.text}
        </span>
      )
    case 'chip':
      return <StateChip code={cell.code} gloss={cell.gloss} tone={cell.tone} />
    case 'chips':
      return (
        <span className="flex flex-wrap gap-2">
          {cell.items.map((c) => (
            <StateChip key={c.code} code={c.code} gloss={c.gloss} tone={c.tone} />
          ))}
        </span>
      )
    case 'stamp':
      return cell.iso ? <Stamp iso={cell.iso} mode={cell.mode} /> : EM_DASH
    case 'link':
      return (
        <Link href={cell.href} className="font-medium text-foreground transition-colors hover:text-muted-foreground" data-testid={cell.testId} data-primary={cell.primary ? '' : undefined}>
          {cell.text}
        </Link>
      )
    case 'node':
      return cell.node
    case 'obs':
      return EM_DASH
  }
}

export function SellerTable({
  columns,
  rows,
  caption,
  labels,
  figureLabels,
  where,
  toolbar,
  density,
  stickyFirst,
  scrollHeight,
  pagination,
  selectedKey,
  keyboardNavigation,
  methodHref,
  fill,
  regionLabel,
}: {
  columns: SellerColumn[]
  rows: SellerRow[]
  caption: { observedAt: string; note?: string }
  labels: TableLabels
  figureLabels?: Partial<FigureLabels>
  where: string
  /** A <Toolbar>: filter chips, a count, a range. It shares the panel's edge. */
  toolbar?: ReactNode
  density?: Density
  stickyFirst?: boolean
  scrollHeight?: string
  /** Server-paginated: pass `baseHref`, not `onPageChange` — a function cannot cross here. */
  pagination?: Pagination
  selectedKey?: string
  keyboardNavigation?: boolean
  /** The locale-prefixed /method path; required once a column carries `provenance`. */
  methodHref?: string
  /** Fill the host region's height (a workspace board or blotter). */
  fill?: boolean
  /** Names the scroll region (DataTable `regionLabel`). */
  regionLabel?: string
}) {
  const cols: Column<SellerRow>[] = columns.map((c) =>
    c.unit !== undefined
      ? {
          id: c.id,
          header: c.header,
          unit: c.unit,
          decimals: c.decimals ?? 0,
          width: c.width,
          clip: c.clip,
          provenance: c.provenance,
          hideBelowMd: c.hideBelowMd,
          accessor: (r: SellerRow) => {
            const cell = r.cells[c.id]
            if (cell?.kind === 'obs') return cell.o
            return { value: null, unit: c.unit as Unit, decimals: c.decimals ?? 0, observedAt: caption.observedAt, quality: 'unmeasurable', sourceKind: 'derived', method: '#market' } as AppObservation
          },
        }
      : { id: c.id, header: c.header, width: c.width, clip: c.clip, align: c.align, provenance: c.provenance, hideBelowMd: c.hideBelowMd, accessor: (r: SellerRow) => render(r.cells[c.id]) },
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
      selectedKey={selectedKey}
      keyboardNavigation={keyboardNavigation}
      methodHref={methodHref}
      fill={fill}
      regionLabel={regionLabel}
    />
  )
}
