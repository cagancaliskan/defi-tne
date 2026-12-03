/* 08 §2.1, threats A4–A5; 04 §8.3. docs/design/panel/integrity.md §3.16. */
import { describe, expect, it } from 'vitest'
import { amberSellerShare, buyerShare, cardCap, contributorShare, newSellerCap, pairShare } from '@/domain/concentration'

describe('domain/concentration buyerShare — 08 threat A4: 20% of quarterly transferred units', () => {
  it('exactly 0.20 does not exceed', () => {
    const r = buyerShare('azure_ptu', '1000', '200')
    expect(r.ratio.toFixed(2)).toBe('0.20')
    expect(r.exceeds).toBe(false)
  })
  it('just over 0.20 exceeds', () => {
    const r = buyerShare('azure_ptu', '1000', '201')
    expect(r.exceeds).toBe(true)
  })
  it('zero quarterly volume never divides by zero', () => {
    const r = buyerShare('azure_ptu', '0', '0')
    expect(r.ratio.toFixed(2)).toBe('0.00')
    expect(r.exceeds).toBe(false)
  })
})

describe('domain/concentration amberSellerShare — 08 §2.4: 20% of trailing-90d attested notional', () => {
  it('exactly 0.20 does not exceed', () => {
    expect(amberSellerShare('20000', '100000').exceeds).toBe(false)
  })
  it('just over 0.20 exceeds', () => {
    expect(amberSellerShare('20001', '100000').exceeds).toBe(true)
  })
})

describe('domain/concentration contributorShare — 04 §8.3: no contributor >30%', () => {
  it('exactly 0.30 does not exceed', () => {
    expect(contributorShare('30', '100').exceeds).toBe(false)
  })
  it('0.31 exceeds — flags the point (04 §8.3)', () => {
    expect(contributorShare('31', '100').exceeds).toBe(true)
  })
})

describe('domain/concentration pairShare — 04 §8.3: no pair >40%', () => {
  it('exactly 0.40 does not exceed', () => {
    expect(pairShare('40', '100').exceeds).toBe(false)
  })
  it('0.41 exceeds — flags the point (04 §8.3)', () => {
    expect(pairShare('41', '100').exceeds).toBe(true)
  })
})

describe('domain/concentration newSellerCap — 08 §2.1: lower cap + 25% collateral until 90 clean days', () => {
  const now = new Date('2026-09-14T00:00:00Z')
  const since = (daysAgo: number) => new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000)

  it('a 30-day-old seller is still within the window, 25% collateral', () => {
    const r = newSellerCap(since(30), now)
    expect(r.daysSinceOnboarding).toBe(30)
    expect(r.withinWindow).toBe(true)
    expect(r.collateralRate.toFixed(2)).toBe('0.25')
  })
  it('at exactly 89 days the window still applies', () => {
    expect(newSellerCap(since(89), now).withinWindow).toBe(true)
  })
  it('at exactly 90 clean days the window has closed', () => {
    const r = newSellerCap(since(90), now)
    expect(r.withinWindow).toBe(false)
    expect(r.collateralRate.toFixed(2)).toBe('0.00')
  })
})

describe('domain/concentration cardCap — 08 threat A5: $25k/month until 90 clean days', () => {
  it('capped while inside the 90-day window; $25,000 exactly does not exceed', () => {
    const r = cardCap('25000', 45)
    expect(r.capUsd?.toFixed(2)).toBe('25000.00')
    expect(r.exceeds).toBe(false)
  })
  it('$25,000.01 exceeds while capped', () => {
    expect(cardCap('25000.01', 45).exceeds).toBe(true)
  })
  it('at exactly 90 clean days the cap is lifted', () => {
    const r = cardCap('100000', 90)
    expect(r.capUsd).toBeNull()
    expect(r.exceeds).toBe(false)
  })
  it('at 89 clean days the cap still applies', () => {
    expect(cardCap('100000', 89).exceeds).toBe(true)
  })
})
