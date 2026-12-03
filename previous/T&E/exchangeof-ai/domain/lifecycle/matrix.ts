/* JSON projection of the two transition matrices — what P1's migration seed loads into
   `market.listing_transition` / `market.slice_transition`, and what `tests/db`'s parity
   test compares the database against. `domain/lifecycle/matrix.json` is this function's
   output, checked in (regenerate with `pnpm gen:lifecycle-matrix` — see
   `scripts/gen-lifecycle-matrix.ts`); a unit test asserts the file still deep-equals the
   live constants so the two can never silently drift. */
import { LISTING_TRANSITIONS, SLICE_TRANSITIONS, type TransitionRow } from './transitions'
import type { ListingState, SliceState } from '@/domain/enums'

export interface LifecycleMatrixJson {
  listing: readonly TransitionRow<ListingState>[]
  slice: readonly TransitionRow<SliceState>[]
}

export function exportMatrixForSeed(): LifecycleMatrixJson {
  return {
    listing: LISTING_TRANSITIONS,
    slice: SLICE_TRANSITIONS,
  }
}
