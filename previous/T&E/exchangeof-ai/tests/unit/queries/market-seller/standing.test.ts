/* `sellerRefusal` — one seller-standing check for the Market header, Sell screen 1 and Home
   (W2 C0; BUILD-SPEC R5), in the order a seller fixes things: tier, finality, payout,
   suspension. Every code is a real server guard's word (0007 g_kyb / g_attested). */
import { describe, expect, it } from 'vitest'

import { sellerRefusal, type SellerStanding } from '@/lib/actions/market-seller/rules'
import { MARKET_SELLER_REFUSALS } from '@/lib/actions/market-seller/refusals'

const OK: SellerStanding = { tier: 'T2', finalitySigned: true, payoutTrusted: true, suspended: false }

describe('sellerRefusal', () => {
  it('passes a T2 or T3 seller with finality signed, a trusted payout account and no suspension', () => {
    expect(sellerRefusal(OK)).toBeNull()
    expect(sellerRefusal({ ...OK, tier: 'T3' })).toBeNull()
  })

  it('refuses below T2 first, whatever else is missing', () => {
    for (const tier of ['T0', 'T1'] as const) {
      expect(sellerRefusal({ tier, finalitySigned: false, payoutTrusted: false, suspended: true })).toEqual({ code: 'tier_required' })
    }
  })

  it('then the finality acknowledgement, then the payout account, then the suspension', () => {
    expect(sellerRefusal({ ...OK, finalitySigned: false, payoutTrusted: false, suspended: true })).toEqual({ code: 'finality_ack_missing' })
    expect(sellerRefusal({ ...OK, payoutTrusted: false, suspended: true })).toEqual({ code: 'no_trusted_payout_account' })
    expect(sellerRefusal({ ...OK, suspended: true })).toEqual({ code: 'seller_suspended' })
  })

  it('answers only codes the seller catalogue knows, each with its rule', () => {
    for (const code of ['tier_required', 'finality_ack_missing', 'no_trusted_payout_account', 'seller_suspended', 'committed_rate_out_of_range']) {
      expect(MARKET_SELLER_REFUSALS[code as keyof typeof MARKET_SELLER_REFUSALS], code).toMatch(/ — /)
    }
  })
})

/* `commitment_unevidenced` (W2 C0) asked for the Order Form where the seller chose the commitment.
   Round 3 · Stage 4 (founder, 9 Oct 2026; plan 3a; 0402): neither the Order Form nor the second
   person's verification stops a sale any more. */
describe('commitmentRefusal · no paperwork', () => {
  const RULE = {
    instrument: 'azure_ptu' as const, refusedInWriting: false, consentCycleDaysP50: null, priceMode: 'desk' as const,
    minLot: '1', divisible: false, buyerGuarantee: false, unit: 'ptu_month',
  }
  const C = { promotional: false, dataQuality: 'verified', endsOn: '2027-06-30', committedRate: '100', sourceDocumentId: 'doc-1' }

  it('a commitment with no Order Form on file is listable', async () => {
    const { commitmentRefusal } = await import('@/lib/actions/market-seller/rules')
    expect(commitmentRefusal({ ...C, sourceDocumentId: null }, RULE, '2026-09-25')).toBeNull()
    expect(commitmentRefusal(C, RULE, '2026-09-25')).toBeNull()
  })

  it('an unverified one too, its committed rate checked automatically against the list rate', async () => {
    const { commitmentRefusal } = await import('@/lib/actions/market-seller/rules')
    expect(commitmentRefusal({ ...C, dataQuality: 'unverified', sourceDocumentId: null, listRate: '120' }, RULE, '2026-09-25')).toBeNull()
    expect(commitmentRefusal({ ...C, dataQuality: 'unverified', sourceDocumentId: null, listRate: '1000' }, RULE, '2026-09-25')).toEqual({ code: 'committed_rate_out_of_range', detail: 'floor' })
  })
})
