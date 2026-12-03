/* Which processor carries a transfer's money (Round 4 · Part 3 · Stage A, lane L3a; plan "PART 3", deviation 1 and
   "Payments"; ADR-0017 §3 decision 5; CONNECT LIST rows 17–19).

   The route is read from the BOOK and the RESIDENCY of the two money sides — never from who listed and who bought:

     try_domestic (TR ↔ TR, TRY)      → iyzico marketplace (a sub-merchant per payee, items approved to release)
     usd_cross_border, payee not TR    → Stripe Connect, a direct charge on the payee's Express account
     usd_cross_border, payee in TR     → iyzico in USD — ONLY if iyzico confirms it settles FX to a Turkish payee
                                          (founder F4); until then the match is refused `payee_processor_unavailable`.
                                          Stripe cannot take direct charges on a Turkish connected account (to verify).

   A NEGATIVE transfer price is the seller paying to exit (20 §5): the seller is then the payer and the buyer the payee.
   The swap happens BEFORE routing (`moneySides`), because the route follows the payee — a TR buyer that is PAID in the
   USD book is a TR payee, whatever side of the trade it bought on.

   Pure: no I/O, no clock, no environment read. The one open question (F4) is an argument, and its value of record is the
   constant below, a reviewed code change rather than a deployment setting: iyzico's written answer is a business fact,
   not a per-tier switch. The mock processor stands in for whatever the route names (the caller passes
   `iyzicoFxSettlement: true` when the payments adapter is the mock, so the demo's USD sales by Turkish sellers keep
   trading in dev and e2e) — orchestrator decision, pending the founder's line (F4). */
import type { Book } from '@/domain/enums'
import type { Processor } from '@/adapters/types'

/** Founder F4: iyzico has confirmed in writing that it settles USD to a Turkish payee. Not yet (12 Oct 2026). */
export const IYZICO_FX_SETTLEMENT_CONFIRMED = false

/** The processors money really moves through (the mock stands in for one of these). */
export type RoutedProcessor = Exclude<Processor, 'mock'>

export type RouteRefusal = 'payee_processor_unavailable' | 'book_mismatch'

export type Route =
  | { ok: true; processor: RoutedProcessor; reason: 'try_domestic' | 'usd_non_tr_payee' | 'usd_tr_payee_fx' }
  | { ok: false; code: RouteRefusal; reason: string }

export interface RouteInput {
  book: Book
  /** ISO 3166-1 alpha-2 of the party that PAYS (after the negative-price swap). */
  payerResidency: string
  /** ISO 3166-1 alpha-2 of the party that is PAID (after the negative-price swap). */
  payeeResidency: string
}

const norm = (c: string) => c.trim().toUpperCase()

/** The processor for one transfer's money. Pure. */
export function processorFor(input: RouteInput, opts: { iyzicoFxSettlement?: boolean } = {}): Route {
  const payer = norm(input.payerResidency)
  const payee = norm(input.payeeResidency)
  if (input.book === 'try_domestic') {
    // The TRY book is TR ↔ TR by construction (20 §7; bookForParties): anything else is not this book.
    if (payer !== 'TR' || payee !== 'TR') return { ok: false, code: 'book_mismatch', reason: `the TRY book is TR to TR; this is ${payer} to ${payee}` }
    return { ok: true, processor: 'iyzico', reason: 'try_domestic' }
  }
  if (payee !== 'TR') return { ok: true, processor: 'stripe', reason: 'usd_non_tr_payee' }
  const fx = opts.iyzicoFxSettlement ?? IYZICO_FX_SETTLEMENT_CONFIRMED
  if (fx) return { ok: true, processor: 'iyzico', reason: 'usd_tr_payee_fx' }
  return {
    ok: false,
    code: 'payee_processor_unavailable',
    reason: 'a Turkish payee in the USD book is paid only once iyzico confirms it settles USD to Turkey (founder F4)',
  }
}

export interface MoneySides<T> {
  payer: T
  payee: T
  /** True when the price is negative: the seller pays the buyer to take the units (20 §5). */
  swapped: boolean
}

/** Who pays and who is paid for a transfer price: the buyer pays a positive price, the seller a negative one. Pure. */
export function moneySides<T>(transferAmountSign: -1 | 0 | 1, seller: T, buyer: T): MoneySides<T> {
  return transferAmountSign < 0 ? { payer: seller, payee: buyer, swapped: true } : { payer: buyer, payee: seller, swapped: false }
}

/** The route of a trade from its book, its two parties' residencies and the sign of its price — the swap first, then
 *  `processorFor`. Pure. */
export function routeTrade(
  input: { book: Book; sellerResidency: string; buyerResidency: string; transferAmountSign: -1 | 0 | 1 },
  opts: { iyzicoFxSettlement?: boolean } = {},
): Route & { sides: MoneySides<'seller' | 'buyer'> } {
  const sides = moneySides<'seller' | 'buyer'>(input.transferAmountSign, 'seller', 'buyer')
  const residency = { seller: input.sellerResidency, buyer: input.buyerResidency }
  return { ...processorFor({ book: input.book, payerResidency: residency[sides.payer], payeeResidency: residency[sides.payee] }, opts), sides }
}

/** The book a settlement currency clears in (20 §7: TRY is the domestic book, everything else the USD book). Pure. */
export function bookOfCurrency(currency: string): Book {
  return currency.trim().toUpperCase() === 'TRY' ? 'try_domestic' : 'usd_cross_border'
}
