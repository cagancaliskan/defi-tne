/* REFERENCE_RANK: the 04 §8.2 / 05 §2.6 basis hierarchy pinned as one ordered constant,
   index 0 = strongest. P3b brief's exact order, cited to 04 §8.2 + 05 §5:

     venue_print 1a · desk_brokered 1b (FULL WEIGHT) · panel_contributed 2 ·
     observed_bilateral 2 · venue_quote 4 · posted_rate 5 (flagged) · modelled 5 (never a
     headline).

   The corpus is internally inconsistent about where `desk_brokered` sits: 04 §8.2's own
   table and prose rank it 1b, full weight, "equal to venue_print" — a concluded
   arm's-length transaction, not a proxy for one. 05 §2.6's five-rung basis-hierarchy
   sentence ("cleared venue print > binding unfilled quote > panel contribution > attested
   bilateral > posted rate > modelled") omits `desk_brokered` entirely rather than ranking
   it below venue_print. This constant follows 04 §8.2's explicit ranking (the brief's
   instruction) rather than silently reconciling the two; the gap is left visible here
   rather than resolved by omission. `panel_contributed`/`observed_bilateral` tie at rank 2
   and `venue_quote` sits at 4 — the corpus's own numbering skips 3, reproduced as given. */
import type { ReferenceBasis } from '@/domain/enums'

export const REFERENCE_RANK: readonly ReferenceBasis[] = [
  'venue_print',
  'desk_brokered',
  'panel_contributed',
  'observed_bilateral',
  'venue_quote',
  'posted_rate',
  'modelled',
] as const

export function rankOf(basis: ReferenceBasis): number {
  const i = REFERENCE_RANK.indexOf(basis)
  if (i < 0) throw new Error(`REFERENCE_RANK: unranked basis ${basis}`)
  return i
}
