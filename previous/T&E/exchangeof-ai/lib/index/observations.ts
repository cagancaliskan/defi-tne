/* AppObservations for the index area. Every figure an index page or the public series page
   shows is built here, so the colour rule and the sample-count rule are decided once:

     · a PUBLISHED, UNFLAGGED point is `transacted` — amber (ADR-07: "published series points").
       It carries n (transactions), pairs, "Based on n transactions" and the methodology version.
     · a published FLAGGED point is an `assessment` (04 §8.3: "at launch the index is an
       assessment, and must be labelled one") — accent, never amber, still with its n.
     · an unpublished draft is `derived` — accent.
     · a reference row's rate is `transacted` only for a print; an attested committed rate is
       `derived`, a quote is `quote`.
     · methodology parameters and licence tier prices are `derived`/`estimate` with their
       provenance tag. */
import { dec } from '@/domain/decimal'
import type { ProvenanceTag, ReferenceBasis, SourceKind } from '@/domain/enums'
import type { AppObservation } from '@/lib/fmt/figure'
import { UNITS, type Unit } from '@/lib/fmt/fmt-v0'
import { decStr } from './assessment'

const METHOD = '#ref-v0' as const

/** The series unit as fmt-v0 spells it; anything unknown is shown per unit, never guessed. */
export function seriesUnit(unit: string): Unit {
  return (UNITS as readonly string[]).includes(unit) ? (unit as Unit) : 'per_unit'
}

/** Instrument units (`market.instrument_rule.unit`) → fmt-v0 rate units, USD only. */
export function instrumentRateUnit(unit: string, currency: string): Unit {
  if (currency !== 'USD') return 'per_unit'
  switch (unit) {
    case 'PTU-month':
      return '$/PTU-mo'
    case 'GSU-month':
      return '$/GSU-mo'
    case 'GPU-hour':
      return '$/GPU-hr'
    case 'M dTok':
    case 'per_million_dtok':
      return '$/M dTok'
    default:
      return seriesUnit(unit)
  }
}

/** Column precision for a rate unit (fmt-v0 rule 2: a property of the column). */
export function decimalsFor(unit: Unit): number {
  return unit === 'per_unit' ? 4 : 2
}

export type PointLike = {
  value: string | null
  nTx: number
  nPairs: number
  flagged: boolean
  publishedAt: string | null
  createdAt?: string
  methodologyVersion: string
}

export function pointSourceKind(p: Pick<PointLike, 'flagged' | 'publishedAt'>): SourceKind {
  if (!p.publishedAt) return 'derived'
  return p.flagged ? 'assessment' : 'transacted'
}

export function pointObservation(p: PointLike, unit: string, nLabel: string, fallbackAt: string): AppObservation {
  const u = seriesUnit(unit)
  const n = p.nTx
  const hasValue = p.value !== null && n > 0
  return {
    value: hasValue ? p.value : null,
    unit: u,
    decimals: decimalsFor(u),
    observedAt: p.publishedAt ?? p.createdAt ?? fallbackAt,
    quality: 'measured',
    sourceKind: pointSourceKind(p),
    n,
    nLabel,
    pairs: Math.min(p.nPairs, n),
    published: p.publishedAt !== null && n > 0 ? true : undefined,
    methodologyVersion: p.methodologyVersion,
    method: METHOD,
    // A published point is a LEVEL, never a change: no "+" (DESIGN-DIRECTION §2.2, §6 — the
    // sign belongs to a delta). It was `signed: true` until the Wave 1 closing gate.
  }
}

export function countObservation(n: number, observedAt: string): AppObservation {
  return { value: String(n), unit: 'count', decimals: 0, observedAt, quality: 'measured', sourceKind: 'derived', method: METHOD }
}

/** A 0–1 share as a percentage figure. */
export function shareObservation(share: string | null, observedAt: string, decimals = 1): AppObservation {
  return {
    value: share === null ? null : decStr(dec(share).mul(100)),
    unit: '%',
    decimals,
    observedAt,
    quality: 'measured',
    sourceKind: 'derived',
    method: METHOD,
  }
}

export function attributionObservation(v: string | null | undefined, unit: string, observedAt: string): AppObservation {
  const u = seriesUnit(unit)
  return { value: v ?? null, unit: u, decimals: decimalsFor(u), observedAt, quality: 'derived', sourceKind: 'derived', method: METHOD, signed: true }
}

export function referenceSourceKind(basis: ReferenceBasis): SourceKind {
  switch (basis) {
    case 'venue_print':
    case 'desk_brokered':
      return 'transacted'
    case 'venue_quote':
      return 'quote'
    case 'posted_rate':
      return 'posted'
    case 'modelled':
      return 'estimate'
    default:
      return 'derived'
  }
}

export function referenceObservation(r: { rate: string; unit: string; currency: string; basis: ReferenceBasis; nInputs: number; observedAt: string; methodologyVersion?: string | null }): AppObservation {
  const u = instrumentRateUnit(r.unit, r.currency)
  const kind = referenceSourceKind(r.basis)
  return {
    value: r.rate,
    unit: u,
    decimals: decimalsFor(u),
    observedAt: r.observedAt,
    quality: 'measured',
    sourceKind: kind,
    n: kind === 'transacted' ? Math.max(1, r.nInputs) : undefined,
    methodologyVersion: r.methodologyVersion ?? undefined,
    // A reference rate is a LEVEL, like a published point: no "+" (walk loop 3, "+$100.00").
    method: METHOD,
  }
}

/** A methodology parameter: a ratio (×), a count, or a share, with its provenance tag. */
export function paramObservation(value: string, unit: Unit, decimals: number, observedAt: string, tag?: ProvenanceTag): AppObservation {
  return {
    value: unit === '%' ? decStr(dec(value).mul(100)) : value,
    unit,
    decimals,
    observedAt,
    quality: tag === 'EST' ? 'estimated' : 'measured',
    sourceKind: tag === 'EST' ? 'estimate' : 'derived',
    provenanceTag: tag,
    method: METHOD,
  }
}

export function moneyObservation(amount: string, currency: string, observedAt: string, tag?: ProvenanceTag): AppObservation {
  const u: Unit = currency === 'TRY' ? 'TRY' : 'USD'
  return { value: amount, unit: u, decimals: 2, observedAt, quality: tag === 'EST' ? 'estimated' : 'measured', sourceKind: 'estimate', provenanceTag: tag, method: '#fees' }
}
