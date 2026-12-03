'use client'
'use no memo' // React Compiler: TanStack's useReactTable returns unmemoisable functions (plan risk table; logged in docs/adr/0001-pins.md)
/* <DataTable> — TanStack Table over the shadcn `table` primitive.
   Sourced from 21st.dev: shadcn/data-table (id 1050) — the TanStack pattern is inherited;
   its demo's parseFloat + Intl.NumberFormat cell is NOT: numeric cells go through
   <FigureCell>, and precision is a property of the column.

   Props
     columns     Column<T>[] — `unit` + `decimals` mark a numeric column whose accessor
                 returns an AppObservation; otherwise the accessor returns a ReactNode
     rows        T[] for the CURRENT page (server-paginated)
     rowKey      (row) => string
     caption     { observedAt, note? } — the stamp and the quality legend live here, once
     pagination  { page, pageSize, total, onPageChange?, baseHref? } — page is 1-based; total
                 is rows. `baseHref` makes Previous/Next links (URL is the state, below)
     sorting     { id, desc } | null and onSortingChange — manual (server) sorting
     labels      strings from messages `common.table` (`{placeholder}` templates, via t.raw)
     figureLabels optional chip labels for the numeric cells (messages `common.figure`)
     where       "route:table" — a render-time throw names the table
     emptyText   the E0 sentence
     toolbar     a <Toolbar> above the head: search, filter chips, a range switcher
     footer      an aggregate row — a total, a count, an average. Never a bare number.
     density     'compact' | 'default' | 'relaxed'
     stickyFirst freezes the first column while the rest scrolls sideways
     scrollHeight a CSS length; sets a max height so the sticky head has something to stick to
     selectedKey  the rowKey of the row the page has open (a sheet, the ticket) — see below
     keyboardNavigation  ↑ ↓ Home End between the rows' primary links — see below
     methodHref   the locale-prefixed /method path; required once a column carries provenance
     fill         the table fills its host's height (a workspace region) — see FILL below
     rowHref      the whole row opens its record — see THE WHOLE ROW OPENS below (W3)
     rowDepth     a member row's depth under its umbrella: indented 24px a level, no glyph (W3)
     rowEmphasis  an umbrella row at weight 500 (W3)
     mobileRow    the row as two lines — name and chip, then one muted meta line (W3)
     stackBelow   'sm': under 640px the table gives way to those stacked rows (W3)

   REBUILT ON SHADCN'S TABLE, 19 Sep 2026 (founder B5). It used to carry `.dt` — a hundred
   lines in app/globals.css doing row height, zebra, hover, sticky head, clipping, density
   and the caption. That file is gone. What draws a row now is `components/ui/table.tsx`
   exactly as shadcn ships it, and everything left here is behaviour: the column widths, the
   frozen first column, the sort affordance, the aggregate foot, the page bar.

   Mechanics adapted (not copied) from the 21st.dev catalog — Records Table (23604) for the
   frozen first column, the <colgroup> widths and the aggregate foot, Pinnable Columns
   (22167) for the freeze rule. The files themselves are hex-literal and animation-heavy, so
   the de-branding gate would strip their entire presentation layer; what transfers is the
   structure. The sort affordance is ours: the arrow used to be appended to the label, so the
   header text JUMPED sideways when you sorted. It now sits in a fixed-width slot that is
   always present. */
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table'
import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { FigureCell } from '@/components/figure/figure-cell'
import { DEFAULT_FIGURE_LABELS, fill, type FigureLabels } from '@/components/figure/labels'
import { Provenance } from '@/components/figure/provenance'
import { Stamp } from '@/components/figure/stamp'
import { Item, ItemDescription, ItemHeader, ItemTitle } from '@/components/ui/item'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Link } from '@/i18n/navigation'
import { count } from '@/lib/fmt/fmt-v0'
import { QUALITY_GLYPH, type AppObservation, type DataQuality, type SourceKind } from '@/lib/fmt/figure'
import type { Unit } from '@/lib/fmt/fmt-v0'
import type { MethodAnchor } from '@/lib/report/method-anchors'

type ColumnBase = {
  id: string
  header: string
  sortable?: boolean
  /** A <colgroup> width, e.g. '18ch' or '120px'. Without one the browser guesses, and a
   *  long cell in one row then moves every column in every other. The house widths are
   *  `COLUMN_WIDTH` below. When EVERY column declares a fixed length (ch, px, rem…), the table is
   *  as wide as its columns (`table-fixed w-auto max-w-full`) instead of spreading them across the
   *  well (Round 4 §1.12). Percentages are shares OF the well, so a table that declares only those
   *  keeps the stock `w-full`: shrunk to its content, 40%/16%/16%/28% left a 230px empty band at
   *  1440 (Market › Your transfers, Wave 1 checker). */
  width?: string
  /** Truncate with an ellipsis and carry the full value in `title`, so one long value
   *  cannot destroy the row rhythm of the whole table. */
  clip?: boolean
  /** What is true of the WHOLE column, in one popover in its header (plan v4.1 §3.3). */
  provenance?: ColumnProvenance
  /** Not drawn below `md` (W2, BUILD-SPEC §3.3): `max-md:hidden` on the column's th and every
   *  td — a phone reads the row's name, its state and what is next, and nothing sideways. */
  hideBelowMd?: boolean
}

