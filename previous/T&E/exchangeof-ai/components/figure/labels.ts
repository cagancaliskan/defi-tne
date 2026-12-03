/* Label templates for the figure family. Every label is a STRING with `{placeholders}`
   (never a function) so it can cross the server → client boundary and come straight
   from messages via `t.raw('common.figure.n')`. `fill` is the one interpolation helper;
   the values it receives are already formatted by fmt-v0. */
import type { SourceKind } from '@/domain/enums'

export type FigureLabels = {
  /** "n = {n}" */
  n: string
  /** "{pairs} pairs" */
  pairs: string
  /** "{value} complete" */
  complete: string
  method: string
  draft: string
  suppressed: string
  founderInput: string
  /** "USD ref. {value}" */
  usdRef: string
  /* The provenance popover trigger's ACCESSIBLE NAME (19 Sep 2026). It replaced
     `moreProvenance` ("{n} more"), the summary of the <details> the popover replaced: a
     name, not a count, because a control announced as "three more" tells a screen-reader
     user nothing about what it opens. */
  provenance: string
}

/* The source kind as a WORD, for the full row on a screen (Round 4 · Part 1, lane B): the row
   used to print `POSTED` in uppercase mono, which the house style bans anywhere but on paper.
   Keys are the `SOURCE_KIND` codes; the values are `common.figure.sourceKind.*`. The code
   itself stays in the popover, the cell title, `title=` on the word and `data-source-kind`
   (rule 10).

   A SEPARATE TYPE, NOT A KEY OF `FigureLabels`: that type is "the strings the chips take"
   (callers iterate its keys and assign strings, e.g. components/charts/simple/words.ts), and
   the words are a map. A builder that wants the translated words passes `sourceKinds` beside
   the strings; one that does not gets the English defaults below. */
export type FigureKindWords = Record<SourceKind, string>
export type FigureLabelsWithKinds = FigureLabels & { sourceKinds?: FigureKindWords }

export const DEFAULT_SOURCE_KIND_WORDS: FigureKindWords = {
  posted: 'Posted',
  transacted: 'Transacted',
  quote: 'Quote',
  derived: 'Derived',
  estimate: 'Estimate',
  assessment: 'Assessment',
}

export const DEFAULT_FIGURE_LABELS: FigureLabels = {
  n: 'n = {n}',
  pairs: '{pairs} pairs',
  complete: '{value} complete',
  method: 'method',
  draft: 'DRAFT',
  suppressed: 'SUPPRESSED',
  /* "Not final" on a screen (F4, 24 Sep 2026). The report passes its own label, so the
     printed badge keeps its words (messages/<lang>/report.json `figure.founderInput`). */
  founderInput: 'Not final',
  usdRef: 'USD ref. {value}',
  provenance: 'Provenance',
}

/** Replace `{key}` with `vars[key]`. Unknown keys are left as written so a missing value
 *  is visible, never silently blank. */
export function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\s*([A-Za-z0-9_]+)\s*\}/g, (m, k: string) => (k in vars ? vars[k] : m))
}
