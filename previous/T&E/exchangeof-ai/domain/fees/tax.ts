/* The tax an invoice of T&E's fee carries — one config table, read by nothing but the invoice (Round 4 · Part 3 · Stage A,
   lane L9; plan "PART 3 › Invoicing + tax"; ADR-0017 §3 decision 12; CONNECT LIST rows 21 and 22).

   PURE. No I/O, no clock, no env read: the caller says who issues, who is invoiced and whether Stripe Tax is switched on
   (`STRIPE_TAX_ENABLED`, read by the caller), and gets back the regime, the rate and the three amounts. The pending
   invoice row (migration 0611) stores exactly what this returns, and its CHECKs hold the same arithmetic.

   THE TABLE (counsel confirms every row — F31 "KDV + export exemption"; until then each row says `counsel: 'pending'`):

     issuer  party      regime               rate   exemption   what it means
     TR      TR         tr_kdv_standard      20 %   —           KDV at the general rate (KDV Law 3065 art. 28; the
                                                                general rate set by Presidential Decision 7346, 2023)
     TR      not TR     tr_export_exempt      0 %   302         a service exported (KDV Law 3065 art. 11/1-a); the
                                                                exemption is NAMED on the e-document by GİB's code
     US      any        us_none               0 %   —           no sales tax computed by us (a B2B service fee)
     US      any        us_stripe_tax         —     —           Stripe Tax computes it at issue (STRIPE_TAX_ENABLED)

   Under Invariant 7 a TR-resident party is invoiced by the TR entity and everyone else by the US entity, so the second
   row is not reached by today's fee flows; it is in the table because the TR entity CAN invoice abroad (a desk deal of a
   TR group's foreign affiliate is the first case counsel named), and a zero-rated TR invoice must name its exemption.

   THE FEE IS THE NET (orchestrator decision, pending the founder's line): the schedule's fee (20 §6) is what T&E earns;
   KDV is added on top of it, never carved out of it, so a TR party pays fee × 1.20 and the fee assessment, the waiver
   and the provider share keep their meaning. Amounts are in the invoice currency, rounded to the cent half-up — the
   unit an invoice is written in — and the tax is computed on the rounded net, line by line (one line per fee). */
import { Decimal, ZERO, dec, type DecimalLike } from '@/domain/decimal'

export type TaxIssuer = 'US' | 'TR'

/** The regimes a fee invoice can be issued under (0611 `tax_regime`). */
export const TAX_REGIMES = ['tr_kdv_standard', 'tr_export_exempt', 'us_none', 'us_stripe_tax'] as const
export type TaxRegime = (typeof TAX_REGIMES)[number]

export type TaxRule = {
  regime: TaxRegime
  /** A ratio (0.20 = 20 %), or null when the issuer's provider computes it at issue (Stripe Tax). */
  rate: Decimal | null
  /** GİB's exemption code (KDV istisna kodu) printed on a zero-rated TR e-document; null otherwise. */
  exemptionCode: string | null
  /** Where the row comes from — every row waits on counsel (F31) until the founder's line says otherwise. */
  basis: string
  counsel: 'pending' | 'confirmed'
}

/** THE CONFIG TABLE. Change a rate here and nowhere else; tests/unit/fees/tax.test.ts holds every row. */
export const TAX_TABLE: Readonly<Record<TaxRegime, TaxRule>> = {
  tr_kdv_standard: {
    regime: 'tr_kdv_standard',
    rate: new Decimal('0.20'),
    exemptionCode: null,
    basis: 'KDV Law 3065 art. 28; general rate 20 % (Presidential Decision 7346, in force 10 Jul 2023)',
    counsel: 'pending',
  },
  tr_export_exempt: {
    regime: 'tr_export_exempt',
    rate: ZERO,
    exemptionCode: '302',
    basis: 'KDV Law 3065 art. 11/1-a, service export; GİB exemption code 302',
    counsel: 'pending',
  },
  us_none: {
    regime: 'us_none',
    rate: ZERO,
    exemptionCode: null,
    basis: 'US entity, B2B service fee: no sales tax computed by T&E while Stripe Tax is off',
    counsel: 'pending',
  },
  us_stripe_tax: {
    regime: 'us_stripe_tax',
    rate: null,
    exemptionCode: null,
    basis: 'Stripe Tax computes the tax at issue (STRIPE_TAX_ENABLED); the invoice row records what Stripe charged',
    counsel: 'pending',
  },
}

/** Which regime applies: the issuer (Invariant 7 picks it from the party's residency), the party's residency, and the
 *  Stripe Tax switch (meaningful for the US issuer only). Pure. */
export function taxRegimeFor(input: { issuer: TaxIssuer; partyResidency: string; stripeTax?: boolean }): TaxRegime {
  if (input.issuer === 'TR') return input.partyResidency === 'TR' ? 'tr_kdv_standard' : 'tr_export_exempt'
  return input.stripeTax ? 'us_stripe_tax' : 'us_none'
}

/** What a fee invoice carries: the regime, the rate and the three amounts. `tax`/`gross` are null only under
 *  `us_stripe_tax`, until Stripe answers with what it charged. */
export type InvoiceTax = {
  regime: TaxRegime
  rate: Decimal | null
  exemptionCode: string | null
  net: Decimal
  tax: Decimal | null
  gross: Decimal | null
}

/** Half-up to the cent: the unit an invoice is written in. */
export function toCents(v: DecimalLike): Decimal {
  return dec(v).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
}

/** The tax on one fee: net = the fee rounded to the cent, tax = net × rate rounded to the cent, gross = net + tax.
 *  A negative or zero fee is not invoiced (fees.ts never plans one) and is refused here too. */
export function invoiceTax(amount: DecimalLike, regime: TaxRegime): InvoiceTax {
  const net = toCents(amount)
  if (net.lte(0)) throw new RangeError(`invoiceTax: a fee invoice is for a positive amount, not ${net.toString()}`)
  const rule = TAX_TABLE[regime]
  if (rule.rate === null) return { regime, rate: null, exemptionCode: rule.exemptionCode, net, tax: null, gross: null }
  const tax = toCents(net.times(rule.rate))
  return { regime, rate: rule.rate, exemptionCode: rule.exemptionCode, net, tax, gross: net.plus(tax) }
}

/** The tax an issuer reported (Stripe Tax): recorded as it came, the gross recomputed from it so the row's
 *  net + tax = gross holds exactly. */
export function reportedTax(base: InvoiceTax, taxCharged: DecimalLike): InvoiceTax {
  const tax = toCents(taxCharged)
  if (tax.lt(0)) throw new RangeError('reportedTax: a negative tax is not a tax')
  const rate = base.net.gt(0) ? tax.div(base.net).toDecimalPlaces(4, Decimal.ROUND_HALF_UP) : ZERO
  return { ...base, rate, tax, gross: base.net.plus(tax) }
}

/** The KDV percentage Paraşüt's line takes (`vat_rate`: 20, 0). Pure. */
export function vatPercent(rate: Decimal | null): number {
  if (rate === null) return 0
  return rate.times(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber() // lint-fmt-allow: an integer percentage for the vendor's API field, not money
}
