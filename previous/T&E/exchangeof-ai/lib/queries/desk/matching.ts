/* View-model for `/desk/matching/[listingId]` (P5B-desk.md build item 5). The listing on
   one side, candidate buyers on the other, the corridor shown to BOTH sides in settlement
   currency + USD reference — and, per ADR-18 / 20 §5, NEVER a reservation value or a
   recommended tick. The view-model literally carries no such field, which is what
   `tests/actions/desk/matching.test.ts` asserts.

   Two things here are the Transfers core's own functions, not re-implementations, so what
   the page shows is exactly what `createMatch` will enforce (WAVE3-FIX):
     · `buyerEligibility` — ADR-04's conditions, every one that is missing, as reason codes;
     · `uboOverlap` — shared UBO hash, payout destination or corporate domain (20 §8 A6).

   The USD reference of a non-USD corridor is CONVERTED through the latest
   `register.fx_rate` on or before today with `domain/fx.usdRef` (05 §6) — never the
   settlement-currency number relabelled. No rate ⇒ null, rendered as the em dash. */
import { usdRef } from '@/domain/fx'
import type { DeclineReason } from '@/domain/lifecycle/buyer-confirmation'
import { buyerEligibility, uboOverlap } from '@/lib/actions/transfers/core/match'
import { clock } from '@/lib/clock'
import { raw, readAsDesk, rows, toIso, toIsoDate, type Tx } from './sql'
import { needOf } from '@/lib/queries/staff-reads'
import type { AppSession } from '@/lib/auth/session'

export interface ListingForMatch {
  id: string
  tenantId: string
  tenantName: string
  instrument: string
  unit: string
  unitsAvailable: string
  committedRate: string
  committedRateCurrency: string
  settlementCurrency: string
  priceMode: string
  divisible: boolean
  corridorFloor: string | null
  corridorCeiling: string | null
  corridorStatus: 'open' | 'empty' | null
  corridorComputedAt: string | null
  /** FX-converted (05 §6); equal to the corridor only when it is already USD. */
  usdRefFloor: string | null
  usdRefCeiling: string | null
  /** The `register.fx_rate` row the reference used (null for USD or when no rate exists). */
  usdRefFxRateId: string | null
  usdRefRateDate: string | null
  state: string
  /** Founder decision 4 (0606): the most recent buyer that declined its confirmation of a match
   *  on this listing — its reason word (never free text; null when none was given) and when — so
   *  the desk can re-match. Never who decided. Null when no buyer declined. */
  lastDecline: { reason: DeclineReason | null; at: string } | null
}

export interface CandidateBuyer {
  tenantId: string
  tenantName: string
  onDemandSpendKnown: boolean
  kybTier: string
  paymentMethodOnFile: boolean
  ndaAccepted: boolean
  uboOverlap: boolean
  /** ADR-04 reason codes still missing; empty ⇒ `createMatch` will not refuse on eligibility. */
  missing: string[]
  /** Founder decision 4 (0606): this buyer confirms a Mode 1 price and units before the provider
   *  is asked (its option is on) — the buyer's setting on the buyer's own trade, which the desk
   *  needs to know the process. */
  confirmsFirst: boolean
}

interface FxRow {
  id: string
  base: string
  quote: string
  rate: string
  rate_date: string | Date
}

/** The USD reference pair for a corridor in `currency`, or nulls when no rate is on file. */
export async function corridorUsdReference(
  tx: Tx,
  currency: string,
  floor: string | null,
  ceiling: string | null,
  onDate: string,
): Promise<{ floor: string | null; ceiling: string | null; fxRateId: string | null; rateDate: string | null }> {
  if (floor === null || ceiling === null) return { floor: null, ceiling: null, fxRateId: null, rateDate: null }
  if (currency === 'USD') return { floor, ceiling, fxRateId: null, rateDate: null }
  const fx = (
    await rows<FxRow>(
      tx,
      raw`select id, base, quote, rate::text as rate, rate_date from register.fx_rate
           where ((base = 'USD' and quote = ${currency}) or (base = ${currency} and quote = 'USD'))
             and rate_date <= ${onDate}::date
           order by rate_date desc limit 1`,
    )
  )[0]
  if (!fx) return { floor: null, ceiling: null, fxRateId: null, rateDate: null }
  const row = { id: fx.id, base: fx.base, quote: fx.quote, rate: fx.rate, rateDate: toIsoDate(fx.rate_date) ?? '' }
  return {
    floor: usdRef(floor, currency, row).usdRef.toDP(10).toString(),
    ceiling: usdRef(ceiling, currency, row).usdRef.toDP(10).toString(),
    fxRateId: fx.id,
    rateDate: row.rateDate,
  }
}

