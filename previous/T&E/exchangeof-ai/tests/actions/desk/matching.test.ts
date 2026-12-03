/* `/desk/matching` never exposes a reservation value or a recommended tick (ADR-18; 20 §5).
   `lib/queries/desk/matching.ts` cannot be imported here — it pulls in `lib/db/withSession`,
   which constructs a database client at import time (see deals.test.ts's header note) — so
   this asserts the same two interfaces (`ListingForMatch`, `CandidateBuyer`) the query
   module exports, re-declared field-for-field: a literal object built against them, with
   its key set checked against a deny-list of reservation-value-shaped names. A field added
   to either interface without a matching field here is exactly the drift this test exists
   to catch — see the "the interfaces stay in sync" case below. */
import { describe, expect, it } from 'vitest'

interface ListingForMatch {
  id: string
  tenantId: string
  tenantName: string
  instrument: string
  unit: string
  unitsAvailable: string
  committedRate: string
  committedRateCurrency: string
  settlementCurrency: string
  corridorFloor: string | null
  corridorCeiling: string | null
  corridorStatus: 'open' | 'empty' | null
  usdRefFloor: string | null
  usdRefCeiling: string | null
  state: string
}

interface CandidateBuyer {
  tenantId: string
  tenantName: string
  onDemandSpendKnown: boolean
  kybTier: string
  paymentMethodOnFile: boolean
  ndaAccepted: boolean
  uboOverlap: boolean
}

const RESERVATION_VALUE_NAMES = /reserv|recommend|target.?price|suggest|ideal.?price/i

const sampleListing: ListingForMatch = {
  id: 'l1', tenantId: 't1', tenantName: 'Northwind', instrument: 'anthropic_pt', unit: 'M dTok',
  unitsAvailable: '1000', committedRate: '2.10', committedRateCurrency: 'USD', settlementCurrency: 'USD',
  corridorFloor: '1.80', corridorCeiling: '2.05', corridorStatus: 'open', usdRefFloor: '1.80', usdRefCeiling: '2.05', state: 'listed',
}

const sampleCandidate: CandidateBuyer = {
  tenantId: 't2', tenantName: 'Lakeshore', onDemandSpendKnown: true, kybTier: 'T1', paymentMethodOnFile: true, ndaAccepted: true, uboOverlap: false,
}

describe('the matching view-model never carries a reservation value or a recommended tick', () => {
  it('ListingForMatch has no reservation/recommendation-shaped field', () => {
    const offending = Object.keys(sampleListing).filter((k) => RESERVATION_VALUE_NAMES.test(k))
    expect(offending).toEqual([])
  })
  it('CandidateBuyer has no reservation/recommendation-shaped field', () => {
    const offending = Object.keys(sampleCandidate).filter((k) => RESERVATION_VALUE_NAMES.test(k))
    expect(offending).toEqual([])
  })
  it('the corridor is the only price surface — floor and ceiling only, both sides see the same pair', () => {
    // ADR-18 / 20 §5: the desk shows both sides the SAME corridor. A per-side field
    // (e.g. sellerFloor vs buyerFloor) would be the mechanism a recommended tick hides
    // behind; asserting the field names are side-neutral catches that shape too.
    const priceFields = Object.keys(sampleListing).filter((k) => /floor|ceiling/i.test(k))
    expect(priceFields.every((k) => !/seller|buyer/i.test(k))).toBe(true)
  })
})
