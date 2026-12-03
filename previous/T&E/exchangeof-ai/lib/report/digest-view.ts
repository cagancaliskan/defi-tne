/* The weekly digest body as figures — the digest archive page reads a stored
   `register.weekly_digest.body` (written by lib/jobs/digest.ts) and renders its eight
   contents through <Figure>. Pure. */
import type { AppObservation } from '@/lib/fmt/figure'
import type { DigestBody } from './digest-plan'

export type DigestView = {
  committed: AppObservation
  expiryWall: AppObservation
  weekSpend: AppObservation
  band: AppObservation
  top: { label: string; value: AppObservation; lockDate: string | null }[]
  blended: AppObservation
  wow: AppObservation
  cacheHit: AppObservation
  reasoning: AppObservation
  completeness: AppObservation
}

export function isDigestBody(b: unknown): b is DigestBody {
  return typeof b === 'object' && b !== null && (b as { schema?: string }).schema === 'weekly-digest-v1'
}

export function digestView(b: DigestBody): DigestView {
  const at = b.observedAt
  const base = { observedAt: at, sourceKind: 'derived' as const, quality: 'derived' as const }
  return {
    committed: { ...base, value: b.committedTotalUsd, unit: 'USD', decimals: 0, method: '#register-commitment', quality: 'measured' },
    expiryWall: { ...base, value: String(b.expiryWallCount90d), unit: 'count', decimals: 0, method: '#register-commitment', quality: 'measured' },
    weekSpend: { ...base, value: b.weekSpend?.spendUsd ?? null, unit: 'USD', decimals: 0, method: '#dtok-v0', quality: 'measured' },
    band: b.weekSpend
      ? { ...base, value: b.weekSpend.bandLowUsd, valueHigh: b.weekSpend.bandHighUsd, unit: 'USD', decimals: 0, method: '#strand-v0.1', sourceKind: 'estimate', methodologyVersion: 'strand-v0.1' }
      : { ...base, value: null, unit: 'USD', decimals: 0, method: '#strand-v0.1', sourceKind: 'estimate' },
    top: b.topCommitments.map((t) => ({ label: t.label, lockDate: t.lockDate, value: { ...base, value: t.expectedStrandedUsd, unit: 'USD', decimals: 0, method: '#strand-v0.1', sourceKind: 'estimate', methodologyVersion: 'strand-v0.1' } })),
    blended: { ...base, value: b.blendedRateUsdPerMDtok, unit: '$/M dTok', decimals: 2, method: '#dtok-v0', quality: 'measured' },
    wow: { ...base, value: b.blendedRateWowDeltaPct, unit: '%', decimals: 1, method: '#dtok-v0', signed: true },
    cacheHit: { ...base, value: b.cacheHitRatePct, unit: '%', decimals: 1, method: '#dtok-v0' },
    reasoning: { ...base, value: b.reasoningRatioPct, unit: '%', decimals: 1, method: '#dtok-v0' },
    completeness: { ...base, value: b.ingestCompletenessPct, unit: '%', decimals: 1, method: '#ingest-v0', quality: 'measured' },
  }
}