/* COLUMN PROVENANCE (22 Sep 2026, plan v4.1 §3.3 — the density rule without weakening it).

   A table cell is a <FigureCell>: its per-row facts (source kind, quality, n, the chip) ride
   in the cell's `title`, and it renders no trigger and no method link (figure-cell.tsx;
   plan §0.2 fact 6). A blotter of sixty numbers cannot carry sixty popovers either. So what
   is the same for every row — the unit, the precision, the method, and the source kind and
   quality ONLY when they are uniform — goes into ONE <Provenance> trigger in the column's
   <th>, which is also the method link the cells never had. Nothing per-row moves; nothing
   is added to any [data-figure-cell] frame, which is what keeps the golden bytes still.

   THE HEADER TEXT IS THE TRIGGER (24 Sep 2026, ADR-0005 amendment): no glyph beside it, the
   same way a quiet <Figure>'s number is its own trigger. A SORTABLE column's header is
   already its sort button, and a button cannot hold a button, so a column that is both
   `sortable` and carries `provenance` throws at render, like the neighbouring
   misconfigurations below. No caller declares column provenance today.

   `method` is a `MethodAnchor` (lib/report/method-anchors.ts), so the link cannot point at
   an id /method does not render. `basis` is a pre-translated sentence ("list rate, not a
   print") for a column whose number needs its footing named. */
export type ColumnProvenance = {
  method: MethodAnchor
  sourceKind?: SourceKind
  quality?: DataQuality
  basis?: string
}

export type Column<T> =
  | (ColumnBase & { accessor: (row: T) => AppObservation; unit: Unit; decimals: number })
  | (ColumnBase & { accessor: (row: T) => ReactNode; unit?: undefined; decimals?: undefined; align?: 'left' | 'right' })

export type Density = 'compact' | 'default' | 'relaxed'

/* THE HOUSE COLUMN WIDTHS (Round 4 · polish §1.12, 11 Oct 2026). A numeric column is right-
   aligned in tabular figures and as wide as the longest value it prints, not as wide as the
   well divided by the column count: a six-column table at 1440 put 250px between a rate and its
   neighbour. Declared on every column of a table, these make it `table-fixed w-auto
   max-w-full`, so the columns sit together at the left and the table ends where they end. */
export const COLUMN_WIDTH = {
  /** $1,250,000.00 */
  money: '12ch',
  /** a rate, a price per unit */
  rate: '10ch',
  /** a count, a quantity */
  count: '10ch',
  /** a date, a stamp */
  date: '14ch',
  /** one state chip */
  chip: '16ch',
} as const

/** Row height, the one thing shadcn's Table leaves to the caller. */
const DENSITY: Record<Density, string> = {
  compact: '[&_tbody_td]:h-8',
  default: '[&_tbody_td]:h-10',
  relaxed: '[&_tbody_td]:h-12',
}

/** Strings with `{placeholders}`, straight from messages `common.table` via `t.raw`. */
export type TableLabels = {
  empty: string
  previous: string
  next: string
  sortAscending: string
  sortDescending: string
  qualityLegend: string
  /** "Page {page} of {pages}" */
  page: string
  /** "{shown} of {total} rows" */
  rowsShown: string
  /** The accessible name of the scroll region — a keyboard user must be able to reach it. */
  scrollRegion: string
  sortNone: string
  /** The column-provenance trigger's accessible name, `common.table.columnProvenance`.
   *  Optional so the label builders that predate it compile; a provenance column throws
   *  without it (22 Sep 2026). */
  columnProvenance?: string
  /** "{value} decimal places" — the precision fact in a column's provenance. Same terms. */
  columnPrecision?: string
}

/* URL IS THE STATE (22 Sep 2026, plan v4.1 §0.2 fact 8). `onPageChange` was the only way to
   page, and it is a function — a server page cannot pass one, which is why no server table
   in the product could paginate. `baseHref` makes Previous/Next real links (`page=N`
   appended), so a page survives reload, bookmark and back, and `scroll={false}` keeps the
   document where it is. `onPageChange` became optional so the ~16 client callers that pass
   it compile and behave exactly as before. */
export type Pagination = { page: number; pageSize: number; total: number; onPageChange?: (page: number) => void; baseHref?: string }

/** `baseHref` + `page=N`, joined with `&` when the href already carries a query. */
function pageHref(baseHref: string, page: number): string {
  return `${baseHref}${baseHref.includes('?') ? '&' : '?'}page=${page}`
}

