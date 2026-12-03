/* The alerts job over a fixture snapshot (05 §2.8; Invariant 21): all eight types fire once,
   a re-run inside the cooldown fires nothing, suppression writes the row but delivers
   nothing, strand_risk_critical CCs finance, ingest_stale pages internally. DB-free: the
   job's pure planners over domain/alerts. */
import { describe, expect, it } from 'vitest'

import { evaluate, type AlertHistory, type TenantSnapshot } from '@/domain/alerts'
import { Decimal, dec } from '@/domain/decimal'
import { ALERT_TYPE } from '@/domain/enums'
import { SUPPRESSION_CODE, mailVars, planDeliveries, severityOf, type Member } from '@/lib/report/alert-plan'
import { lastDigestSlot, timezoneOf } from '@/lib/report/digest-plan'

const NOW = '2026-11-03T09:00:00.000Z'
const clock = { iso: () => NOW, today: () => '2026-11-03' }

function snapshot(over: Partial<TenantSnapshot> = {}): TenantSnapshot {
  return {
    tenantId: 't1',
    openDealCommitmentIds: new Set(),
    commitments: [
      { commitmentId: 'c-critical', amountUsd: '300000', pStrand: dec('0.9'), previousPStrand: dec('0.3'), expectedStrandedUsd: dec('150000'), daysToExpiry: 60, endsOn: '2027-01-02', lockDate: '2026-11-10', forecastQuality: 'medium', exchangeable: true, finalExchangeUsed: false, runRateUsd7d: dec('5000'), forecastBandLowUsd: dec('900'), forecastBandHighUsd: dec('1100'), forecastSigmaUsd: dec('100') },
    ],
    providerAccounts: [{ providerAccountId: 'pa1', shareOfSpendPct: dec('0.4'), hoursSinceLastSuccessfulRun: 50 }],
    substitutionSignals: [{ model: 'm', provider: 'anthropic', tokenizerDeltaPct: dec('0.05'), servedProviderDiverges: false }],
    priceChangeEvents: [{ priceEventId: 'pp1', commitmentId: null, shareOfTrailing30dSpendPct: dec('0.1'), changePct: dec('0.5'), blastRadiusUsdPerMonth: dec('1000'), observedAt: NOW }],
    committedTotalUsd: new Decimal(300000),
    expiryWallCount90d: 1,
    weekSpend: null,
    blendedRateUsdPerMDtok: null,
    blendedRateWowDeltaPct: null,
    panelDecile: null,
    cacheHitRatePct: null,
    reasoningRatioPct: null,
    largestCacheMover: null,
    ingestCompletenessPct: null,
    recommendedAction: null,
    ...over,
  }
}

const members: Member[] = [
  { userId: 'u1', email: 'owner@x.example', locale: 'en', role: 'owner' },
  { userId: 'u2', email: 'finops@x.example', locale: 'tr', role: 'finops' },
  { userId: 'u3', email: 'finance@x.example', locale: 'en', role: 'finance' },
  { userId: 'u4', email: 'engineer@x.example', locale: 'en', role: 'engineer' },
]

describe('alerts job', () => {
  it('all eight alert types fire, and the Azure cliff is a commitment_expiring bucket', () => {
    const d = evaluate(snapshot(), clock, { firedAlerts: [] })
    expect(new Set(d.map((x) => x.alertType))).toEqual(new Set(ALERT_TYPE))
    expect(d.some((x) => x.alertType === 'commitment_expiring' && x.bucket === 'cliff-90')).toBe(true)
  })

  it('a second run inside the cooldown fires nothing (dedupe key)', () => {
    const first = evaluate(snapshot(), clock, { firedAlerts: [] })
    const history: AlertHistory = { firedAlerts: first.map((x) => ({ tenantId: 't1', commitmentId: x.commitmentId, alertType: x.alertType, bucket: x.bucket, firedAt: NOW })) }
    expect(evaluate(snapshot(), clock, history)).toHaveLength(0)
  })

  it('an open Desk engagement suppresses commitment alerts: row written with the DB code, no delivery', () => {
    const d = evaluate(snapshot({ openDealCommitmentIds: new Set(['c-critical']) }), clock, { firedAlerts: [] })
    const critical = d.find((x) => x.alertType === 'strand_risk_critical')!
    expect(critical.suppressed?.reason).toBe('open_deal')
    expect(SUPPRESSION_CODE[critical.suppressed!.reason]).toBe('open_desk_engagement')
    expect(planDeliveries(critical, members, 'x')).toEqual([])
  })

  it('strand_risk_critical is emailed to the register seats and CCs finance, never the engineer', () => {
    const critical = evaluate(snapshot(), clock, { firedAlerts: [] }).find((x) => x.alertType === 'strand_risk_critical')!
    const emails = planDeliveries(critical, members, 'x').filter((p) => p.channel === 'email').map((p) => p.recipient)
    expect(emails).toEqual(['owner@x.example', 'finops@x.example', 'finance@x.example'])
    expect(planDeliveries(critical, members, 'x').some((p) => p.channel === 'slack')).toBe(true)
  })

  it('strand_risk_opened does not CC finance', () => {
    const opened = evaluate(snapshot(), clock, { firedAlerts: [] }).find((x) => x.alertType === 'strand_risk_opened')!
    expect(planDeliveries(opened, members, 'x').map((p) => p.recipient)).not.toContain('finance@x.example')
  })

  it('ingest_stale pages ops.internal_alert and shows in-app', () => {
    const stale = evaluate(snapshot(), clock, { firedAlerts: [] }).find((x) => x.alertType === 'ingest_stale')!
    expect(planDeliveries(stale, members, 'x').map((p) => p.channel).sort()).toEqual(['in_app', 'internal_page'])
  })

  it('strand_lock_imminent is highest priority and stored as critical', () => {
    const lock = evaluate(snapshot(), clock, { firedAlerts: [] }).find((x) => x.alertType === 'strand_lock_imminent')!
    expect(severityOf(lock, 'warning')).toBe('critical')
  })

  it('mail variables are formatted by fmt-v0 and never empty', () => {
    const d = evaluate(snapshot(), clock, { firedAlerts: [] })
    const c = { id: 'c-critical', label: 'PTU', currency: 'USD', usdPerUnit: new Decimal(1), endsOn: '2027-01-02', expectedUsd: '150000', remainingUsd: '120000', lockDate: '2026-11-10' }
    const vars = mailVars(d.find((x) => x.alertType === 'strand_risk_critical')!, c, {})
    expect(vars).toEqual({ commitment: 'PTU', value: '$150,000', lockDate: '10 Nov 2026' })
  })
})

describe('digest schedule (Monday 08:00 tenant-local)', () => {
  it('New York before 08:00 on a Monday: the previous Monday closes the week before last', () => {
    expect(lastDigestSlot('America/New_York', '2026-09-14T09:00:00.000Z')).toEqual({ scheduledFor: '2026-09-07T12:00:00.000Z', weekStart: '2026-08-31', weekEnd: '2026-09-06' })
  })
  it('Istanbul after 08:00 on the same Monday: today closes last week', () => {
    expect(lastDigestSlot('Europe/Istanbul', '2026-09-14T09:00:00.000Z')).toEqual({ scheduledFor: '2026-09-14T05:00:00.000Z', weekStart: '2026-09-07', weekEnd: '2026-09-13' })
  })
  it('a zone outside the calendar table falls back to UTC and says so', () => {
    expect(timezoneOf('America/Chicago')).toEqual({ tz: 'UTC', fallback: true })
    expect(timezoneOf('Europe/Berlin')).toEqual({ tz: 'Europe/Berlin', fallback: false })
  })
})
