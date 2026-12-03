/* domain/fx — dated FX reference and the TRY/USD book rules (05 §6; 03 §4; 20 §7; plan
   Invariant 7). Pure TS, `Decimal`, no I/O — every function takes the data it needs as an
   argument, never reads `lib/clock` or a database.

   THE CENTRAL RULE (05 §6, restated because it is easy to get backwards): `usd_ref` is a
   labelled REFERENCE, never the basis of an obligation. A TR↔TR trade settles in TRY; the
   USD figure beside it is for comparison only, and nothing here returns a type that could
   be mistaken for a money amount to be paid — `usdRef()` returns a small result object
   carrying the rate's own date, not a bare `Decimal`.

   THE BOOK IDENTITY (plan Invariant 7): `(jurisdiction_pair='TR-TR') = (settlement_currency
   ='TRY') = (book='try_domestic')`. `settlementBook` and `settlementCurrency` are the two
   TS-side halves of that identity — the DB CHECK is the enforcement, these are what a
   Server Action calls before it ever reaches the database. */
import { Decimal, dec, type DecimalLike } from '@/domain/decimal'
import type { Book, SettlementCurrency } from '@/domain/enums'
import { type IsoDate } from '@/domain/lifecycle/time'

/** Mirrors `register.fx_rate`: `(base, quote, rate_date) UNIQUE`, `rate`. The mock adapter
 *  seeds USD/TRY daily, i.e. `base='USD', quote='TRY', rate` = TRY per 1 USD — but this
 *  module accepts either direction against USD so a future base/quote pair is not a
 *  rewrite. */
export interface FxRateRow {
  id: string
  base: string
  quote: string
  rateDate: IsoDate
  rate: DecimalLike
}

export interface UsdRefResult {
  usdRef: Decimal
  /** `null` when `currency` is already USD — there is no rate to cite. */
  fxRateId: string | null
  /** `null` when `currency` is already USD. Dated: this is the whole point of `usd_ref` —
   *  a reference without a date is not reproducible. */
  rateDate: IsoDate | null
}

/** `usdRef(amount, currency, fxRow) → {usdRef, fxRateId, rateDate}` (05 §6). Never used as
 *  an obligation — this returns a labelled reference object, not a money amount type: the
 *  caller cannot accidentally pay `usdRef.usdRef` because nothing here claims it settles
 *  anything. Throws when a non-USD currency has no matching `fxRow` — a silent 1:1
 *  fallback would be a fabricated rate. */
export function usdRef(amount: DecimalLike, currency: string, fxRow?: FxRateRow): UsdRefResult {
  const a = dec(amount)
  if (currency === 'USD') return { usdRef: a, fxRateId: null, rateDate: null }
  if (!fxRow) {
    throw new Error(`domain/fx.usdRef: refused — ${currency} is not USD and no fx_rate row was given (05 §6)`)
  }
  const rate = dec(fxRow.rate)
  let usd: Decimal
  if (fxRow.base === 'USD' && fxRow.quote === currency) {
    // rate = <quote> per 1 USD (the mock adapter's USD/TRY convention): amount ÷ rate.
    usd = a.div(rate)
  } else if (fxRow.base === currency && fxRow.quote === 'USD') {
    // rate = USD per 1 <base>: amount × rate.
    usd = a.times(rate)
  } else {
    throw new Error(
      `domain/fx.usdRef: refused — fx_rate ${fxRow.base}/${fxRow.quote} does not price ${currency} against USD`,
    )
  }
  return { usdRef: usd, fxRateId: fxRow.id, rateDate: fxRow.rateDate }
}

/** `requireUsdRef(currency)` — true for anything but USD (05 §6). */
export function requireUsdRef(currency: string): boolean {
  return currency !== 'USD'
}

/** `(jurisdiction_pair='TR-TR') = (book='try_domestic')` — plan Invariant 7. */
export function settlementBook(jurisdictionPair: string): Book {
  return jurisdictionPair === 'TR-TR' ? 'try_domestic' : 'usd_cross_border'
}

/** `(jurisdiction_pair='TR-TR') = (settlement_currency='TRY')` — plan Invariant 7; 03 §4. */
export function settlementCurrency(jurisdictionPair: string): SettlementCurrency {
  return jurisdictionPair === 'TR-TR' ? 'TRY' : 'USD'
}

/** The book a trade between these two parties settles in, from BOTH residencies (20 §7:
 *  "a TR↔TR slice never clears in USD. A cross-border slice … clears in USD"). The listing's
 *  own `settlement_currency` was fixed from the seller alone; `createMatch` compares the two
 *  and refuses `book_mismatch` rather than clear a TR↔TR trade in USD (SECURITY-R1 SEC-030). */
export function bookForParties(sellerResidency: string, buyerResidency: string): { book: Book; currency: SettlementCurrency } {
  const domestic = sellerResidency.trim().toUpperCase() === 'TR' && buyerResidency.trim().toUpperCase() === 'TR'
  return domestic ? { book: 'try_domestic', currency: 'TRY' } : { book: 'usd_cross_border', currency: 'USD' }
}

/** `amount` in `from`, restated in `to` with the dated USD rate the caller read (05 §6).
 *  Only USD ↔ `<quote>` is priced, in either direction; the same currency passes through
 *  unchanged. Throws on anything else — a silent 1:1 would be a fabricated rate. Used to put
 *  a commitment rate held in one currency into the settlement currency the fee, the all-in
 *  and the print are quoted in (SECURITY-R1 SEC-010). */
export function convertAmount(amount: DecimalLike, from: string, to: string, fxRow?: FxRateRow | null): Decimal {
  const a = dec(amount)
  if (from === to) return a
  if (!fxRow) throw new Error(`domain/fx.convertAmount: refused — ${from}→${to} needs a dated fx_rate row (05 §6)`)
  const rate = dec(fxRow.rate)
  if (rate.isZero()) throw new Error('domain/fx.convertAmount: refused — a zero rate is not a rate')
  // USD/<quote> rows: rate = <quote> per 1 USD.
  if (fxRow.base === 'USD' && fxRow.quote === to && from === 'USD') return a.times(rate)
  if (fxRow.base === 'USD' && fxRow.quote === from && to === 'USD') return a.div(rate)
  // <base>/USD rows: rate = USD per 1 <base>.
  if (fxRow.quote === 'USD' && fxRow.base === from && to === 'USD') return a.times(rate)
  if (fxRow.quote === 'USD' && fxRow.base === to && from === 'USD') return a.div(rate)
  throw new Error(`domain/fx.convertAmount: refused — fx_rate ${fxRow.base}/${fxRow.quote} does not price ${from}→${to}`)
}

/** T&E's own invoice to a TR-resident party is TRY (03 §4; 20 §7) — driven by the
 *  INVOICED PARTY's residency, distinct from `settlementCurrency` which is driven by the
 *  jurisdiction PAIR of a trade. The two coincide on a TR↔TR trade and can diverge
 *  elsewhere (a TR-resident buyer on a cross-border trade is still invoiced in TRY). */
export function invoiceCurrencyForParty(residency: string): SettlementCurrency {
  return residency === 'TR' ? 'TRY' : 'USD'
}
