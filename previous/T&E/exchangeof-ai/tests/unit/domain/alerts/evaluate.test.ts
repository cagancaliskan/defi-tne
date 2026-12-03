/* domain/alerts evaluate() — 05 §2.8, Invariant 21. Tests: fixture suite fires all eight;
   re-evaluation inside cooldown yields no duplicate; suppression with an open deal; cliff
   buckets fire independent of ends_on; CC finance on critical. */
import { describe, expect, it } from 'vitest'
import { dec } from '@/domain/decimal'
import { evaluate, type AlertClock, type CommitmentSnapshot, type TenantSnapshot } from '@/domain/alerts'
import type { AlertType } from '@/domain/enums'

const CLOCK: AlertClock = { today: () => '2026-09-14', iso: () => '2026-09-14T09:00:00.000Z' }

function commitment(overrides: Partial<CommitmentSnapshot> = {}): CommitmentSnapshot {
  return {
    commitmentId: 'c-1',
    amountUsd: '100000',
    pStrand: null,
    previousPStrand: null,
    expectedStrandedUsd: null,
    daysToExpiry: null,
    endsOn: null,
    lockDate: null,
    forecastQuality: 'high',
    exchangeable: false,
    finalExchangeUsed: false,
    runRateUsd7d: null,
    forecastBandLowUsd: null,
    forecastBandHighUsd: null,
    forecastSigmaUsd: null,
    ...overrides,
  }
}

function snapshot(overrides: Partial<TenantSnapshot> = {}): TenantSnapshot {
  return {
    tenantId: 't-1',
    openDealCommitmentIds: new Set(),
    commitments: [],
    providerAccounts: [],
    substitutionSignals: [],
    priceChangeEvents: [],
    committedTotalUsd: dec('0'),
    expiryWallCount90d: 0,
    weekSpend: null,
    blendedRateUsdPerMDtok: null,
    blendedRateWowDeltaPct: null,
    panelDecile: null,
    cacheHitRatePct: null,
    reasoningRatioPct: null,
    largestCacheMover: null,
    ingestCompletenessPct: null,
    recommendedAction: null,
    ...overrides,
  }
}

