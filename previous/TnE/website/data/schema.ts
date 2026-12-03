import { z } from 'zod'

/* BUILD.md §8. The capture record for a posted-rate observation.

   THE RANGE IS COMPUTED, NEVER TYPED. n is rows where quoteOnly === false and
   stratum !== 'marketplace'. Marks plotted === n. It must be impossible for the chart to
   disagree with its label, because in the prototype it did — eighteen points were plotted
   under a line that said "9 providers". Doc 18 calls the sample count "both an IOSCO
   requirement and the strongest trust signal available, and almost nobody does it";
   printing it and then contradicting it in the same viewport is worse than omitting it. */

export const Row = z.object({
  provider: z.string().min(1),
  /** Display name for the plot rail, where the column is fixed-width. The observations
   *  table always shows the full `provider`. */
  shortName: z.string().optional(),
  sku: z.string().min(1),
  url: z.string().url(),
  /** Path under data/evidence/. A row without evidence is not an observation. */
  evidence: z.string().min(1),
  /** A second artefact where the page alone is not the strongest evidence — e.g. the
   *  pricing JSON the vendor's own page loads. */
  evidenceExtra: z.string().optional(),
  /** As printed on the page. null iff quoteOnly. */
  listed: z.number().nullable(),
  perNode: z.boolean(),
  /** 8 for p5.48xlarge. Recorded as its own field, never baked into `listed` — doc 12's
   *  whole complaint about the original figure is that the workings were not kept. */
  divisor: z.number().positive().default(1),
  region: z.string().min(1),
  currency: z.literal('USD'),
  stratum: z.enum(['hyperscaler', 'neocloud', 'marketplace']),
  /** A provider who publishes no rate. COUNTED in the panel, excluded from the range,
   *  and reported. BUILD.md §8: "That is not a gap in the data — it is the finding
   *  closest to the thesis." */
  quoteOnly: z.boolean().default(false),
  note: z.string().optional(),
})

export const Capture = z
  .object({
    dataset: z.string().min(1),
    /** Must end in Z. A capture without an unambiguous UTC time cannot be cited. */
    capturedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?Z$/, {
      message: 'capturedAt must be ISO 8601 ending in Z',
    }),
    instrument: z.string().min(1),
    /** Every qualifier left unstated makes the number meaningless. Stating them is what
     *  separates this from an aggregator. */
    excludes: z.array(z.string()).min(1),
    /** doc 17 §3.4 rule 6: "Publish what would falsify it" — one paragraph, "this is wrong
     *  if X." Free, and the strongest credibility signal available at small N. Required. */
    falsifiedBy: z.string().min(40),
    rows: z.array(Row).min(1),
  })
  .strict()

export type Capture = z.infer<typeof Capture>
export type Row = z.infer<typeof Row>

/** Per-GPU hourly rate for a row, with the divisor applied at the last moment.
 *  fmt-v0 rule 8: presentation never mutates the stored value. */
export function perGpuRate(r: Row): number | null {
  return r.listed === null ? null : r.listed / (r.perNode ? r.divisor : 1)
}

/** Everything the page renders about a capture, derived from the rows in ONE place so no
 *  two surfaces can disagree. Nothing here is ever typed by hand. */
export function summarise(c: Capture) {
  const panel = c.rows
  const rated = panel.filter((r) => !r.quoteOnly && r.stratum !== 'marketplace')
  const marketplace = panel.filter((r) => r.stratum === 'marketplace' && !r.quoteOnly)
  const quoteOnly = panel.filter((r) => r.quoteOnly)

  const rates = rated.map(perGpuRate).filter((v): v is number => v !== null)
  if (rates.length !== rated.length) {
    throw new Error(
      `${c.dataset}: a row is rated but has no listed price. Set quoteOnly: true, or record the rate.`,
    )
  }

  return {
    capturedAt: c.capturedAt,
    instrument: c.instrument,
    excludes: c.excludes,
    falsifiedBy: c.falsifiedBy,
    /** IOSCO P7 sample count — the rated observations only. */
    n: rated.length,
    panelSize: panel.length,
    quoteOnly: quoteOnly.length,
    low: Math.min(...rates),
    high: Math.max(...rates),
    rated,
    marketplace,
    quoteOnlyRows: quoteOnly,
    rows: panel,
  }
}
