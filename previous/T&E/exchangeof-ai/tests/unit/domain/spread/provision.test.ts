import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { provisionRelevant } from '@/domain/spread'

describe('provisionRelevant — 05 §2.6: LEAST(spread_total, termination_fee), the IAS 37.68 ceiling', () => {
  it('null when the exit cost is unknown — suppressed, not defaulted to the uncapped spread', () => {
    expect(provisionRelevant(new Decimal(50_000), null)).toBeNull()
  })
  it('caps the spread at the termination fee when the fee is the smaller of the two', () => {
    expect(provisionRelevant(new Decimal(50_000), new Decimal(10_000))?.toString()).toBe('10000')
  })
  it('is the spread itself when the termination fee exceeds it', () => {
    expect(provisionRelevant(new Decimal(5_000), new Decimal(50_000))?.toString()).toBe('5000')
  })
})