describe('domain/alerts evaluate() — the fixture suite fires all eight PRD §2.8 types', () => {
  it('strand_risk_opened: p_strand crosses 0.50 and expected_stranded clears the floor', () => {
    const s = snapshot({
      commitments: [
        commitment({ commitmentId: 'c-opened', previousPStrand: dec('0.40'), pStrand: dec('0.55'), expectedStrandedUsd: dec('20000'), amountUsd: '100000' }),
      ],
    })
    const decisions = evaluate(s, CLOCK, { firedAlerts: [] })
    expect(decisions.some((d) => d.alertType === 'strand_risk_opened')).toBe(true)
  })

  it('does NOT fire strand_risk_opened when expected_stranded is below max($10k, 5% of amount)', () => {
    const s = snapshot({
      commitments: [commitment({ previousPStrand: dec('0.40'), pStrand: dec('0.55'), expectedStrandedUsd: dec('1000'), amountUsd: '100000' })],
    })
    expect(evaluate(s, CLOCK, { firedAlerts: [] }).some((d) => d.alertType === 'strand_risk_opened')).toBe(false)
  })

  it('does NOT fire strand_risk_opened when p_strand was already >= 0.50 (no crossing)', () => {
    const s = snapshot({
      commitments: [commitment({ previousPStrand: dec('0.60'), pStrand: dec('0.65'), expectedStrandedUsd: dec('50000'), amountUsd: '100000' })],
    })
    expect(evaluate(s, CLOCK, { firedAlerts: [] }).some((d) => d.alertType === 'strand_risk_opened')).toBe(false)
  })

  it('strand_risk_critical: p_strand > 0.80 and days_to_expiry <= 90, CC finance', () => {
    const s = snapshot({
      commitments: [commitment({ commitmentId: 'c-critical', pStrand: dec('0.85'), daysToExpiry: 45 })],
    })
    const decisions = evaluate(s, CLOCK, { firedAlerts: [] })
    const critical = decisions.find((d) => d.alertType === 'strand_risk_critical')
    expect(critical).toBeDefined()
    expect(critical!.ccRoles).toContain('finance')
  })

  it('does NOT fire strand_risk_critical when days_to_expiry > 90', () => {
    const s = snapshot({ commitments: [commitment({ pStrand: dec('0.90'), daysToExpiry: 91 })] })
    expect(evaluate(s, CLOCK, { firedAlerts: [] }).some((d) => d.alertType === 'strand_risk_critical')).toBe(false)
  })

  it('strand_lock_imminent: lock_date <= today + 14, highest priority', () => {
    const s = snapshot({ commitments: [commitment({ commitmentId: 'c-lock', lockDate: '2026-09-20' })] })
    const decisions = evaluate(s, CLOCK, { firedAlerts: [] })
    const lock = decisions.find((d) => d.alertType === 'strand_lock_imminent')
    expect(lock).toBeDefined()
    expect(lock!.priority).toBe('highest')
  })

  it('commitment_expiring: fires every milestone bucket already reached', () => {
    const s = snapshot({ commitments: [commitment({ commitmentId: 'c-exp', daysToExpiry: 30, endsOn: '2026-10-14' })] })
    const decisions = evaluate(s, CLOCK, { firedAlerts: [] }).filter((d) => d.alertType === 'commitment_expiring' && d.commitmentId === 'c-exp')
    expect(decisions.map((d) => d.bucket).sort()).toEqual(['T-30', 'T-60', 'T-90'])
  })

  it('commitment_expiring cliff buckets fire independent of ends_on (integrity.md §5#7)', () => {
    // today 2026-09-14 -> AZURE_EXCHANGE_POLICY_CLIFF 2027-02-01 is 140 days away: no
    // cliff bucket yet. Move the commitment's OWN ends_on far into the future (its normal
    // expiry buckets do not fire) and instead assert the cliff bucket fires from a clock
    // close enough to the policy date, proving the cliff ignores ends_on entirely.
    const closeToCliff: AlertClock = { today: () => '2026-11-10', iso: () => '2026-11-10T09:00:00.000Z' } // 83 days to 2027-02-01
    const s = snapshot({
      commitments: [
        commitment({ commitmentId: 'c-cliff', daysToExpiry: 900, endsOn: '2029-01-01', exchangeable: true, finalExchangeUsed: false }),
      ],
    })
    const decisions = evaluate(s, closeToCliff, { firedAlerts: [] }).filter((d) => d.commitmentId === 'c-cliff')
    expect(decisions.some((d) => d.alertType === 'commitment_expiring' && d.bucket === 'cliff-90')).toBe(true)
    // the commitment's own T-90 milestone must NOT have fired (ends_on is 900 days out):
    expect(decisions.some((d) => d.bucket === 'T-90')).toBe(false)
  })

  it('the cliff bucket does not fire once final_exchange_used is true', () => {
    const closeToCliff: AlertClock = { today: () => '2026-11-10', iso: () => '2026-11-10T09:00:00.000Z' }
    const s = snapshot({
      commitments: [commitment({ commitmentId: 'c-used', exchangeable: true, finalExchangeUsed: true })],
    })
    expect(evaluate(s, closeToCliff, { firedAlerts: [] }).some((d) => d.bucket.startsWith('cliff-'))).toBe(false)
  })

  it('run_rate_break: 7-day run rate more than 3 sigma outside the forecast band', () => {
    const s = snapshot({
      commitments: [
        commitment({
          commitmentId: 'c-rr',
          runRateUsd7d: dec('50000'),
          forecastBandLowUsd: dec('10000'),
          forecastBandHighUsd: dec('20000'),
          forecastSigmaUsd: dec('1000'),
        }),
      ],
    })
    expect(evaluate(s, CLOCK, { firedAlerts: [] }).some((d) => d.alertType === 'run_rate_break')).toBe(true)
  })

  it('does NOT fire run_rate_break inside 3 sigma of the band', () => {
    const s = snapshot({
      commitments: [
        commitment({
          runRateUsd7d: dec('20500'),
          forecastBandLowUsd: dec('10000'),
          forecastBandHighUsd: dec('20000'),
          forecastSigmaUsd: dec('1000'),
        }),
      ],
    })
    expect(evaluate(s, CLOCK, { firedAlerts: [] }).some((d) => d.alertType === 'run_rate_break')).toBe(false)
  })

  it('price_change_detected: >=5% of trailing-30d spend, moved >=5%, carries the blast radius', () => {
    const s = snapshot({
      priceChangeEvents: [
        {
          priceEventId: 'pp-1',
          commitmentId: null,
          shareOfTrailing30dSpendPct: dec('0.10'),
          changePct: dec('0.5'),
          blastRadiusUsdPerMonth: dec('4200'),
          observedAt: '2026-09-01T00:00:00.000Z',
        },
      ],
    })
    const decisions = evaluate(s, CLOCK, { firedAlerts: [] })
    const priceChange = decisions.find((d) => d.alertType === 'price_change_detected')
    expect(priceChange).toBeDefined()
    expect(priceChange!.detail.blastRadiusUsdPerMonth).toBe('4200')
  })

  it('ingest_stale: >5% of spend, no successful run in 48h', () => {
    const s = snapshot({ providerAccounts: [{ providerAccountId: 'pa-1', shareOfSpendPct: dec('0.06'), hoursSinceLastSuccessfulRun: 60 }] })
    expect(evaluate(s, CLOCK, { firedAlerts: [] }).some((d) => d.alertType === 'ingest_stale')).toBe(true)
  })

  it('substitution_signal: one-sided tokenizer drift >3% over 7 days', () => {
    const s = snapshot({
      substitutionSignals: [{ model: 'claude-sonnet-5', provider: 'anthropic', tokenizerDeltaPct: dec('0.05'), servedProviderDiverges: false }],
    })
    expect(evaluate(s, CLOCK, { firedAlerts: [] }).some((d) => d.alertType === 'substitution_signal')).toBe(true)
  })

  it('substitution_signal also fires on served_provider divergence alone', () => {
    const s = snapshot({
      substitutionSignals: [{ model: 'gpt-5', provider: 'openai', tokenizerDeltaPct: null, servedProviderDiverges: true }],
    })
    expect(evaluate(s, CLOCK, { firedAlerts: [] }).some((d) => d.alertType === 'substitution_signal')).toBe(true)
  })

  it('every one of the eight PRD §2.8 alert types fires somewhere in the fixture suite above', () => {
    const fired = new Set<AlertType>()
    const commitments = [
      commitment({ commitmentId: 'a', previousPStrand: dec('0.10'), pStrand: dec('0.60'), expectedStrandedUsd: dec('50000') }),
      commitment({ commitmentId: 'b', pStrand: dec('0.90'), daysToExpiry: 10 }),
      commitment({ commitmentId: 'c', lockDate: '2026-09-15' }),
      commitment({ commitmentId: 'd', daysToExpiry: 5, endsOn: '2026-09-19' }),
      commitment({
        commitmentId: 'e',
        runRateUsd7d: dec('99999'),
        forecastBandLowUsd: dec('1000'),
        forecastBandHighUsd: dec('2000'),
        forecastSigmaUsd: dec('10'),
      }),
    ]
    const s = snapshot({
      commitments,
      priceChangeEvents: [
        { priceEventId: 'pp-x', commitmentId: null, shareOfTrailing30dSpendPct: dec('0.2'), changePct: dec('0.3'), blastRadiusUsdPerMonth: dec('900'), observedAt: '2026-09-01T00:00:00.000Z' },
      ],
      providerAccounts: [{ providerAccountId: 'pa-x', shareOfSpendPct: dec('0.5'), hoursSinceLastSuccessfulRun: 72 }],
      substitutionSignals: [{ model: 'm', provider: 'p', tokenizerDeltaPct: dec('0.1'), servedProviderDiverges: false }],
    })
    for (const d of evaluate(s, CLOCK, { firedAlerts: [] })) fired.add(d.alertType)
    expect([...fired].sort()).toEqual(
      [
        'commitment_expiring',
        'ingest_stale',
        'price_change_detected',
        'run_rate_break',
        'strand_lock_imminent',
        'strand_risk_critical',
        'strand_risk_opened',
        'substitution_signal',
      ].sort(),
    )
  })
})

