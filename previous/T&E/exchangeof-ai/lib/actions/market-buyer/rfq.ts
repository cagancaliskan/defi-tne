'use server'
/* `/market/rfq` — create, cancel, accept, decline (05 §4.5; 20 §4; ADR-12).

   `createRfq`/`cancelRfq` write `market.rfq`, whose `tenant_id` IS the buyer — an ordinary
   `asBuyerTenant` transaction. `acceptQuote`/`declineQuote` write `market.quote`, whose
   `tenant_id` is the SELLER who submitted it; a buyer's own tenant session cannot UPDATE a
   row it does not own under RLS, so those two run `asMarketReader` (staff-shaped) — the
   same reasoning `lib/queries/market-buyer/sql.ts` gives for read access, extended to the
   one write only the platform can make on the seller's behalf, matched by the action-level
   permission check still requiring `quote.accept`.

   Accepting a quote is a match, and every match goes through the Transfers core
   (`acceptQuoteAndMatch` → `createMatch`, `lib/actions/transfers/core/match.ts`; WAVE3-FIX).
   This file checks only what is the buyer's own business — the request is theirs, the
   quote is revealed and inside its 48 hours — and hands the rest over.

   SECURITY ROUND 1: an organisation that may not trade (admin-suspended, suspended on the
   sanction ladder, or holding an undisposed sanctions hit) opens no request
   (`party_suspended`, SEC-001); a decline is one conditional, tenant-scoped update of a quote
   still open to an answer (SEC-053) — the buyer's own request, the quote sealed or revealed. */
import { z } from 'zod'
import { dec } from '@/domain/decimal'
import { acceptQuote as domainAcceptQuote, openRfq, type QuoteRecord, type RfqRecord } from '@/domain/rfq'
import { clock, OffsetClock } from '@/lib/clock'
import { guardedMarketBuyer, Refused } from './guard'
import { asBuyerTenant, asMarketReader, raw, rows, toIso, type Tx } from '@/lib/queries/market-buyer/sql'
import { ELIGIBILITY_REFUSAL, eligibilityFor } from '@/lib/queries/market-buyer/eligibility'
import { ok, type MarketBuyerState } from '@/components/market/action-state'
import type { MarketBuyerRefusalCode } from '@/components/market/refusals'
import { actorFromSession } from '@/lib/actions/transfers/actor'
import { acceptQuoteAndMatch } from '@/lib/actions/transfers/core/match'
import { BuyerAcceptQuoteInput, toBuyerState } from '@/lib/actions/transfers/doors'
import { tellFollowersAfter } from '@/lib/market/wants'

// ── create ──────────────────────────────────────────────────────────────────

const createSchema = z.object({
  idempotencyKey: z.string().min(1),
  instrumentRuleId: z.string().uuid(),
  units: z.string().regex(/^\d+(\.\d{1,6})?$/),
  region: z.string().max(64).optional().or(z.literal('')),
  dataClass: z.string().max(16).optional().or(z.literal('')),
  transferBy: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
  windowHours: z.coerce.number().int().min(1).max(168),
})

async function logFutureDeliveryTripwire(tx: Tx, tenantId: string, note: string): Promise<void> {
  await rows(
    tx,
    raw`insert into market.future_delivery_request_log (tenant_id, requested_on, surface, note)
        values (${tenantId}::uuid, ops.now()::date, 'market/rfq/new', ${note})`,
  )
}

