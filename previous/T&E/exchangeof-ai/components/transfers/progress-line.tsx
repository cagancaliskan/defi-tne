/* <ProgressLine> — where one transfer stands, in seven words (DESIGN-DIRECTION T3 item 2,
   §0.3; AM-W2-11; BUILD-SPEC §3.5).

     On offer · Buyer found · Waiting for provider · Provider approved · Delivered · Paid to seller · Complete

   Built from the record's CURRENT states (the row is the truth, the history its record — Wave 0
   T4) and the furthest rung its history reached, the same reading `spineStates` (lib/chain.ts)
   makes for the old chain strip:
     · a station behind the furthest reached is done (foreground), the furthest is current (the
       `--accent-ui` fill, `aria-current="step"`), the rest are ahead (muted);
     · an EXIT is not a station on the way somewhere: the line stops at a filled station that
       holds the exit word (withdrawn, expired, refused, the provider could not deliver,
       refunded, rejected) and draws nothing after it;
     · a draft or an offer still in its checks has reached no station: every station is ahead.

   No links (a station is not a place to go), no ✓, no numbers in boxes, no chevrons (a chevron
   reads as a breadcrumb, §0.3): between two stations an 8px neutral hairline, which is
   structure and marks nothing (the timeline connector's twin, tests/perimeter/
   no-underlines.test.ts LINE_ALLOWANCES — this file's row is added at the W2 closing gate).
   It fits on one line at 640px of content; below that it collapses to one sentence, "Step 3 of
   7: Waiting for provider · Next: Provider approved". Both are in the DOM; `[data-progress]`
   carries the current station's code for the journeys.

   Server component: no hooks. Reused by the desk and provider sheets in Wave 5. */
import { cn } from '@/lib/utils'

/** The seven stations, as the codes the rows carry: the listing's `listed`, then the slice's
 *  happy path (docs/design/lifecycle.md). */
export const PROGRESS = ['listed', 'matched', 'consent_requested', 'consented', 'executed', 'settled', 'printed'] as const
export type ProgressCode = (typeof PROGRESS)[number]

/** Where a transfer can stop that is not a station. */
const SLICE_EXITS = ['withdrawn', 'expired', 'refused', 'failed_execution', 'refunded']
const LISTING_EXITS = ['withdrawn', 'expired', 'rejected']

export type ProgressStation = { key: string; state: 'done' | 'current' | 'ahead' | 'exit'; lane: 'progress' | 'slice' | 'listing' }

/** The stations for one record. `listing` / `slice` are the states read off the rows (either
 *  may be unknown to this reader); `reached` are the states its history reached, in any order. */
export function progressOf(p: { listing: string | null; slice: string | null; reached?: readonly string[] }): ProgressStation[] {
  const idx = (s: string | null | undefined) => (s ? (PROGRESS as readonly string[]).indexOf(s) : -1)
  let furthest = Math.max(idx(p.slice), p.listing === 'listed' ? 0 : -1, ...(p.reached ?? []).map(idx))
  // A slice exists only off a listed offer (0007 `listing_not_listed`): any slice at all is proof.
  if (p.slice) furthest = Math.max(furthest, 0)
  const exit =
    p.slice && SLICE_EXITS.includes(p.slice)
      ? { key: p.slice, lane: 'slice' as const }
      : !p.slice && p.listing && LISTING_EXITS.includes(p.listing)
        ? { key: p.listing, lane: 'listing' as const }
        : null
  const out: ProgressStation[] = []
  PROGRESS.forEach((key, i) => {
    if (exit) {
      if (i <= furthest) out.push({ key, state: 'done', lane: 'progress' })
      return
    }
    out.push({ key, state: i < furthest ? 'done' : i === furthest ? 'current' : 'ahead', lane: 'progress' })
  })
  if (exit) out.push({ key: exit.key, state: 'exit', lane: exit.lane })
  return out
}

export type ProgressLabels = {
  /** The list's accessible name — `transfers.sheet.progress.label`. */
  label: string
  /** The word for a station or an exit, by its code. */
  word: (s: ProgressStation) => string
  /** `transfers.sheet.progress.stepOf` filled for the collapsed line ("Step {n} of {total}: …"). */
  stepOf: (n: number, total: number, station: string) => string
  /** `transfers.sheet.progress.next` filled ("Next: {station}"). */
  next: (station: string) => string
}

export function ProgressLine({ stations, labels, className }: { stations: ProgressStation[]; labels: ProgressLabels; className?: string }) {
  const at = stations.findIndex((s) => s.state === 'current' || s.state === 'exit')
  const here = at >= 0 ? stations[at] : null
  const ahead = here && here.state === 'current' ? (stations[at + 1] ?? null) : null
  return (
    <div data-progress={here?.key ?? 'none'} className={cn('min-w-0', className)}>
      <ol aria-label={labels.label} className="m-0 hidden list-none flex-wrap items-center p-0 sm:flex">
        {stations.map((s, i) => (
          <li key={`${s.lane}:${s.key}`} className="flex items-center">
            {i > 0 ? <span aria-hidden="true" className="mx-1 h-px w-2 bg-border" /> : null}
            <span
              data-station={s.key}
              data-station-state={s.state}
              aria-current={s.state === 'current' || s.state === 'exit' ? 'step' : undefined}
              className={cn(
                'inline-flex h-6 items-center text-caption',
                s.state === 'current' || s.state === 'exit' ? 'rounded-md bg-accent-ui px-2 text-accent-ui-foreground' : s.state === 'done' ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              {labels.word(s)}
            </span>
          </li>
        ))}
      </ol>
      {here ? (
        <p className="m-0 text-caption text-muted-foreground sm:hidden">
          <span className="text-foreground">{labels.stepOf(at + 1, here.state === 'exit' ? at + 1 : stations.length, labels.word(here))}</span>
          {ahead ? <> · {labels.next(labels.word(ahead))}</> : null}
        </p>
      ) : null}
    </div>
  )
}
