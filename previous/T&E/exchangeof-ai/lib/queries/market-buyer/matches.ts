/* `/market/matches` + `/[id]` — every slice from `matched` on, where the reading org is
   either side of it (20 §3, §6; product.md §1.3 "buyer & seller"). Read-only: every write
   this page can trigger (fund on consent, execution, payout, print) belongs to
   `lib/actions/lifecycle/transition.ts` / `lib/actions/transfers/**` (P5-E) — see this
   package's report for the two actions this page needs that do not exist yet
   (`acceptQuoteAndMatch`, `retryFunding`). Runs `asMarketReader` (staff-shaped): a slice's
   `tenant_id` is the seller and `buyer_tenant_id` the buyer, so RLS's own `party_rw`
   already admits both — this module still filters explicitly by `ctx.tenantId` so a bug in
   the query can never show a reader someone else's match.

   NOTHING ABOUT THE OTHER PARTY IS SELECTED (LP-5, ADR-0012; founder, 25 Sep 2026: "no
   unnecessary data should be shown"). `MatchDetail` used to carry both tenants' ids and the
   provider's consent authority by name and role — fetched, never drawn, and one prop away
   from a client component. The reader's own side is computed in SQL (`side`), so neither id
   has to leave the query; the consent widget reads its own view (lib/queries/transfers/slice.ts).
   tests/perimeter/customer-view-models.test.ts keeps them out. */
import type { SliceState } from '@/domain/enums'
import type { BuyerConfirmationState } from '@/domain/lifecycle/buyer-confirmation'
import { raw, rows, toIso, type Tx } from './sql'

export type MatchRow = {
  id: string
  side: 'buyer' | 'seller'
  instrument: string
  provider: string
  units: string
  unit: string
  state: SliceState
  priceCurrency: string
  matchedAt: string
  consentedAt: string | null
  executedAt: string | null
  settledAt: string | null
  printedAt: string | null
  exitedAt: string | null
  exitReason: string | null
  fundingPending: boolean
  /** Round 4 · Part 3 (lane L3b): the buyer's collection waits for the buyer's OWN step at the processor (3-D Secure,
   *  `requires_action` on the open collect operation, 0610) — the Home row then says "Confirm with your bank", not
   *  "Retry payment". Read as the platform (`listMyMatches` runs staff-shaped); absent reads as not waiting, so a
   *  fixture written before it keeps its shape. */
  requiresAction?: boolean
  /** D4 (DECISIONS-SPEC; W2-L8): the buyer's confirmation of this Mode 1 match's price and
   *  units, when the buyer's option was on at the match — from `market.buyer_confirmation`
   *  (0606); for the seller only while `pending`, and only these two facts (never who decided
   *  or why). Null when none was asked for. */
  confirmation: { state: BuyerConfirmationState; dueAt: string } | null
}

export async function listMyMatches(tx: Tx, tenantId: string): Promise<MatchRow[]> {
  return (
    await rows<{
      id: string
      side: 'buyer' | 'seller'
      instrument: string
      provider: string
      units: string
      unit: string
      state: SliceState
      price_currency: string
      matched_at: Date | string
      consented_at: Date | string | null
      executed_at: Date | string | null
      settled_at: Date | string | null
      printed_at: Date | string | null
      exited_at: Date | string | null
      exit_reason: string | null
      funding_pending: boolean
      requires_action: boolean
      bc_state: BuyerConfirmationState | null
      bc_due_at: Date | string | null
    }>(
      tx,
      raw`select s.id::text,
                 case when s.buyer_tenant_id = ${tenantId}::uuid then 'buyer' else 'seller' end as side,
                 ir.instrument::text as instrument, ir.provider::text as provider,
                 s.units::text as units, l.unit, s.state,
                 m.price_currency, s.matched_at, s.consented_at, s.executed_at, s.settled_at,
                 s.printed_at, s.exited_at, s.exit_reason, s.funding_pending,
                 (s.funding_pending and exists (
                    select 1 from market.processor_operation po
                     where po.slice_id = s.id and po.kind = 'collect' and po.payer_tenant_id = ${tenantId}::uuid
                       and po.completed_at is null and po.state = 'pending' and po.pending_why = 'requires_action'
                       and po.processor_ref is not null)) as requires_action,
                 bc.state as bc_state, bc.due_at as bc_due_at
            from market.slice s
            join market.listing l on l.id = s.listing_id
            join market.instrument_rule ir on ir.id = l.instrument_rule_id
            left join market.match m on m.slice_id = s.id
            left join market.buyer_confirmation bc on bc.slice_id = s.id
           where s.tenant_id = ${tenantId}::uuid or s.buyer_tenant_id = ${tenantId}::uuid
           order by s.matched_at desc`,
    )
  ).map((r) => ({
    id: r.id,
    side: r.side,
    instrument: r.instrument,
    provider: r.provider,
    units: r.units,
    unit: r.unit,
    state: r.state,
    priceCurrency: r.price_currency,
    matchedAt: toIso(r.matched_at) ?? '',
    consentedAt: toIso(r.consented_at),
    executedAt: toIso(r.executed_at),
    settledAt: toIso(r.settled_at),
    printedAt: toIso(r.printed_at),
    exitedAt: toIso(r.exited_at),
    exitReason: r.exit_reason,
    fundingPending: r.funding_pending,
    requiresAction: r.requires_action,
    confirmation: confirmationFor(r.side, r.bc_state, r.bc_due_at),
  }))
}

