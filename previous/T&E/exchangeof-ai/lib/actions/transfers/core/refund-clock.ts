/* The 28-day refund clock (Round 4 · Part 3 · Stage A, lane L3a; plan "PART 3", "Payments": "`refund_due` (hourly:
   day 21 Sev-3 + desk row, day 26 Sev-2, day 28 not released → auto refund `expired` unless a halt → Sev-1 +
   two-person 'refund now'; founder F7)"; 03 §5 and Invariant 2 — no holdback past 28 days; ADR-0017 §3 decision 5).

   A collection that has not been released 28 days after it arrived cannot be held any longer: the processor refuses a
   release past the deadline (Invariant 2's live demonstration), so the only lawful end is giving it back. The clock
   counts from `funds_collected_at`, on the business clock, over every settlement neither paid out nor refunded (and
   with no refund already asked):

     day 21   Sev-3 page `refund.due_day21` — the desk's alert row (ops.internal_alert) — once (`refund_clock_stage`)
     day 26   Sev-2 page `refund.due_day26`, once
     day 28   no halt covering the payout → the refund, reason `expired`: the refund intent, asked after the commit and
              recorded (settlement.ts `refundInTx` / `settleRefund`); a Sev-3 `refund.expired` tells the desk.
              A halt covering it → NOT refunded (a halt is a compliance decision a job does not override): Sev-1
              `refund.due_halted`, once; the two-person "refund now" is the way out (founder F7): a compliance seat
              requests it on Compliance › To do, a second approves and applies it (lib/actions/compliance/refund-now.ts,
              four-eyes kind `refund_now`, migration 0614) — `refundNowInTx` below writes the refund intent inside
              that approval's transaction and `settleRefundNow` asks the processor after its commit. The halt stays;
              only the payer's money goes back.

   A slice still `consented` at day 28 is the execution window's (`execution_window` fails it at ten business days and
   refunds it), so this clock leaves it alone; an `executed` slice has no exit (20 §3) — its settlement is refunded and
   the slice keeps its state, the desk sees why. Idempotent: each stage is marked once; a refund is one intent. */
import { adapters } from '@/adapters'
import { withSession } from '@/lib/db/withSession'
import { log } from '@/lib/log'
import { one, raw, rows, type Tx } from '@/lib/queries/transfers/sql'
import { jobActor, systemCtx, type Actor } from '../actor'
import { operation } from '../run'
import { ok, TransferRefusal, type TransferState } from '../state'
import { loadSliceFull, requireSlice } from './common'
import { refundInTx, settleRefund, settlementBlockers, type RefundRequested } from './settlement'

type Out = Record<string, string | number | boolean | null>

export interface RefundClockResult {
  examined: number
  day21: number
  day26: number
  refunded: number
  halted: number
  skipped: number
}

interface Due {
  settlement_id: string
  slice_id: string
  seller: string
  buyer: string
  slice_state: string
  stage: 'day21' | 'day26' | 'day28' | null
  d21: boolean
  d26: boolean
  d28: boolean
}

export async function runRefundClock(): Promise<RefundClockResult> {
  const actor = jobActor('refund_due')
  const ctx = systemCtx(actor)
  const due = await withSession(ctx, (tx) =>
    rows<Due>(
      tx,
      raw`select st.id::text as settlement_id, st.slice_id::text as slice_id, st.tenant_id::text as seller, st.buyer_tenant_id::text as buyer,
                 s.state::text as slice_state, st.refund_clock_stage as stage,
                 ops.now() >= st.funds_collected_at + interval '21 days' as d21,
                 ops.now() >= st.funds_collected_at + interval '26 days' as d26,
                 ops.now() >= st.funds_collected_at + interval '28 days' as d28
            from market.settlement st join market.slice s on s.id = st.slice_id
           where st.payout_at is null and st.refunded_at is null
             and ops.now() >= st.funds_collected_at + interval '21 days'
             and not exists (select 1 from market.processor_operation o
                              where o.settlement_id = st.id and o.kind = 'refund' and o.completed_at is null)
           order by st.funds_collected_at`,
    ),
  )
  const out: RefundClockResult = { examined: due.length, day21: 0, day26: 0, refunded: 0, halted: 0, skipped: 0 }
  const a = await adapters()
  for (const d of due) {
    if (d.d28) {
      if (d.slice_state !== 'executed') {
        out.skipped++
        continue
      }
      const halted = await withSession(ctx, async (tx) => (await settlementBlockers(tx, { id: d.slice_id, seller_tenant_id: d.seller, buyer_tenant_id: d.buyer })).includes('halt_open'))
      if (halted) {
        if (d.stage !== 'day28') {
          await a.pager.page({ severity: 'sev1', code: 'refund.due_halted', summary: 'day 28: a collection not paid out is held by a halt; it needs the two-person refund now (03 §5; founder F7)', ref: `slice:${d.slice_id}` })
          await markStage(d.settlement_id, 'day28', ctx)
          out.halted++
        }
        continue
      }
      const r = await refundOnDeadline(d.slice_id, actor)
      if (r.status === 'ok') {
        out.refunded++
        await a.pager.page({ severity: 'sev3', code: 'refund.expired', summary: 'day 28: a collection not paid out was refunded in full (03 §5; Invariant 2)', ref: `slice:${d.slice_id}` })
      } else {
        log.warn('transfers.refund_due.refused', { sliceId: d.slice_id, code: r.status === 'refused' || r.status === 'error' ? r.code : r.status })
      }
      continue
    }
    if (d.d26 && (d.stage === null || d.stage === 'day21')) {
      await a.pager.page({ severity: 'sev2', code: 'refund.due_day26', summary: 'day 26: a collection is not paid out; it is refunded on day 28 (03 §5)', ref: `slice:${d.slice_id}` })
      await markStage(d.settlement_id, 'day26', ctx)
      out.day26++
      continue
    }
    if (d.stage === null) {
      await a.pager.page({ severity: 'sev3', code: 'refund.due_day21', summary: 'day 21: a collection is not paid out; it is refunded on day 28 (03 §5)', ref: `slice:${d.slice_id}` })
      await markStage(d.settlement_id, 'day21', ctx)
      out.day21++
    }
  }
  return out
}

