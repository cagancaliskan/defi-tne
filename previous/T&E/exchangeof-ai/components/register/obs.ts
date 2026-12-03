/* Figure builders for the Register pages. Every figure a Register page shows is built here
   from a stored row, so the five things Invariant 17 asks for — unit, column precision,
   observedAt (the row's own instant, never the render clock), data-quality label,
   completeness — cannot be forgotten on one page and remembered on the next. */
import type { AppObservation } from '@/lib/fmt/figure'
import type { Currency, Unit } from '@/lib/fmt/fmt-v0'
import type { DataQuality } from '@/domain/enums'
import { completenessOf } from '@/lib/queries/register/observations'

export const METHOD = {
  strand: '#strand-v0.1',
  spread: '#spread-v0.1',
  dtok: '#dtok-v0',
  lease: '#lease-v0',
  ingest: '#ingest-v0',
  fees: '#fees',
} as const

type Base = { observedAt: string; quality?: DataQuality; method?: `#${string}`; methodologyVersion?: string; completenessPct?: string | null; completeness?: number }

function common(b: Base, fallbackMethod: `#${string}`): Pick<AppObservation, 'observedAt' | 'quality' | 'method' | 'methodologyVersion' | 'completeness'> {
  return {
    observedAt: b.observedAt,
    quality: b.quality ?? 'derived',
    method: b.method ?? fallbackMethod,
    methodologyVersion: b.methodologyVersion,
    completeness: b.completeness ?? completenessOf(b.completenessPct ?? null),
  }
}

/** Money in its own currency (ADR-06). `usdRef` beside a TRY amount (03 §4 / 20 §7). */
export function moneyObs(value: string | null, currency: string, b: Base & { valueHigh?: string | null; usdRef?: string | null; sourceKind?: AppObservation['sourceKind'] }): AppObservation {
  const cur: Currency = currency === 'TRY' ? 'TRY' : 'USD'
  const quality = value === null ? 'unmeasurable' : (b.quality ?? 'derived')
  return {
    ...common({ ...b, quality }, METHOD.strand),
    value: value === null ? (quality === 'unmeasurable' ? null : null) : value,
    ...(b.valueHigh !== undefined && value !== null && b.valueHigh !== null ? { valueHigh: b.valueHigh } : {}),
    unit: cur as Unit,
    currency: cur,
    decimals: 2,
    sourceKind: b.sourceKind ?? 'derived',
    ...(b.usdRef && cur !== 'USD' ? { usdRef: b.usdRef } : {}),
  }
}

export function rateObs(value: string | null, b: Base & { unit?: Unit; decimals?: number }): AppObservation {
  return {
    ...common({ ...b, quality: value === null ? 'unmeasurable' : (b.quality ?? 'derived') }, METHOD.spread),
    value: value,
    unit: b.unit ?? '$/M dTok',
    decimals: b.decimals ?? 2,
    sourceKind: 'derived',
  }
}

/** A ratio stored 0–1, shown as a percentage. */
export function pctObs(ratio: string | null, b: Base & { decimals?: number; alreadyPct?: boolean }): AppObservation {
  let value: string | null = null
  if (ratio !== null) {
    const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(ratio.trim())
    if (m) {
      if (b.alreadyPct) value = ratio
      else {
        // ×100 on the decimal string, without floats: shift the point two places.
        const [, sign, whole, frac = ''] = m
        const padded = frac.padEnd(2, '0')
        const intPart = (whole + padded.slice(0, 2)).replace(/^0+(?=\d)/, '')
        const rest = padded.slice(2)
        value = `${sign}${intPart}${rest ? '.' + rest : ''}`
      }
    }
  }
  return {
    ...common({ ...b, quality: value === null ? 'unmeasurable' : (b.quality ?? 'derived') }, METHOD.dtok),
    value,
    unit: '%',
    decimals: b.decimals ?? 1,
    sourceKind: 'derived',
  }
}

export function ratioObs(value: string | null, b: Base & { decimals?: number }): AppObservation {
  return {
    ...common({ ...b, quality: value === null ? 'unmeasurable' : (b.quality ?? 'derived') }, METHOD.dtok),
    value,
    unit: '×',
    decimals: b.decimals ?? 2,
    sourceKind: 'derived',
  }
}

export function daysObs(days: number | null, b: Base): AppObservation {
  return {
    ...common({ ...b, quality: days === null ? 'unmeasurable' : (b.quality ?? 'measured') }, METHOD.strand),
    value: days === null ? null : String(days),
    unit: 'days',
    decimals: 0,
    sourceKind: 'derived',
  }
}

export function countObs(n: number | null, b: Base): AppObservation {
  return {
    ...common({ ...b, quality: n === null ? 'unmeasurable' : (b.quality ?? 'measured') }, METHOD.ingest),
    value: n === null ? null : String(n),
    unit: 'count',
    decimals: 0,
    sourceKind: 'derived',
  }
}

/** A commitment's own entered term, labelled by its verification state (PRD §2.2.3). */
export function termQuality(dataQuality: string): DataQuality {
  return dataQuality === 'verified' ? 'measured' : dataQuality === 'derived' ? 'derived' : 'estimated'
}

/** The em-dash slot for "not yet measured" (product.md §0). */
export function emptyObs(unit: Unit, decimals: number, observedAt: string, method: `#${string}` = METHOD.strand): AppObservation {
  return { value: null, unit, decimals, observedAt, quality: 'unmeasurable', sourceKind: 'derived', method }
}
