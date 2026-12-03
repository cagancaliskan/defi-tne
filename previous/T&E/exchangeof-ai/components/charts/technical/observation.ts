/* The observation of one published day, built exactly as the page headline builds it, with the
   day's own publishedAt as its stamp (critique 1 A6: one stamp per value). Every published value
   the Technical chart puts in the DOM — legend, data window, key facts, Table, Series — is a
   <Figure>/<FigureCell> of this, so its tone, its title and its provenance are the product's,
   not the chart's.

   WHY A MIRROR, NOT AN IMPORT. The headline's builder is `pointObservation` in
   lib/index/observations.ts, and that module imports lib/index/assessment.ts, which imports
   domain/index, which imports `node:crypto` for the fixing's hash. This file runs in the
   browser (the Technical island), where `node:crypto` does not exist: importing the builder
   would put a server module in the client graph. So the few lines are mirrored here, and
   tests/unit/charts/observation.test.ts proves them equal to the headline's builder, field for
   field, over every kind of day (index, assessment, n = 0, per_unit) — the two cannot drift
   without the build failing. tests/perimeter/charts-client-graph.test.ts keeps every server
   module out of this tree. */
import type { AppObservation } from '@/lib/fmt/figure'
import { UNITS, type Unit } from '@/lib/fmt/fmt-v0'
import { kindOf } from '@/lib/charts/shape'
import type { FixingPoint } from '@/lib/charts/types'

const METHOD = '#ref-v0' as const

/** The series unit as fmt-v0 spells it; anything unknown is shown per unit, never guessed
 *  (lib/index/observations.ts `seriesUnit`). */
export function seriesUnit(unit: string): Unit {
  return (UNITS as readonly string[]).includes(unit) ? (unit as Unit) : 'per_unit'
}

/** Column precision for a rate unit, a property of the column (lib/index/observations.ts
 *  `decimalsFor`). */
export function columnDecimals(unit: Unit): number {
  return unit === 'per_unit' ? 4 : 2
}

/** A published day as an observation: amber (`transacted`) for an index day, `assessment` for
 *  a flagged one; a day with n = 0 carries no value (it is not a published price). */
export function dayObservation(p: FixingPoint, unit: string, decimals: number, nLabel: string): AppObservation {
  const u = seriesUnit(unit)
  const n = p.n
  return {
    value: n > 0 ? p.v : null,
    unit: u,
    decimals,
    observedAt: p.publishedAt,
    quality: 'measured',
    sourceKind: p.flagged ? 'assessment' : 'transacted',
    n,
    nLabel,
    pairs: Math.min(p.pairs, n),
    published: n > 0 ? true : undefined,
    methodologyVersion: p.mv,
    method: METHOD,
  }
}

/** A count of published days in a range: a derived count, stamped with the latest day's stamp. */
export function daysObservation(n: number, observedAt: string): AppObservation {
  return { value: String(n), unit: 'count', decimals: 0, observedAt, quality: 'measured', sourceKind: 'derived', method: METHOD }
}

/** The key into `charts.legend.*` for a day's kind. */
export function kindKey(p: { flagged: boolean }): 'legend.index' | 'legend.assessment' {
  return kindOf(p) === 'index' ? 'legend.index' : 'legend.assessment'
}
