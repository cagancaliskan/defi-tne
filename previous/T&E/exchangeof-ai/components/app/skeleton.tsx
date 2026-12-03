/* <GhostTable> / <GhostRecord> — the L state for one region, not one route (plan v4.1 §3.2,
   22 Sep 2026).

   The market workspace fetches only the active blotter tab and opens a record in a sheet,
   each under its own keyed <Suspense> (plan §1.1: an unkeyed nested boundary never re-shows
   its fallback on `?tab=`). A route's loading.tsx cannot be that fallback — it covers the
   whole segment — so the region needs a ghost of its own, shaped like what replaces it:

     <GhostTable>   the <DataTable> panel: optional toolbar row, the head, `rows` body rows,
                    the page bar. Row height is DataTable's default `h-10`.
     <GhostRecord>  a sheet body: label-over-value pairs in `cols` columns.

   THE FOUR GHOST RULES (tests/perimeter/loading-states.test.ts:107-122) hold here even
   though that test walks loading.tsx files only, because a loading.tsx may render these:
   not async; no data, session or action import; no <Figure>/<FigureCell>/<Money>/<Rate>/
   <Stamp>; motion is `.shimmer` (app/globals.css — collapsed by the prefers-reduced-motion
   block), never a bare `animate-*`. That is also why this is not shadcn's
   components/ui/skeleton.tsx: it ships `animate-pulse`.

   The only glyph is the em dash, in the slot where a count would be — it is what an empty
   slot shows for real. `aria-hidden` + `aria-busy`: bars are decoration, and a screen reader
   announcing them tells the reader nothing. No copy, so no messages, identical in both
   locales. Server component; no hooks.

   Distinct from app/[locale]/(customer)/market/_components/skeleton.tsx, whose static
   GhostTable/GhostRecord draw the route-level L state the market's loading.tsx files use;
   those stay until that area's pages move to these. */

const bar = 'shimmer rounded-sm'

/** The <DataTable> panel while its rows are in flight. */
export function GhostTable({ rows = 6, cols = 5, toolbar = false }: { rows?: number; cols?: number; toolbar?: boolean }) {
  const cells = Array.from({ length: Math.max(1, cols) }, (_, j) => j)
  return (
    <div data-ghost="table" aria-busy="true" aria-hidden="true" className="overflow-hidden rounded-lg border">
      {toolbar ? (
        <div className="flex min-h-[calc(36px+10px)] flex-wrap items-center gap-2 border-b border-border px-3.5 py-2.5">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className={`${bar} h-7 w-[84px]`} />
          ))}
        </div>
      ) : null}
      <div className="flex h-10 items-center gap-4 border-b px-2">
        {cells.map((j) => (
          <div key={j} className={`${bar} h-2.5 flex-1 opacity-70`} />
        ))}
      </div>
      {Array.from({ length: Math.max(1, rows) }, (_, i) => (
        <div key={i} className="flex h-10 items-center gap-4 border-b px-2 last:border-b-0">
          {cells.map((j) => (
            // The first cell names the row and is the widest; the rest are values.
            <div key={j} className={`${bar} h-3 ${j === 0 ? 'flex-[1.6]' : 'flex-1'}`} />
          ))}
        </div>
      ))}
      <div className="flex items-center justify-between border-t px-4 py-2 text-footnote tabular-nums text-muted-foreground">
        <span>—</span>
        <div className={`${bar} h-8 w-[140px]`} />
      </div>
    </div>
  )
}

/** A record's body — label over value, `cols` to a row — while a sheet's content loads. */
export function GhostRecord({ rows = 6, cols = 2 }: { rows?: number; cols?: 1 | 2 | 3 | 4 }) {
  const at = { 1: '', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-4' }[cols]
  return (
    <div data-ghost="record" aria-busy="true" aria-hidden="true" className={`grid grid-cols-1 gap-x-6 gap-y-4 ${at}`.trim()}>
      {Array.from({ length: Math.max(1, rows) }, (_, i) => (
        <div key={i} className="flex flex-col gap-1.5">
          <div className={`${bar} h-2.5 w-[45%] opacity-70`} />
          <div className={`${bar} h-4 w-[75%]`} />
        </div>
      ))}
    </div>
  )
}
