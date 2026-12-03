/* The payments a payer disputes at the processor (Round 4 · Part 3 · Stage A, the SEAMS lane, item 8; founder F8 —
   pending, the manual path only) — the rows of "Dispute" on Compliance › To do, and what its sheet reads.

   A Stripe dispute opens `market.settlement.dispute_state = 'open'` from the authenticated webhook and holds the release
   (`dispute_open`). Payments v2 cannot re-fetch a dispute, so a person records how it ended — won or lost — on the
   sheet (lib/actions/compliance/dispute.ts). This read lists every open dispute on a settlement neither paid out nor
   refunded. Organisation names travel with the row, so it is a case readers' read (lib/queries/staff-reads.ts). */
import type { AppSession } from '@/lib/auth/session'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, readAsCompliance, rows, toIso } from './sql'

export interface OpenDisputeRow {
  sliceId: string
  settlementId: string
  payeeName: string
  payerName: string
  amount: string
  currency: string
  /** The processor's dispute id (`dp_…`), for the dashboard. */
  disputeRef: string | null
  openedAt: string
}

export async function openDisputes(session: AppSession): Promise<OpenDisputeRow[]> {
  const out = await readAsCompliance(session, needOf('compliance/disputes.openDisputes'), (tx) =>
    rows<{ slice_id: string; settlement_id: string; payee_name: string | null; payer_name: string | null; amount: string; currency: string; dispute_ref: string | null; opened_at: unknown }>(
      tx,
      raw`
        select st.slice_id::text as slice_id, st.id::text as settlement_id,
               pe.display_name as payee_name, pa.display_name as payer_name,
               abs(st.transfer_amount)::text as amount, btrim(st.currency) as currency,
               st.dispute_ref, st.dispute_opened_at as opened_at
          from market.settlement st
          left join core.tenant pe on pe.id = st.payee_tenant_id
          left join core.tenant pa on pa.id = st.payer_tenant_id
         where st.dispute_state = 'open' and st.payout_at is null and st.refunded_at is null
         order by st.dispute_opened_at, st.id
      `,
    ),
  )
  return out.map((r) => ({
    sliceId: r.slice_id, settlementId: r.settlement_id, payeeName: r.payee_name ?? '—', payerName: r.payer_name ?? '—',
    amount: r.amount, currency: r.currency, disputeRef: r.dispute_ref, openedAt: toIso(r.opened_at as never) as string,
  }))
}
