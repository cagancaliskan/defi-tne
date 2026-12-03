/* The Register's ghost frame — the L state, product.md §0.

   Eleven `loading.tsx` files in this area each drew their own dashed boxes, and none of them
   was the shape of the page it stood in front of: three of them were a bare
   <PageSkeleton rows={n}> for a page that is a chart plus two tables, and every one of them
   used `.wrap` while the page it preceded now renders in `.wrap-wide`, so the measure jumped
   the moment the data arrived.

   These are the pieces of the real page — the header band and its closing rule, a section
   rule, a <StatTile>'s left rule, a <Panel>'s header bar, a table's head and rows — with
   nothing in them. Static by construction: no animation, no shimmer, no figure component and
   no number. The `—` is the same em dash `lib/fmt/fmt-v0` writes into an unfilled slot, in
   tabular figures.

   Every consumer is a `loading.tsx`, which tests/perimeter/loading-states.test.ts holds to
   being non-async, data-source-free, figure-free and motion-free. Nothing here imports a
   query, a session or a figure component, so that stays true through this module. */
import type { ReactNode } from 'react'

const DASH = 'border-dashed border-border'

/** The <PageHeader> band: the h1 slot and the rule that closes it. No intro line by default
 *  since the quiet pass (Wave 1, 24 Sep 2026): the pages it stands in front of have none;
 *  the few that keep one instruction pass `lede`. */
export function GhostHeader({ lede = false }: { lede?: boolean }) {
  return (
    <div className="mb-6 border-b border-border pb-4">
      <div className="h-[26px] w-[30%] max-w-[240px] border-b border-border" />
      {lede ? <div className="mt-3 h-[12px] w-[52%] max-w-[560px] border-b border-border" /> : null}
    </div>
  )
}

/** A <Section>'s heading and its rule. */
export function GhostRule() {
  return (
    <div className="mb-3 border-b border-border pb-1.5">
      <div className="h-[14px] w-[26%] max-w-[190px] border-b border-border" />
    </div>
  )
}

/** One <StatTile>: the left rule, the label, the value slot. */
export function GhostTile() {
  return (
    <div className="border-l border-border pr-3 pl-3">
      <span className="block h-[10px] w-[70%] max-w-[140px] border-b border-border" />
      <span className="mt-2 block h-[22px] w-[60%] max-w-[110px] text-footnote tabular-nums text-muted-foreground">
        —
      </span>
    </div>
  )
}

const AT: Record<number, string> = { 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-4' }

/** A <StatStrip>: the tiles' left rules line up into a ruled row. */
export function GhostStrip({ cols = 3, className = '' }: { cols?: 2 | 3 | 4; className?: string }) {
  return (
    <div className={`grid grid-cols-2 gap-y-5 ${AT[cols]} ${className}`.trim()}>
      {Array.from({ length: cols }, (_, i) => (
        <GhostTile key={i} />
      ))}
    </div>
  )
}

/** A <Panel>: the header bar, then the body. */
export function GhostPanel({ bar = true, children, className = '' }: { bar?: boolean; children?: ReactNode; className?: string }) {
  return (
    <div className={`r border ${DASH} ${className}`.trim()}>
      {bar ? (
        <div className={`border-b ${DASH} px-3 py-2`}>
          <div className="h-[12px] w-[34%] max-w-[220px] border-b border-border" />
        </div>
      ) : null}
      {children ? <div className="p-3">{children}</div> : null}
    </div>
  )
}

/** The area a chart will occupy. */
export function GhostChart({ className = '' }: { className?: string }) {
  return <div className={`min-h-[200px] border ${DASH} ${className}`.trim()} />
}

/** A table: an optional toolbar bar, the head rule, then rows of the real row height. */
export function GhostTable({ rows = 6, toolbar = false, className = '' }: { rows?: number; toolbar?: boolean; className?: string }) {
  return (
    <div className={`r border ${DASH} ${className}`.trim()}>
      {toolbar ? (
        <div className={`flex min-h-[calc(36px+10px)] items-center gap-2 border-b ${DASH} px-3.5`}>
          <div className="h-[10px] w-[14%] max-w-[110px] border-b border-border" />
        </div>
      ) : null}
      <div className={`flex items-center justify-between gap-6 border-b ${DASH} px-3.5 py-2.5`}>
        <div className="h-[10px] w-[30%] max-w-[240px] border-b border-border" />
        <div className="h-[10px] w-[16%] max-w-[120px] border-b border-border" />
      </div>
      {Array.from({ length: Math.max(1, rows) }, (_, i) => (
        <div key={i} className="flex h-10 items-center justify-between gap-6 border-b border-border px-3.5 last:border-b-0">
          <span className="h-[10px] max-w-[46%] flex-1 border-b border-border" />
          <span className="text-footnote tabular-nums text-muted-foreground">—</span>
        </div>
      ))}
    </div>
  )
}