async function markStage(settlementId: string, stage: 'day21' | 'day26' | 'day28', ctx: ReturnType<typeof systemCtx>): Promise<void> {
  await withSession(ctx, (tx) => rows(tx, raw`update market.settlement set refund_clock_stage = ${stage} where id = ${settlementId}::uuid`))
}

/** Day 28 with no halt: the collection of an executed, unpaid slice is refunded in full as `expired`. One operation,
 *  audited as the refund it is (`settlement.refund`); the slice keeps its state (there is no exit after `executed`). */
export async function refundOnDeadline(sliceId: string, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'settlement.refund', actor, resource: `slice:${sliceId}` }, async ({ setAuditTenant }) => {
    const ctx = systemCtx(actor)
    const asked = await withSession(ctx, async (tx) => {
      const s = requireSlice(await loadSliceFull(tx, sliceId, true), sliceId)
      setAuditTenant(s.seller_tenant_id)
      if (s.state !== 'executed') throw new TransferRefusal('state_mismatch', `slice ${s.id} is at ${s.state}`)
      const r = await refundInTx(tx, s, 'expired')
      await rows(tx, raw`update market.settlement set refund_clock_stage = 'day28' where slice_id = ${s.id}::uuid`)
      return r
    })
    const r = asked.opId ? await settleRefund(asked.opId, actor) : asked
    return ok<Out>(r.refunded ? 'refunded' : 'refund_pending', { sliceId, amount: r.amount, reason: 'expired' })
  })
}

// ── the two-person "refund now" (founder F7) ─────────────────────────────────────────────────────────────────────

/** Why a "refund now" cannot be applied to this slice: the collection is not one the clock left for a person. */
export type RefundNowRefusal = 'slice_unknown' | 'state_mismatch' | 'already_paid_out' | 'already_refunded' | 'refund_not_due' | 'settlement_missing'

export type RefundNowAsked = {
  ok: true
  sliceId: string
  settlementId: string
  sellerTenantId: string
  /** The refund intent written in this transaction (null when the collection was already given back). */
  opId: string | null
  amount: string | null
  currency: string
}

/** The collection the approval names, as the sheet and the apply read it: executed, collected, neither paid out nor
 *  refunded, and at the clock's day 28 (`refund_clock_stage`) — the only collection a person is asked to refund. */
export async function refundNowInTx(tx: Tx, sliceId: string): Promise<RefundNowAsked | { ok: false; code: RefundNowRefusal }> {
  const s = await loadSliceFull(tx, sliceId, true)
  if (!s) return { ok: false, code: 'slice_unknown' }
  if (s.state !== 'executed') return { ok: false, code: 'state_mismatch' }
  const st = await one<{ id: string; stage: string | null; payout_at: unknown; refunded_at: unknown; currency: string }>(
    tx,
    raw`select id::text as id, refund_clock_stage as stage, payout_at, refunded_at, btrim(currency) as currency
          from market.settlement where slice_id = ${s.id}::uuid for update`,
  )
  if (!st) return { ok: false, code: 'settlement_missing' }
  if (st.payout_at) return { ok: false, code: 'already_paid_out' }
  if (st.refunded_at) return { ok: false, code: 'already_refunded' }
  if (st.stage !== 'day28') return { ok: false, code: 'refund_not_due' }
  let r: RefundRequested
  try {
    r = await refundInTx(tx, s, 'expired')
  } catch (e) {
    if (e instanceof TransferRefusal && (e.code === 'already_paid_out' || e.code === 'settlement_missing')) return { ok: false, code: e.code }
    throw e
  }
  return { ok: true, sliceId: s.id, settlementId: st.id, sellerTenantId: s.seller_tenant_id, opId: r.opId ?? null, amount: r.amount, currency: st.currency }
}

/** After the approval's commit: the processor is asked for the refund and the answer recorded (`settleRefund`); an
 *  unanswered one stays open for `processor_sync`, a refused one is paged for the desk. The slice keeps `executed`. */
export async function settleRefundNow(opId: string, actor: Actor): Promise<{ refunded: boolean; amount: string | null }> {
  const r = await settleRefund(opId, actor)
  return { refunded: r.refunded, amount: r.amount }
}
