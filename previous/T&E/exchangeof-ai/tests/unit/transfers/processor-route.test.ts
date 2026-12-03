/* lib/transfers/processor-route.ts — which processor carries a transfer's money (Round 4 · Part 3 · Stage A, lane L3a;
   plan "PART 3", deviation 1; ADR-0017 §3 decision 5). Pure: the book, the two money sides' residencies, the sign of the
   price, and the one open founder question (F4) as an argument. */
import { describe, expect, it } from 'vitest'

import { IYZICO_FX_SETTLEMENT_CONFIRMED, bookOfCurrency, moneySides, processorFor, routeTrade } from '@/lib/transfers/processor-route'

describe('processorFor', () => {
  it('TR ↔ TR in TRY goes through the iyzico marketplace', () => {
    expect(processorFor({ book: 'try_domestic', payerResidency: 'TR', payeeResidency: 'TR' })).toEqual({ ok: true, processor: 'iyzico', reason: 'try_domestic' })
  })

  it('the TRY book with a party outside Türkiye is not that book', () => {
    const r = processorFor({ book: 'try_domestic', payerResidency: 'TR', payeeResidency: 'US' })
    expect(r.ok === false && r.code).toBe('book_mismatch')
  })

  it('USD with a payee outside Türkiye is a Stripe Connect direct charge, whoever pays', () => {
    for (const payer of ['US', 'GB', 'TR', 'de']) {
      expect(processorFor({ book: 'usd_cross_border', payerResidency: payer, payeeResidency: 'US' })).toEqual({ ok: true, processor: 'stripe', reason: 'usd_non_tr_payee' })
    }
  })

  it('USD with a Turkish payee is refused until iyzico confirms FX settlement (F4)', () => {
    expect(IYZICO_FX_SETTLEMENT_CONFIRMED).toBe(false)
    const r = processorFor({ book: 'usd_cross_border', payerResidency: 'US', payeeResidency: 'tr ' })
    expect(r.ok === false && r.code).toBe('payee_processor_unavailable')
  })

  it('USD with a Turkish payee goes through iyzico once FX settlement is confirmed', () => {
    expect(processorFor({ book: 'usd_cross_border', payerResidency: 'US', payeeResidency: 'TR' }, { iyzicoFxSettlement: true })).toEqual({ ok: true, processor: 'iyzico', reason: 'usd_tr_payee_fx' })
  })
})

describe('the negative price swaps payer and payee BEFORE routing', () => {
  it('a positive price: the buyer pays, the seller is paid', () => {
    expect(moneySides(1, 'S', 'B')).toEqual({ payer: 'B', payee: 'S', swapped: false })
    expect(moneySides(0, 'S', 'B')).toEqual({ payer: 'B', payee: 'S', swapped: false })
  })

  it('a negative price: the seller pays, the buyer is paid (20 §5)', () => {
    expect(moneySides(-1, 'S', 'B')).toEqual({ payer: 'S', payee: 'B', swapped: true })
  })

  it('a US seller exiting at a negative price to a Turkish buyer in USD: the TR BUYER is the payee, so it is refused', () => {
    const r = routeTrade({ book: 'usd_cross_border', sellerResidency: 'US', buyerResidency: 'TR', transferAmountSign: -1 })
    expect(r.sides).toEqual({ payer: 'seller', payee: 'buyer', swapped: true })
    expect(r.ok === false && r.code).toBe('payee_processor_unavailable')
  })

  it('the same trade at a positive price pays the US seller: Stripe', () => {
    const r = routeTrade({ book: 'usd_cross_border', sellerResidency: 'US', buyerResidency: 'TR', transferAmountSign: 1 })
    expect(r.sides.payee).toBe('seller')
    expect(r.ok && r.processor).toBe('stripe')
  })

  it('a Turkish seller paid in USD by a US buyer is refused; at a negative price the US buyer is paid through Stripe', () => {
    expect(routeTrade({ book: 'usd_cross_border', sellerResidency: 'TR', buyerResidency: 'US', transferAmountSign: 1 }).ok).toBe(false)
    const neg = routeTrade({ book: 'usd_cross_border', sellerResidency: 'TR', buyerResidency: 'US', transferAmountSign: -1 })
    expect(neg.ok && neg.processor).toBe('stripe')
  })

  it('TR ↔ TR stays iyzico on either sign', () => {
    for (const sign of [-1, 1] as const) {
      const r = routeTrade({ book: 'try_domestic', sellerResidency: 'TR', buyerResidency: 'TR', transferAmountSign: sign })
      expect(r.ok && r.processor).toBe('iyzico')
    }
  })
})

describe('bookOfCurrency', () => {
  it('TRY is the domestic book; everything else the USD book', () => {
    expect(bookOfCurrency('TRY')).toBe('try_domestic')
    expect(bookOfCurrency(' try')).toBe('try_domestic')
    expect(bookOfCurrency('USD')).toBe('usd_cross_border')
  })
})
