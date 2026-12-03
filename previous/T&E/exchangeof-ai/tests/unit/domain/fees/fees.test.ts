/* 20 §6 (schedule); 05 §3 / 06-v2 §1 (Desk success fee); 03 §4 (TRY invoicing); ADR-18
   (withdrawn-after-match cost). docs/design/panel/integrity.md §3.8. */
import { describe, expect, it } from 'vitest'
import {
  NotBuilt,
  feeAssignment,
  feeDesk,
  feeStandardised,
  invoiceCurrency,
  providerShare,
  selectEngine,
  withdrawnAfterMatchCost,
  type FeeAssignmentInput,
  type FeeScheduleRow,
} from '@/domain/fees'

const base = (over: Partial<FeeAssignmentInput>): FeeAssignmentInput => ({
  priceMode: 'desk',
  marketForm: 'assignment',
  integrationDepth: 'consented',
  units: '100',
  committedRate: '2',
  buyerGuarantee: false,
  waiverCount: 3, // past the waiver window by default so the schedule-rate tests read cleanly
  ...over,
})

describe('domain/fees feeAssignment — the schedule (20 §6)', () => {
  it('Mode 1 · Desk: 10% seller / 0% buyer', () => {
    const r = feeAssignment(base({ priceMode: 'desk' }))
    expect(r.baseFaceValue.toFixed(2)).toBe('200.00') // units(100) × committedRate(2)
    expect(r.sellerFee.toFixed(2)).toBe('20.00')
    expect(r.buyerFee.toFixed(2)).toBe('0.00')
  })
  it('Mode 2 · RFQ: 8% seller / 0% buyer', () => {
    const r = feeAssignment(base({ priceMode: 'rfq' }))
    expect(r.sellerFee.toFixed(2)).toBe('16.00')
    expect(r.buyerFee.toFixed(2)).toBe('0.00')
  })
  it('Mode 3 · Posted, WITH guarantee: 8% seller / 2% buyer', () => {
    const r = feeAssignment(base({ priceMode: 'posted', buyerGuarantee: true }))
    expect(r.sellerFee.toFixed(2)).toBe('16.00')
    expect(r.buyerFee.toFixed(2)).toBe('4.00')
  })
  it('Mode 3 · Posted, WITHOUT guarantee: the 2% buyer fee requires the guarantee', () => {
    const r = feeAssignment(base({ priceMode: 'posted', buyerGuarantee: false }))
    expect(r.sellerFee.toFixed(2)).toBe('16.00')
    expect(r.buyerFee.toFixed(2)).toBe('0.00')
  })

  it('the fee is sign-independent — the transfer/clearing price is not even a parameter', () => {
    // Two calls with identical face-value inputs always agree, whatever price the slice
    // clears at (negative, zero, or positive) — there is no price argument to vary.
    const a = feeAssignment(base({ priceMode: 'desk' }))
    const b = feeAssignment(base({ priceMode: 'desk' }))
    expect(a.sellerFee.toFixed(2)).toBe(b.sellerFee.toFixed(2))
    expect(a.sellerFee.toFixed(2)).toBe('20.00')
  })

  it('a near-zero clearing price still fees — the base is face value, not the print', () => {
    const r = feeAssignment(base({ priceMode: 'desk', units: '1000', committedRate: '0.01' }))
    expect(r.baseFaceValue.gt(0)).toBe(true)
    expect(r.sellerFee.gt(0)).toBe(true)
  })

  it('the first three prints are waived; the 4th is refused a waiver and charged normally', () => {
    const first = feeAssignment(base({ waiverCount: 0 }))
    const second = feeAssignment(base({ waiverCount: 1 }))
    const third = feeAssignment(base({ waiverCount: 2 }))
    const fourth = feeAssignment(base({ waiverCount: 3 }))
    expect(first.waived).toBe(true)
    expect(first.sellerFee.toFixed(2)).toBe('0.00')
    expect(second.waived).toBe(true)
    expect(third.waived).toBe(true)
    expect(fourth.waived).toBe(false)
    expect(fourth.sellerFee.toFixed(2)).toBe('20.00')
    // Logged either way (20 §6): the waived amount is still knowable.
    expect(first.wouldHaveBeen.toFixed(2)).toBe('20.00')
  })
})

