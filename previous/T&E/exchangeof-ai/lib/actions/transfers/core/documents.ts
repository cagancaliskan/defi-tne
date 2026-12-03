/* The buyer's order — the record a posted-offer lift leaves (Round 3 · Stage 5, founder 9 Oct
   2026; ADR-0015).

   On a posted offer the buyer presses Buy and that IS the agreement: there is no desk match, no
   price confirmation window and, after delivery, no pair of settled-price signatures. What the
   proof pack checks instead (lane C, SEC2-005 for posted trades) is that two hashed documents
   agree with the trade: the seller's signed offer (`seller_slice_schedule`, carrying its `ask`)
   and this one, written at the lift, naming that offer by its sha256 together with the price per
   unit, the units, the total, the currency, the buyer organisation and person, and the instant.

   THE RECORD. Canonical JSON (`domain/audit.canonicalJson`, RFC 8785 — the same bytes the offer
   and the audit chain hash), content-addressed in the blob store and registered in
   `core.document`, whose sha256 IS the evidence — the same writer shape as the offer's
   (`storeDocument`, lib/queries/market-seller/documents.ts). It is written INSIDE the match's
   transaction (`createMatch`), so a lift that rolls back leaves no order, and a committed match on
   a posted offer always has exactly one. The one-party Esign envelope over its sha256, clicked by
   the person who bought, follows the commit as the offer's does (`liftPostedOffer`, ./match.ts).

   WHERE IT IS. No column carries it (the document kinds are free text, `core.document.kind`, and
   the Drizzle mirror is another package's): an order is found by its kind under the BUYER tenant
   and its storage key, `slice/<sliceId>/buyer-order/<sha256>` — the convention the offer uses
   (`listing/<listingId>/seller-schedule/<sha256>`). `buyerOrderOf` is the one reader: it checks
   that the bytes still hash to the recorded sha256 and that the body names the slice.

   LEAST DATA. Filed under the buyer: the seller's session never reads it (RLS on core.document),
   and the body names neither the seller organisation nor any seller person — the seller learns
   who bought at consent, as before. */
import { createHash } from 'node:crypto'
import { adapters } from '@/adapters'
import { canonicalJson, type Json } from '@/domain/audit'
import { dec, type Decimal } from '@/domain/decimal'
import { fixed } from '@/lib/queries/market-seller/fixed'
import { one, raw, rows, toIso, type Tx } from '@/lib/queries/transfers/sql'

/** The kind a buyer's order is filed as (`core.document.kind`). */
export const BUYER_ORDER_DOCUMENT_KIND = 'buyer_order' as const

/** The kind the seller's signed offer is filed as (lib/actions/market-seller/wizard.ts). */
export const OFFER_DOCUMENT_KIND = 'seller_slice_schedule' as const

/** The blob-store key prefix of a slice's order; the store appends `/<sha256>`. */
export function buyerOrderKey(sliceId: string): string {
  return `slice/${sliceId}/buyer-order`
}

