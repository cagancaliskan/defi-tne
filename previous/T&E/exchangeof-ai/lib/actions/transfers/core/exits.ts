/* The exits. 20 §3's table of exits, every row:

     listing  listed → withdrawn            free (the offer was never taken)
     listing  listed → expired              past transfer_by
     slice    matched → withdrawn           the seller pays the buyer's documented costs (ADR-18 [EST])
     slice    matched | consent_requested | consented → expired
                                            past transfer_by; anything collected is refunded, no fee
     slice    consent_requested → refused   a written refusal; no fee (consent.ts)
     slice    consented → failed_execution  ten business days without the three operations;
              failed_execution → refunded   refunded in full, no fee, logged against the provider

   Every refund is an intent first (Round 4 · Part 3, deviation 4; ./processor.ts): the exit's transaction writes it
   (`refundInTx`), the processor is asked after the commit (`settleRefund`), and an unanswered refund is finished by
   `processor_sync`.

   and the sentence the table exists to protect: there is no exit after `executed`. That is
   the matrix's doing (no row leaves executed) and the trigger's; this file never has to
   check it, and a test asserts the refusal comes back with `no_exit_after_executed`.

   SECURITY ROUND 1 (SECURITY-R1; 0604):
     · SEC-067 an offer with a live slice on it is not withdrawn from under that slice
       (`listing_has_live_slices`): the withdrawn listing's units would be free to list again
       while a transfer of them was still running;
     · SEC-028 `lapseFunding` — a consented slice the buyer never funded expires once the
       buyer's funding window (two business days, `domain/lifecycle` `fundingDeadline`)
       closes: 20 §3's own `consent_requested → expired` exit, `exit_reason =
       'funding_lapsed'`, nothing collected, no fee, the reserved units back on the listing.
       The buyer penalty and the seller's withdrawal-cost invoice are the founder's amounts
       and are not built.

   THE BUYER'S CONFIRMATION (founder decision 4; 0606; W2-L8):
     · `lapseConfirmation` — a Mode 1 match whose buyer asked to confirm first, and nobody did
       within two business days: `matched → expired`, `confirmation_lapsed`, at no cost. The
       decline (`matched → withdrawn`, `buyer_declined`) is the buyer's own act, in
       ./buyer-confirmation.ts. `withdrawSlice` and `expire` are unchanged: the 0606 trigger
       voids a confirmation still open when either ends the transfer. */
import { dec } from '@/domain/decimal'
import { confirmationLapsed, fundingLapsed } from '@/domain/lifecycle'
import { adapters } from '@/adapters'
import { clock } from '@/lib/clock'
import { withSession } from '@/lib/db/withSession'
import { transition } from '@/lib/actions/lifecycle/transition'
import { one, raw, rows, toIso } from '@/lib/queries/transfers/sql'
import { actorCan, assertSliceActor, isJob, sliceParties, systemCtx, type Actor } from '../actor'
import { operation } from '../run'
import { ok, TransferRefusal, type TransferState } from '../state'
import { buyHolders, mailPeople, signHolders } from './buyer-confirmation'
import { loadSliceFull, money6, mustTransition, requireSlice } from './common'
import { voidFees } from './fees'
import { refundInTx, settleRefund, type RefundRequested } from './settlement'

type Out = Record<string, string | number | boolean | null>

export async function withdrawListing(input: { listingId: string }, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'listing.transition.withdrawn', actor, resource: `listing:${input.listingId}` }, async ({ sink, setAuditTenant }) => {
    const ctx = systemCtx(actor)
    return withSession(ctx, async (tx) => {
      // Locked first, as `createMatch` locks it: a match cannot slip a slice in between the
      // live-slice count below and the move (SEC-067).
      const l = await one<{ tenant_id: string; state: string }>(tx, raw`select tenant_id, state::text as state from market.listing where id = ${input.listingId}::uuid for update`)
      if (!l) throw new TransferRefusal('row_not_found')
      setAuditTenant(l.tenant_id)
      const desk = actor.orgType === 'te_staff' && actorCan(actor, 'desk.match.create')
      if (!desk && !(actorCan(actor, 'listing.withdraw') && actor.tenantId === l.tenant_id)) {
        throw new TransferRefusal(actorCan(actor, 'listing.withdraw') ? 'not_party' : 'permission_denied')
      }
      // SEC-067: no transfer still running on it (a Mode 1 seller withdraws the matched slice,
      // paying the buyer's documented costs, and then the offer). A slice that has executed
      // consumed its units and does not hold the offer open.
      const live = await one<{ n: number }>(
        tx,
        raw`select count(*)::int as n from market.slice
             where listing_id = ${input.listingId}::uuid and released_at is null
               and state in ('matched', 'consent_requested', 'consented')`,
      )
      if ((live?.n ?? 0) > 0) throw new TransferRefusal('listing_has_live_slices', `${live?.n ?? 0} live`)
      mustTransition(await transition('listing', input.listingId, 'withdrawn', ctx, { tx, auditSink: sink, reason: 'withdrawn' }))
      return ok<Out>('withdrawn', { listingId: input.listingId, cost: '0' })
    })
  })
}

