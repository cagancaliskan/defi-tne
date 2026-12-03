/* routingSignal — 05 §2.6: "A commitment whose volume is the problem goes to the desk,
   which can restructure it. A commitment whose price has moved against the holder goes to
   the venue, because a desk cannot fix a bad price — only a hedge can (Tension 6)." Both
   flags true: volume is checked first — restructuring (internal reallocation) is the
   fastest, lowest-risk play and "the start here every time" mechanism (05 §3), and a
   volume fix can remove the price exposure along with it, whereas a venue referral cannot
   fix a volume problem. Corpus silence on the tie-break; recorded here rather than left
   implicit (see the report). */
export type RoutingSignal = 'desk' | 'venue' | 'none'

export function routingSignal(volumeProblem: boolean, priceProblem: boolean): RoutingSignal {
  if (volumeProblem) return 'desk'
  if (priceProblem) return 'venue'
  return 'none'
}
