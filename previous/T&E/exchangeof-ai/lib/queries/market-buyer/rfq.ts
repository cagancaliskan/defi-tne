/* `/market/rfq` — Mode 2 board, detail, sealed/revealed quotes (05 §4.5; 20 §4; ADR-12).

   `market.rfq.tenant_id` is the BUYER (the RFQ owner); `market.quote.tenant_id` is the
   SELLER who submitted it — the two rows are not one tenant's, so a buyer's ordinary
   `tenant_rw` session cannot read the seller's quote rows even for its own RFQ (RLS's
   `party_rw` only applies where a `buyer_tenant_id` column exists, and `quote` has none).
   Every read here runs `asMarketReader` (staff-shaped; see `./sql`'s header) for exactly
   that reason — "every eligible buyer sees the same posted book" extends to "a buyer sees
   the quote COUNT and, after reveal, the quotes on ITS OWN request," which this module's
   callers enforce by filtering on `rfq.tenant_id = ctx.tenantId` before returning a row,
   never by relying on RLS to do it. */
import { clock } from '@/lib/clock'
import { dec } from '@/domain/decimal'
import { revealQuotes, type QuoteRecord, type RfqRecord } from '@/domain/rfq'
import type { RfqState } from '@/domain/enums'
import { raw, rows, toIso, toIsoDate, type Tx } from './sql'

export type RfqBoardRow = {
  id: string
  instrument: string
  provider: string
  units: string
  unit: string
  region: string | null
  deadlineAt: string
  state: RfqState
  quoteCount: number
  openedAt: string
}

/** The buyer's own RFQ board: deadline, quote COUNT only, state — never a price before
 *  reveal (20 §4). */
export async function listMyRfqs(tx: Tx, tenantId: string): Promise<RfqBoardRow[]> {
  const raws = await rows<{
    id: string
    instrument: string
    provider: string
    units: string
    unit: string
    region: string | null
    deadline_at: Date | string
    state: RfqState
    quote_count: number | string
    opened_at: Date | string
  }>(
    tx,
    raw`select r.id::text, ir.instrument::text as instrument, ir.provider::text as provider,
               r.units::text as units, r.unit, r.region, r.deadline_at, r.state,
               count(q.id) as quote_count, r.opened_at
          from market.rfq r
          join market.instrument_rule ir on ir.id = r.instrument_rule_id
          left join market.quote q on q.rfq_id = r.id
         where r.tenant_id = ${tenantId}::uuid
         group by r.id, ir.instrument, ir.provider
         order by r.opened_at desc`,
  )
  return raws.map((r) => ({
    id: r.id,
    instrument: r.instrument,
    provider: r.provider,
    units: r.units,
    unit: r.unit,
    region: r.region,
    deadlineAt: toIso(r.deadline_at) ?? '',
    state: r.state,
    quoteCount: typeof r.quote_count === 'number' ? r.quote_count : parseInt(r.quote_count, 10),
    openedAt: toIso(r.opened_at) ?? '',
  }))
}

export type RfqDetailRow = {
  id: string
  tenantId: string
  instrument: string
  provider: string
  units: string
  unit: string
  region: string | null
  dataClass: string | null
  transferBy: string | null
  deadlineAt: string
  state: RfqState
  openedAt: string
  closedAt: string | null
  instrumentRuleId: string
}

export async function getRfq(tx: Tx, id: string): Promise<RfqDetailRow | null> {
  const found = await rows<{
    id: string
    tenant_id: string
    instrument: string
    provider: string
    units: string
    unit: string
    region: string | null
    data_class: string | null
    transfer_by: string | null
    deadline_at: Date | string
    state: RfqState
    opened_at: Date | string
    closed_at: Date | string | null
    instrument_rule_id: string
  }>(
    tx,
    raw`select r.id::text, r.tenant_id::text, ir.instrument::text as instrument, ir.provider::text as provider,
               r.units::text as units, r.unit, r.region, r.data_class,
               r.transfer_by::text as transfer_by, r.deadline_at, r.state, r.opened_at, r.closed_at,
               r.instrument_rule_id::text as instrument_rule_id
          from market.rfq r
          join market.instrument_rule ir on ir.id = r.instrument_rule_id
         where r.id = ${id}::uuid`,
  )
  const r = found[0]
  if (!r) return null
  return {
    id: r.id,
    tenantId: r.tenant_id,
    instrument: r.instrument,
    provider: r.provider,
    units: r.units,
    unit: r.unit,
    region: r.region,
    dataClass: r.data_class,
    transferBy: toIsoDate(r.transfer_by),
    deadlineAt: toIso(r.deadline_at) ?? '',
    state: r.state,
    openedAt: toIso(r.opened_at) ?? '',
    closedAt: toIso(r.closed_at),
    instrumentRuleId: r.instrument_rule_id,
  }
}