/** D4 (0606): the buyer's confirmation as THIS side may see it — the buyer its state and deadline;
 *  the seller only a pending one's deadline (never who decided, why, or that it lapsed rather than
 *  was declined: the slice's own exit says it ended). */
function confirmationFor(side: 'buyer' | 'seller', state: BuyerConfirmationState | null, dueAt: Date | string | null): MatchRow['confirmation'] {
  const due = toIso(dueAt)
  if (state === null || due === null) return null
  if (side === 'seller' && state !== 'pending') return null
  return { state, dueAt: due }
}

export type MatchDetail = MatchRow & {
  listingId: string
  pricePerUnit: string
  effectiveAllInPerUnit: string | null
  netRecoveryPerUnit: string | null
  settlementCurrency: string
  consent: {
    sentAt: string | null
    channel: string | null
    state: string | null
    respondedAt: string | null
    daysToConsent: number | null
  } | null
  settlement: {
    fundsCollectedAt: string | null
    payoutAt: string | null
    payoutAmount: string | null
    refundedAt: string | null
    transferAmount: string
    currency: string
    usdRef: string | null
    state: string
  } | null
  execution: {
    confirmedAt: string | null
    opProvisioned: boolean
    opBillingReattributed: boolean
    opObligationNetted: boolean
  } | null
  feeInvoices: { id: string; side: string; amount: string; currency: string; usdRef: string | null; issuedAt: string }[]
  buyerDocumentedCosts: string | null
}