describe('domain/alerts evaluate() — dedupe, cooldown, suppression', () => {
  it('re-evaluation inside the cooldown window yields no duplicate', () => {
    const s = snapshot({ commitments: [commitment({ pStrand: dec('0.90'), daysToExpiry: 10 })] })
    const first = evaluate(s, CLOCK, { firedAlerts: [] })
    const critical = first.find((d) => d.alertType === 'strand_risk_critical')!
    const historyAfterFirst = { firedAlerts: [{ tenantId: s.tenantId, commitmentId: critical.commitmentId, alertType: critical.alertType, bucket: critical.bucket, firedAt: critical.firedAt }] }
    const second = evaluate(s, CLOCK, historyAfterFirst)
    expect(second.some((d) => d.alertType === 'strand_risk_critical')).toBe(false)
  })

  it('two identical candidates within one evaluate() call are also deduped', () => {
    // Two commitments cannot share a bucket collision in practice (bucket includes no
    // commitment id inside itself, but dedupeKey does) — this asserts the SAME
    // commitment does not get emitted twice for the same alert/bucket from one call.
    const s = snapshot({ commitments: [commitment({ commitmentId: 'only', pStrand: dec('0.90'), daysToExpiry: 5 })] })
    const decisions = evaluate(s, CLOCK, { firedAlerts: [] }).filter((d) => d.alertType === 'strand_risk_critical')
    expect(decisions.length).toBe(1)
  })

  it('suppressed when an open Layer 1 engagement exists on the commitment (05 §2.8 alert hygiene)', () => {
    const s = snapshot({
      commitments: [commitment({ commitmentId: 'c-open-deal', previousPStrand: dec('0.1'), pStrand: dec('0.9'), expectedStrandedUsd: dec('50000') })],
      openDealCommitmentIds: new Set(['c-open-deal']),
    })
    const decisions = evaluate(s, CLOCK, { firedAlerts: [] })
    const opened = decisions.find((d) => d.alertType === 'strand_risk_opened')
    expect(opened).toBeDefined()
    expect(opened!.suppressed).toEqual({ reason: 'open_deal' })
  })

  it('a dollar alert is suppressed when forecast_quality is low', () => {
    const s = snapshot({
      commitments: [
        commitment({ commitmentId: 'c-low-q', pStrand: dec('0.90'), daysToExpiry: 10, forecastQuality: 'low' }),
      ],
    })
    const critical = evaluate(s, CLOCK, { firedAlerts: [] }).find((d) => d.alertType === 'strand_risk_critical')!
    expect(critical.suppressed).toEqual({ reason: 'forecast_quality_low' })
  })

  it('a non-dollar alert (commitment_expiring) is NOT suppressed by low forecast quality', () => {
    const s = snapshot({ commitments: [commitment({ daysToExpiry: 5, forecastQuality: 'low' })] })
    const expiring = evaluate(s, CLOCK, { firedAlerts: [] }).find((d) => d.alertType === 'commitment_expiring')!
    expect(expiring.suppressed).toBeNull()
  })
})
