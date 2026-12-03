/* Organisation-level read models for `/market/settlements` and `/market/invoices`
   (05 §4.4 the ledger view for the org; 20 §6 fees invoiced separately, never netted;
   03 §4 / 20 §7 TRY with a USD reference for a TR-resident party).

   A settlement is two-sided, but what it joins is not: the listing and its instrument rule
   carry only the seller's `tenant_id`, and `market.payment_event`, `market.fee_invoice`,
   `ledger.journal_*` and `ops.reconciliation_run` carry none at all — a buyer's own
   session would see its settlement row and lose it at the first join. So these reads run
   staff-shaped (the same footing as `lib/queries/market-buyer/sql.ts#asMarketReader`) and
   EVERY query is filtered explicitly by the reader's tenant as a party: the seller or the
   buyer of the settlement, the party an invoice is addressed to, the owner of a ledger
   account, the counterparty a reconciliation break blocks. The reader must be a customer
   seat (`orgType === 'customer'`) or nothing is returned. Tested: a stranger org reads
   nothing (tests/db/transfers.test.ts).

   Amounts leave as decimal strings, timestamps as ISO-Z strings. */
import { payoutDeadline } from '@/domain/lifecycle'
import { clock } from '@/lib/clock'
import { withStaff } from '@/lib/db/withSession'
import { SLICE_STATE, isOneOf, type SliceState } from '@/domain/enums'
import { entryKindOf, type LedgerEntryKind } from '@/lib/ledger/rules'
import type { ReaderCtx } from './slice'
import { one, raw, rows, toIso } from './sql'

export interface OrgSettlementRow {
  settlementId: string
  sliceId: string
  instrument: string
  provider: string
  side: 'seller' | 'buyer'
  /** The reader pays (payer) or receives (payee) on this settlement. */
  direction: 'payer' | 'payee'
  transferAmount: string
  currency: string
  usdRef: string | null
  fundsCollectedAt: string
  payoutDeadline: string
  holdUntil: string | null
  payoutAt: string | null
  payoutAmount: string | null
  refundedAt: string | null
  state: string
  sliceState: string
  evidencePackId: string | null
  events: { kind: string; amount: string; currency: string; at: string }[]
}

export interface OrgJournalLine {
  lineId: string
  postedAt: string
  entryDescription: string
  /** collect | payout | refund, read back from the entry's idempotency key (lib/ledger/rules.ts
   *  `entryKindOf`). Null for any other key: the view then shows the description, never a guess. */
  entryKind: LedgerEntryKind | null
  /** Why a refund was made: the slice's exit state (`RefundReason`, settlement.ts), from the
   *  refund's own payment event (`raw.reason`). Null unless `entryKind === 'refund'`. */
  refundReason: SliceState | null
  sliceId: string | null
  accountType: string
  debit: string
  credit: string
  currency: string
  reversal: boolean
}

export interface OrgReconStatus {
  blocked: boolean
  runId: string | null
  maxBreakAbs: string | null
  currency: string | null
  ranAt: string | null
}

export interface OrgSettlements {
  settlements: OrgSettlementRow[]
  journal: OrgJournalLine[]
  recon: OrgReconStatus
  observedAt: string
}

