/* The processor ONE offer's money routes through, for the buyer looking at it (Round 4 · Part 3 · Stage A; lane L3b's
   door read, moved here by the SEAMS lane, item 5, so the Buy sheet's query and its press can ask it without the door
   module's navigation imports). The route is lane L3a's (`routeTrade`, the buyer paying a positive price to this offer's
   seller); `iyzicoFxSettlement` holds while the mock stands in for iyzico (F4). Read as the platform: the seller's
   residency is not the buyer's to read. */
import { isMock } from '@/adapters/select'
import type { Book } from '@/domain/enums'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'
import { IYZICO_FX_SETTLEMENT_CONFIRMED, routeTrade, type RoutedProcessor } from '@/lib/transfers/processor-route'

/** The processor a buyer pays this offer's seller through, or why there is none. Only a posted offer of ANOTHER
 *  organisation names one (the Buy sheet's own rule). Also read by the Buy sheet and its press (SEAMS item 5:
 *  lib/queries/market/buy.ts, lib/actions/market-buyer/buy.ts), so the payment method is asked at this processor. */
export async function offerRoute(listingId: string, buyerTenantId: string, userId: string, env: Readonly<Record<string, string | undefined>>): Promise<{ ok: true; processor: RoutedProcessor } | { ok: false; code: string }> {
  const found = await asStaff(userId, (tx) =>
    rows<{ book: Book; seller: string; seller_residency: string; buyer_residency: string | null; state: string }>(
      tx,
      raw`select l.book::text as book, l.tenant_id::text as seller, btrim(st.jurisdiction::text) as seller_residency,
                 (select btrim(bt.jurisdiction::text) from core.tenant bt where bt.id = ${buyerTenantId}::uuid) as buyer_residency,
                 l.state::text as state
            from market.listing l join core.tenant st on st.id = l.tenant_id
           where l.id = ${listingId}::uuid`,
    ),
  )
  const o = found[0]
  if (!o || o.seller === buyerTenantId || o.state !== 'listed' || !o.buyer_residency) return { ok: false, code: 'not_found' }
  const route = routeTrade(
    { book: o.book, sellerResidency: o.seller_residency, buyerResidency: o.buyer_residency, transferAmountSign: 1 },
    { iyzicoFxSettlement: IYZICO_FX_SETTLEMENT_CONFIRMED || isMock('PAYMENTS', env) },
  )
  return route.ok ? { ok: true, processor: route.processor } : { ok: false, code: route.code }
}
