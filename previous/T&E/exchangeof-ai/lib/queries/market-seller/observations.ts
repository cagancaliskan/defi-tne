/* Figures for the seller side — every number a page shows is built here as an
   `AppObservation` (fmt-v0 contract: unit, column precision, observedAt in Z, quality,
   sourceKind, method anchor).

   Colour is a truth claim (ADR-07): the corridor, a list-rate equivalent, a quote and a
   screen ratio are `derived` / `posted` / `quote` — accent, never amber. Only a SETTLED
   transfer price is `transacted`, and it carries n = 1 (one transaction). */
import type { DataQuality, SourceKind } from '@/domain/enums'
import type { AppObservation } from '@/lib/fmt/figure'
import type { Unit } from '@/lib/fmt/fmt-v0'

/** The fmt-v0 unit for a price PER instrument unit in a settlement currency. The closed
 *  Unit set has USD rate units for the three capacity instruments; a TRY price renders as
 *  TRY money with the instrument unit beside it (the page prints the unit). A price per
 *  USD of commitment is itself a USD amount. */
export function priceUnit(instrumentUnit: string, currency: string): Unit {
  if (currency === 'TRY') return 'TRY'
  switch (instrumentUnit) {
    case 'PTU-month':
      return '$/PTU-mo'
    case 'GSU-month':
      return '$/GSU-mo'
    case 'GPU-hour':
      return '$/GPU-hr'
    default:
      return 'USD'
  }
}

/** Whether the unit string already names the instrument unit (so the page need not). */
export function unitCarriesDenominator(u: Unit): boolean {
  return u.includes('/')
}

/** Decimals for a per-unit price column: a price per dollar needs four places to be read. */
export function priceDecimals(instrumentUnit: string): number {
  return instrumentUnit === 'USD' ? 4 : 2
}

/** A quantity of instrument units. Dollar-denominated instruments are money; everything
 *  else is a count in its native unit (the unit string is printed beside it). */
export function quantityUnit(instrumentUnit: string): Unit {
  return instrumentUnit === 'USD' ? 'USD' : 'count'
}

export function quantityDecimals(instrumentUnit: string): number {
  return instrumentUnit === 'USD' ? 2 : 0
}

export function obs(
  value: string | null,
  o: { unit: Unit; decimals: number; observedAt: string; sourceKind: SourceKind; quality?: DataQuality; method: `#${string}`; signed?: boolean; usdRef?: string; methodologyVersion?: string; n?: number },
): AppObservation {
  return {
    value,
    unit: o.unit,
    decimals: o.decimals,
    observedAt: o.observedAt,
    quality: o.quality ?? (o.sourceKind === 'derived' ? 'derived' : 'measured'),
    sourceKind: o.sourceKind,
    method: o.method,
    signed: o.signed,
    usdRef: o.usdRef,
    methodologyVersion: o.methodologyVersion,
    n: o.n,
  }
}

export function countObs(n: number, observedAt: string, method: `#${string}` = '#market'): AppObservation {
  return obs(String(n), { unit: 'count', decimals: 0, observedAt, sourceKind: 'derived', quality: 'measured', method })
}
