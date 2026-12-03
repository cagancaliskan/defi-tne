/* The day-28 collections a halt kept from the refund clock (Round 4 · Part 3 · Stage A, lane L3a; plan "PART 3",
   "Payments"; 03 §5 and Invariant 2; founder F7; migration 0614) — the rows of the two-person "refund now" on
   Compliance › To do, and what its sheet reads.

   `refund_due` marks a settlement `refund_clock_stage = 'day28'` when it reaches the deadline: refunded then and
   there when nothing covers the payout, or left — Sev-1 `refund.due_halted` — when a halt does. A collection still
   at day 28, neither paid out nor refunded, with no refund operation open, is therefore one a PERSON must give back,
   and this read lists exactly those, with the open `refund_now` request on each (subject `slice:<id>`, the
   outstanding `ops.four_eyes_action` — the halts.ts pattern). Organisation names travel with the row, so it is a
   case readers' read (lib/queries/staff-reads.ts). The money is read from the settlement as the processor collected
   it: the absolute transfer amount in its currency. */
import type { AppSession } from '@/lib/auth/session'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, readAsCompliance, rows, toIso } from './sql'

export interface RefundNowRow {
  sliceId: string
  settlementId: string
  /** The payee — the organisation whose payout the halt stops (the seller, or the buyer under a negative price). */
  payeeTenantId: string
  payeeName: string
  /** The payer — whose money goes back. */
  payerName: string
  amount: string
  currency: string
  collectedAt: string
  /** True while a halt covers the payout (the reason the clock did not refund it). */
  halted: boolean
  /** The open request, when someone asked. */
  fourEyesActionId: string | null
  requestedById: string | null
  requestedByName: string | null
  requestedAt: string | null
  note: string | null
}

export async function pendingRefundNow(session: AppSession): Promise<RefundNowRow[]> {
  const out = await readAsCompliance(session, needOf('compliance/refund-now.pendingRefundNow'), (tx) =>
    rows<{
      slice_id: string; settlement_id: string; payee_tenant_id: string; payee_name: string | null; payer_name: string | null
      amount: string; currency: string; collected_at: unknown; halted: boolean
      four_eyes_action_id: string | null; requested_by: string | null; requested_by_name: string | null; requested_at: unknown; note: string | null
    }>(
      tx,
      raw`
        select st.slice_id::text as slice_id, st.id::text as settlement_id, st.payee_tenant_id::text as payee_tenant_id,
               pe.display_name as payee_name, pa.display_name as payer_name,
               abs(st.transfer_amount)::text as amount, btrim(st.currency) as currency, st.funds_collected_at as collected_at,
               exists (select 1 from ops.halt h where h.restored_at is null
                         and (h.scope = 'all'
                              or (h.scope = 'settlement_run' and (h.scope_ref is null or h.scope_ref in (s.tenant_id::text, s.buyer_tenant_id::text)))
                              or (h.scope = 'seller' and h.scope_ref in (s.tenant_id::text, st.payee_tenant_id::text)))) as halted,
               f.id::text as four_eyes_action_id, f.requested_by::text as requested_by, ru.name as requested_by_name, f.requested_at, f.note
          from market.settlement st
          join market.slice s on s.id = st.slice_id
          left join core.tenant pe on pe.id = st.payee_tenant_id
          left join core.tenant pa on pa.id = st.payer_tenant_id
          left join lateral (
            select id, requested_by, requested_at, note
              from ops.four_eyes_action
             where kind = 'refund_now'::ops.four_eyes_kind and subject_ref = 'slice:' || st.slice_id::text
               and executed_at is null and returned_at is null
             order by requested_at desc
             limit 1
          ) f on true
          left join auth."user" ru on ru.id = f.requested_by
         where st.refund_clock_stage = 'day28' and st.payout_at is null and st.refunded_at is null
           and s.state = 'executed'
           and not exists (select 1 from market.processor_operation o
                            where o.settlement_id = st.id and o.kind = 'refund' and o.completed_at is null)
         order by st.funds_collected_at, st.id
      `,
    ),
  )
  return out.map((r) => ({
    sliceId: r.slice_id, settlementId: r.settlement_id, payeeTenantId: r.payee_tenant_id,
    payeeName: r.payee_name ?? '—', payerName: r.payer_name ?? '—',
    amount: r.amount, currency: r.currency, collectedAt: toIso(r.collected_at as never) as string,
    halted: r.halted === true,
    fourEyesActionId: r.four_eyes_action_id, requestedById: r.requested_by, requestedByName: r.requested_by_name,
    requestedAt: toIso(r.requested_at as never), note: r.note,
  }))
}