/* The page bar's Previous / Next are controls: the control radius tier, 10px (`rounded-lg`,
   Round 4 · polish §1.2), like every Button. */
const PAGE_BTN =
  'h-8 cursor-pointer rounded-lg border bg-transparent px-2.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-default disabled:opacity-50'
/* A link cannot be `disabled`; the bound end renders a span that looks like the disabled
   button and says so to assistive technology. `inline-flex items-center` gives it the
   button's vertical centring, which an <a>/<span> lacks. */
const PAGE_LINK = 'plain inline-flex h-8 items-center rounded-lg border px-2.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'
const PAGE_DEAD = 'inline-flex h-8 items-center rounded-lg border px-2.5 text-muted-foreground opacity-50'

/* ── WAVE 3: stacked rows, the whole row, umbrellas (B1-C0, 26 Sep 2026; w3-register.md §4.1,
   §6.2; DESIGN-DIRECTION T2 "Under 640 px", "Umbrella") ─────────────────────────────────────

   ADDITIVE. Every class and attribute below is emitted only for a caller that passes the prop
   that asks for it, so every table that passes none renders the markup it rendered before, byte
   for byte (tests/unit/components/app/workspace-kit.test.ts pins it by hash).

   THE WHOLE ROW OPENS (`rowHref`). T2: "The whole row opens its record (the name is an
   InlineLink, the row hover:bg-muted/50)." The row still is not a control (see THE ROW IS A
   SURFACE below): the caller renders the row's name as its link, marked `data-row-link` (or
   `data-primary`), and that link is what a keyboard reaches and a screen reader announces. A
   plain click anywhere else on the row clicks that link for the reader — never when the click
   lands on another control in the row, never when the reader is selecting text, never with a
   modifier held (a modified click on the name itself does what the browser does). The row
   carries `data-row-href` for the journeys.

   STACKED ROWS (`mobileRow` + `stackBelow: 'sm'`). Under 640px a table either scrolls sideways
   (banned) or drops columns until it says nothing. So the table region is `max-sm:hidden` and
   one list of stock `Item` rows takes its place: line 1 the row's name and its one chip, line 2
   one muted meta line. With `rowHref` each stacked row IS the link (so `mobileRow().title` is
   plain text then — a link inside a link is invalid). The dividers are the house list's 1px
   hairlines (work-item.tsx), never a coloured edge.

   UMBRELLAS (`rowDepth`, `rowEmphasis`). An umbrella's members sit directly beneath it, indented
   24px a level with no glyph and no collapse; the umbrella row is at weight 500. The indent is an
   inline padding on the first cell (and on the stacked row), so it cannot lose to the stock
   cell's own padding class. */

/** One row as two lines under 640px. */
export type MobileRow = {
  /** Line 1: the row's name. Plain text when the table has `rowHref`. */
  title: ReactNode
  /** Line 1, right: the row's one chip. */
  chip?: ReactNode
  /** Line 2, muted: "in 108 days · $90,000 · $15,710 likely unused". */
  meta?: ReactNode
}

/** A row's depth as the first cell's left padding: the cell's own inset (the stock `p-2` in a
 *  filling table, the stacked row's 12px; none on an unboxed table's first cell) plus 24px a level. */
const depthPad = (depth: number, base?: string) =>
  depth > 0 ? { paddingLeft: base ? `calc(${base} + ${depth * 1.5}rem)` : `${depth * 1.5}rem` } : undefined

/** An unboxed table's outer cells lose their stock 8px, so its first words sit on the page's x and
 *  its last figures end on the PageHeader actions' right edge, and its rules span exactly the
 *  section's (Round 4 · polish §1.7: "first table cells pl-0 unboxed"). */
const UNBOXED_EDGES = '[&_th:first-child]:pl-0 [&_td:first-child]:pl-0 [&_th:last-child]:pr-0 [&_td:last-child]:pr-0'

/** A click inside one of these is the control's own, never the row's. */
const OWN_CLICK = 'a,button,input,select,textarea,label,summary,details,[role="button"],[role="link"],[role="checkbox"],[contenteditable="true"]'

/** The stacked list's row: the house list's divider (components/app/work-item.tsx). */
const STACK_ROW = 'rounded-none border-0 border-b border-border last:border-b-0'
const STACK_FOCUS = 'focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground'

