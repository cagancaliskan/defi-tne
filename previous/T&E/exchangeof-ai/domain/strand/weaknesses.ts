/* The eight known weaknesses of strand-v0, printed with the forecast (16 §6.2: "all of
   which go in the report"). Paraphrased from the corpus, not copied verbatim, but every
   technical claim preserved — this is what /method#strand-v0-1 and the report appendix
   render alongside every headline number. */

export interface Weakness {
  n: number
  title: string
  text: string
}

export const WEAKNESSES: readonly Weakness[] = [
  {
    n: 1,
    title: 'Gaussian tails on a right-skewed quantity',
    text:
      'Daily spend is roughly log-normal; a normal approximation understates upside consumption and so overstates stranding on fast-growing accounts. The bias runs in the direction that flatters the pitch, which is exactly why it is printed.',
  },
  {
    n: 2,
    title: 'L = 5 is a hand-set constant',
    text:
      "Stands in for the block bootstrap's autocorrelation structure — roughly a five-day effective weekly block. First replacement, at ≥3 tenants × ≥120 days each: estimate per tenant as L = 1 + 2·Σ(k=1..14) ρ_k.",
  },
  {
    n: 3,
    title: 'p_strand saturates',
    text:
      'The gap between the remaining amount and the expected horizon consumption grows linearly in the horizon while the standard deviation grows only as its square root, so p_strand sits within a whisker of 0 or 1 for most real commitments. Arithmetic, not a defect — the reason expected_stranded and the lock date are the headline outputs and p_strand is not.',
  },
  {
    n: 4,
    title: 'No weekly seasonality',
    text: 'Harmless for a horizon of 28 days or more; material below roughly 21 days, where the forecast is suppressed anyway.',
  },
  {
    n: 5,
    title: 'No jump process',
    text:
      'A launch or a price move is not modelled. The substitute is a manual step_changes input entered at intake, which covers the cases actually known about — most of them, at one customer.',
  },
  {
    n: 6,
    title: 'No cold-start pooling',
    text: 'Below 28 days of history, the model refuses: it prints the observed and required run rate side by side, with no dollar figure.',
  },
  {
    n: 7,
    title: 'Attribution is assumed',
    text: 'One commitment per usage source. Ordering drawdown across multiple commitments is not yet handled.',
  },
  {
    n: 8,
    title: 'It is unbacktested',
    text: 'Said on the page, in that word: strand-v0 has not been graded against realised outcomes.',
  },
] as const