export async function getMatch(tx: Tx, id: string, tenantId: string): Promise<MatchDetail | null> {
  const found = await rows<{
    id: string
    side: 'buyer' | 'seller'
    listing_id: string
    instrument: string
    provider: string
    units: string
    unit: string
    state: SliceState
    price_currency: string
    price_per_unit: string
    effective_all_in_per_unit: string | null
    net_recovery_per_unit: string | null
    settlement_currency: string
    matched_at: Date | string
    consented_at: Date | string | null
    executed_at: Date | string | null
    settled_at: Date | string | null
    printed_at: Date | string | null
    exited_at: Date | string | null
    exit_reason: string | null
    funding_pending: boolean
    buyer_documented_costs: string | null
    bc_state: BuyerConfirmationState | null
    bc_due_at: Date | string | null
  }>(
    tx,
    raw`select s.id::text,
               case when s.buyer_tenant_id = ${tenantId}::uuid then 'buyer' else 'seller' end as side,
               s.listing_id::text,
               ir.instrument::text as instrument, ir.provider::text as provider,
               s.units::text as units, l.unit, s.state, m.price_currency,
               m.price_per_unit::text as price_per_unit,
               m.effective_all_in_per_unit::text as effective_all_in_per_unit,
               m.net_recovery_per_unit::text as net_recovery_per_unit,
               l.settlement_currency, s.matched_at, s.consented_at, s.executed_at, s.settled_at,
               s.printed_at, s.exited_at, s.exit_reason, s.funding_pending,
               m.buyer_documented_costs::text as buyer_documented_costs,
               bc.state as bc_state, bc.due_at as bc_due_at
          from market.slice s
          join market.listing l on l.id = s.listing_id
          join market.instrument_rule ir on ir.id = l.instrument_rule_id
          left join market.match m on m.slice_id = s.id
          left join market.buyer_confirmation bc on bc.slice_id = s.id
         where s.id = ${id}::uuid and (s.tenant_id = ${tenantId}::uuid or s.buyer_tenant_id = ${tenantId}::uuid)`,
  )
  const r = found[0]
  if (!r) return null

  const consentRow = (
    await rows<{
      sent_at: Date | string
      channel: string
      state: string
      responded_at: Date | string | null
      days_to_consent: number | null
    }>(
      tx,
      raw`select cr.sent_at, cr.channel, cr.state, cr.responded_at, cr.days_to_consent
            from market.consent_request cr
           where cr.slice_id = ${id}::uuid
           order by cr.sent_at desc limit 1`,
    )
  )[0]

  const settlementRow = (
    await rows<{
      funds_collected_at: Date | string | null
      payout_at: Date | string | null
      payout_amount: string | null
      refunded_at: Date | string | null
      transfer_amount: string
      currency: string
      usd_ref: string | null
      state: string
    }>(
      tx,
      raw`select funds_collected_at, payout_at, payout_amount::text as payout_amount, refunded_at,
                 transfer_amount::text as transfer_amount, currency, usd_ref::text as usd_ref, state::text as state
            from market.settlement where slice_id = ${id}::uuid order by created_at desc limit 1`,
    )
  )[0]

  const executionRow = (
    await rows<{ confirmed_at: Date | string; op_provisioned: boolean; op_billing_reattributed: boolean; op_obligation_netted: boolean }>(
      tx,
      raw`select confirmed_at, op_provisioned, op_billing_reattributed, op_obligation_netted
            from market.execution_confirmation where slice_id = ${id}::uuid order by confirmed_at desc limit 1`,
    )
  )[0]

  // 20 §6: the fee is invoiced separately to the party it is charged to. This module runs
  // staff-shaped (asMarketReader), where fee_invoice's party_r policy does not apply, so the
  // reader's own invoices are selected here — never the counterparty's, whose fee would give
  // away its net recovery (seller) or its all-in cost (buyer).
  const feeInvoices = await rows<{ id: string; side: string; amount: string; currency: string; usd_ref: string | null; issued_at: Date | string }>(
    tx,
    raw`select fi.id::text, fi.side, fi.amount::text as amount, fi.currency, fi.usd_ref::text as usd_ref, fi.issued_at
          from market.fee_invoice fi
          join market.fee_assessment fa on fa.id = fi.fee_assessment_id
         where fa.slice_id = ${id}::uuid
           and fi.party_tenant_id = ${tenantId}::uuid
           and fi.status = 'issued' -- 0611 (lane L9): a pending or failed row is not an invoice yet
         order by fi.issued_at desc`,
  )

  return {
    id: r.id,
    side: r.side,
    listingId: r.listing_id,
    instrument: r.instrument,
    provider: r.provider,
    units: r.units,
    unit: r.unit,
    state: r.state,
    priceCurrency: r.price_currency,
    pricePerUnit: r.price_per_unit,
    effectiveAllInPerUnit: r.effective_all_in_per_unit,
    netRecoveryPerUnit: r.net_recovery_per_unit,
    settlementCurrency: r.settlement_currency,
    matchedAt: toIso(r.matched_at) ?? '',
    consentedAt: toIso(r.consented_at),
    executedAt: toIso(r.executed_at),
    settledAt: toIso(r.settled_at),
    printedAt: toIso(r.printed_at),
    exitedAt: toIso(r.exited_at),
    exitReason: r.exit_reason,
    fundingPending: r.funding_pending,
    confirmation: confirmationFor(r.side, r.bc_state, r.bc_due_at),
    buyerDocumentedCosts: r.buyer_documented_costs,
    consent: consentRow
      ? {
          sentAt: toIso(consentRow.sent_at),
          channel: consentRow.channel,
          state: consentRow.state,
          respondedAt: toIso(consentRow.responded_at),
          daysToConsent: consentRow.days_to_consent,
        }
      : null,
    settlement: settlementRow
      ? {
          fundsCollectedAt: toIso(settlementRow.funds_collected_at),
          payoutAt: toIso(settlementRow.payout_at),
          payoutAmount: settlementRow.payout_amount,
          refundedAt: toIso(settlementRow.refunded_at),
          transferAmount: settlementRow.transfer_amount,
          currency: settlementRow.currency,
          usdRef: settlementRow.usd_ref,
          state: settlementRow.state,
        }
      : null,
    execution: executionRow
      ? {
          confirmedAt: toIso(executionRow.confirmed_at),
          opProvisioned: executionRow.op_provisioned,
          opBillingReattributed: executionRow.op_billing_reattributed,
          opObligationNetted: executionRow.op_obligation_netted,
        }
      : null,
    feeInvoices: feeInvoices.map((f) => ({ id: f.id, side: f.side, amount: f.amount, currency: f.currency, usdRef: f.usd_ref, issuedAt: toIso(f.issued_at) ?? '' })),
  }
}