/** The rows' primary links, in document order — the roving-tabIndex set. */
function primaryLinks(region: HTMLElement | null): HTMLAnchorElement[] {
  return region ? [...region.querySelectorAll<HTMLAnchorElement>('tbody a[data-primary]')] : []
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  pagination,
  sorting = null,
  onSortingChange,
  labels,
  figureLabels,
  where,
  toolbar,
  footer,
  density = 'default',
  stickyFirst = false,
  scrollHeight,
  selectedKey,
  keyboardNavigation = false,
  methodHref,
  fill: fillHost = false,
  regionLabel,
  rowHref,
  rowDepth,
  rowEmphasis,
  mobileRow,
  stackBelow,
}: {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  /** When the rows were observed. Omitted for a table of LIVE state read outside the business
   *  clock (a session list): any stamp there would be a fabricated observation (rule 4). */
  caption?: { observedAt: string; note?: string }
  pagination?: Pagination
  sorting?: { id: string; desc: boolean } | null
  onSortingChange?: (s: { id: string; desc: boolean } | null) => void
  labels: TableLabels
  figureLabels?: Partial<FigureLabels>
  where: string
  /** Rendered above the head, inside the panel, sharing its edge. */
  toolbar?: ReactNode
  /** One <tr> of <td>s. Every figure in it goes through <FigureCell> like any other. */
  footer?: ReactNode
  density?: Density
  stickyFirst?: boolean
  scrollHeight?: string
  /** The rowKey of the row whose record is open beside the table (a sheet, the ticket). */
  selectedKey?: string
  /** Roving focus over the rows' primary links (`data-primary`). */
  keyboardNavigation?: boolean
  /** The locale-prefixed /method path (`/${locale}${routes.method}`), as <Figure> takes it. */
  methodHref?: string
  /** Fill the host's height: the rows scroll inside, the head sticks, the page bar stays pinned. */
  fill?: boolean
  /** What this table IS, prefixed to the scroll region's name — two tables on one screen
   *  (the workspace's board and blotter) were two `region` landmarks with one name. */
  regionLabel?: string
  /** The internal href of the record a row opens; undefined for a row that opens nothing. The
   *  caller still renders the row's name as its link (`data-row-link`). */
  rowHref?: (row: T) => string | undefined
  /** 0 for a top-level row, 1 for an umbrella's member, and so on. */
  rowDepth?: (row: T) => number
  /** True for a row drawn at weight 500 (an umbrella). */
  rowEmphasis?: (row: T) => boolean
  /** The row as two lines, for the stacked list under `stackBelow`. */
  mobileRow?: (row: T) => MobileRow
  /** Below this breakpoint the table gives way to the stacked rows. Needs `mobileRow`. */
  stackBelow?: 'sm'
}) {
  const defs: ColumnDef<T>[] = columns.map((c) => ({
    id: c.id,
    header: c.header,
    enableSorting: !!c.sortable,
    accessorFn: (row: T) => c.accessor(row),
    cell: ({ row }) =>
      c.unit !== undefined ? (
        <FigureCell o={c.accessor(row.original)} column={{ unit: c.unit, decimals: c.decimals }} where={`${where}:${c.id}`} labels={figureLabels} />
      ) : (
        (c.accessor(row.original) as ReactNode)
      ),
    meta: { numeric: c.unit !== undefined || ('align' in c && c.align === 'right'), clip: c.clip, hideBelowMd: c.hideBelowMd },
  }))

  const sortingState: SortingState = sorting ? [{ id: sorting.id, desc: sorting.desc }] : []
  const table = useReactTable({
    data: rows,
    columns: defs,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
    state: { sorting: sortingState },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sortingState) : updater
      onSortingChange?.(next[0] ? { id: next[0].id, desc: next[0].desc } : null)
    },
  })

  const pages = pagination ? Math.max(1, Math.ceil(pagination.total / pagination.pageSize)) : 1

  /* KEYBOARD NAVIGATION (22 Sep 2026, plan v4.1 §1.1 "Keyboard"; WAI-ARIA APG roving
     tabindex). A ten-row blotter is ten Tab stops before the reader reaches anything past
     it. With `keyboardNavigation` the rows' primary links — the cell that names the row,
     marked `data-primary` — are ONE Tab stop: exactly one carries tabIndex 0, ↑ ↓ Home End
     move focus between them, and Enter is the link's own. It is not `role="grid"`: the
     cells stay a table's cells, and a row is still never a link (below).

     The index lives in state and the tabIndex is written in an effect, after render: the
     links are rendered by the caller's cells, not by this component, so the DOM is the only
     place to find them, and React Compiler's rule is that a ref is never read during render
     (this file is `'use no memo'` for TanStack's sake, and keeps the rule anyway). The
     initial index is the selected row's, so Tab lands where the reader already is. */
  const regionRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(() => Math.max(0, selectedKey === undefined ? 0 : rows.findIndex((r) => rowKey(r) === selectedKey)))
  useEffect(() => {
    if (!keyboardNavigation) return
    const links = primaryLinks(regionRef.current)
    const at = Math.min(active, links.length - 1)
    links.forEach((a, i) => {
      a.tabIndex = i === at ? 0 : -1
    })
  }, [keyboardNavigation, active, rows])

  const onRegionKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const links = primaryLinks(e.currentTarget)
    const i = links.findIndex((a) => a === e.target)
    if (i < 0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    const last = links.length - 1
    const next = e.key === 'ArrowDown' ? Math.min(i + 1, last) : e.key === 'ArrowUp' ? Math.max(i - 1, 0) : e.key === 'Home' ? 0 : e.key === 'End' ? last : null
    if (next === null) return
    e.preventDefault()
    setActive(next)
    links[next]?.focus()
  }
  // A click or a Tab into a link moves the roving stop with it, so Shift+Tab out and Tab
  // back returns to the last row the reader was on.
  const onRegionFocus = (e: FocusEvent<HTMLDivElement>) => {
    const target: EventTarget = e.target // React types a focus target as the listener's element; it is the focused descendant
    const i = primaryLinks(e.currentTarget).findIndex((a) => a === target)
    if (i >= 0 && i !== active) setActive(i)
  }

  /* THE WHOLE ROW OPENS (see above): a plain click on the row, outside any control in it, clicks
     the row's own link — so the navigation is the link's (locale, prefetch, history), not a
     second router call. */
  const onRowClick = (e: MouseEvent<HTMLTableRowElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    if (!(e.target instanceof Element) || e.target.closest(OWN_CLICK)) return
    if ((window.getSelection()?.toString() ?? '') !== '') return
    e.currentTarget.querySelector<HTMLAnchorElement>('a[data-row-link], a[data-primary]')?.click()
  }
  const stacked = mobileRow !== undefined && (stackBelow ?? 'sm') === 'sm'

  /* The header popover per provenance column. Thrown at render, naming the table, like
     every other missing-provenance failure in the figure family: a column that claims a
     method must be able to link to it and name its trigger. */
  const fig = { ...DEFAULT_FIGURE_LABELS, ...figureLabels }
  const columnById = new Map(columns.map((c) => [c.id, c]))
  const provenanceOf = (c: Column<T>, alignEnd: boolean): ReactNode => {
    const p = c.provenance
    if (!p) return null
    if (c.sortable) throw new Error(`DataTable ${where}:${c.id}: a sortable column's header is its sort button; column provenance on a sortable column is not supported`)
    if (!methodHref) throw new Error(`DataTable ${where}:${c.id}: a column with provenance needs the table's methodHref (the locale-prefixed /method path) to link its method`)
    if (!labels.columnProvenance) throw new Error(`DataTable ${where}:${c.id}: a column with provenance needs labels.columnProvenance (common.table.columnProvenance) to name its trigger`)
    const parts: string[] = []
    if (c.unit !== undefined) {
      if (!labels.columnPrecision) throw new Error(`DataTable ${where}:${c.id}: a numeric column with provenance needs labels.columnPrecision (common.table.columnPrecision) to state its precision`)
      parts.push(c.unit, fill(labels.columnPrecision, { value: count(c.decimals) }))
    }
    if (p.sourceKind) parts.push(p.sourceKind.toUpperCase())
    if (p.quality) parts.push(`${QUALITY_GLYPH[p.quality]} ${p.quality}`)
    if (p.basis) parts.push(p.basis)
    return (
      <Provenance id={`colprov:${where}:${c.id}`} label={labels.columnProvenance} face={c.header} parts={parts} align={alignEnd ? 'end' : 'start'}>
        {parts.length ? ' · ' : null}
        <a href={`${methodHref}#${p.method}`} className="font-medium text-foreground transition-colors hover:text-muted-foreground">
          {fig.method}&nbsp;↗
        </a>
      </Provenance>
    )
  }

  /* What `.dt td.num/.clip/.stick` used to do, as utilities on the cell. `num` is right-
     aligned and tabular; `clip` truncates rather than letting one long value move every
     column in every other row; `stick` freezes the first column while the rest pans. */
  const cellCls = (numeric?: boolean, clip?: boolean, first?: boolean, hideBelowMd?: boolean) =>
    [
      /* Tabular figures in Geist Sans (AM-W1-1, 24 Sep 2026): mono money was the loudest "AI
         terminal" signal on the page and the reason wide tables overflowed. Right-aligned
         and tabular, the digits still line up. */
      numeric ? 'text-right tabular-nums' : '',
      clip ? 'max-w-[22ch] truncate' : '',
      first && stickyFirst ? 'sticky left-0 z-2 bg-background' : '',
      /* THE SELECTED ROW (22 Sep 2026, plan v4.1 §3.2). The stock row paints
         `data-[state=selected]:bg-muted` (components/ui/table.tsx:72); the frozen first
         cell's own `bg-background` would cover that tint, so it takes the row's state
         through `group/row`. That variant is specificity 0-2-0 against bg-background's
         0-1-0, so it wins whatever order the classes land in — `cn` is not tailwind-merge
         (lib/utils.ts:1) and cannot be relied on to drop the loser. Emitted only when the
         table HAS a selection, so a table without one renders byte-identical rows.

         The selected row is that fill and nothing else: the 2px accent rail on its first
         cell is gone (founder, 24 Sep 2026 — selection is a fill, never a line). */
      first && stickyFirst && selectedKey !== undefined ? 'group-data-[state=selected]/row:bg-muted' : '',
      // Emitted only for a column that asks, so every other table's cells are byte-identical.
      hideBelowMd ? 'max-md:hidden' : '',
    ]
      .filter(Boolean)
      .join(' ') || undefined

  /* FILL (22 Sep 2026, plan v4.1 §1.1; M2 addendum C). A workspace region has a height the
     grid gives it, and the table must spend exactly that: the rows scroll inside the region,
     the head stays on top of them, the page bar stays at the region's foot. So the root
     becomes a flex column at the host's full height, the scroll region takes what is left
     (`min-h-0 flex-1`, and NO maxHeight — the region is the limit, not a guessed length),
     the head is sticky against that scroll region, and the page bar cannot shrink.

     The root draws no border in this mode: a filling table lives inside a Card (the board,
     the blotter) whose edge is already drawn, and a second hairline 1px inside the first is
     a box in a box. Every class string below is chosen by `fill` and only by `fill`: a
     caller that does not pass it renders the markup it rendered before, byte for byte
     (tests/unit/components/app/workspace-kit.test.ts pins it by hash).

     UNBOXED (Round 4 · polish §1.3 and §1.7, 11 Oct 2026). A table that does not fill drew a
     `rounded-lg border` box round rows that already have their own rules — the head rule, a
     hairline under each row — so the box was the second line saying the same thing. It is
     gone: the rows sit on the page's ground and the thead rule is the one line between the
     page header and the first row. To put the first column's words on the page's x and the
     last column's figures on the PageHeader actions' right edge, the outer cells drop their
     stock 8px (`UNBOXED_EDGES`, the plan's §1.7 literally). An earlier `-mx-2` on the root
     stepped the table into the gutter instead, and its head and row rules then ran 8px past
     the section's and the PageHeader's rules on both sides (Wave 1 checker, Settings › People).
     An umbrella's member keeps its 24px indent (data-table.test.ts pins it). Stacked rows
     below 640px use the house list's 12px (`max-sm:-mx-3`). */
  const allWidths = columns.length > 0 && columns.every((c) => c.width !== undefined && !c.width.trim().endsWith('%'))
  const tableCls = [DENSITY[density], allWidths ? 'table-fixed w-auto max-w-full' : '', fillHost ? '' : UNBOXED_EDGES].filter(Boolean).join(' ')
  return (
    <div className={fillHost ? 'flex h-full min-h-0 flex-col' : stacked ? 'max-sm:-mx-3' : undefined}>
      {toolbar}
      {/* The scroll region is focusable and named: a wide table that only a mouse can pan
          is a table a keyboard user cannot read (tests/unit/report/a11y.test.ts holds the
          report to the same rule). A max height is what gives the sticky head something to
          stick to; without one it is a harmless no-op. */}
      <div
        ref={regionRef}
        tabIndex={0}
        role="region"
        aria-label={regionLabel ? `${regionLabel} · ${labels.scrollRegion}` : labels.scrollRegion}
        className={`${fillHost ? 'min-h-0 flex-1 overflow-auto' : 'overflow-auto'}${stacked ? ' max-sm:hidden' : ''}`}
        style={!fillHost && scrollHeight ? { maxHeight: scrollHeight } : undefined}
        onKeyDown={keyboardNavigation ? onRegionKeyDown : undefined}
        onFocus={keyboardNavigation ? onRegionFocus : undefined}
      >
      <Table data-density={density} className={tableCls}>
        <colgroup>
          {columns.map((c) => (
            <col key={c.id} style={c.width ? { width: c.width } : undefined} className={c.hideBelowMd ? 'max-md:hidden' : undefined} />
          ))}
        </colgroup>
        {/* THE GLYPH LEGEND IS GONE (19 Sep 2026, CLAUDE.md rule 1 / ADR-0005).

            It printed `● measured · ◐ derived · ○ estimated · ⊘ unmeasurable` under every
            table in the product — a key you had to learn in order to read a column. That is
            the exact furniture the density change moved: quality now travels in each
            figure's own provenance popover and in <FigureCell>'s `title`, per value, where
            the reader asks rather than decodes. The caption keeps what is true of the WHOLE
            table and cannot be said per cell: when it was observed. `labels.qualityLegend`
            stays in the message bundle for the report, which is printed and has no hover. */}
        {/* NO DATE LINE UNDER A TABLE (Wave 1 quiet pass, 24 Sep 2026; BUILD-SPEC §2.2 item 3).
            The caption still names the table's observation stamp for a screen reader — it is the
            table's accessible description — but it is no longer drawn: a grey date line under
            every table was furniture a sighted reader skipped. A caveat that must be SEEN is a
            visible sentence on the page, not a caption. */}
        {caption ? (
          <TableCaption className={fillHost ? 'sr-only mt-0 px-2 py-2 text-left text-caption' : 'sr-only'}>
            <Stamp iso={caption.observedAt} />
            {caption.note && <> · {caption.note}</>}
          </TableCaption>
        ) : null}
        {/* Sticky against the scroll region above, which is the nearest scrollport. The rule
            under the head is an inset shadow because a collapsed table border does not travel
            with a sticky cell; the cells take the region's panel surface (`--surface-panel`,
            ADR-0010 — a filling table always sits in a workspace panel) so rows never show
            through. */}
        <TableHeader className={fillHost ? 'sticky top-0 z-3 shadow-[inset_0_-1px_0_var(--border)] [&_th]:bg-surface-panel' : undefined}>
          {table.getHeaderGroups().map((hg) => (
            <TableRow key={hg.id} className="hover:bg-transparent">
              {hg.headers.map((h, i) => {
                const numeric = (h.column.columnDef.meta as { numeric?: boolean } | undefined)?.numeric
                const sorted = h.column.getIsSorted()
                const clip = (h.column.columnDef.meta as { clip?: boolean } | undefined)?.clip
                const hideBelowMd = (h.column.columnDef.meta as { hideBelowMd?: boolean } | undefined)?.hideBelowMd
                const own = columnById.get(h.column.id)
                /* A provenance column's header text IS its trigger (24 Sep 2026), so it renders
                   the <Provenance> in place of the text. It is never a sortable column — that
                   throws in provenanceOf — because a button in a button is invalid HTML and
                   axe's `nested-interactive`. Only a provenance column gets the wrapper, so
                   every other header is unchanged. */
                const prov = own ? provenanceOf(own, !!numeric) : null
                const label = h.column.getCanSort() ? (
                      <button
                        type="button"
                        onClick={h.column.getToggleSortingHandler()}
                        aria-label={sorted === 'asc' ? labels.sortDescending : labels.sortAscending}
                        className={`inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 font-[inherit] text-[inherit] transition-colors hover:text-foreground ${numeric ? 'flex-row-reverse' : ''}`}
                      >
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        {/* Always present, always the same width. The arrow used to be
                            appended to the label, so sorting moved the header text. */}
                        <span
                          aria-hidden
                          className={`inline-block w-[0.8em] shrink-0 text-center ${sorted ? 'text-primary' : 'text-muted-foreground'}`}
                        >
                          {sorted === 'asc' ? '↑' : sorted === 'desc' ? '↓' : '↕'}
                        </span>
                      </button>
                    ) : (
                      flexRender(h.column.columnDef.header, h.getContext())
                    )
                return (
                  <TableHead key={h.id} className={cellCls(numeric, clip, i === 0, hideBelowMd)} data-column-provenance={prov ? h.column.id : undefined}>
                    {prov ? (
                      <span className="prov-anchor inline-flex items-center">{prov}</span>
                    ) : (
                      label
                    )}
                  </TableHead>
                )
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {/* THE ROW IS A SURFACE, NOT A CONTROL (v3, 21 Sep 2026). The row's own hover fill
              says the whole row is openable — without the row being interactive (no
              underline on the cell that names it since 24 Sep 2026). That
              distinction is the design: sixteen of these tables already carry a form or a
              submit button in their last column, and `desk/pipeline` carries both an action
              column and a row link today. Wrapping the row in a link, or hanging an ::after
              overlay off it, swallows those controls and trips axe's `nested-interactive`.
              A cell may be interactive; a row may not. */}
          {rows.length ? (
            table.getRowModel().rows.map((r) => {
              const key = rowKey(r.original)
              /* `aria-current`, not `aria-selected`: the latter is only valid on a row of a
                 `role="grid"`/`treegrid`, which this table deliberately is not. "Current" is
                 also the truer word — this is the record open beside the table. */
              const selected = selectedKey !== undefined && key === selectedKey
              const href = rowHref?.(r.original)
              const depth = rowDepth?.(r.original) ?? 0
              const emphasis = rowEmphasis?.(r.original) ?? false
              return (
              <TableRow
                key={key}
                className={`group/row${href ? ' cursor-pointer' : ''}${emphasis ? ' font-medium' : ''}`}
                data-state={selected ? 'selected' : undefined}
                aria-current={selected ? 'true' : undefined}
                data-row-href={href}
                data-depth={depth > 0 ? depth : undefined}
                data-emphasis={emphasis ? '' : undefined}
                onClick={href ? onRowClick : undefined}
              >
                {r.getVisibleCells().map((cell, i) => {
                  const meta = cell.column.columnDef.meta as { numeric?: boolean; clip?: boolean; hideBelowMd?: boolean } | undefined
                  const raw = meta?.clip ? cell.getValue() : undefined
                  return (
                    <TableCell
                      key={cell.id}
                      className={cellCls(meta?.numeric, meta?.clip, i === 0, meta?.hideBelowMd)}
                      title={typeof raw === 'string' ? raw : undefined}
                      style={i === 0 ? depthPad(depth, fillHost ? '0.5rem' : undefined) : undefined}
                    >
                      {/* CALLED, not flexRender'd. `defs` is rebuilt every render (this file is
                          'use no memo'), so each `cell` is a new arrow; flexRender mounts a
                          function as a COMPONENT, and a new component type on every render
                          remounts every cell — the focused row link included. Any state change
                          (the roving index itself) dropped focus to <body> (22 Sep 2026, the
                          a11y journey). Called as a function, the cell's elements keep their
                          types and React reconciles them in place. */}
                      {(cell.column.columnDef.cell as (ctx: ReturnType<typeof cell.getContext>) => ReactNode)(cell.getContext())}
                    </TableCell>
                  )
                })}
              </TableRow>
              )
            })
          ) : (
            <TableRow className="border-0 hover:bg-transparent">
              <TableCell colSpan={columns.length} className="py-8 text-center text-muted-foreground">
                {labels.empty}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
        {footer ? <tfoot>{footer}</tfoot> : null}
      </Table>
      </div>
      {stacked ? (
        <div role="list" data-stacked-rows="" aria-label={regionLabel} className="sm:hidden">
          {rows.length ? (
            rows.map((row) => {
              const m = mobileRow(row)
              const href = rowHref?.(row)
              const depth = rowDepth?.(row) ?? 0
              const body = (
                <>
                  <ItemHeader className="min-w-0">
                    <ItemTitle className="min-w-0">{m.title}</ItemTitle>
                    {m.chip ?? null}
                  </ItemHeader>
                  {m.meta ? <ItemDescription className="m-0 line-clamp-2 text-footnote">{m.meta}</ItemDescription> : null}
                </>
              )
              const data = {
                'data-stacked-row': rowKey(row),
                'data-depth': depth > 0 ? depth : undefined,
                'data-emphasis': rowEmphasis?.(row) ? '' : undefined,
              }
              return href ? (
                <div key={rowKey(row)} role="listitem" className={STACK_ROW} {...data}>
                  <Item asChild size="sm" className={`rounded-none border-0 hover:bg-muted ${STACK_FOCUS}`} style={depthPad(depth, '0.75rem')}>
                    <Link href={href} className="plain">
                      {body}
                    </Link>
                  </Item>
                </div>
              ) : (
                <Item key={rowKey(row)} role="listitem" size="sm" className={STACK_ROW} style={depthPad(depth, '0.75rem')} {...data}>
                  {body}
                </Item>
              )
            })
          ) : (
            <p className="m-0 px-3 py-8 text-center text-muted-foreground">{labels.empty}</p>
          )}
        </div>
      ) : null}
      {/* A filling table (a workspace region) spends no line on one page of rows: "Page 1 of
          1" with two disabled buttons was a third of the blotter's height at 1440×810. The
          caption's stamp still dates the table. */}
      {pagination && !(fillHost && pages <= 1) && (
        <div className={fillHost ? 'flex shrink-0 items-center justify-between border-t px-3 py-1.5 text-footnote text-muted-foreground' : `flex items-center justify-between border-t py-2 text-footnote text-muted-foreground${stacked ? ' max-sm:px-3' : ''}`}>
          <span>{fill(labels.rowsShown, { shown: count(rows.length), total: count(pagination.total) })}</span>
          <span className="flex items-center gap-3">
            <span>{fill(labels.page, { page: count(pagination.page), pages: count(pages) })}</span>
            {pagination.baseHref !== undefined ? (
              <>
                {pagination.page <= 1 ? (
                  <span aria-disabled="true" className={PAGE_DEAD}>{labels.previous}</span>
                ) : (
                  <Link href={pageHref(pagination.baseHref, pagination.page - 1)} scroll={false} rel="prev" className={PAGE_LINK}>
                    {labels.previous}
                  </Link>
                )}
                {pagination.page >= pages ? (
                  <span aria-disabled="true" className={PAGE_DEAD}>{labels.next}</span>
                ) : (
                  <Link href={pageHref(pagination.baseHref, pagination.page + 1)} scroll={false} rel="next" className={PAGE_LINK}>
                    {labels.next}
                  </Link>
                )}
              </>
            ) : (
              <>
                <button type="button" disabled={pagination.page <= 1} onClick={() => pagination.onPageChange?.(pagination.page - 1)} className={PAGE_BTN}>
                  {labels.previous}
                </button>
                <button type="button" disabled={pagination.page >= pages} onClick={() => pagination.onPageChange?.(pagination.page + 1)} className={PAGE_BTN}>
                  {labels.next}
                </button>
              </>
            )}
          </span>
        </div>
      )}
    </div>
  )
}
