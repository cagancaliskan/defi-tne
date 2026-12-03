/* The Observation contract. BUILD.md §7 — "the most important file in the repo".
   Everything else here is ordinary web work; this is the part that makes the site
   institutional.

   Two things fall out of these types, and they are the whole point:

   ONE — 'UNVERIFIED' is not in the Provenance union. Doc 12's discipline ("Not 'probably
   fine.' Cut.") stops being a checklist someone runs before publishing and becomes a
   compile error. It is not expressible, therefore it is not shippable.

   TWO — sourceKind drives the colour. Only 'transacted' renders in --signal amber. Amber
   is the colour of an old terminal display and it belongs to this market's language;
   reserving it makes it a promise the design system keeps: AMBER MEANS WE SAW THE
   TRANSACTION. Today there are no transactions, so the amber slot on the homepage renders
   empty, and that is correct. Do not fill it. */

import type { Unit, Value } from './fmt'

export type SourceKind = 'posted' | 'transacted' | 'derived' | 'estimate'

/** NOTE: 'UNVERIFIED' is deliberately absent. See above. Doc 12's own vocabulary:
 *   VERIFIED  — confirmed against a primary source. Publishable with the citation.
 *   SECONDARY — credible aggregator or trade press only. Publishable ATTRIBUTED, never flat.
 *   ESTIMATE  — ours. A modelling assumption, publishable labelled, with the method shown. */
export type Provenance = 'VERIFIED' | 'SECONDARY' | 'ESTIMATE'

export type Observation = {
  /** Rule 7: a measured 0, an unpublished — and an unmeasurable n/a are three states. */
  value: Value
  /** Set for a range figure: renders `$2.19 – $11.06`. */
  valueHigh?: Value
  unit: Unit
  /** Constant within a column. Never inferred from the value. */
  decimals: number
  /** ISO 8601, always Z. NEVER derived from new Date() at render time. */
  observedAt: string

  /* The sample counts. BUILD.md §8 defines n as rows that are neither quote-only nor
     marketplace — but it ALSO says providers who refuse to publish are "counted in the
     panel and reported as such… the finding closest to the thesis", and §9.2 then renders
     only "n providers", which silently drops them. So n is three numbers here, and the
     provenance chip reports all three. */
  /** IOSCO Principle 7. Rated observations behind the figure. */
  n: number
  /** What n counts. fmt-v0 rule 5's example is "7 transactions from 4 counterparties", so
   *  a bare n is ambiguous where two figures on one site count different things: the
   *  dispersion figure counts PROVIDERS, the measured slot counts COMPANIES. */
  nLabel?: string
  /** Every provider in the declared panel, including those excluded from the range. */
  panelSize?: number
  /** Panel members who publish no rate. Reporting them IS the finding. */
  quoteOnly?: number

  /** doc 17 §3.4 r4: the data-quality label and completeness travel WITH the figure,
   *  not in a footnote. 0–1. */
  completeness?: number

  /** doc 04 §8.3 five-print threshold: below it the figure is an assessment, not an index,
   *  and rule 6 says it must be labelled one. Never call it a benchmark. */
  assessment?: boolean

  sourceKind: SourceKind
  /** Required. No exceptions. Must resolve to a real anchor on /method — enforced by
   *  scripts/lint-data.ts against the built page. */
  method: `/method#${string}`
  provenance: Provenance
  /** REQUIRED when provenance === 'SECONDARY'. Doc 12: publishable "attributed — 'as
   *  reported by X' — never stated flat." */
  attribution?: string
  /** A short trailing note in the chip, e.g. "not yet published". */
  note?: string
  /** The primary source, when there is one. Doc 12's rule for VERIFIED is
   *  "Yes, WITH the citation" — so a VERIFIED figure with no citation is only half-done. */
  source?: { label: string; href: string }
}

/** Build-time validation. Throws rather than warns: a figure that cannot prove itself must
 *  not reach the DOM, and a warning is something a person ignores at 1 a.m. in week six. */
export function assertObservation(o: Observation, where: string): void {
  const fail = (msg: string): never => {
    throw new Error(`<Figure> at ${where}: ${msg}`)
  }

  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?Z$/.test(o.observedAt)) {
    fail(
      `observedAt must be ISO 8601 ending in Z, got ${JSON.stringify(o.observedAt)}. ` +
        `A value derived from Date.now() is a fabricated observation and must be impossible.`,
    )
  }

  if (o.provenance === 'SECONDARY' && !o.attribution) {
    fail(
      `provenance is SECONDARY but no attribution is given. Doc 12: a secondary source is ` +
        `publishable "attributed — 'as reported by X' — never stated flat."`,
    )
  }

  if (!o.method.startsWith('/method#')) {
    fail(`method must be an anchor on /method, got ${JSON.stringify(o.method)}.`)
  }

  if (o.n === 0 && o.value !== null) {
    fail(
      `n is 0 but value is ${JSON.stringify(o.value)}. A figure with no observations behind ` +
        `it cannot display a number — it renders the honest em-dash and the ghost treatment.`,
    )
  }

  if (o.n < 0 || !Number.isInteger(o.n)) fail(`n must be a non-negative integer, got ${o.n}.`)

  if (o.panelSize !== undefined && o.panelSize < o.n) {
    fail(`panelSize (${o.panelSize}) cannot be smaller than n (${o.n}).`)
  }

  if (o.completeness !== undefined && (o.completeness < 0 || o.completeness > 1)) {
    fail(`completeness must be between 0 and 1, got ${o.completeness}.`)
  }
}

/* The colour rule, and it matters more than it looks.

     sourceKind === 'transacted'  ->  --signal   (amber)
     everything else              ->  --accent   (blue)
     value === null               ->  --ghost    (frame only, never the glyph)

   The dispersion figure is POSTED-rate data, so it is blue, honestly. The amber slot stays
   empty until the first brokered print exists. That empty slot is not a gap in the page —
   it is the system telling the truth about its own evidence, in colour, before anyone reads
   a word.

   NOTE on --ghost: BUILD.md §7 puts a null value in --ghost, which measures 1.61:1 against
   the background. That is invisible. The frame is ghost; the glyph is --mut. See CLAUDE.md. */
export function figureTone(o: Observation): 'signal' | 'accent' | 'none' {
  if (o.value === null) return 'none'
  return o.sourceKind === 'transacted' ? 'signal' : 'accent'
}
