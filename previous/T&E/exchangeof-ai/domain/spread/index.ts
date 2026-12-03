/* domain/spread — spread-v0 (16 §6.3; 05 §2.6; docs/design/panel/integrity.md §3.5).
   Barrel export; every consumer imports from '@/domain/spread'. */
export { onerousIndicated, type OnerousResult } from './above-market-flag'
export { basisMix, dollarHeadlineSuppressed } from './basis-mix'
export { type BlastRadiusResult, blastRadius } from './blast-radius'
export { provisionRelevant } from './exit-cap'
export { REFERENCE_RANK, rankOf } from './rank'
export { cheapestEquivalentGrade, obligedUnitsRemaining, realisedCommittedRate, sameMixListBenchmark } from './rates'
export { type RoutingSignal, routingSignal } from './routing'
export { type SpreadTotals, type SpreadTotalsInput, spreadTotals } from './totals'
export type { BasisMix, IsoDate, ListPricePoint, MarketReference, ReferenceBasis, UsageAgg } from './types'
