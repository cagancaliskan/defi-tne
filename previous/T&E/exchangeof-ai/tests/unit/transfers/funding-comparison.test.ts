/* SEC-029's funding limb against processor-held rows (SEAMS item 6; lib/actions/transfers/core/match.ts
   `fundingComparison`). A payment method's reference and a payout account's reference are each processor's own object
   ids (`pm_…` vs `ba_…`) and never coincide, so they are compared only between two pre-Part-3 rows; a processor-held
   pair is compared by fingerprint when both carry one, and otherwise skipped (the match then notes it, Sev-3).
   `dotenv/config`: the module's database client is built lazily from DATABASE_URL at import; no query is sent. */
import 'dotenv/config'
import { describe, expect, it } from 'vitest'

import { fundingComparison } from '@/lib/actions/transfers/core/match'

describe('fundingComparison', () => {
  it('compares references only between two rows recorded before Part 3 (one namespace)', () => {
    expect(fundingComparison({ processor: null }, { processor: null })).toBe('ref')
  })

  it('never compares a processor’s method id with a payout account id', () => {
    expect(fundingComparison({ processor: 'stripe' }, { processor: 'stripe' })).toBe('skip')
    expect(fundingComparison({ processor: 'iyzico' }, { processor: null })).toBe('skip')
    expect(fundingComparison({ processor: null }, { processor: 'stripe' })).toBe('skip')
  })

  it('compares fingerprints when both processor-held rows carry one', () => {
    expect(fundingComparison({ processor: 'stripe', fingerprint: 'fp_a' }, { processor: 'stripe', fingerprint: 'fp_b' })).toBe('fingerprint')
    expect(fundingComparison({ processor: 'stripe', fingerprint: 'fp_a' }, { processor: 'stripe', fingerprint: null })).toBe('skip')
  })
})