export async function createRfq(_prev: MarketBuyerState, form: FormData): Promise<MarketBuyerState> {
  // Invariant 4 / 20 §10: the mere PRESENCE of a delivery-date field is refused and
  // tripwired before anything else is validated — checked on the raw form, since the zod
  // schema above deliberately has no such field for a well-behaved client to fill in.
  if (form.has('deliveryDate') || form.has('delivery_date') || form.has('deliveryStart')) {
    return guardedMarketBuyer({ action: 'market_buyer.rfq.create', permission: 'rfq.create', schema: createSchema.partial(), form, resource: 'rfq', requireIdempotencyKey: false }, async ({ tenant, audit }) => {
      await asBuyerTenant(tenant, (tx) => logFutureDeliveryTripwire(tx, tenant.tenantId, 'delivery-date field present on RFQ creation'))
      await audit('market_buyer.rfq.create', 'rfq', { outcome: 'refused', reason: 'future_delivery_refused' })
      throw new Refused('future_delivery_refused')
    })
  }

  return guardedMarketBuyer({ action: 'market_buyer.rfq.create', permission: 'rfq.create', schema: createSchema, form, resource: 'rfq' }, async ({ session, tenant, input, audit }) => {
    // 20 §7, before the request exists rather than at Accept. Opening a request invites
    // sellers to price a sealed quote against it; refusing the buyer hours later, when the
    // window closes, spends their work on a fact that was already true. /market/rfq/new
    // states the same rule before the form, so this is the typed-URL path.
    const elig = await asMarketReader((tx) => eligibilityFor(tx, tenant))
    if (elig.missingStep) throw new Refused(ELIGIBILITY_REFUSAL[elig.missingStep])
    // SEC-001: an organisation that may not trade does not invite quotes. Read staff-shaped:
    // the sanction rows are not the tenant's to read. The code is W1-L4's to add to the buyer
    // catalogue (components/market/refusals.ts); cast until it lands.
    const blocked = await asMarketReader((tx) =>
      rows<{ hit: boolean }>(tx, raw`select market.party_trading_blocked(${tenant.tenantId}::uuid) as hit`),
    )
    if (blocked[0]?.hit) throw new Refused('party_suspended' as MarketBuyerRefusalCode)

    const rule = await asBuyerTenant(tenant, (tx) =>
      rows<{ id: string; instrument: string; price_mode: string; min_lot: string | null }>(
        tx,
        raw`select id::text, instrument::text as instrument, price_mode::text as price_mode, min_lot::text as min_lot
              from market.instrument_rule where id = ${input.instrumentRuleId}::uuid`,
      ),
    )
    const r = rule[0]
    if (!r) throw new Refused('rfq_not_open', 'instrument not found')

    // `windowHours` from now — via `OffsetClock`, never `new Date()` (Invariant 9).
    const deadlineAt = new OffsetClock(clock(), input.windowHours * 3_600_000).iso()
    const outcome = openRfq(
      { instrumentKind: r.instrument as never, units: dec(input.units), deadlineAt },
      { priceMode: r.price_mode as never, minLot: r.min_lot ? dec(r.min_lot) : undefined },
      clock(),
    )
    // `OpenRfqResult` is `{ok:true, rfq} | {refused:'...'}[]` — the refused variants carry
    // no `ok` field at all, so `'ok' in outcome` is the narrowing TypeScript accepts
    // (`!outcome.ok` does not compile: P3d's domain/rfq report and five sibling wave-1
    // reports already flagged this exact shape as pre-existing and unfixed — not this
    // package's file, worked around here rather than left broken).
    if (!('ok' in outcome)) {
      if (outcome.refused === 'instrument_not_rfq') throw new Refused('instrument_not_rfq')
      if (outcome.refused === 'below_min_lot') throw new Refused('rfq_not_open', 'below the instrument’s minimum lot')
      throw new Refused('rfq_not_open', outcome.refused)
    }

    const inserted = await asBuyerTenant(tenant, (tx) =>
      rows<{ id: string }>(
        tx,
        raw`insert into market.rfq (tenant_id, instrument_rule_id, units, unit, region, data_class, transfer_by, deadline_at, state)
            values (${tenant.tenantId}::uuid, ${input.instrumentRuleId}::uuid, ${input.units}::numeric, 'USD',
                    ${input.region || null}, ${input.dataClass || null}, ${input.transferBy || null}::date,
                    ${deadlineAt}::timestamptz, 'open')
            returning id::text`,
      ),
    )
    const id = inserted[0]?.id ?? null
    await audit('market_buyer.rfq.create', `rfq:${id}`, { instrument: r.instrument, units: input.units, deadline_at: deadlineAt })
    // Round 3 · Stage 6 (0915): the sellers who follow this instrument are told, after the response.
    if (id) tellFollowersAfter({ kind: 'asked', rfqId: id, actorUserId: session.userId })
    return ok('created', id ?? undefined)
  })
}

const cancelSchema = z.object({ idempotencyKey: z.string().min(1), id: z.string().uuid() })

export async function cancelRfq(_prev: MarketBuyerState, form: FormData): Promise<MarketBuyerState> {
  return guardedMarketBuyer({ action: 'market_buyer.rfq.cancel', permission: 'rfq.cancel', schema: cancelSchema, form, resource: 'rfq' }, async ({ tenant, input, audit }) => {
    const found = await asBuyerTenant(tenant, (tx) =>
      rows<{ state: string }>(tx, raw`select state::text as state from market.rfq where id = ${input.id}::uuid and tenant_id = ${tenant.tenantId}::uuid`),
    )
    if (!found[0]) throw new Refused('rfq_not_open', 'not found')
    if (found[0].state !== 'open') throw new Refused('rfq_not_open', found[0].state)
    await asBuyerTenant(tenant, (tx) =>
      rows(tx, raw`update market.rfq set state = 'cancelled', closed_at = ops.now() where id = ${input.id}::uuid and tenant_id = ${tenant.tenantId}::uuid`),
    )
    await audit('market_buyer.rfq.cancel', `rfq:${input.id}`)
    return ok('cancelled')
  })
}

// ── accept / decline ─────────────────────────────────────────────────────────

