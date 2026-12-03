/* <StatTile> — a label over a measured value, REBUILT TO `efferd/efferd-dashboard-2`'s
   stat cell (founder B5/B7, 19 Sep 2026).

   The shape is `efferd-dashboard-2-utils/stats.tsx`, down to the class strings: a
   `CardHeader` with a `font-normal text-xs tracking-wide` label, a `CardContent` with the
   value, and a `CardFooter` at `text-xs` carrying the delta and one line of context. What
   that file hardcodes — `847`, `$18,290`, `3.1` — is what this one takes as props, because
   the founder's rule for an installed component is "real data in" and nothing else.

   THE VALUE IS A ReactNode, never a string: rule 1 has no exception for a card, so the
   caller passes a `<Figure>`, which now renders as plain inherited text and therefore takes
   this card's typography rather than bringing its own.

   `delta` is a `<BadgeDelta>` with a string the caller already formatted through fmt-v0 —
   efferd's own `<DeltaValue>` runs `toFixed`, which `lint:fmt` bans on any of our paths and
   which would be a float doing arithmetic on money. Direction colour is the theme's
   `--up`/`--down`/`--flat` (ADR-0008, 22 Sep 2026), painted by badge-delta's compound
   variants; the caller takes `direction` from `directionOf()` (lib/fmt/direction.ts) at the
   precision it printed `value` at, so the arrow cannot contradict the number. The tile
   stamps `data-direction="up|down|flat"` on the badge: it is what the e2e direction gate
   reads, and — because `--flat` is `--muted-foreground` byte for byte — the only way a flat
   delta can be told from muted text on the rendered page.

   Use it inside <CellGrid> (components/app/panel.tsx) for the hairline grid, or on its own
   where a page wants a bounded card.

   WAVE 2, 20 Sep 2026. The `px-4` that every slot below carried is gone: it restated the
   shadcn Card's own `--card-spacing`, and a restated default is a second place for a value
   to live. `<Cell>` now imports efferd's `DashboardCard` rather than pasting its classes.

   ONE THING FROM efferd WE CANNOT TAKE. Its `stats.tsx` puts the value in
   `<p className="font-semibold text-2xl tabular-nums">`. `<Figure>` renders `<div>`s, and
   a div inside a p is invalid — the browser closes the paragraph early and the card falls
   apart. So the value slot stays a CardContent and the same 24px/600 comes from `.kpi`,
   which is set to efferd's `text-2xl`/`font-semibold` exactly. Same pixels, legal markup. */
import type { ReactNode } from 'react'

import { BadgeDelta } from '@/components/ui/badge-delta'
import { CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { DIRECTION_ATTR, type Direction } from '@/lib/fmt/direction'
import { Cell, CellGrid } from './panel'

export type Delta = {
  /** Already formatted — "+20.1%", "−1.9%". Never a number. */
  value: string
  /** `directionOf(diff, decimals)` at the precision `value` was printed at. */
  direction: Direction
}

export function StatTile({
  label,
  children,
  note,
  delta,
  className = '',
}: {
  label: ReactNode
  /** The value: a <Figure>, <Money>, <Rate> or <StateChip>. Never a bare number. */
  children: ReactNode
  /** One line under the value — a comparison, a basis, a caveat. */
  note?: ReactNode
  delta?: Delta
  className?: string
}) {
  return (
    <Cell className={className} data-stat-tile>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-caption font-normal tracking-wide">{label}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-row items-center gap-2">{children}</CardContent>
      {delta || note ? (
        /* `rounded-none bg-background` is efferd's own override: the newer shadcn Card
           gives its footer a muted surface and a bottom radius, and inside a hairline grid
           both are wrong — the cell has no corners and no second surface. Measured against
           /dev/reference, not guessed. */
        <CardFooter className="mt-auto flex-wrap gap-x-2 gap-y-1 rounded-none bg-background text-caption">
          {delta ? <BadgeDelta variant="solid" deltaType={delta.direction} value={delta.value} data-direction={DIRECTION_ATTR[delta.direction]} /> : null}
          {note ? <span className="text-muted-foreground">{note}</span> : null}
        </CardFooter>
      ) : null}
    </Cell>
  )
}

/** The strip. `cols` is the count at `lg`, two at `md`, one below — and it is the hairline
 *  grid, so four tiles read as one instrument rather than as four boxes. */
export function StatStrip({
  cols = 4,
  children,
  className = '',
}: {
  cols?: 2 | 3 | 4 | 5
  children: ReactNode
  className?: string
}) {
  return (
    <CellGrid cols={cols} className={className}>
      {children}
    </CellGrid>
  )
}