/** `sellerRef` is NOT the seller's organisation id (SECURITY-R1 SEC-020a, fix round): it is a
 *  per-request handle — `seller-1`, `seller-2`, … in order of first quote — so two quotes from
 *  one seller on this request read as one seller, and nothing links a seller across requests or
 *  back to its tenant. These rows are handed to a client component; a tenant UUID in them was a
 *  counterparty identity before the reveal the venue promises (20 §2). Renamed from `sellerId`
 *  on 25 Sep 2026 (the UI hand-off), so the name no longer suggests an id. */
export type RevealedQuoteRow = { id: string; sellerRef: string; sellerKybTier: string; price: string; currency: string; units: string; validUntil: string; state: string }

export type QuoteView = { sealed: true; n: number } | { sealed: false; quotes: RevealedQuoteRow[] }

/** The domain layer decides sealed vs revealed (`domain/rfq.revealQuotes`); this only
 *  loads the rows it needs and adds the seller's KYB tier label (20 §2 — never a name). */
export async function quotesFor(tx: Tx, rfq: RfqDetailRow): Promise<QuoteView> {
  const raws = await rows<{
    id: string
    seller_id: string
    seller_kyb_tier: string
    price_per_unit: string
    currency: string
    units: string
    submitted_at: Date | string
    valid_until: Date | string
    state: string
  }>(
    tx,
    raw`select q.id::text, q.tenant_id::text as seller_id, t.kyb_tier::text as seller_kyb_tier,
               q.price_per_unit::text as price_per_unit, q.currency, q.units::text as units,
               q.submitted_at, q.valid_until, q.state::text as state
          from market.quote q
          join core.tenant t on t.id = q.tenant_id
         where q.rfq_id = ${rfq.id}::uuid
         order by q.submitted_at asc`,
  )

  const domainRfq: RfqRecord = { id: rfq.id, instrumentKind: rfq.instrument as never, deadlineAt: rfq.deadlineAt, state: rfq.state }
  const domainQuotes: QuoteRecord[] = raws.map((r) => ({
    id: r.id,
    rfqId: rfq.id,
    listingId: '',
    sellerId: r.seller_id,
    price: dec(r.price_per_unit),
    submittedAt: toIso(r.submitted_at) ?? '',
    state: r.state as QuoteRecord['state'],
  }))

  const revealed = revealQuotes(domainRfq, domainQuotes, clock())
  if (revealed.sealed) return { sealed: true, n: revealed.n }

  const byId = new Map(raws.map((r) => [r.id, r]))
  // SEC-020a: a per-request handle in order of first quote — never the tenant id.
  const handles = new Map<string, string>()
  for (const r of raws) if (!handles.has(r.seller_id)) handles.set(r.seller_id, `seller-${handles.size + 1}`)
  return {
    sealed: false,
    quotes: revealed.quotes.map((q) => {
      const raw2 = byId.get(q.id)!
      return {
        id: q.id,
        sellerRef: handles.get(q.sellerId) ?? 'seller',
        sellerKybTier: raw2.seller_kyb_tier,
        price: q.price.toString(),
        currency: raw2.currency,
        units: raw2.units,
        validUntil: q.validUntil,
        state: raw2.state,
      }
    }),
  }
}

/** Instrument rules currently priced by RFQ (20 §4 Mode 2) — the `/market/rfq/new` picker. */
export async function rfqInstruments(tx: Tx) {
  return rows<{ id: string; instrument: string; provider: string; region: string; data_class: string; unit: string; min_lot: string | null; consent_cycle_days_p50: number | null }>(
    tx,
    raw`select id::text, instrument::text as instrument, provider::text as provider, region, data_class, unit,
               min_lot::text as min_lot, consent_cycle_days_p50
          from market.instrument_rule
         where price_mode = 'rfq' and (effective_to is null or effective_to > ops.now())
         order by instrument`,
  )
}
