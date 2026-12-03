/* The Simple chart's kind legend (charts spec §3.2.4), bottom right under the plot.

   Drawn only when BOTH kinds are in the range: a filled amber dot and "Index", a hollow muted ring
   and "Assessment (trade thresholds not met)". One kind needs no key. When every day in the range
   is an assessment the line is grey with no key, and this slot says why in one sentence
   (`charts.states.assessmentsOnly`, §6). A key is a dot, never a line (marks.tsx).

   "Trade thresholds not met", not the glossary's "few trades": a day is also flagged when one pair
   or one contributor holds too large a share, and such a day can have many trades (Q14). */
import { Swatch } from './marks'
import type { SimpleWords } from './words'

export function KindLegend({ kinds, words }: { kinds: { index: boolean; assessment: boolean }; words: Pick<SimpleWords, 'kindIndex' | 'kindAssessment' | 'assessmentsOnly'> }) {
  if (kinds.index && kinds.assessment) {
    return (
      <ul data-chart-legend className="m-0 flex flex-wrap items-center gap-x-4 gap-y-1 p-0 text-caption text-muted-foreground">
        <li className="flex list-none items-center gap-1.5">
          <Swatch kind="index" />
          {words.kindIndex}
        </li>
        <li className="flex list-none items-center gap-1.5">
          <Swatch kind="assessment" />
          {words.kindAssessment}
        </li>
      </ul>
    )
  }
  if (kinds.assessment) {
    return (
      <p data-chart-legend="assessments-only" className="m-0 max-w-[48ch] text-caption text-muted-foreground">
        {words.assessmentsOnly}
      </p>
    )
  }
  return null
}