/**
 * A seller withdraws after a match: the buyer's documented costs are charged to the seller
 * — the flat `withdrawn_after_match` row of `market.fee_schedule` (ADR-18, tagged [EST]),
 * never a constant in code — and the reserved units are released by the exit trigger.
 */
export async function withdrawSlice(input: { sliceId: string }, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'slice.transition.withdrawn', actor, resource: `slice:${input.sliceId}` }, async ({ sink, setAuditTenant }) => {
    const ctx = systemCtx(actor)
    return withSession(ctx, async (tx) => {
      const parties = await sliceParties(tx, input.sliceId)
      if (!parties) throw new TransferRefusal('slice_unknown')
      setAuditTenant(parties.sellerTenantId)
      assertSliceActor(actor, parties, ['seller', 'desk'], ['slice.withdraw', 'listing.withdraw', 'desk.match.create'])
      const s = requireSlice(await loadSliceFull(tx, input.sliceId, true), input.sliceId)
      if (s.state !== 'matched') {
        // Let the matrix say why (no_exit_after_executed / transition_not_in_matrix).
        mustTransition(await transition('slice', s.id, 'withdrawn', ctx, { tx, auditSink: sink }))
      }
      const cost = await one<{ flat: string; tag: string }>(
        tx,
        raw`select flat_amount_usd::text as flat, provenance_tag as tag from market.fee_schedule
             where code = 'withdrawn_after_match' and effective_from <= ops.now()
               and (effective_to is null or effective_to > ops.now())
             order by effective_from desc limit 1`,
      )
      if (!cost) throw new TransferRefusal('buyer_costs_undocumented', 'no withdrawn_after_match row in the fee schedule')
      await rows(
        tx,
        raw`update market.match set buyer_documented_costs = ${money6(dec(cost.flat))}::numeric, costs_currency = 'USD'
             where slice_id = ${s.id}::uuid and buyer_documented_costs is null`,
      )
      await voidFees(tx, s.id, 'withdrawn')
      mustTransition(await transition('slice', s.id, 'withdrawn', ctx, { tx, auditSink: sink, reason: 'withdrawn_after_match' }))
      return ok<Out>('withdrawn', { sliceId: s.id, buyerCosts: money6(dec(cost.flat)), costsCurrency: 'USD', provenance: cost.tag })
    })
  })
}

/** Past `transfer_by`: a listed listing expires; so does any slice before `executed`, and
 *  whatever was collected goes back in full with no fee. */
export async function expire(input: { kind: 'listing' | 'slice'; id: string }, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: `${input.kind}.transition.expired`, actor, resource: `${input.kind}:${input.id}` }, async ({ sink, setAuditTenant }) => {
    if (!isJob(actor) && !actorCan(actor, 'slice.exit.expired')) throw new TransferRefusal('permission_denied', 'slice.exit.expired')
    const ctx = systemCtx(actor)
    const done = await withSession(ctx, async (tx) => {
      if (input.kind === 'listing') {
        const l = await one<{ tenant_id: string }>(tx, raw`select tenant_id from market.listing where id = ${input.id}::uuid`)
        setAuditTenant(l?.tenant_id ?? null)
        mustTransition(await transition('listing', input.id, 'expired', ctx, { tx, auditSink: sink, reason: 'expired' }))
        return { refunded: false, amount: null as string | null } as RefundRequested
      }
      const s = requireSlice(await loadSliceFull(tx, input.id, true), input.id)
      setAuditTenant(s.seller_tenant_id)
      mustTransition(await transition('slice', s.id, 'expired', ctx, { tx, auditSink: sink, reason: 'expired' }))
      const r = await refundInTx(tx, { ...s, state: 'expired' }, 'expired')
      return r
    })
    // Deviation 4: the refund is asked of the processor after the exit committed.
    const r = done.opId ? await settleRefund(done.opId, actor, sink) : done
    return ok<Out>('expired', { id: input.id, refunded: r.refunded, amount: r.amount })
  })
}