/** The blob-store key prefix of a listing's signed offer (the wizard's `signOfferStep`). */
export function offerKey(listingId: string): string {
  return `listing/${listingId}/seller-schedule`
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

/** A stored canonical-JSON document, re-hashed: its body when the bytes still hash to the
 *  recorded sha256, otherwise null (missing bytes, changed bytes, or not JSON). */
async function verifiedBody(storageKey: string, sha256: string): Promise<Record<string, unknown> | null> {
  const a = await adapters()
  const bytes = await a.blobs.get(storageKey)
  if (!bytes || sha256Hex(bytes) !== sha256.trim()) return null
  try {
    const body: unknown = JSON.parse(new TextDecoder().decode(bytes))
    return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}

const str = (v: unknown): string | null => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : null)

export interface OfferDocument {
  id: string
  sha256: string
  /** The `ask` the seller signed (null on a desk or RFQ offer, or an offer signed before asks). */
  ask: string | null
  askCurrency: string | null
  priceMode: string | null
}

/** The listing's signed offer — the newest `seller_slice_schedule` filed under the seller for
 *  this listing — with the ask its bytes carry. Null when no offer is on file. Read as the broker
 *  (the transfers session); the bytes are re-hashed, and an offer whose bytes no longer hash to
 *  its sha256 comes back with a null ask rather than a number nobody signed. */
export async function offerDocumentOf(tx: Tx, listingId: string, sellerTenantId: string): Promise<OfferDocument | null> {
  const doc = await one<{ id: string; storage_key: string; sha256: string }>(
    tx,
    raw`select id::text as id, storage_key, trim(sha256) as sha256 from core.document
         where tenant_id = ${sellerTenantId}::uuid and kind = ${OFFER_DOCUMENT_KIND}
           and storage_key like ${`${offerKey(listingId)}/%`}
         order by uploaded_at desc, id desc limit 1`,
  )
  if (!doc) return null
  const body = await verifiedBody(doc.storage_key, doc.sha256)
  return {
    id: doc.id,
    sha256: doc.sha256,
    ask: body ? str(body.ask) : null,
    askCurrency: body ? str(body.ask_currency) : null,
    priceMode: body ? str(body.price_mode) : null,
  }
}

/** What the buyer's order says — every field a decimal string, an id or an ISO instant. */
export interface BuyerOrderBody {
  document: typeof BUYER_ORDER_DOCUMENT_KIND
  rule: string
  slice_id: string
  match_id: string
  listing_id: string
  price_mode: 'posted'
  /** The seller's signed offer this order accepts, by id and sha256 — and the ask that offer
   *  carries (null when no offer is on file or its bytes no longer hash). */
  offer_document: { id: string | null; sha256: string | null; ask: string | null }
  price_per_unit: string
  units: string
  unit: string
  total: string
  currency: string
  buyer_tenant_id: string
  buyer_user_id: string | null
  placed_at: string
}

export interface BuyerOrderInput {
  sliceId: string
  matchId: string
  listingId: string
  sellerTenantId: string
  buyerTenantId: string
  buyerUserId: string | null
  price: Decimal
  units: Decimal
  unit: string
  currency: string
}

/** Writes the buyer's order inside the match's transaction (the bytes go to the blob store
 *  first, which is content-addressed and not enlisted in the transaction — the offer's writer
 *  does the same). Returns the document and the offer it names. */
export async function recordBuyerOrder(tx: Tx, input: BuyerOrderInput): Promise<{ id: string; sha256: string; offer: OfferDocument | null }> {
  const offer = await offerDocumentOf(tx, input.listingId, input.sellerTenantId)
  const now = await one<{ at: string | Date }>(tx, raw`select ops.now() as at`)
  const body: BuyerOrderBody = {
    document: BUYER_ORDER_DOCUMENT_KIND,
    rule: 'founder 9 Oct 2026; ADR-0015; 20 §4 Mode 3',
    slice_id: input.sliceId,
    match_id: input.matchId,
    listing_id: input.listingId,
    price_mode: 'posted',
    offer_document: { id: offer?.id ?? null, sha256: offer?.sha256 ?? null, ask: offer?.ask ?? null },
    // Fixed-point at the columns' scales (match.price_per_unit numeric(20,10), slice.units and
    // money numeric(20,6)), so the bytes read like the rows they agree with.
    price_per_unit: fixed(input.price, 10),
    units: fixed(input.units, 6),
    unit: input.unit,
    total: fixed(input.price.times(input.units), 6),
    currency: input.currency.trim(),
    buyer_tenant_id: input.buyerTenantId,
    buyer_user_id: input.buyerUserId,
    placed_at: toIso(now?.at ?? null) as string,
  }
  const bytes = new TextEncoder().encode(canonicalJson(body as unknown as Json))
  const a = await adapters()
  const put = await a.blobs.put(buyerOrderKey(input.sliceId), bytes, 'application/json')
  const row = await one<{ id: string }>(
    tx,
    raw`insert into core.document (tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
        values (${input.buyerTenantId}::uuid, ${BUYER_ORDER_DOCUMENT_KIND}, ${put.storageKey}, ${put.sha256}, ${put.byteSize},
                'application/json', ${input.buyerUserId}::uuid, ops.now())
        returning id::text as id`,
  )
  if (!row) throw new Error('core.document insert returned nothing for buyer_order')
  return { id: row.id, sha256: put.sha256, offer }
}

export interface BuyerOrder {
  id: string
  sha256: string
  body: BuyerOrderBody
}

/** The slice's buyer order, or null: filed under the slice's buyer, at the slice's key, bytes that
 *  still hash to the recorded sha256, a body that names this slice. Lane C's proof pack reads it
 *  here (the settled-price check for posted trades: the offer's `ask` equals the trade price, and
 *  this order names the same price and units). */
export async function buyerOrderOf(tx: Tx, sliceId: string): Promise<BuyerOrder | null> {
  const found = await rows<{ id: string; storage_key: string; sha256: string }>(
    tx,
    raw`select d.id::text as id, d.storage_key, trim(d.sha256) as sha256
          from core.document d join market.slice s on s.buyer_tenant_id = d.tenant_id
         where s.id = ${sliceId}::uuid and d.kind = ${BUYER_ORDER_DOCUMENT_KIND}
           and d.storage_key like ${`${buyerOrderKey(sliceId)}/%`}
         order by d.uploaded_at, d.id`,
  )
  for (const d of found) {
    const body = await verifiedBody(d.storage_key, d.sha256)
    if (body && body.slice_id === sliceId && body.document === BUYER_ORDER_DOCUMENT_KIND) {
      return { id: d.id, sha256: d.sha256, body: body as unknown as BuyerOrderBody }
    }
  }
  return null
}

/** Does the order agree with a trade at `price` × `units` in `currency`? Decimal comparison, so
 *  `50` and `50.0000000000` are one price. */
export function orderMatchesTrade(order: Pick<BuyerOrderBody, 'price_per_unit' | 'units' | 'currency'>, trade: { price: string; units: string; currency: string }): boolean {
  return (
    dec(order.price_per_unit).eq(dec(trade.price)) &&
    dec(order.units).eq(dec(trade.units)) &&
    order.currency.trim() === trade.currency.trim()
  )
}
