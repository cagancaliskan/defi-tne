/* The L-state vocabulary for the market area (product.md §0 "L").

   Every `loading.tsx` under /market and /signatures used to draw its own ghost frame, and
   none of them drew the header band — so the page JUMPED when the real <PageHeader> and its
   rule arrived. These four pieces mirror what wave C actually renders: the header band, the
   panel with its header bar, the toolbar row above a table, and a table's head + rows.

   Static by construction and by the perimeter test (tests/perimeter/loading-states.test.ts):
   nothing here is async, nothing imports a query, nothing renders a <Figure>, a <Stamp> or a
   number, and there is no animation — the motion rule is hover and focus only. The em dash
   is the one glyph a skeleton may show, because it is what an empty slot shows for real. */
import type { ReactNode } from 'react'

import { Card, CardContent, CardHeader } from '@/components/ui/card'

/** The <PageHeader> band: title, lede, and the rule that closes it. */
export function GhostHeader({ lede = true, action = false }: { lede?: boolean; action?: boolean }) {
  return (
    <div className="mb-6 border-b border-border pb-4">
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0 flex-1">
          <div className="h-[24px] w-[42%] max-w-[300px] border-b border-border" />
          {lede ? <div className="mt-3 h-[10px] w-[70%] max-w-[560px] border-b border-border" /> : null}
        </div>
        {action ? <div className="r h-[28px] w-[130px] shrink-0 border border-dashed border-border" /> : null}
      </div>
    </div>
  )
}

/** A <Panel> (a shadcn Card): the header bar, then the body. */
export function GhostPanel({ children, bar = true, className = '' }: { children?: ReactNode; bar?: boolean; className?: string }) {
  return (
    <Card className={className}>
      {bar ? (
        <CardHeader>
          <div className="h-[10px] w-[160px] border-b border-border" />
        </CardHeader>
      ) : null}
      <CardContent>{children}</CardContent>
    </Card>
  )
}

/** A stack of label-over-value rows: the shape of a fact record. */
export function GhostRecord({ rows = 6, cols = 3 }: { rows?: number; cols?: 2 | 3 | 4 }) {
  const at = { 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-4' }[cols]
  return (
    <div className={`grid grid-cols-1 gap-x-6 gap-y-3 ${at}`}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex flex-col gap-1">
          <div className="h-[9px] w-[55%] border-b border-border" />
          <div className="h-[12px] w-[80%] border-b border-border" />
        </div>
      ))}
    </div>
  )
}

/** A <StatStrip>: n tiles, each a rule down the left edge with a label over a value. */
export function GhostStrip({ tiles = 4 }: { tiles?: number }) {
  return (
    <div className="grid grid-cols-2 gap-y-5 md:grid-cols-4">
      {Array.from({ length: tiles }, (_, i) => (
        <div key={i} className="border-l border-border pr-3 pl-3">
          <div className="mb-2 h-[9px] w-[70%] border-b border-border" />
          <div className="h-[22px] w-[80%] border border-dashed border-border" />
        </div>
      ))}
    </div>
  )
}

/** A toolbar and a table: the shape every board in the area now renders — unboxed, since the rows
 *  carry their own rules (Round 4 · polish §1.3). */
export function GhostTable({ rows = 6, cols = 5, toolbar = false }: { rows?: number; cols?: number; toolbar?: boolean }) {
  return (
    <div>
      {toolbar ? (
        <div className="flex min-h-[calc(36px+10px)] flex-wrap items-center gap-2 border-b border-border px-0 py-2.5">
          <div className="h-[9px] w-[60px] border-b border-border" />
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="r h-9 w-[84px] border border-dashed border-border" />
          ))}
        </div>
      ) : null}
      <div className="flex items-center gap-3.5 border-b border-border px-0 py-2.5">
        {Array.from({ length: cols }, (_, i) => (
          <div key={i} className="h-[9px] flex-1 border-b border-border" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-10 items-center gap-3.5 px-0 odd:bg-muted">
          {Array.from({ length: cols }, (_, j) => (
            <div key={j} className="h-[10px] flex-1 border-b border-border" />
          ))}
        </div>
      ))}
      <div className="px-0 py-[10px] text-caption tabular-nums text-muted-foreground">—</div>
    </div>
  )
}