/**
 * SEC-028 / ADR-04: the buyer's funding window closed. A slice the provider consented to but
 * whose collection failed waits at `consent_requested` with `funding_pending` for the buyer's
 * retry; after two business days (`fundingDeadline`) it expires with `exit_reason =
 * 'funding_lapsed'` and its units go back to the listing. Nothing was collected (a
 * collection would have moved it to `consented`), so there is nothing to refund and no fee;
 * `refundInTx` runs anyway and finds nothing. Run by the `transfer_by_expiry` job.
 */
export async function lapseFunding(input: { sliceId: string }, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'slice.transition.expired', actor, resource: `slice:${input.sliceId}` }, async ({ sink, setAuditTenant }) => {
    if (!isJob(actor) && !actorCan(actor, 'slice.exit.expired')) throw new TransferRefusal('permission_denied', 'slice.exit.expired')
    const ctx = systemCtx(actor)
    const done = await withSession(ctx, async (tx) => {
      const s = requireSlice(await loadSliceFull(tx, input.sliceId, true), input.sliceId)
      setAuditTenant(s.seller_tenant_id)
      if (s.state !== 'consent_requested' || !s.funding_pending) {
        throw new TransferRefusal('state_mismatch', `slice ${s.id} is at ${s.state}; a funding lapse needs consent_requested with funding pending`)
      }
      const cr = await one<{ responded_at: string | Date | null }>(
        tx,
        raw`select responded_at from market.consent_request where slice_id = ${s.id}::uuid and state = 'consented'
             order by sent_at desc limit 1`,
      )
      const consentedAt = toIso(cr?.responded_at ?? null)
      if (!consentedAt || !fundingLapsed(consentedAt, clock().today())) throw new TransferRefusal('not_yet_expired', 'the buyer’s funding window is still open')
      mustTransition(await transition('slice', s.id, 'expired', ctx, { tx, auditSink: sink, reason: 'funding_lapsed' }))
      const r = await refundInTx(tx, { ...s, state: 'expired' }, 'expired')
      return { s, r }
    })
    // A collection still waiting on the payer (3-D Secure) that completes after this is refunded at once
    // (consent.ts `completeCollect`, late_refund).
    const r = done.r.opId ? await settleRefund(done.r.opId, actor, sink) : done.r
    return ok<Out>('expired', { id: done.s.id, refunded: r.refunded, amount: r.amount, reason: 'funding_lapsed' })
  })
}

/**
 * Founder decision 4 (0606): the buyer's confirmation window closed. A Mode 1 match whose buyer
 * asked to confirm price and units, and which nobody who can buy for it confirmed or declined
 * within two business days (`due_at`), expires: `matched → expired`, `exit_reason =
 * 'confirmation_lapsed'` — the SEC-028 funding-window pattern. Nothing was collected (the provider
 * was never asked), no fee is due and the reserved units go back on offer; `refundInTx` runs and
 * finds nothing. After the commit the buyer's buy holders and the seller's signers are told, each
 * in one sentence with no price and no reason. Run by the `transfer_by_expiry` job, or a holder of
 * `slice.exit.expired`.
 */