export async function orgSettlements(reader: ReaderCtx): Promise<OrgSettlements | null> {
  const me = reader.tenantId
  if (!me || reader.orgType !== 'customer') return null
  return withStaff({ userId: reader.userId, role: reader.role }, async (tx) => {
    const list = await rows<{
      id: string
      slice_id: string
      instrument: string
      provider: string
      seller: string
      payer: string
      transfer_amount: string
      currency: string
      usd_ref: string | null
      funds_collected_at: string | Date
      first_settlement_hold_until: string | Date | null
      payout_at: string | Date | null
      payout_amount: string | null
      refunded_at: string | Date | null
      state: string
      slice_state: string
      pack_id: string | null
    }>(
      tx,
      raw`select st.id, st.slice_id, r.instrument::text as instrument, r.provider::text as provider, st.tenant_id as seller,
                 st.payer_tenant_id as payer, st.transfer_amount::text as transfer_amount, st.currency, st.usd_ref::text as usd_ref,
                 st.funds_collected_at, st.first_settlement_hold_until, st.payout_at, st.payout_amount::text as payout_amount,
                 st.refunded_at, st.state::text as state, s.state::text as slice_state, ep.id as pack_id
            from market.settlement st
            join market.slice s on s.id = st.slice_id
            join market.listing l on l.id = st.listing_id
            join market.instrument_rule r on r.id = l.instrument_rule_id
            left join market.evidence_pack ep on ep.slice_id = st.slice_id
           where st.tenant_id = ${me}::uuid or st.buyer_tenant_id = ${me}::uuid
           order by st.funds_collected_at desc
           limit 200`,
    )
    const ids = list.map((s) => s.id)
    const events = ids.length
      ? await rows<{ settlement_id: string; kind: string; amount: string; currency: string; at: string | Date }>(
          tx,
          raw`select pe.settlement_id, pe.kind::text as kind, pe.amount::text as amount, pe.currency, pe.at
                from market.payment_event pe
               where pe.settlement_id = any(string_to_array(${ids.join(',')}, ',')::uuid[])
               order by pe.at`,
        )
      : []
    const journal = await rows<{
      id: string
      posted_at: string | Date
      description: string
      external_ref: string | null
      idempotency_key: string
      account_type: string
      debit: string
      credit: string
      currency: string
      reversal: boolean
      refund_reason: string | null
    }>(
      tx,
      // payment_event.idempotency_key is UNIQUE (0007_market.sql), so the join adds no row and
      // the 400 limit still counts lines. It is refunds only, because a collect's payment event
      // is keyed by the SLICE and its ledger entry by the SETTLEMENT: the refund's event and its
      // reversing entry are the one pair written under the same key (settlement.ts `refundInTx`).
      raw`select jl.id, je.posted_at, je.description, je.external_ref, je.idempotency_key, a.account_type::text as account_type,
                 jl.debit::text as debit, jl.credit::text as credit, jl.currency, je.reverses_entry_id is not null as reversal,
                 pe.raw ->> 'reason' as refund_reason
            from ledger.journal_line jl
            join ledger.account a on a.id = jl.account_id
            join ledger.journal_entry je on je.id = jl.entry_id
            left join market.payment_event pe on pe.idempotency_key = je.idempotency_key and pe.kind = 'refund'
           where a.tenant_id = ${me}::uuid
           order by je.posted_at desc, jl.id
           limit 400`,
    )
    const recon = await one<{ id: string; max_break_abs: string; currency: string; ran_at: string | Date }>(
      tx,
      raw`select id, max_break_abs::text as max_break_abs, currency, ran_at from ops.reconciliation_run
           where blocks_counterparty_tenant_id = ${me}::uuid and status = 'breaks_open'
           order by ran_at desc limit 1`,
    )
    return {
      settlements: list.map((s) => {
        const collected = toIso(s.funds_collected_at) as string
        return {
          settlementId: s.id,
          sliceId: s.slice_id,
          instrument: s.instrument,
          provider: s.provider,
          side: s.seller === me ? 'seller' : 'buyer',
          direction: s.payer === me ? 'payer' : 'payee',
          transferAmount: s.transfer_amount,
          currency: s.currency,
          usdRef: s.usd_ref,
          fundsCollectedAt: collected,
          payoutDeadline: payoutDeadline(collected),
          holdUntil: toIso(s.first_settlement_hold_until),
          payoutAt: toIso(s.payout_at),
          payoutAmount: s.payout_amount,
          refundedAt: toIso(s.refunded_at),
          state: s.state,
          sliceState: s.slice_state,
          evidencePackId: s.pack_id,
          events: events
            .filter((e) => e.settlement_id === s.id)
            .map((e) => ({ kind: e.kind, amount: e.amount, currency: e.currency, at: toIso(e.at) as string })),
        } satisfies OrgSettlementRow
      }),
      // The raw key does not leave this file: the kind is read from it here, and nothing else.
      journal: journal.map((j) => {
        const entryKind = entryKindOf(j.idempotency_key)
        return {
          lineId: j.id,
          postedAt: toIso(j.posted_at) as string,
          entryDescription: j.description,
          entryKind,
          refundReason: entryKind === 'refund' && isOneOf(SLICE_STATE, j.refund_reason) ? j.refund_reason : null,
          sliceId: j.external_ref,
          accountType: j.account_type,
          debit: j.debit,
          credit: j.credit,
          currency: j.currency,
          reversal: j.reversal,
        } satisfies OrgJournalLine
      }),
      recon: recon
        ? { blocked: true, runId: recon.id, maxBreakAbs: recon.max_break_abs, currency: recon.currency, ranAt: toIso(recon.ran_at) }
        : { blocked: false, runId: null, maxBreakAbs: null, currency: null, ranAt: null },
      observedAt: clock().iso(),
    }
  })
}

