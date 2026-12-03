import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { cheapestEquivalentGrade, obligedUnitsRemaining, realisedCommittedRate, sameMixListBenchmark } from '@/domain/spread'
import type { ListPricePoint, UsageAgg } from '@/domain/spread'

function usage(rateBasis: UsageAgg['rateBasis'], costUsd: number, dtok: number, grade = 'G2', region = 'us-east'): UsageAgg {
  return { costUsd: new Decimal(costUsd), dtokConsumed: new Decimal(dtok), rateBasis, grade, region, observedAt: '2026-09-01T00:00:00Z' }
}

describe('realisedCommittedRate — 16 §6.3 (1)', () => {
  it('Σcost(committed) ÷ (Σdtok ÷ 1e6), $/M dTok', () => {
    const lines = [usage('committed', 200, 10_000_000), usage('committed', 300, 20_000_000), usage('list', 999, 1)]
    // committed cost = 500, committed dtok = 30e6 -> 30 M dTok -> 500/30
    expect(realisedCommittedRate(lines).toString()).toBe('16.66666666666666666666666666666666666667')
  })
  it('is 0 with no committed volume, not a division error', () => {
    expect(realisedCommittedRate([usage('list', 100, 1)]).toString()).toBe('0')
  })
})

describe('sameMixListBenchmark — 16 §6.3 (2)', () => {
  it('replays the committed mix against today’s list price for the same (grade, region)', () => {
    const lines = [usage('committed', 0, 10_000_000, 'G2', 'us-east'), usage('committed', 0, 10_000_000, 'G3', 'us-east')]
    const list: ListPricePoint[] = [
      { provider: 'openai', grade: 'G2', region: 'us-east', ratePerMillionDtok: new Decimal(10), effectiveFrom: '2026-01-01' },
      { provider: 'openai', grade: 'G3', region: 'us-east', ratePerMillionDtok: new Decimal(20), effectiveFrom: '2026-01-01' },
    ]
    // 10 M dTok at $10 + 10 M dTok at $20, equal weight -> average $15
    expect(sameMixListBenchmark(lines, list).toString()).toBe('15')
  })
  it('excludes lines with no matching list point from both sides of the average', () => {
    const lines = [usage('committed', 0, 10_000_000, 'G9', 'us-east')]
    expect(sameMixListBenchmark(lines, []).toString()).toBe('0')
  })
})

describe('cheapestEquivalentGrade — 16 §6.3 (3)', () => {
  it('the minimum $/M dTok at the grade, across all providers, at list', () => {
    const list: ListPricePoint[] = [
      { provider: 'a', grade: 'G2', region: 'us', ratePerMillionDtok: new Decimal(12), effectiveFrom: '2026-01-01' },
      { provider: 'b', grade: 'G2', region: 'eu', ratePerMillionDtok: new Decimal(9), effectiveFrom: '2026-01-01' },
      { provider: 'c', grade: 'G3', region: 'us', ratePerMillionDtok: new Decimal(1), effectiveFrom: '2026-01-01' },
    ]
    expect(cheapestEquivalentGrade('G2', list)).toEqual({ rate: new Decimal(9), provider: 'b' })
  })
  it('null when no list point exists at that grade', () => {
    expect(cheapestEquivalentGrade('G9', [])).toBeNull()
  })
})

describe('obligedUnitsRemaining — 16 §6.3 (4)', () => {
  it('remaining_commitment_usd ÷ realised_committed_rate, in raw dTok', () => {
    // $50,000 remaining at $10/M dTok -> 5,000 M dTok -> 5,000,000,000 dTok
    expect(obligedUnitsRemaining(new Decimal(50_000), new Decimal(10)).toString()).toBe('5000000000')
  })
  it('is 0 when the committed rate is unknown or non-positive', () => {
    expect(obligedUnitsRemaining(new Decimal(50_000), new Decimal(0)).toString()).toBe('0')
  })
})