export async function lapseConfirmation(input: { sliceId: string }, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'slice.transition.expired', actor, resource: `slice:${input.sliceId}` }, async ({ sink, setAuditTenant }) => {
    if (!isJob(actor) && !actorCan(actor, 'slice.exit.expired')) throw new TransferRefusal('permission_denied', 'slice.exit.expired')
    const ctx = systemCtx(actor)
    const done = await withSession(ctx, async (tx) => {
      const s = requireSlice(await loadSliceFull(tx, input.sliceId, true), input.sliceId)
      setAuditTenant(s.seller_tenant_id)
      if (s.state !== 'matched') throw new TransferRefusal('state_mismatch', `slice ${s.id} is at ${s.state}; a confirmation lapses while matched`)
      const bc = await one<{ id: string; due_at: string | Date }>(
        tx,
        raw`select id::text as id, due_at from market.buyer_confirmation
             where slice_id = ${s.id}::uuid and state = 'pending' for update`,
      )
      if (!bc || !confirmationLapsed(toIso(bc.due_at) as string, clock().iso())) {
        throw new TransferRefusal('not_yet_expired', 'the time to confirm is still open')
      }
      await rows(tx, raw`update market.buyer_confirmation set state = 'lapsed' where id = ${bc.id}::uuid and state = 'pending'`)
      mustTransition(await transition('slice', s.id, 'expired', ctx, { tx, auditSink: sink, reason: 'confirmation_lapsed' }))
      const r = await refundInTx(tx, { ...s, state: 'expired' }, 'expired')
      return { s, r }
    })
    const people = await withSession(ctx, async (tx) => ({
      buyers: await buyHolders(tx, done.s.buyer_tenant_id),
      sellers: await signHolders(tx, done.s.seller_tenant_id),
    }))
    await mailPeople(people.buyers, 'transfer.confirm_lapsed', { instrument: done.s.instrument }, `bc.lapsed:${done.s.id}`)
    await mailPeople(people.sellers, 'transfer.ended_before_consent', { instrument: done.s.instrument }, `bc.ended:${done.s.id}`)
    const r = done.r.opId ? await settleRefund(done.r.opId, actor, sink) : done.r
    return ok<Out>('expired', { id: done.s.id, refunded: r.refunded, amount: r.amount, reason: 'confirmation_lapsed' })
  })
}

/** 20 §3 / §8 A7: ten business days passed without an execution confirmation. The slice
 *  moves to `failed_execution`, is refunded in full, and moves to `refunded`; the breach is
 *  logged against the provider's consent record (`market.sla_breach`). */
export async function failExecution(input: { sliceId: string }, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'slice.transition.failed_execution', actor, resource: `slice:${input.sliceId}` }, async ({ sink, setAuditTenant }) => {
    const ctx = systemCtx(actor)
    const done = await withSession(ctx, async (tx) => {
      const parties = await sliceParties(tx, input.sliceId)
      if (!parties) throw new TransferRefusal('slice_unknown')
      setAuditTenant(parties.sellerTenantId)
      assertSliceActor(actor, parties, ['desk', 'provider', 'authority', 'job'], ['slice.exit.failed_execution', 'provider.execution.report_failure'])
      const s = requireSlice(await loadSliceFull(tx, input.sliceId, true), input.sliceId)
      mustTransition(await transition('slice', s.id, 'failed_execution', ctx, { tx, auditSink: sink, reason: 'failed_execution' }))
      await rows(
        tx,
        raw`insert into market.sla_breach (subject_type, subject_ref, sla, due_at, note)
            select 'consent_request', cr.id, 'execution_10bd', ops.add_business_days(${toIso(s.consented_at)}::timestamptz, 10),
                   ${`failed execution logged against ${s.provider}'s consent record (20 §8 A7)`}
              from market.consent_request cr where cr.slice_id = ${s.id}::uuid
             order by cr.sent_at desc limit 1`,
      )
      // Deviation 4: the refund is an intent; `failed_execution → refunded` is the refund's completion
      // (settlement.ts `completeRefund`), because the 20 §3 guard asks for the recorded refund.
      const r = await refundInTx(tx, { ...s, state: 'failed_execution' }, 'failed_execution')
      return { s, r }
    })
    const refunded = done.r.opId ? await settleRefund(done.r.opId, actor, sink) : done.r
    const a = await adapters()
    const seller = await withSession(ctx, (tx) =>
      one<{ email: string; locale: string | null }>(
        tx,
        raw`select auth.email_for_mail(u.id) as email, u.locale from auth.member m join auth."user" u on u.id = m.user_id
             where m.organization_id = ${done.s.seller_tenant_id}::uuid order by (m.role = 'owner') desc limit 1`,
      ),
    )
    if (seller) {
      await a.mailer.send({
        to: seller.email,
        template: 'execution.failed',
        locale: seller.locale === 'tr' ? 'tr' : 'en',
        vars: { sliceRef: done.s.id, providerName: done.s.provider, reason: 'failed_execution' },
        idempotencyKey: `execution.failed:${done.s.id}`,
      })
    }
    return ok<Out>(refunded.refunded ? 'refunded' : 'failed_execution', { sliceId: done.s.id, amount: refunded.amount, refundRecorded: refunded.refunded })
  })
}
