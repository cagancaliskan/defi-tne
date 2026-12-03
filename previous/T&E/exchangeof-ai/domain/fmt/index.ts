/* domain/fmt — extras layered on top of P0's `lib/fmt/fmt-v0.ts`. Owned separately per
   P3a's brief: "extend lib/fmt/fmt-v0.ts only if needed — coordinate; add helpers under
   domain/fmt and report anything lib/fmt must change." Nothing here duplicates fmt-v0's
   arithmetic; it composes it for the shapes the domain layer needs — a `ColumnSpec` (unit
   + column precision, PRD §2.11 rule 2: precision is a property of the COLUMN) and a
   machine-precision CSV row built from several figures that share one set of columns. */
import { csvEscape, type FigureLike, machine, type Unit } from '@/lib/fmt/fmt-v0'
import type { DataQuality, SourceKind } from '@/domain/enums'

export const VERSION = 'fmt-domain-v0' as const

/** A column's unit and display precision — constant within the column, never inferred
 *  from the value (fmt-v0 rule 2). */
export interface ColumnSpec {
  readonly unit: Unit
  readonly decimals: number
}

export function columnSpec(unit: Unit, decimals: number): ColumnSpec {
  if (!Number.isInteger(decimals) || decimals < 0) {
    throw new RangeError(`domain/fmt: decimals must be a non-negative integer, got ${decimals}`)
  }
  return { unit, decimals }
}

/** The provenance a raw stored value needs to become a `FigureLike` — everything except
 *  the unit/decimals, which come from the column. */
export interface RowProvenance {
  value: FigureLike['value']
  valueHigh?: FigureLike['valueHigh']
  currency?: FigureLike['currency']
  observedAt: string
  quality: DataQuality
  completeness?: number
  n?: number
  published?: boolean
  sourceKind?: SourceKind
  signed?: boolean
  suppressed?: FigureLike['suppressed']
}

/** Build one `Figure` from a stored row's value plus its column spec. The one place a
 *  query result becomes something `display()`/`machine()` will accept — so a column's
 *  unit and precision are decided once, at the column, not re-typed at every call site. */
export function figureFromRow(row: RowProvenance, col: ColumnSpec): FigureLike {
  return {
    value: row.value,
    valueHigh: row.valueHigh,
    unit: col.unit,
    decimals: col.decimals,
    currency: row.currency,
    observedAt: row.observedAt,
    quality: row.quality,
    completeness: row.completeness,
    n: row.n,
    published: row.published,
    sourceKind: row.sourceKind,
    signed: row.signed,
    suppressed: row.suppressed,
  }
}

/** One CSV row spanning several figures that share a fixed column layout — e.g. a
 *  register export where each column is a different metric. Each figure's `unit` must
 *  match its column's `unit` (a mismatch is a wiring bug, not a formatting choice, so it
 *  throws). Full machine precision, never rounded — `machine()` underneath never
 *  truncates a stored `2.190000` to a display precision. */
export function machineRow(figures: readonly FigureLike[], columns: readonly ColumnSpec[]): string[] {
  if (figures.length !== columns.length) {
    throw new RangeError(`domain/fmt: figures/columns length mismatch (${figures.length} vs ${columns.length})`)
  }
  return figures.map((f, i) => {
    const col = columns[i]
    if (f.unit !== col.unit) {
      throw new Error(`domain/fmt: figure ${i} has unit ${f.unit}, column expects ${col.unit}`)
    }
    return csvEscape(machine(f).value)
  })
}
