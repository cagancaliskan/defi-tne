/* domain/alerts digest() — 05 §2.8 weekly digest. Test: digest scheduled Monday
   08:00 tenant-local, and the top-3-by-expected_stranded ordering. */
import { describe, expect, it } from 'vitest'
import { dec } from '@/domain/decimal'
import { digest, type AlertClock, type CommitmentSnapshot, type TenantSnapshot } from '@/domain/alerts'

const CLOCK: AlertClock = { today: () => '2026-09-16', iso: () => '2026-09-16T09:00:00.000Z' } // a Wednesday

function commitment(id: string, expectedStrandedUsd: string, lockDate: string | null): CommitmentSnapshot {
  return {
    commitmentId: id,
    amountUsd: '100000',
    pStrand: null,
    previousPStrand: null,
    expectedStrandedUsd: dec(expectedStrandedUsd),
    daysToExpiry: null,
    endsOn: null,
    lockDate,
    forecastQuality: 'high',
    exchangeable: false,
    finalExchangeUsed: false,
    runRateUsd7d: null,
    forecastBandLowUsd: null,
    forecastBandHighUsd: null,
    forecastSigmaUsd: null,
  }
}

function snapshot(commitments: CommitmentSnapshot[]): TenantSnapshot {
  return {
    tenantId: 't-1',
    openDealCommitmentIds: new Set(),
    commitments,
    providerAccounts: [],
    substitutionSignals: [],
    priceChangeEvents: [],
    committedTotalUsd: dec('500000'),
    expiryWallCount90d: 2,
    weekSpend: { spendUsd: dec('12000'), bandLowUsd: dec('10000'), bandHighUsd: dec('15000') },
    blendedRateUsdPerMDtok: dec('4.20'),
    blendedRateWowDeltaPct: dec('0.02'),
    panelDecile: 4,
    cacheHitRatePct: dec('72.5'),
    reasoningRatioPct: dec('18.0'),
    largestCacheMover: 'workload-checkout',
    ingestCompletenessPct: dec('98.2'),
    recommendedAction: null,
  }
}

describe('domain/alerts digest()', () => {
  it('schedules for the coming Monday 08:00 tenant-local', () => {
    const body = digest(snapshot([]), CLOCK, 'Europe/Istanbul')
    // 2026-09-16 (Wed) -> next Monday 2026-09-21, 08:00 Istanbul local = 05:00 UTC.
    expect(body.scheduledFor).toBe('2026-09-21T05:00:00.000Z')
  })

  it('ranks the top 3 commitments by expected_stranded, descending, with strand_lock_date', () => {
    const s = snapshot([
      commitment('low', '1000', null),
      commitment('highest', '90000', '2026-10-01'),
      commitment('mid', '30000', null),
      commitment('second', '50000', '2026-11-01'),
    ])
    const body = digest(s, CLOCK)
    expect(body.topCommitmentsByExpectedStranded.map((c) => c.commitmentId)).toEqual(['highest', 'second', 'mid'])
    expect(body.topCommitmentsByExpectedStranded[0]!.lockDate).toBe('2026-10-01')
  })

  it('falls back to a neutral recommended action when the snapshot carries none', () => {
    const body = digest(snapshot([]), CLOCK)
    expect(body.recommendedAction.length).toBeGreaterThan(0)
  })

  it('carries the committed total and the 90-day expiry wall count through unchanged', () => {
    const body = digest(snapshot([]), CLOCK)
    expect(body.committedTotalUsd.toString()).toBe('500000')
    expect(body.expiryWallCount90d).toBe(2)
  })
})
