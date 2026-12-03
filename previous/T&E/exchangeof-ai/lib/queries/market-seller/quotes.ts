/* The seller side of Mode 2 (20 §4): requests this seller may quote on, and its own quotes.

   Visibility is the database's: `seller_rfq_r` (0401) lets a customer read a request only
   when it holds a `listed` listing on the same instrument or has already quoted on it.
   A quote row is the quoting seller's alone (`tenant_rw`), so nothing here can show one
   seller another's price — the page shows the seller its OWN quote and nothing else.

   ADR-12: validity is binding for 48 hours FROM REVEAL, so `valid_until = deadline + 48h`,
   computed by P1's trigger; this module reads it back rather than recomputing it. */
import type { InstrumentKind, ListingState } from '@/domain/enums'
import { raw, rows, toIso, toIsoDate, type Tx } from './sql'

export interface RfqForSeller {
  id: string
  instrument: InstrumentKind
  units: string
  unit: string
  region: string | null
  dataClass: string | null
  transferBy: string | null
  deadlineAt: string
  state: 'open' | 'closed' | 'cancelled'
  openedAt: string
  closedAt: string | null
  /** The seller's listed slice on this instrument with the most units available. */
  slice: { listingId: string; unitsAvailable: string; unit: string; state: ListingState; settlementCurrency: 'USD' | 'TRY' } | null
  quote: {
    id: string
    price: string
    currency: string
    units: string
    submittedAt: string
    validUntil: string
    revealedAt: string | null
    state: 'sealed' | 'revealed' | 'accepted' | 'declined' | 'expired'
  } | null
}

export async function rfqsForSeller(tx: Tx): Promise<RfqForSeller[]> {
  const found = await rows<{
    id: string; instrument: InstrumentKind; units: string; unit: string; region: string | null; data_class: string | null
    transfer_by: Date | string | null; deadline_at: Date | string; state: RfqForSeller['state']; opened_at: Date | string; closed_at: Date | string | null
    listing_id: string | null; units_available: string | null; listing_unit: string | null; listing_state: ListingState | null; settlement_currency: string | null
    quote_id: string | null; price: string | null; currency: string | null; quote_units: string | null; submitted_at: Date | string | null
    valid_until: Date | string | null; revealed_at: Date | string | null; quote_state: NonNullable<RfqForSeller['quote']>['state'] | null
  }>(
    tx,
    raw`select r.id::text, ir.instrument::text as instrument, r.units::text as units, r.unit, r.region, r.data_class, r.transfer_by,
               r.deadline_at, r.state::text as state, r.opened_at, r.closed_at,
               l.id::text as listing_id, l.units_available::text as units_available, l.unit as listing_unit,
               l.state::text as listing_state, l.settlement_currency,
               q.id::text as quote_id, q.price_per_unit::text as price, q.currency, q.units::text as quote_units, q.submitted_at,
               q.valid_until, q.revealed_at, q.state::text as quote_state
          from market.rfq r
          join market.instrument_rule ir on ir.id = r.instrument_rule_id
          -- SECURITY-R1 SEC-067: the listing a quote binds to answers THIS request — the same
          -- instrument rule (so the same provider, region and data class) and RFQ mode — never
          -- merely the largest listed offer of the instrument kind. The match re-checks it.
          -- Fix round (verifier 2 #12): "the same instrument rule" is its STABLE key — provider,
          -- instrument, region, data class — not its row id: SEC-041 made a mode change close the
          -- rule row and open a successor, and an offer listed before the change could no longer
          -- be quoted on a request opened after it.
          left join lateral (
            select l.* from market.listing l
              join market.instrument_rule lr on lr.id = l.instrument_rule_id
             where l.tenant_id = core.current_tenant() and l.state = 'listed'
               and (lr.provider, lr.instrument, lr.region, lr.data_class) = (ir.provider, ir.instrument, ir.region, ir.data_class)
               and l.price_mode_at_listing = 'rfq'
             order by l.units_available desc, l.id limit 1
          ) l on true
          left join market.quote q on q.rfq_id = r.id and q.tenant_id = core.current_tenant()
         -- Never the organisation's OWN request (22 Sep 2026, the M2 review): RLS admits it
         -- twice over (tenant_rw, and seller_rfq_r when this organisation also holds a listed
         -- offer on the instrument), so an organisation holding both trading seats was offered
         -- its own request to quote — on the board, in the inbox and in the request sheet —
         -- and submitQuoteAction wrote the quote; only match() refused it, at acceptance, as
         -- self_match. Quoting yourself is not a market. Excluding it here closes every reader
         -- and the action (which reads through rfqForSeller) at once.
         where r.tenant_id is distinct from core.current_tenant()
         order by (r.state = 'open') desc, r.deadline_at`,
  )
  return found.map((r) => ({
    id: r.id,
    instrument: r.instrument,
    units: r.units,
    unit: r.unit,
    region: r.region,
    dataClass: r.data_class,
    transferBy: toIsoDate(r.transfer_by),
    deadlineAt: toIso(r.deadline_at) ?? '',
    state: r.state,
    openedAt: toIso(r.opened_at) ?? '',
    closedAt: toIso(r.closed_at),
    slice:
      r.listing_id && r.units_available && r.listing_unit && r.listing_state
        ? { listingId: r.listing_id, unitsAvailable: r.units_available, unit: r.listing_unit, state: r.listing_state, settlementCurrency: (r.settlement_currency?.trim() ?? 'USD') as 'USD' | 'TRY' }
        : null,
    quote:
      r.quote_id && r.price && r.currency && r.quote_units && r.quote_state
        ? {
            id: r.quote_id,
            price: r.price,
            currency: r.currency.trim(),
            units: r.quote_units,
            submittedAt: toIso(r.submitted_at) ?? '',
            validUntil: toIso(r.valid_until) ?? '',
            revealedAt: toIso(r.revealed_at),
            state: r.quote_state,
          }
        : null,
  }))
}

export async function rfqForSeller(tx: Tx, id: string): Promise<RfqForSeller | null> {
  return (await rfqsForSeller(tx)).find((r) => r.id === id) ?? null
}
