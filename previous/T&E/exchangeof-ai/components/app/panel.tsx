/* <Panel>, <Section>, <CellGrid>, <Cell> — the four containers the whole product is
   built out of. 99 files render a <Panel>, 51 a <Section>.

   WAVE 2 OF v2, 20 Sep 2026. These stopped REIMPLEMENTING the components they were
   modelled on and started IMPORTING them. The 19 Sep reskin matched
   `efferd/efferd-dashboard-2` by measuring it and copying the numbers out; measurement
   drifts the first time the component is updated, and a copy cannot inherit a fix. What
   was copied:

     · `Cell` pasted `rounded-none bg-background shadow-none ring-0`, which is the whole
       body of efferd's `DashboardCard`. It imports it now.
     · `Cell` and `Panel` both set `gap-4 py-4`, and every header and body set `px-4`.
       All four are the shadcn Card's OWN defaults, spelled `--card-spacing`. Re-stating a
       default is not a decision, it is a second place for the value to live — deleted.
     · the header hand-rolled `flex flex-row items-center justify-between` to put actions
       opposite the title. `CardHeader` already does that, given a `CardAction`: it
       switches to `grid-cols-[1fr_auto]` when one is present. Deleted; the slot is used.

   None of it changes what is drawn. It changes where the value comes from. */
