/* THE CHIP A PROVIDER'S REQUEST CARRIES (walk loop 3: "the chip still says Consented after
   delivery"). A consent request's own state ends at `consented`; the transfer goes on — delivered,
   paid, complete — and the chip must follow it. Until the transfer moves past the provider's
   approval the request's own word stands; after it, the transfer's word does (`states.slice.*`,
   the same words the progress strip uses), with the transfer's colour group.

   PURE: two codes in, one code and the table it is glossed from out. */
import { sliceTone } from '@/components/figure/state-groups'
import type { ChipTone } from '@/components/figure/state-chip'

export type RequestChip = { table: 'request' | 'slice'; code: string; tone: ChipTone }

/** Slice states in which the request's own `consented` is still the whole story. */
const STILL_AT_CONSENT: ReadonlySet<string> = new Set(['matched', 'consent_requested', 'consented'])

export function requestChipOf(requestState: string, sliceState: string | null | undefined): RequestChip {
  if (requestState === 'consented' && sliceState && !STILL_AT_CONSENT.has(sliceState)) {
    return { table: 'slice', code: sliceState, tone: sliceTone(sliceState) }
  }
  return { table: 'request', code: requestState, tone: 'neutral' }
}
