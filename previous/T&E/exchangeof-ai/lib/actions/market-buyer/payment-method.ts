'use server'
/* The buyer's payment methods on file — Settings › Payments › "Payment method" and the Buy sheet's
   card step (product.md §1.3; ADR-04: g_matched needs a VERIFIED method).

   ROUND 4 · PART 3 (lane L3b; plan "PART 3", "Payments"; ADR-0017 §3 decisions 2 and 5). A method is
   ADDED on the processor's own page, never typed here: the anchor `/go/payment-method` (Settings) or
   `/go/payment-method?id=<offer>` (a Buy sheet) opens Stripe Checkout `mode=setup` (cards and US bank
   debit) or iyzico's checkout form — the mock hosted page in dev and e2e — and `/back/payment-method`
   records what the processor reports (lib/payments/method.ts, lib/payments/doors.ts). The typed
   `addPaymentMethod` (four digits and a brand, verified by the mock's own rules) is gone with the
   form that posted to it, and so is this module’s import of the mock’s rules
   (tests/perimeter/no-mock-imports.test.ts).

   What stays here are the two acts on a method already on file:
     · VERIFY asks the PROCESSOR again (`payments.paymentMethodStatus`) — a bank debit that waited for
       its micro-deposits, or a method whose first answer was "not yet". The processor's `verified` is
       recorded by the platform (a buyer session holds no UPDATE on `verified_at` or `state`, 0023 +
       0503); anything else is `payment_method_unverified`, and a method the processor does not know
       (a typed card from before Part 3 that never verified) is told to be added again on its page.
     · REMOVE (`deactivate`) — final: a removed method is added again, never reinstated. */
import { z } from 'zod'
import { guardedMarketBuyer, Refused } from './guard'
import { asBuyerTenant, raw, rows } from '@/lib/queries/market-buyer/sql'
import { asStaff } from '@/lib/queries/auth/sql'
import { ok, type MarketBuyerState } from '@/components/market/action-state'
import { methodVerdict } from '@/lib/payments/method'

const verifySchema = z.object({ idempotencyKey: z.string().min(1), id: z.string().uuid() })

export async function verifyPaymentMethod(_prev: MarketBuyerState, form: FormData): Promise<MarketBuyerState> {
  return guardedMarketBuyer({ action: 'market_buyer.payment_method.verify', permission: 'payment_method.write', schema: verifySchema, form, resource: 'buyer_payment_method' }, async ({ session, tenant, input, audit }) => {
    const found = await asBuyerTenant(tenant, (tx) =>
      rows<{ id: string; processor_ref: string | null; active: boolean }>(
        tx,
        raw`select id::text, processor_ref, active from market.buyer_payment_method
             where id = ${input.id}::uuid and tenant_id = ${tenant.tenantId}::uuid`,
      ),
    )
    const row = found[0]
    if (!row) throw new Refused('payment_method_missing', input.id)
    /* A REMOVED METHOD IS NOT ON FILE (chip build F5, 23 Sep 2026). Deactivation is final —
       the method is added again, never reinstated — so verifying one is verifying a method
       the buyer no longer holds: the same refusal as a method that was never there. It used
       to fall through to an UPDATE guarded by `and active`, change nothing, and return
       ok('verified'): a success the page then contradicted. An open hosted session (0503) is
       inactive too, and has no method to ask about. */
    if (!row.active || !row.processor_ref) throw new Refused('payment_method_missing', 'inactive')
    // The processor's answer — never a rule of ours (the mock's `instrumentVerifies` is gone from here).
    const verdict = await methodVerdict(row.processor_ref)
    if (verdict !== 'verified') {
      await audit('market_buyer.payment_method.verify', `buyer_payment_method:${row.id}`, { outcome: verdict === 'pending' ? 'verification_pending' : 'verification_failed' })
      throw new Refused('payment_method_unverified', verdict === 'unknown' ? 'the processor does not hold this method; add it on its page' : `the processor answered ${verdict}`)
    }
    // Verification is the processor's answer, recorded by the platform (ADR-04: g_matched needs a
    // VERIFIED method). A buyer session holds no UPDATE on verified_at (0023), so the write runs as
    // the platform, scoped to the row the buyer's own session just read. A hosted row's `state`
    // follows (0503); a row from before Part 3 has none.
    const updated = await asStaff(session.userId, (tx) =>
      rows<{ id: string }>(
        tx,
        raw`update market.buyer_payment_method set verified_at = ops.now(), state = case when state is null then null else 'verified' end
             where id = ${row.id}::uuid and tenant_id = ${tenant.tenantId}::uuid and active returning id::text`,
      ),
    )
    // Removed between the read and the write: nothing was verified, so nothing is reported ok.
    if (updated.length === 0) throw new Refused('payment_method_missing', 'inactive')
    await audit('market_buyer.payment_method.verify', `buyer_payment_method:${row.id}`)
    return ok('verified')
  })
}

const removeSchema = z.object({ idempotencyKey: z.string().min(1), id: z.string().uuid() })

export async function deactivatePaymentMethod(_prev: MarketBuyerState, form: FormData): Promise<MarketBuyerState> {
  return guardedMarketBuyer({ action: 'market_buyer.payment_method.deactivate', permission: 'payment_method.write', schema: removeSchema, form, resource: 'buyer_payment_method' }, async ({ tenant, input, audit }) => {
    await asBuyerTenant(tenant, (tx) =>
      rows(tx, raw`update market.buyer_payment_method set active = false where id = ${input.id}::uuid and tenant_id = ${tenant.tenantId}::uuid`),
    )
    await audit('market_buyer.payment_method.deactivate', `buyer_payment_method:${input.id}`)
    return ok('deactivated')
  })
}
