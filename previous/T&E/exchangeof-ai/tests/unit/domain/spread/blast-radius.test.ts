import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { blastRadius } from '@/domain/spread'
import type { ListPricePoint, UsageAgg } from '@/domain/spread'

function usage(rateBasis: UsageAgg['rateBasis'], costUsd: number, dtok: number, grade = 'G2', region = 'us-east'): UsageAgg {
  return { costUsd: new Decimal(costUsd), dtokConsumed: new Decimal(dtok), rateBasis, grade, region, observedAt: '2026-09-01T00:00:00Z' }
}

describe('blastRadius — 16 §6.3 (5)', () => {
  it('excludes a future point covering < 5% of trailing-30d spend', () => {
    const lines = [usage('list', 1000, 1_000_000, 'G2', 'us-east'), usage('list', 10, 100_000, 'G9', 'us-east')] // G9 covers <5%
    const future: ListPricePoint[] = [{ provider: 'x', grade: 'G9', region: 'us-east', ratePerMillionDtok: new Decimal(999), effectiveFrom: '2099-01-01' }]
    const r = blastRadius(lines, future, 'list_rate')
    expect(r.monthlyDeltaUsd.toString()).toBe('0')
  })

  it('on-demand lines always feel a list move regardless of overageBasis', () => {
    const lines = [usage('list', 1000, 1_000_000, 'G2', 'us-east')] // 100% of spend, on-demand
    const future: ListPricePoint[] = [{ provider: 'x', grade: 'G2', region: 'us-east', ratePerMillionDtok: new Decimal(2000), effectiveFrom: '2099-01-01' }]
    const r = blastRadius(lines, future, 'committed_rate')
    // new cost = 2000 * (1M/1e6) = 2000; old cost = 1000; delta = 1000
    expect(r.monthlyDeltaUsd.toString()).toBe('1000')
    expect(r.onDemandShare.toString()).toBe('1')
    expect(r.committedShare.toString()).toBe('0')
  })

  it('a committed line is untouched when overage is priced at the committed rate', () => {
    const lines = [usage('committed', 1000, 1_000_000, 'G2', 'us-east')]
    const future: ListPricePoint[] = [{ provider: 'x', grade: 'G2', region: 'us-east', ratePerMillionDtok: new Decimal(2000), effectiveFrom: '2099-01-01' }]
    const r = blastRadius(lines, future, 'committed_rate')
    expect(r.monthlyDeltaUsd.toString()).toBe('0')
    expect(r.committedShare.toString()).toBe('1')
  })

  it('a committed line IS touched when overage is priced at list', () => {
    const lines = [usage('committed', 1000, 1_000_000, 'G2', 'us-east')]
    const future: ListPricePoint[] = [{ provider: 'x', grade: 'G2', region: 'us-east', ratePerMillionDtok: new Decimal(2000), effectiveFrom: '2099-01-01' }]
    const r = blastRadius(lines, future, 'list_rate')
    expect(r.monthlyDeltaUsd.toString()).toBe('1000')
  })

  it('zero trailing-30d spend returns all zeros, not a division error', () => {
    const r = blastRadius([], [], 'list_rate')
    expect(r.monthlyDeltaUsd.toString()).toBe('0')
    expect(r.committedShare.toString()).toBe('0')
    expect(r.onDemandShare.toString()).toBe('0')
  })
})
