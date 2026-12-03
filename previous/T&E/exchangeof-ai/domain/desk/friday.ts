/* domain/desk/friday — the Friday sheet's derived monthly ratios (14 §2). Pure TS, `Decimal`,
   no I/O: the counts come from `lib/queries/desk/friday.ts`, the arithmetic lives here.

   FILL RATE, AND WHY IT ONCE READ 157.1% (24 Sep 2026, Wave 0 T1).

   The sheet divided "every listing, counted once whether or not it ever matched" by "the
   listings in `listed` state right now": a numerator that was not a subset of its
   denominator, over two different populations. A ratio built that way can say anything,
   and on the seed it said 157.1%.

   The definition now is one population and a subset of it:

     everListed   listings that reached `listed` inside the trailing month (`listed_at`
                  within one calendar month of `ops.now()`, the database clock — Wave 0
                  residual, verdict-1 #9), whatever state they are in today: a listing
                  that matched stays counted. The name is the caller's
                  (lib/queries/desk/friday.ts `fillCounts`); the population is the month's;
     matched      those of them that carry at least one slice that was not withdrawn.

   fill rate = 100 × matched ÷ everListed. Because `matched` is a subset of `everListed`, the
   result is always between 0 and 100. An input that breaks that (a negative count, a
   non-integer, more matched than listed) is a broken read, not a market fact, and gets
   `null` — the em dash — rather than a clamped 100% that nobody measured (CLAUDE.md rule 2). */
import { Decimal } from '@/domain/decimal'

const HUNDRED = new Decimal(100)

const isCount = (n: number): boolean => Number.isInteger(n) && n >= 0

/** The share of the month's listed cohort that matched, as a percentage in [0, 100], or
 *  `null` when nothing was listed in the window (there is no rate to speak of) or when the
 *  two counts cannot be a subset and its superset. */
export function fillRatePct(everListed: number, matched: number): Decimal | null {
  if (!isCount(everListed) || !isCount(matched)) return null
  if (everListed === 0) return null
  if (matched > everListed) return null
  return HUNDRED.times(matched).div(everListed)
}