export async function listingForMatching(session: AppSession, listingId: string): Promise<ListingForMatch | null> {
  return readAsDesk(session, needOf('desk/matching.listingForMatching'), async (tx) => {
    const row = (await rows<{
      id: string; tenant_id: string; tenant_name: string; instrument: string; unit: string; units_available: string
      committed_rate: string; committed_rate_currency: string; settlement_currency: string; price_mode: string; divisible: boolean
      corridor_floor: string | null; corridor_ceiling: string | null; corridor_status: 'open' | 'empty' | null
      corridor_computed_at: string | Date | null; state: string
    }>(
      tx,
      raw`
        select l.id, l.tenant_id, t.display_name as tenant_name, r.instrument::text as instrument, l.unit,
               l.units_available::text as units_available, l.committed_rate::text as committed_rate, l.committed_rate_currency,
               l.settlement_currency, l.price_mode_at_listing::text as price_mode, l.divisible,
               l.corridor_floor::text as corridor_floor, l.corridor_ceiling::text as corridor_ceiling,
               l.corridor_status::text as corridor_status, l.corridor_computed_at, l.state::text as state
          from market.listing l
          join core.tenant t on t.id = l.tenant_id
          join market.instrument_rule r on r.id = l.instrument_rule_id
         where l.id = ${listingId}::uuid
      `,
    ))[0]
    if (!row) return null
    const ref = await corridorUsdReference(tx, row.settlement_currency, row.corridor_floor, row.corridor_ceiling, clock().today())
    const declined = (await rows<{ reason: DeclineReason | null; at: string | Date }>(
      tx,
      raw`select bc.decline_reason as reason, bc.decided_at as at
            from market.buyer_confirmation bc join market.slice s on s.id = bc.slice_id
           where s.listing_id = ${listingId}::uuid and bc.state = 'declined'
           order by bc.decided_at desc limit 1`,
    ))[0]
    return {
      id: row.id, tenantId: row.tenant_id, tenantName: row.tenant_name, instrument: row.instrument, unit: row.unit,
      unitsAvailable: row.units_available, committedRate: row.committed_rate, committedRateCurrency: row.committed_rate_currency,
      settlementCurrency: row.settlement_currency, priceMode: row.price_mode, divisible: row.divisible,
      corridorFloor: row.corridor_floor, corridorCeiling: row.corridor_ceiling, corridorStatus: row.corridor_status,
      corridorComputedAt: toIso(row.corridor_computed_at),
      usdRefFloor: ref.floor, usdRefCeiling: ref.ceiling, usdRefFxRateId: ref.fxRateId, usdRefRateDate: ref.rateDate,
      state: row.state,
      lastDecline: declined ? { reason: declined.reason, at: toIso(declined.at) as string } : null,
    }
  })
}

/** Customer organisations at T1 or above other than the seller, each with the ADR-04
 *  conditions `createMatch` checks and the UBO overlap it will record. */
export async function candidateBuyers(session: AppSession, listingId: string): Promise<CandidateBuyer[]> {
  return readAsDesk(session, needOf('desk/matching.candidateBuyers'), async (tx) => {
    const listing = (await rows<{ tenant_id: string; provider: string; provider_billing_to_buyer: string }>(
      tx,
      raw`select l.tenant_id, r.provider::text as provider, l.provider_billing_to_buyer::text as provider_billing_to_buyer
            from market.listing l join market.instrument_rule r on r.id = l.instrument_rule_id
           where l.id = ${listingId}::uuid`,
    ))[0]
    if (!listing) return []
    const list = await rows<{ tenant_id: string; tenant_name: string; kyb_tier: string }>(
      tx,
      raw`
        select t.id as tenant_id, t.display_name as tenant_name, t.kyb_tier::text as kyb_tier
          from core.tenant t
         where t.org_type = 'customer' and t.id <> ${listing.tenant_id}::uuid and t.kyb_tier >= 'T1'
         order by t.display_name
         limit 50
      `,
    )
    const out: CandidateBuyer[] = []
    for (const c of list) {
      const missing = await buyerEligibility(tx, c.tenant_id, { provider: listing.provider, provider_billing_to_buyer: listing.provider_billing_to_buyer })
      const overlap = await uboOverlap(tx, listing.tenant_id, c.tenant_id)
      const confirms = await rows<{ on: boolean }>(tx, raw`select market.buyer_confirmation_required(${c.tenant_id}::uuid) as on`)
      out.push({
        tenantId: c.tenant_id,
        tenantName: c.tenant_name,
        onDemandSpendKnown: true,
        kybTier: c.kyb_tier,
        paymentMethodOnFile: !missing.includes('buyer_payment_method_missing'),
        // Not blocking: accepted, or not required because the buyer pays no provider billing.
        ndaAccepted: !missing.includes('buyer_nda_missing'),
        uboOverlap: overlap.overlap,
        missing,
        confirmsFirst: confirms[0]?.on === true,
      })
    }
    return out
  })
}
