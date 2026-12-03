'use server'
/* `/market/browse` — Mode 3 (posted) bid/lift (20 §4 Mode 3; product.md §1.3). Signed:
   the buyer lifts the listing's posted `ask`, never proposes a different number — Mode 3
   has no negotiation, only accept-at-post (05 §4.5's CLOB-gate framing: a dashboard, not a
   book, and this build has no order-matching engine to place an order INTO).

   A lift is a match, and every match goes through the Transfers core (`createMatch`,
   `lib/actions/transfers/core/match.ts`; WAVE3-FIX): ADR-04 eligibility (the NDA read from
   `market.buyer_nda_acceptance`), the attestation re-poll (20 §8 A1), the 20% buyer cap
   (08 §2.1), the UBO overlap (A6), the corridor (20 §5), the slice and the match, and the
   fee assessment — one transaction. This file reads the posted ask and hands it over; it
   inserts nothing.

   The lift binds at the ask the buyer SAW (SECURITY-R1 SEC-026): the form posts it as
   `expectedAsk` (and `maxTotal`), and `createMatch` trades at the ask it reads under the
   listing lock, refusing `ask_changed` when the seller moved it in between. The fix round
   (verifier 2 #2) made `expectedAsk` required and took this door's own read of the ask out of
   the price: the read below only decides whether the listing is liftable at all.

   BUY IN ONE TAP (Round 3 · Stage 5, founder 9 Oct 2026; ADR-0015). Posted offers are the default,
   and the lift is the whole Buy: `liftPostedOffer` (lib/actions/transfers/core/match.ts) makes the
   match with the buyer's order document in its transaction, then — after the commit — signs the
   order and sends the provider's letter with this buyer as its named sender. Pressing Buy is the
   confirmation (no window); a letter that cannot go never fails the buy (the desk takes it). */
import { dec } from '@/domain/decimal'
import { guardedMarketBuyer, Refused } from './guard'
import { eligibilityFor } from '@/lib/queries/market-buyer/eligibility'
import { asMarketReader, raw, rows } from '@/lib/queries/market-buyer/sql'
import type { MarketBuyerState } from '@/components/market/action-state'
import { actorFromSession } from '@/lib/actions/transfers/actor'
import { liftPostedOffer } from '@/lib/actions/transfers/core/match'
import { BuyerBidLiftInput, toBuyerState } from '@/lib/actions/transfers/doors'

export async function bidLift(_prev: MarketBuyerState, form: FormData): Promise<MarketBuyerState> {
  return guardedMarketBuyer({ action: 'market_buyer.browse.bid_lift', permission: 'quote.accept', schema: BuyerBidLiftInput, form, resource: 'listing' }, async ({ session, tenant, input }) => {
    // The eligibility gate is shown to the buyer with the missing onboarding step first;
    // the core checks the same conditions again inside the match transaction.
    const elig = await asMarketReader((tx) => eligibilityFor(tx, tenant))
    if (!elig.eligible) throw new Refused(elig.missingStep === 'kyb_tier' ? 'tier_required' : elig.missingStep === 'provider_account' ? 'provider_account_unverified' : elig.missingStep === 'payment_method' ? 'payment_method_missing' : 'mirror_acknowledgement_missing')

    const listing = await asMarketReader((tx) =>
      rows<{ price_mode_at_listing: string; state: string; ask: string | null }>(
        tx,
        raw`select price_mode_at_listing::text as price_mode_at_listing, state::text as state, ask::text as ask
              from market.listing where id = ${input.listingId}::uuid`,
      ),
    )
    const l = listing[0]
    if (!l) throw new Refused('instrument_not_posted', 'listing not found')
    if (l.price_mode_at_listing !== 'posted') throw new Refused('instrument_not_posted')
    if (!l.ask) throw new Refused('instrument_not_posted', 'no posted ask')

    const bought = await liftPostedOffer(
      {
        listingId: input.listingId,
        buyerTenantId: tenant.tenantId,
        // The price the buyer agreed to is the ask it was shown — never this door's own read.
        units: input.units,
        expectedAsk: dec(input.expectedAsk).toString(),
        maxTotal: input.maxTotal ?? null,
      },
      actorFromSession(session, input.idempotencyKey),
    )
    return toBuyerState(bought, 'sliceId')
  })
}
