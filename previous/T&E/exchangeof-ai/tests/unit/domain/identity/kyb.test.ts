/* domain/identity/kyb.ts — the KYB ladder as an order, and "a verified customer" (founder answer
   1, 25 Sep 2026; decisions/charts-audience.md §1). The whole 4 × 4 matrix of `kybAtLeast`, and
   `isVerifiedCustomer` for every organisation type × tier: only a customer at T1–T3 is one. The
   database states the same rule in `index.history_verified_customer()` (0707,
   tests/db/index-series-history.test.ts). */
import { describe, expect, it } from 'vitest'

import { KYB_TIER, ORG_TYPE } from '@/domain/enums'
import { isVerifiedCustomer, KYB_TIERS, kybAtLeast, VERIFIED_TIER } from '@/domain/identity/kyb'

describe('kybAtLeast — the ladder is T0 < T1 < T2 < T3', () => {
  it('is the enum order, the database enum’s', () => {
    expect(KYB_TIERS).toEqual(['T0', 'T1', 'T2', 'T3'])
    expect(KYB_TIERS).toEqual(KYB_TIER)
  })

  it('answers every one of the sixteen pairs', () => {
    const got = Object.fromEntries(KYB_TIERS.flatMap((t) => KYB_TIERS.map((min) => [`${t}>=${min}`, kybAtLeast(t, min)])))
    expect(got).toEqual({
      'T0>=T0': true, 'T0>=T1': false, 'T0>=T2': false, 'T0>=T3': false,
      'T1>=T0': true, 'T1>=T1': true, 'T1>=T2': false, 'T1>=T3': false,
      'T2>=T0': true, 'T2>=T1': true, 'T2>=T2': true, 'T2>=T3': false,
      'T3>=T0': true, 'T3>=T1': true, 'T3>=T2': true, 'T3>=T3': true,
    })
  })
})

describe('isVerifiedCustomer — a customer organisation at T1 or higher, and nothing else', () => {
  it('the bar is T1, "identity checked"', () => {
    expect(VERIFIED_TIER).toBe('T1')
  })

  it('every organisation type × tier', () => {
    const verified: string[] = []
    for (const orgType of ORG_TYPE) for (const kybTier of KYB_TIERS) if (isVerifiedCustomer({ orgType, kybTier })) verified.push(`${orgType}:${kybTier}`)
    expect(verified).toEqual(['customer:T1', 'customer:T2', 'customer:T3'])
  })

  it('a person with no organisation is not one', () => {
    expect(isVerifiedCustomer({ orgType: null, kybTier: 'T3' })).toBe(false)
  })
})
