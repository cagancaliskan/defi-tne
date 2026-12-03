/* Mail variables for the Transfers templates. ADR-19: a catalogue `{value}` placeholder
   arrives already formatted — the mailer interpolates, it never formats. So every figure
   and every instant goes through lib/fmt/fmt-v0 here, once, before `vars` is built:
   money as `$1,250,000.00` / `TRY 1,250,000.00` (ADR-06, two decimals — the payout
   column's display precision), instants as `26 Aug 2026 14:00 UTC` (rule 4). */
import { money, stamp, type Currency } from '@/lib/fmt/fmt-v0'

function settlementCurrency(c: string): Currency {
  // market.listing CHECK listing_settlement_currency: USD or TRY, nothing else.
  if (c === 'USD' || c === 'TRY') return c
  throw new RangeError(`transfers/mail-vars: settlement currency must be USD or TRY, got ${JSON.stringify(c)}`)
}

/** `payout.sent` (20 §3; Invariant 2): `amount` is the decimal string written to
 *  `settlement.payout_amount`, `paidAtIso` the payout instant in Z. */
export function payoutSentVars(input: { sliceRef: string; amount: string; currency: string; paidAtIso: string }) {
  return {
    sliceRef: input.sliceRef,
    value: money(input.amount, settlementCurrency(input.currency), 2),
    paidAt: stamp(input.paidAtIso),
  }
}
