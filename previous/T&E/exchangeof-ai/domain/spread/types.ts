/* Types for spread-v0 (16 §6.3; 05 §2.6; docs/design/panel/integrity.md §3.5). This
   package defines its own input shapes rather than importing DB row types — domain/* is
   pure TS with no I/O, and the DB schema (P1) and the register/market query layers (later
   waves) map their rows onto these at the boundary. */
import type { Decimal } from '@/domain/decimal'
import type { ReferenceBasis } from '@/domain/enums'

export type { ReferenceBasis }
export type IsoDate = string

/** One usage line aggregated for the realised-rate computation (05 §2.6 "committed
 *  effective rate"): cost incurred and the dTok that earned it, tagged by the rate basis
 *  that priced it. `dtokConsumed` is a raw dTok count, never pre-divided by 1e6. */
export interface UsageAgg {
  costUsd: Decimal
  dtokConsumed: Decimal
  rateBasis: 'committed' | 'list' | 'promotional' | 'derived'
  grade: string
  region: string
  observedAt: IsoDate
}

/** A published list price row (04 §2 equivalence key: grade × region × data class,
 *  data_class folded into the caller's own filtering since v0's benchmarks only need
 *  grade + region to reproduce the corpus's worked examples). */
export interface ListPricePoint {
  provider: string
  grade: string
  region: string
  ratePerMillionDtok: Decimal
  effectiveFrom: IsoDate
  effectiveTo?: IsoDate | null
}

/** A forward-price reference row (05 §2.6 `market_reference`). `weight` defaults to 1 —
 *  callers holding `input_hhi`-adjusted weights pass them through. */
export interface MarketReference {
  basis: ReferenceBasis
  rate: Decimal
  weight?: Decimal
}

/** Share of each `ReferenceBasis` in a set of references; every enum member is present,
 *  zero where unrepresented (05 §2.6: "Publish the mix, never the blended number alone"). */
export type BasisMix = Record<ReferenceBasis, Decimal>