type QuoteJoin = {
  id: string
  rfq_id: string
  rfq_tenant_id: string
  rfq_deadline_at: Date | string
  rfq_state: string
  instrument: string
  listing_id: string
  seller_id: string
  price_per_unit: string
  currency: string
  units: string
  state: string
  submitted_at: Date | string
}

async function loadQuoteJoin(tx: Tx, quoteId: string): Promise<QuoteJoin | null> {
  const found = await rows<QuoteJoin>(
    tx,
    raw`select q.id::text, q.rfq_id::text as rfq_id, r.tenant_id::text as rfq_tenant_id,
               r.deadline_at as rfq_deadline_at, r.state::text as rfq_state, ir.instrument::text as instrument,
               q.listing_id::text as listing_id, q.tenant_id::text as seller_id,
               q.price_per_unit::text as price_per_unit, q.currency, q.units::text as units,
               q.state::text as state, q.submitted_at
          from market.quote q
          join market.rfq r on r.id = q.rfq_id
          join market.instrument_rule ir on ir.id = r.instrument_rule_id
         where q.id = ${quoteId}::uuid`,
  )
  return found[0] ?? null
}

export async function acceptQuote(_prev: MarketBuyerState, form: FormData): Promise<MarketBuyerState> {
  return guardedMarketBuyer({ action: 'market_buyer.quote.accept', permission: 'quote.accept', schema: BuyerAcceptQuoteInput, form, resource: 'quote' }, async ({ session, tenant, input }) => {
    const joined = await asMarketReader((tx) => loadQuoteJoin(tx, input.quoteId))
    if (!joined) throw new Refused('quote_not_revealed', 'not found')
    if (joined.rfq_tenant_id !== tenant.tenantId) throw new Refused('permission_denied', 'not your request')

    // The buyer-facing reasons for "not now" (sealed until the deadline; 48h from reveal,
    // ADR-12) come from `domain/rfq`; the core re-checks both inside its own read.
    const rfqRecord: RfqRecord = { id: joined.rfq_id, instrumentKind: joined.instrument as never, deadlineAt: toIso(joined.rfq_deadline_at) ?? '', state: joined.rfq_state as never }
    const quoteRecord: QuoteRecord = {
      id: joined.id,
      rfqId: joined.rfq_id,
      listingId: joined.listing_id,
      sellerId: joined.seller_id,
      price: dec(joined.price_per_unit),
      submittedAt: toIso(joined.submitted_at) ?? '',
      state: joined.state as never,
    }
    const outcome = domainAcceptQuote(rfqRecord, quoteRecord, dec(input.units ?? joined.units), clock())
    if (!('ok' in outcome)) {
      throw new Refused(outcome.refused === 'not_revealed' ? 'quote_not_revealed' : outcome.refused === 'expired' ? 'quote_expired' : 'rfq_not_open')
    }

    // The match itself — ADR-04 eligibility, the attestation re-poll (A1), the 20% buyer
    // cap (08 §2.1), the UBO overlap (A6), the slice and match rows, the fee assessment,
    // the quote accepted and the request closed — is the Transfers core's, in one
    // transaction (WAVE3-FIX). This file inserts nothing.
    const matched = await acceptQuoteAndMatch({ quoteId: joined.id, units: input.units ?? null }, actorFromSession(session, input.idempotencyKey))
    return toBuyerState(matched, 'sliceId')
  })
}

const declineSchema = z.object({ idempotencyKey: z.string().min(1), quoteId: z.string().uuid() })

export async function declineQuote(_prev: MarketBuyerState, form: FormData): Promise<MarketBuyerState> {
  return guardedMarketBuyer({ action: 'market_buyer.quote.decline', permission: 'quote.accept', schema: declineSchema, form, resource: 'quote' }, async ({ tenant, input, audit }) => {
    // SEC-053: one statement decides and writes. The quote must answer THIS buyer's own
    // request and still be open to an answer (sealed or revealed); an accepted, declined or
    // expired quote is not reopened as `declined`, and a quote on another organisation's
    // request answers exactly like one that does not exist.
    const declined = await asMarketReader((tx) =>
      rows<{ rfq_id: string }>(
        tx,
        raw`update market.quote q set state = 'declined'
              from market.rfq r
             where q.id = ${input.quoteId}::uuid and r.id = q.rfq_id and r.tenant_id = ${tenant.tenantId}::uuid
               and q.state in ('sealed', 'revealed')
            returning q.rfq_id::text as rfq_id`,
      ),
    )
    if (!declined[0]) throw new Refused('quote_not_revealed', 'not found or no longer open to an answer')
    await audit('market_buyer.quote.decline', `quote:${input.quoteId}`, { rfqId: declined[0].rfq_id })
    return ok('declined')
  })
}
