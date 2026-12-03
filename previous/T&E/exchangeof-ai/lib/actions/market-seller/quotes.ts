'use server'
/* Mode 2, the seller's side (20 §4): a signed price per unit on a request this seller can
   see, binding for 48 hours from reveal (ADR-12), refused at or after the deadline.

   The price is SIGNED and may be negative — a seller with onerous inventory pays the buyer
   to assume it (20 §5 "the sign"). A seller may revise its sealed quote until the deadline;
   there is one quote per seller per request (UNIQUE (rfq_id, tenant_id)), and P1's trigger
   refuses a submission at or after the deadline and sets `valid_until` from it.

   The quote is also written as a canonical document, so what the seller signed can be
   recomputed from its bytes (critic C28).

   SECURITY ROUND 1:
     · SEC-025 the quoted price is screened against the listing it is bound to, with the rule
       and comparator the listing itself was screened with (lib/actions/transfers/core/
       screen.ts): red is refused `quote_price_red`, amber only stands on a listing whose
       amber hold was reviewed (`screen_amber_held` otherwise). A quote that could never trade
       is never stored — so it never becomes an unscreened `venue_quote` either (SEC-067).
       `createMatch` screens the same price again when it is accepted. Every screen, red
       included, is one `compliance.screen_attempt` row (0906): the ladder counts attempts.
     · SECURITY-R2 SEC2-008: a red quote now counts. The ladder is 0910's trigger on the
       attempt row, over the quote and listing surfaces together, serialised per seller —
       three reds in thirty days open the re-audit, five suspend (`party_suspended` next).
     · SEC-001 a seller that may not trade quotes nothing (`party_suspended`).
     · SEC-067 the listing a quote binds to is one on the request's own instrument RULE and
       in RFQ mode (lib/queries/market-seller/quotes.ts), not the largest of the kind. */
import { dec } from '@/domain/decimal'
import { clock } from '@/lib/clock'
import { canonicalBytes, storeDocument } from '@/lib/queries/market-seller/documents'
import { rfqForSeller } from '@/lib/queries/market-seller/quotes'
import { asSeller, raw, rows } from '@/lib/queries/market-seller/sql'
import { MarketRefused, marketGuarded } from './guard'
import { quoteRefusal } from './rules'
import { QuoteSchema } from './schemas'
import { ok, type MarketActionState } from './state'
import { fixed } from '@/lib/queries/market-seller/fixed'
import { asStaff } from '@/lib/queries/auth/sql'
import { recordScreenAttempt, screenListingPrice } from '@/lib/actions/transfers/core/screen'