export interface OrgInvoiceRow {
  invoiceId: string
  number: string | null
  side: string
  amount: string
  currency: string
  /** Required beside a non-USD invoice (03 §4); null ⇒ rendered suppressed, never 1:1. */
  usdRef: string | null
  issuedAt: string
  sliceId: string
  instrument: string
  /** The transfer this fee relates to — shown beside, never subtracted (20 §6). */
  transferAmount: string | null
  transferCurrency: string | null
  payoutAmount: string | null
}

export interface OrgWaiverRow {
  sliceId: string
  instrument: string
  wouldHaveBeen: string
  currency: string
  at: string
}

export interface OrgInvoices {
  invoices: OrgInvoiceRow[]
  waivers: OrgWaiverRow[]
  observedAt: string
}

export async function orgFeeInvoices(reader: ReaderCtx): Promise<OrgInvoices | null> {
  const me = reader.tenantId
  if (!me || reader.orgType !== 'customer') return null
  return withStaff({ userId: reader.userId, role: reader.role }, async (tx) => {
    const invoices = await rows<{
      id: string
      number: string | null
      side: string
      amount: string
      currency: string
      usd_ref: string | null
      issued_at: string | Date
      slice_id: string
      instrument: string
      transfer_amount: string | null
      transfer_currency: string | null
      payout_amount: string | null
    }>(
      tx,
      raw`select fi.id, fi.stripe_invoice_ref as number, fi.side, fi.amount::text as amount, fi.currency, fi.usd_ref::text as usd_ref,
                 fi.issued_at, fa.slice_id, r.instrument::text as instrument,
                 st.transfer_amount::text as transfer_amount, st.currency as transfer_currency, st.payout_amount::text as payout_amount
            from market.fee_invoice fi
            join market.fee_assessment fa on fa.id = fi.fee_assessment_id
            join market.listing l on l.id = fa.listing_id
            join market.instrument_rule r on r.id = l.instrument_rule_id
            left join market.settlement st on st.slice_id = fa.slice_id
           where fi.party_tenant_id = ${me}::uuid
             and fi.status = 'issued' -- 0611 (lane L9): a pending or failed row is not an invoice yet
           order by fi.issued_at desc
           limit 200`,
    )
    const waivers = await rows<{ slice_id: string; instrument: string; would_have_been: string; currency: string; at: string | Date }>(
      tx,
      raw`select fa.slice_id, r.instrument::text as instrument, fw.would_have_been::text as would_have_been, fw.currency, fw.at
            from market.fee_waiver fw
            join market.fee_assessment fa on fa.id = fw.fee_assessment_id
            join market.listing l on l.id = fa.listing_id
            join market.instrument_rule r on r.id = l.instrument_rule_id
           where fa.tenant_id = ${me}::uuid or fa.buyer_tenant_id = ${me}::uuid
           order by fw.at desc
           limit 50`,
    )
    return {
      invoices: invoices.map((i) => ({
        invoiceId: i.id,
        number: i.number,
        side: i.side,
        amount: i.amount,
        currency: i.currency,
        usdRef: i.usd_ref,
        issuedAt: toIso(i.issued_at) as string,
        sliceId: i.slice_id,
        instrument: i.instrument,
        transferAmount: i.transfer_amount,
        transferCurrency: i.transfer_currency,
        payoutAmount: i.payout_amount,
      })),
      waivers: waivers.map((w) => ({ sliceId: w.slice_id, instrument: w.instrument, wouldHaveBeen: w.would_have_been, currency: w.currency, at: toIso(w.at) as string })),
      observedAt: clock().iso(),
    }
  })
}
