/* A person closes a dispute (Round 4 · Part 3 · Stage A, the SEAMS lane, item 8; ADR-0017 §3 decision 5; founder F8 —
   pending, so this is the MANUAL path only).

   A Stripe `charge.dispute.created` opens `market.settlement.dispute_state = 'open'` from the authenticated event
   (lib/transfers/webhook-handlers.ts) and the release waits (`settlementBlockers` → `dispute_open`). Payments v2 has no
   dispute re-fetch, so `charge.dispute.closed` only pages the desk (Sev-2 `dispute.closed`): a PERSON reads the outcome
   on the processor's dashboard and records it here, on Compliance's sheet (lib/actions/compliance/dispute.ts).

     · won   the payer's bank sided with the payee: `dispute_state = 'won'` and the `dispute_open` blocker clears — the
             next settlement run pays out as usual.
     · lost  the payer's bank took the money back (a chargeback): `dispute_state = 'lost'`. Orchestrator decision,
             pending the founder's line (F8): a lost dispute does NOT release — the collected money is gone, so paying
             the payee would pay it from the venue's own funds. `settlementBlockers` names `dispute_lost` instead, and
             the desk is paged Sev-2 `dispute.lost` to settle the transfer by hand. Who carries a lost dispute is F8's.

   Only an OPEN dispute is closed (a second press is `dispute_not_open`); a settlement already paid out or refunded is
   left as it is (`dispute_not_open` too: the release it held is behind it). The row is locked; the 0610 CHECKs keep
   `dispute_opened_at` beside the state. Pure SQL in the caller's transaction. */
import { one, raw, type Tx } from '@/lib/queries/transfers/sql'

export const DISPUTE_OUTCOMES = ['won', 'lost'] as const
export type DisputeOutcome = (typeof DISPUTE_OUTCOMES)[number]

export type DisputeSettled = { ok: true; sliceId: string; settlementId: string; payeeTenantId: string; payerTenantId: string; disputeRef: string | null; outcome: DisputeOutcome }
export type DisputeRefusal = 'slice_unknown' | 'dispute_not_open'

export async function settleDisputeInTx(tx: Tx, sliceId: string, outcome: DisputeOutcome): Promise<DisputeSettled | { ok: false; code: DisputeRefusal }> {
  const st = await one<{ id: string; dispute_state: string | null; dispute_ref: string | null; payout_at: unknown; refunded_at: unknown; payee: string; payer: string }>(
    tx,
    raw`select id::text as id, dispute_state, dispute_ref, payout_at, refunded_at,
               payee_tenant_id::text as payee, payer_tenant_id::text as payer
          from market.settlement where slice_id = ${sliceId}::uuid for update`,
  )
  if (!st) return { ok: false, code: 'slice_unknown' }
  if (st.dispute_state !== 'open' || st.payout_at || st.refunded_at) return { ok: false, code: 'dispute_not_open' }
  await tx.execute(raw`update market.settlement set dispute_state = ${outcome} where id = ${st.id}::uuid and dispute_state = 'open'`)
  return { ok: true, sliceId, settlementId: st.id, payeeTenantId: st.payee, payerTenantId: st.payer, disputeRef: st.dispute_ref, outcome }
}
