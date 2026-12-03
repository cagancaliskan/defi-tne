/* requestSheet — what `?sheet=request&id=…` may show THIS seat (plan v4.1 §1.1, 22 Sep 2026).

   SECURITY-CRITICAL, AND HERE IS THE WHOLE REASON. The buyer's two reads, `getRfq` and
   `quotesFor` (lib/queries/market-buyer/rfq.ts), are STAFF-SHAPED and UNFILTERED: they run
   under `asMarketReader` because a quote row belongs to the SELLER's tenant and the buyer's
   own session cannot read it (rfq.ts:1-11). Their callers are trusted to filter. The page this
   sheet replaces did, on its first line after the read (market/rfq/[id]/page.tsx:39-42):

       if (!rfq || rfq.tenantId !== gate.tenant.tenantId) notFound()

   Drop that line and any customer who pastes a stranger's request id reads the stranger's
   request — and, once its deadline has passed, `quotesFor` hands over every seller's revealed
   price. So the guard lives HERE, in the query layer, where no page can forget it, and it runs
   BEFORE `quotesFor` is ever called: tests/unit/queries/market/request.test.ts asserts that a
   foreign request returns null with `quotesFor` never invoked.

   THE SEAT DECIDES THE READ, never the id.
     · `rfq.create` (buyer_officer) → the organisation's OWN request, with its quotes.
     · `quote.submit` (signing_officer) → `rfqForSeller` under the seller's OWN tenant session,
       where RLS (`seller_rfq_r`, 0401) admits a request only when this seller holds a listed
       offer on the instrument or has already quoted on it — and `market.quote` shows the
       seller its own quote and nobody else's.
     · anything else (owner, admin, finops) → `{ seat: 'none' }`, BEFORE any read and before
       the id is even looked at. None of them raises or answers requests. The answer depends
       on the seat alone, never on the id, so it discloses nothing about which ids are real —
       and an owner who opened their own company's request is told which seats read requests
       (`market-common.sheet.request.whoCanOpen`: "Requests are read by two seats: your buyer
       officers read your own, and your signing officers read the ones they may quote on.")
       instead of being told it does not exist (Wave 0 T6, 24 Sep 2026; round 2 named the
       second seat). Read access is not widened: no read runs for this seat.
   ONE PERSON MAY HOLD BOTH SEATS SINCE F1 (W2-L5, BUILD-SPEC §3.5). An owner with both
   authority grants holds `rfq.create` AND `quote.submit`, so the order is: the buyer reading
   when the request is this organisation's own; else the seller reading (RLS decides whether
   this seller may quote on it); else null. The tenant guard still runs before `quotesFor`, so
   a foreign request never reaches the buyer's quote read — it falls through to the seller's
   own tenant session, which is exactly what a seller who could quote on it would read.

   Null is the one refusal for a seat that CAN read: unknown, foreign and not-yours are the
   same answer, and the sheet renders one E0 sentence for it. A malformed id returns null
   before any session opens. */
import type { TenantContext } from '@/lib/auth/session'
import type { Permission } from '@/lib/auth/roles'
import { isUuid } from '@/lib/ids'
import { getRfq, quotesFor, type QuoteView, type RfqDetailRow } from '@/lib/queries/market-buyer/rfq'
import { asMarketReader } from '@/lib/queries/market-buyer/sql'
import { rfqForSeller, type RfqForSeller } from '@/lib/queries/market-seller/quotes'
import { asSeller } from '@/lib/queries/market-seller/sql'

export type RequestSheetData =
  /** The buyer's own request and its quotes (sealed until the deadline, then revealed). */
  | { seat: 'buyer'; rfq: RfqDetailRow; quotes: QuoteView }
  /** A request this seller may quote on, with the seller's own quote if it made one. */
  | { seat: 'seller'; rfq: RfqForSeller }
  /** A seat that neither raises nor answers requests: nothing was read. */
  | { seat: 'none' }

export async function requestSheet(ctx: TenantContext, may: (p: Permission) => boolean, id: unknown): Promise<RequestSheetData | null> {
  // The seat first, before the id and before any session: see the header.
  if (!may('rfq.create') && !may('quote.submit')) return { seat: 'none' }
  if (!isUuid(id)) return null

  if (may('rfq.create')) {
    const rfq = await asMarketReader((tx) => getRfq(tx, id))
    // THE TENANT GUARD — before any quote is read. See the header.
    if (rfq && rfq.tenantId === ctx.tenantId) {
      const quotes = await asMarketReader((tx) => quotesFor(tx, rfq))
      return { seat: 'buyer', rfq, quotes }
    }
  }

  if (may('quote.submit')) {
    const rfq = await asSeller(ctx, (tx) => rfqForSeller(tx, id))
    return rfq ? { seat: 'seller', rfq } : null
  }

  return null
}