import { Children, cloneElement, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react'

import { Card, CardAction, CardContent, CardHeader } from '@/components/ui/card'
import { DashboardCard } from '@/components/ui/efferd-dashboard-2-utils/dashboard-card'
import { cn } from '@/lib/utils'

export function Panel({
  title,
  /** Rendered at the right of the header: a count, a stamp, an action. */
  actions,
  children,
  flush,
  interactive,
  className = '',
  id,
  /** h3 when the panel is nested inside another titled section, so the outline stays true. */
  titleAs: Title = 'h2',
}: {
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  flush?: boolean
  interactive?: boolean
  className?: string
  id?: string
  titleAs?: 'h2' | 'h3'
}) {
  /* THE <section> IS THE REGION, THE <Card> IS ITS SURFACE.

     `<Panel>` was a `<section class="pnl">`; shadcn's `Card` is a `<div>` and takes no `as`
     or `asChild`, so making the Card the outer element silently turned every titled region
     in the product into an unlabelled div. That is a document-outline change, not a styling
     one — e2e/journeys/rfq.spec.ts found it by looking for `section` with a heading, which
     is exactly what a reader's screen reader does.

     So the section wraps the card. It draws nothing (a block box the card fills) and edits
     nothing installed, and the heading inside names it.

     NO `.catalog` HERE, deliberately. A panel is where the product's own prose lives, and
     the 68ch clamp and the 15px section heading are wanted. `.catalog` is for the cells
     and charts that carry an installed component's own typography. */
  return (
    <section id={id}>
      <Card className={cn(interactive && 'transition-colors hover:bg-accent/50', className)}>
        {(title || actions) && (
          <CardHeader>
            {title ? <Title className="text-callout font-medium">{title}</Title> : null}
            {actions ? <CardAction className="flex shrink-0 items-center gap-2">{actions}</CardAction> : null}
          </CardHeader>
        )}
        <CardContent className={flush ? 'px-0' : ''}>{children}</CardContent>
      </Card>
    </section>
  )
}

/* THE HAIRLINE GRID — `efferd-dashboard-2-utils/dashboard.tsx`, line for line.

   `gap-px bg-border p-px` paints the grid's background with the border colour and leaves a
   one-pixel gap between cells, so neighbouring cells share a hairline instead of each
   drawing its own box with a gutter between. It is the single detail that makes that
   dashboard read as one instrument rather than as a tray of cards, and it is why the
   founder pointed at it.

   This one cannot be imported: efferd writes the classes inline in its `Dashboard()`
   composition root and exports no grid. The string below is that string, and `cols` — the
   count at `lg`, two at `md`, one below — is the only thing added.

   NO GREY CELL (Wave 0 T22, 24 Sep 2026). The hairline is the grid's own background showing
   through, so every place no cell covers shows it too: three tiles in a four-column row left
   a grey block where the fourth would be (a commitment, 3 in 4; the desk's measured strip,
   2 in 3; compliance, 10 in 4; settings › organisation, 1 in 2). Callers draw a tile only
   when it has a value, so the count is only known here. The grid counts what it was given —
   a `<Cell span>` counts its span, and a cell that spans the caller's whole row stays a
   whole row — and picks the `lg` columns so that no row is left short:
     · fewer than `cols` → exactly that many columns;
     · otherwise `cols`, then `cols + 1` (at most five), then `cols − 1` (at least two): the
       first that packs every row full;
     · failing all three, `cols`, and a blank cell in each hole — the cells' own surface,
       `aria-hidden`, drawn at `lg` only.
   `md` is two columns and ignores spans (they are `lg:` classes), so its only possible hole
   is the last cell of an odd count: one blank, drawn at `md` only. Nothing empty is drawn. */
type Cols = 2 | 3 | 4 | 5
type Track = 1 | Cols
type CellSpan = 1 | 2 | 3 | 4 | 5

const LG_COLS: Record<Track, string> = { 1: 'lg:grid-cols-1', 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5' }

/** One entry per grid item: arrays flattened, `null` / `false` dropped, fragments opened (a
 *  fragment's cells are grid items too). Keys are re-prefixed so two opened fragments cannot
 *  collide. */
function gridItems(children: ReactNode, prefix = ''): ReactNode[] {
  return Children.toArray(children).flatMap((child) => {
    if (isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment) return gridItems(child.props.children, `${prefix}${String(child.key)}/`)
    return [prefix && isValidElement(child) ? cloneElement(child, { key: `${prefix}${String(child.key)}` }) : child]
  })
}

const isCell = (node: ReactNode): node is ReactElement<{ span?: CellSpan }> => isValidElement(node) && node.type === Cell

/** CSS grid auto-placement without `dense`: a cell that does not fit what is left of a row
 *  starts the next one and leaves the rest of that row empty. Returns the empty run in front
 *  of each item, and after the last (index `spans.length`). Every span is already ≤ `n`. */
function holesAt(spans: readonly number[], n: number): number[] {
  const holes = new Array<number>(spans.length + 1).fill(0)
  let used = 0
  spans.forEach((s, i) => {
    if (used > 0 && used + s > n) {
      holes[i] = n - used
      used = 0
    }
    used = (used + s) % n
  })
  holes[spans.length] = used > 0 ? n - used : 0
  return holes
}

function layout(declared: readonly number[], cols: Cols): { lg: Track; spans: number[]; holes: number[] } {
  const at = (n: number) => declared.map((s) => (s >= cols ? n : Math.min(s, n)))
  const total = at(cols).reduce((a, b) => a + b, 0)
  if (total < cols) return { lg: total as Track, spans: at(total), holes: holesAt(at(total), total) }
  for (const n of [cols, cols + 1, cols - 1].filter((c): c is Cols => c >= 2 && c <= 5)) {
    const spans = at(n)
    const holes = holesAt(spans, n)
    if (holes.every((h) => h === 0)) return { lg: n, spans, holes }
  }
  const spans = at(cols)
  return { lg: cols, spans, holes: holesAt(spans, cols) }
}

export function CellGrid({
  cols = 4,
  children,
  className = '',
}: {
  cols?: Cols
  children: ReactNode
  className?: string
}) {
  const items = gridItems(children)
  // An empty grid is `p-px` of border colour: a grey line with nothing in it. Draw nothing.
  if (items.length === 0) return null
  const declared = items.map((item) => (isCell(item) ? (item.props.span ?? 1) : 1))
  const { lg, spans, holes } = layout(declared, cols)
  const blank = (key: string, at: 'lg' | 'md') => (
    <div key={key} aria-hidden data-cell-filler={at} className={at === 'lg' ? 'hidden bg-background lg:block' : 'hidden bg-background md:block lg:hidden'} />
  )
  const drawn: ReactNode[] = []
  items.forEach((item, i) => {
    for (let k = 0; k < holes[i]!; k++) drawn.push(blank(`fill-${i}-${k}`, 'lg'))
    drawn.push(isCell(item) && spans[i] !== declared[i] ? cloneElement(item, { span: spans[i] as CellSpan }) : item)
  })
  for (let k = 0; k < holes[items.length]!; k++) drawn.push(blank(`fill-end-${k}`, 'lg'))
  if (items.length > 1 && items.length % 2 === 1) drawn.push(blank('fill-md', 'md'))
  return <div className={cn('grid grid-cols-1 gap-px bg-border p-px', items.length > 1 && 'md:grid-cols-2', LG_COLS[lg], className)}>{drawn}</div>
}

/** One cell of that grid — efferd's own `DashboardCard`, which is a shadcn Card with its
 *  corners, its lift and its own surface removed, because the grid owns all three.
 *  `span` widens a cell across the grid at `lg`; a span that covers the whole of `cols` is a
 *  whole row, and `<CellGrid>` re-spans it (up to five) when it changes the column count.
 *
 *  `.catalog` is here and not on `<Panel>`: a cell holds a stat, a chart or a table from
 *  the catalog, and those bring their own type scale. See the block in app/globals.css. */
export function Cell({
  span = 1,
  className = '',
  children,
  ...data
}: {
  span?: CellSpan
  className?: string
  children: ReactNode
  /* `data-*` markers pass through to the card (`data-stat-tile`, Wave 1): TypeScript does not
     type-check hyphenated JSX attributes, so without this they would be accepted and dropped. */
} & { [k: `data-${string}`]: string | boolean | undefined }) {
  const at = { 1: '', 2: 'lg:col-span-2', 3: 'lg:col-span-3', 4: 'lg:col-span-4', 5: 'lg:col-span-5' }[span]
  return (
    <DashboardCard {...data} className={cn('catalog', at, className)}>
      {children}
    </DashboardCard>
  )
}

/* A titled region of a page that is not boxed — the panel's sibling for prose and for a
   grid of panels. */
export function Section({
  title,
  lede,
  actions,
  children,
  id,
  className = '',
}: {
  title: ReactNode
  lede?: ReactNode
  actions?: ReactNode
  children: ReactNode
  id?: string
  className?: string
}) {
  return (
    <section id={id} className={cn('mb-7', className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b pb-1.5">
        <h2>{title}</h2>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      {lede ? <p className="mt-0 mb-3 text-muted-foreground">{lede}</p> : null}
      {children}
    </section>
  )
}