export async function submitQuoteAction(_prev: MarketActionState, form: FormData): Promise<MarketActionState> {
  return marketGuarded({ action: 'quote.submit', permission: 'quote.submit', schema: QuoteSchema, form }, async ({ session, tenant, input }) => {
    const now = clock().iso()
    return asSeller(tenant, async (tx) => {
      const rfq = await rfqForSeller(tx, input.rfqId)
      if (!rfq) throw new MarketRefused('quote_rfq_not_found')
      const refusal = quoteRefusal({
        nowIso: now,
        deadlineAt: rfq.deadlineAt,
        rfqState: rfq.state,
        rfqInstrument: rfq.instrument,
        units: input.units,
        slice: rfq.slice ? { instrument: rfq.instrument, unitsAvailable: rfq.slice.unitsAvailable, state: rfq.slice.state } : null,
      })
      if (refusal || !rfq.slice) throw new MarketRefused(refusal?.code ?? 'quote_not_my_instrument', refusal?.detail)
      const listingId = rfq.slice.listingId

      // SEC-001 and SEC-025, read staff-shaped: the sanction rows and the screen review are not
      // the seller's to read. The screen is the listing's own (./transfers/core/screen.ts), and
      // it is written as a `compliance.screen_attempt` row in this staff transaction whatever
      // the band, so a red refused below still counts on the seller's 08 §2.4 ladder (0910's
      // trigger steps it on the insert, before this transaction commits; SEC2-008).
      const check = await asStaff(tenant.userId, async (stx) => {
        const blocked = await rows<{ hit: boolean }>(stx, raw`select market.party_trading_blocked(${tenant.tenantId}::uuid) as hit`)
        if (blocked[0]?.hit === true) return { blocked: true, listing: null, screened: null }
        const listing = await rows<{ id: string; corridor_reference_basis: string | null; screen_comparator_kind: string | null; screen_basis: unknown; amber_cleared: boolean }>(
          stx,
          raw`select l.id::text as id, l.corridor_reference_basis, l.screen_comparator_kind::text as screen_comparator_kind, l.screen_basis,
                     exists (select 1 from compliance.screen_review r where r.listing_id = l.id and r.outcome = 'approved')
                       and exists (select 1 from compliance.distress_attestation d where d.listing_id = l.id) as amber_cleared
                from market.listing l where l.id = ${listingId}::uuid and l.tenant_id = ${tenant.tenantId}::uuid`,
        )
        const l = listing[0] ?? null
        if (!l) return { blocked: false, listing: null, screened: null }
        const screened = screenListingPrice(l, dec(input.pricePerUnit))
        await recordScreenAttempt(stx, {
          tenantId: tenant.tenantId,
          surface: 'quote',
          listingId: l.id,
          quoteId: rfq.quote?.id ?? null,
          screen: screened,
          price: input.pricePerUnit,
          currency: rfq.slice?.settlementCurrency ?? 'USD',
          attemptedBy: tenant.userId,
        })
        return { blocked: false, listing: l, screened }
      })
      if (check.blocked) throw new MarketRefused('party_suspended')
      if (!check.listing || !check.screened) throw new MarketRefused('quote_not_my_instrument')
      const screened = check.screened
      if (screened.band === 'red') throw new MarketRefused('quote_price_red')
      if (screened.band === 'amber' && !check.listing.amber_cleared) throw new MarketRefused('screen_amber_held')

      const price = fixed(dec(input.pricePerUnit), 10)
      const units = fixed(dec(input.units), 6)
      const currency = rfq.slice.settlementCurrency
      await storeDocument(tx, {
        tenantId: tenant.tenantId,
        userId: tenant.userId,
        kind: 'seller_quote',
        key: `rfq/${rfq.id}/quote/${tenant.tenantId}`,
        bytes: canonicalBytes({ document: 'seller_quote', rule: '20 §4 Mode 2', rfq_id: rfq.id, listing_id: rfq.slice.listingId, price_per_unit: price, currency, units, signed_by: session.userId, signed_at: now }),
        mime: 'application/json',
      })
      // valid_until is NOT written here: market.quote_validity() (migration 0007, ADR-12)
      // is the sole source of truth and unconditionally recomputes it as
      // rfq.deadline_at + 48h on every INSERT and on this UPDATE OF submitted_at. Passing
      // rfq.deadlineAt from here previously read as if the app set validity to the RFQ
      // deadline itself — leave the column out so the trigger is the only writer.
      await rows(
        tx,
        raw`insert into market.quote (tenant_id, rfq_id, listing_id, price_per_unit, currency, units, submitted_at)
            values (core.current_tenant(), ${rfq.id}::uuid, ${rfq.slice.listingId}::uuid, ${price}::numeric, ${currency},
                    ${units}::numeric, ${now}::timestamptz)
            on conflict (rfq_id, tenant_id) do update
              set price_per_unit = excluded.price_per_unit, units = excluded.units, listing_id = excluded.listing_id,
                  currency = excluded.currency, submitted_at = excluded.submitted_at
            where market.quote.state = 'sealed'`,
      )
      return ok(rfq.quote ? 'quote_revised' : 'quote_submitted')
    })
  })
}