describe('domain/fees providerShare — 20 §6: ≤50% of the seller fee, native only', () => {
  it('grants a requested dollar share at or under the cap, native depth', () => {
    expect(providerShare('1', 'native', '0.5').toFixed(2)).toBe('0.50')
  })
  it('0.51 is refused — exceeds the 50% cap of a $1 seller fee', () => {
    expect(() => providerShare('1', 'native', '0.51')).toThrow(/refused/)
  })
  it('a non-zero share is refused for any non-native depth', () => {
    expect(() => providerShare('1', 'consented', '0.1')).toThrow(/refused/)
    expect(() => providerShare('1', 'partner', '0.1')).toThrow(/refused/)
  })
  it('a zero request is always fine, native or not', () => {
    expect(providerShare('1', 'consented', '0').toFixed(2)).toBe('0.00')
  })
})

describe('domain/fees feeDesk — 05 §3 / 06-v2 §1 success-fee calculation', () => {
  it('recovered and fee clamp as specified', () => {
    const r = feeDesk('100', '40', '0.15')
    expect(r.recovered.toFixed(2)).toBe('60.00')
    expect(r.fee.toFixed(2)).toBe('9.00')
  })
  it('recovered clamps at 0 — realised above baseline never yields negative recovery', () => {
    const r = feeDesk('100', '150', '0.15')
    expect(r.recovered.toFixed(2)).toBe('0.00')
    expect(r.fee.toFixed(2)).toBe('0.00')
  })
  it('recovered clamps at baseline — realised below zero never exceeds the full baseline', () => {
    const r = feeDesk('100', '-50', '0.15')
    expect(r.recovered.toFixed(2)).toBe('100.00')
  })
  it('fee floors and caps', () => {
    const floored = feeDesk('100', '0', '0.05', '10')
    expect(floored.fee.toFixed(2)).toBe('10.00') // 0.05 × 100 = 5, floored to 10
    const capped = feeDesk('100', '0', '0.25', '0', '20')
    expect(capped.fee.toFixed(2)).toBe('20.00') // 0.25 × 100 = 25, capped to 20
  })
  it('rate outside [0.05, 0.25] is refused', () => {
    expect(() => feeDesk('100', '0', '0.26')).toThrow(/refused/)
    expect(() => feeDesk('100', '0', '0.04')).toThrow(/refused/)
  })
  it('rate exactly at the bounds is accepted', () => {
    expect(() => feeDesk('100', '0', '0.05')).not.toThrow()
    expect(() => feeDesk('100', '0', '0.25')).not.toThrow()
  })
})

describe('domain/fees feeStandardised', () => {
  it('throws NotBuilt — market_form=standardised is out of scope', () => {
    expect(() => feeStandardised()).toThrow(NotBuilt)
  })
})

describe('domain/fees selectEngine', () => {
  it('assignment ⇒ face_value', () => {
    expect(selectEngine('assignment')).toBe('face_value')
  })
  it('standardised ⇒ notional_take', () => {
    expect(selectEngine('standardised')).toBe('notional_take')
  })
  it('a play present ⇒ desk_success, regardless of marketForm', () => {
    expect(selectEngine(undefined, 'internal_realloc')).toBe('desk_success')
    expect(selectEngine('assignment', 'azure_exchange')).toBe('desk_success')
  })
  it('neither marketForm nor play given is refused', () => {
    expect(() => selectEngine()).toThrow()
  })
})

describe('domain/fees invoiceCurrency — 03 §4; plan Invariant 7', () => {
  it('a TR-resident party is invoiced in TRY with a USD reference', () => {
    const r = invoiceCurrency('TR', 'TR')
    expect(r.currency).toBe('TRY')
    expect(r.usdRef).toBe(true)
  })
  it('any other resident is invoiced in USD, no USD reference required', () => {
    const r = invoiceCurrency('US', 'US')
    expect(r.currency).toBe('USD')
    expect(r.usdRef).toBe(false)
  })
})

describe('domain/fees withdrawnAfterMatchCost — ADR-18: a fee_schedule row, never a constant', () => {
  const schedule: FeeScheduleRow[] = [
    { kind: 'withdrawn_after_match', value: '50', currency: 'USD', tag: 'EST', source: 'plan ADR-18' },
  ]
  it('reads the value from the supplied schedule', () => {
    expect(withdrawnAfterMatchCost(schedule).toFixed(2)).toBe('50.00')
  })
  it('refuses when the row is absent — never falls back to a hard-coded number', () => {
    expect(() => withdrawnAfterMatchCost([])).toThrow(/refused/)
  })
})
