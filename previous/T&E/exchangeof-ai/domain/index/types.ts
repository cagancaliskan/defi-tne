/* domain/index — 2·1 reference index assessment (04 §8.2–8.5; 20 §9/§11/§12; 05 §5).
   Pure TS, deterministic, no I/O. "index" here is the benchmark_admin area, never to be
   confused with an array index — every identifier below spells out "series"/"point". */
import type { Decimal } from '@/domain/decimal'
import type { ComparatorKind, ReferenceBasis } from '@/domain/enums'
import type { IsoDate, IsoZ } from '@/domain/lifecycle/time'

export type { IsoDate, IsoZ }

/** One candidate print for a series-point assessment — `index.market_reference` shape,
 *  trimmed to what `assessPoint` needs. Related-party rows are excluded by the caller-
 *  visible flags below, not by inference. */
export interface PrintInput {
  sellerId: string
  buyerId: string
  price: Decimal
  units: Decimal
  basis: ReferenceBasis
  /** `market.match.is_print` GENERATED column. */
  isPrint: boolean
  /** True when either party is the desk itself (`slice.desk_principal`). */
  deskPrincipal: boolean
  /** True while a screen/compliance hold is open on this row. */
  heldForReview: boolean
  occurredAt: IsoZ
}

export interface AssessCaps {
  nTx: number
  nPairs: number
  /** Ratio, e.g. `0.40` for 40% — not an integer percentage. */
  pair: Decimal
  contributor: Decimal
}

export interface SeriesPointDraft {
  /** Volume-weighted effective all-in per unit across the counted (non-excluded) prints. */
  value: Decimal
  p10: Decimal
  p90: Decimal
  nTx: number
  nPairs: number
  maxPairShare: Decimal
  maxContributorShare: Decimal
  basisComposition: Partial<Record<ReferenceBasis, Decimal>>
  flagged: boolean
  flagReason: readonly string[]
}

export interface BasketLine {
  segment: string
  /** Share of the basket this segment carries in this period (sums to ~1 across lines). */
  weight: Decimal
  price: Decimal
}
export type Basket = readonly BasketLine[]

export interface Attribution {
  pricing: Decimal
  mix: Decimal
  composition: Decimal
}

export interface RevisionCheckInput {
  revisionNo: number
  publishedAt: IsoZ
}

export interface FlaggedPoint {
  flagged: boolean
}

export interface Comparator {
  kind: ComparatorKind
  value: Decimal
  ref: string
  observedAt: IsoZ
}

export interface ListEquivalentComparatorInput {
  value: Decimal
  ref: string
  observedAt: IsoZ
}

export interface ContributorShare {
  contributorId: string
  /** Ratio, e.g. `0.30` for 30%. */
  share: Decimal
}

export interface KAnonResult {
  ok: boolean
  reasons: readonly string[]
}

export type TenorBucket = '0-3' | '3-6' | '6-12' | '12+'
