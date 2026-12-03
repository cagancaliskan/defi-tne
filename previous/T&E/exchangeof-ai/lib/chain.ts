/* The chain's spine, as data and one pure function.

   Kept OUT of the React component deliberately (components/app/thread.tsx, until debt
   register #40 deleted it: it imported <Chain>, which imports `@/i18n/navigation`, which
   pulls next-intl's client navigation — so a unit test that only wants to ask "which rung is
   this transfer on" could not import it at all, `Cannot find module next/navigation`). The judgement in this file is the one thing here
   that can quietly drift, so it lives where it can be tested: no React, no database.

   THE SPINE IS THE DOCUMENTED HAPPY PATH — docs/design/lifecycle.md: the listing ladder
   ending at `listed`, then the slice ladder matched → consented → executed → settled →
   printed. Exits (withdrawn, expired, refused, refunded) are NOT stations: they are not
   places on the way somewhere, they are where it stopped, and the history says so with the
   real enum code. A spine that branched for every exit would stop being readable, which is
   the complaint this whole wave answers. */

export type ChainState = 'done' | 'current' | 'ahead' | 'withheld'

/** The stations, in order. The first two are their own objects; the rest are slice rungs. */
export const SPINE = ['commitment', 'listed', 'matched', 'consented', 'executed', 'settled', 'printed'] as const

/** `market.slice_state`'s happy path, in order — the index is what "furthest reached" means. */
export const SLICE_ORDER = ['matched', 'consent_requested', 'consented', 'executed', 'settled', 'printed']

/** The shape this needs from a `Chain`, and nothing more. */
export type SpineInput = {
  events: { lane: string; to: string }[]
  commitmentId: string | null
  visibility: { listing: 'shown' | 'withheld' }
}

/** The record's CURRENT states, as the sheet read them from the rows themselves — not from
 *  the history. Optional: a caller with no row in hand draws from the events alone. */
export type SpineCurrent = { slice?: string | null; listing?: string | null }

export function spineStates(chain: SpineInput, current: SpineCurrent = {}): Record<string, ChainState> {
  /* THE ROW IS THE TRUTH, THE EVENTS ARE ITS HISTORY (Wave 0 T4, 24 Sep 2026). A slice the
     desk created already `matched` has no slice event at all, so a spine built from the
     events alone drew "matched" AHEAD beside a "matched" chip on the same sheet. The current
     state counts as reached, exactly like an event that reached it. */
  const listingReachedListed = current.listing === 'listed' || chain.events.some((e) => e.lane === 'listing' && e.to === 'listed')
  /* The furthest rung reached, BY INDEX. "Has any event reached this state" is not enough: a
     slice the desk created already matched never emitted a `matched` event, and every rung
     behind the furthest has been passed whether or not it was announced. An exit (withdrawn,
     refused …) is not on the ladder: indexOf is -1 and it moves nothing. */
  const furthest = chain.events
    .filter((e) => e.lane === 'slice')
    .reduce((max, e) => Math.max(max, SLICE_ORDER.indexOf(e.to)), current.slice ? SLICE_ORDER.indexOf(current.slice) : -1)

  const out: Record<string, ChainState> = {}
  for (const key of SPINE) {
    if (key === 'commitment') {
      out[key] = chain.visibility.listing === 'withheld' && !chain.commitmentId ? 'withheld' : chain.commitmentId ? 'done' : 'ahead'
    } else if (key === 'listed') {
      /* THE SAME SKIPPED-RUNG PROBLEM, ONE LADDER UP. A seeded or desk-created listing may
         never emit a `listed` event, and then a transfer that is plainly PRINTED showed its
         offer rung as `ahead` — measured on a real row. But a slice cannot exist off an
         unlisted listing: `market.slice` is created from a listed offer, and attempting it
         otherwise is refused `listing_not_listed` (0007_market.sql). So the slice ladder
         having started is proof the offer was listed, whatever the listing lane recorded. */
      const wasListed = listingReachedListed || furthest >= 0
      out[key] = chain.visibility.listing === 'withheld' ? 'withheld' : wasListed ? 'done' : 'ahead'
    } else {
      const idx = SLICE_ORDER.indexOf(key)
      out[key] = furthest < 0 || idx < 0 ? 'ahead' : idx < furthest ? 'done' : idx === furthest ? 'current' : 'ahead'
    }
  }
  return out
}
