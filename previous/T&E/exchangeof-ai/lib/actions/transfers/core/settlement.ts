/* Settlement and refunds. 19 §2 (money moves through the processor; no escrow; no holdback
   past 28 days), 03 §5 and Invariant 2 (payout ≤ 28 days after collection; payout =
   |transfer amount|, never netted; the fee is invoiced separately), 08 §6 (24h first-payout
   hold), 08 §11 (halts), Invariant 22 (an open reconciliation break blocks that
   counterparty's next settlement), 05 §4.4 (ledger postings, idempotent by settlement).

   `settle` refuses, in the order a reader would ask:
     1. is a halt open over this seller or the settlement run?        → halt_open
     2. is there an unresolved break against either party?            → recon_break_open
     3. is the first-payout hold still running?                        → payout_held
     4. has the 28-day promise already been broken?                    → payout_past_deadline
   Each one is ALSO enforced below this file: the processor mock refuses 3 and 4, the
   `settlement_payout_allowed` trigger refuses 1 and 2, the 28-day CHECK refuses 4. The
   TypeScript checks exist so the refusal is named before a processor call is attempted.

   SECURITY ROUND 1 (SECURITY-R1; 0604):
     · SEC-007 the hold that decides is the hold of the DESTINATION being paid, whatever the
       payee was paid before, and a payee whose re-verification is open (an event-triggered
       KYB check: a payout-destination change, an identity change) is not paid either —
       `payout_held`. The destination is stamped on the settlement (`payee_account_id`).
     · SEC-008 a `settlement_run` halt with a scope_ref covers that organisation's payouts
       only (null keeps "every payout"); a `seller` halt covers payouts to that organisation.
     · SEC-067 the settlement row is stamped paid — and the 0604 trigger re-checks every rule
       above — BEFORE the processor is asked to move money, so a halt or a hold the
       database sees can no longer be met only after the money has gone.
     · SEC-005 the settled price is signed by the people NAMED on it: one signing officer for
       the seller, one buyer officer for the buyer, chosen once, in a fixed order, when the
       document is created, and written into the document itself — never re-derived.

   SECURITY ROUND 2 (SECURITY-R2; 0608):
     · SEC2-005 a settled price is signed by BOTH sides or not at all. `settle` names the two
       signers BEFORE the payout block and refuses `seller_signer_missing` /
       `buyer_signer_missing` with no money moved (a refusal after the processor call would roll
       the database back over a payout that had left); `ensureSettledPriceEnvelope` never creates
       or reuses a one-sided document.
     · SEC2-028 one person holding `sign` for the seller and `buy` for the buyer is `self_match`
       here too — the whole createMatch rule, not a comparison of the first pick per side.
     · SEC2-029 only an ACTIVE person is named; the frozen list is read from bytes that still hash
       to the document's sha256, and bytes that are missing or changed are refused
       `signed_copy_unreadable` — never re-derived from whoever holds a seat today.
     · SEC2-006 a pending `authority_change` review (0106) does not hold a payout (founder
       default Q3); every other open re-verification still does (0608 holds the same line).

   ROUND 3 · STAGE 5 (plan 3d; ADR-0015; founder, 9 Oct 2026: "after delivery nothing to sign").
   A trade on a POSTED offer (`market.match.price_mode = 'posted'`, `settledByOffer`) is proven
   before it happens: the seller signed the offer with its ask, the buyer's order names that offer,
   the price and the units. So nobody signs the settled price after the fact. `settle` records the
   settled price as an UNSIGNED document (`signers: []`, `price_mode: 'posted'`) and opens no
   envelope, and asks no signer of either side before the payout — only that no one person stands
   on both sides (SEC2-028, `self_match`, unchanged). The proof pack checks the offer's ask and the
   order against the trade instead of two signatures (evidence.ts). Desk deals and RFQ trades keep
   SEC2-005 exactly as above. */
import { createHash } from 'node:crypto'
import type { PayeeRef, Processor, Signer } from '@/adapters/types'
import { dec } from '@/domain/decimal'
import { payoutDeadline } from '@/domain/lifecycle'
import { adapters } from '@/adapters'
import { withSession } from '@/lib/db/withSession'
import { clock } from '@/lib/clock'
import { entryKey, payoutPosting, postJournal, reverseJournal } from '@/lib/ledger'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { transition } from '@/lib/actions/lifecycle/transition'
import type { AuditIntentLike } from '@/lib/actions/lifecycle/types'
import { one, raw, rows, toIso, type Tx } from '@/lib/queries/transfers/sql'
import { bookOfCurrency, routeTrade } from '@/lib/transfers/processor-route'
import { assertSliceActor, sliceParties, systemCtx, type Actor } from '../actor'
import { operation } from '../run'
import { ok, refused, TransferRefusal, type TransferState } from '../state'
import { loadSliceFull, money6, mustTransition, recordDocument, requireSlice, requireState, type SliceFull } from './common'
import { finaliseFees, issuePendingFeeInvoices, loadAssessment, planFeeInvoices, voidFees, type IssuedInvoice } from './fees'
import {
  callOperation, loadOperation, markCompleted, openOperation, paymentsOnMock, resolvePayee, writeIntent,
  type AdoptSpec, type RefundRequest, type ReleaseRequest,
} from './processor'
import { payoutSentVars } from '../mail-vars'

type Out = Record<string, string | number | boolean | null>

interface SettlementRow {
  id: string
  transfer_amount: string
  currency: string
  payer_tenant_id: string
  payee_tenant_id: string
  funds_collected_at: string | Date
  payout_at: string | Date | null
  refunded_at: string | Date | null
  first_settlement_hold_until: string | Date | null
  processor_ref: string | null
  state: string
  processor: Processor | null
  payee_processor_ref: string | null
}

async function loadSettlement(tx: Tx, sliceId: string): Promise<SettlementRow | null> {
  return one<SettlementRow>(
    tx,
    raw`select id, transfer_amount::text as transfer_amount, btrim(currency) as currency, payer_tenant_id, payee_tenant_id, funds_collected_at,
               payout_at, refunded_at, first_settlement_hold_until, processor_ref, state::text as state, processor, payee_processor_ref
          from market.settlement where slice_id = ${sliceId}::uuid for update`,
  )
}

/** The processor a settlement's money is on: the one it was collected through, or — for a settlement collected before
 *  routing existed (0610 left `processor` NULL) — the route its slice would take today, the mock standing in. */
function settlementProcessor(st: Pick<SettlementRow, 'processor'>, s: Pick<SliceFull, 'settlement_currency' | 'seller_residency' | 'buyer_residency'>, transferSign: -1 | 0 | 1): Processor {
  if (st.processor) return st.processor
  const route = routeTrade(
    { book: bookOfCurrency(s.settlement_currency), sellerResidency: s.seller_residency, buyerResidency: s.buyer_residency, transferAmountSign: transferSign },
    { iyzicoFxSettlement: true },
  )
  return route.ok ? route.processor : 'mock'
}

/** The processor's refusal of a release, in the catalogue's words (lib/actions/lifecycle/types.ts REASON_RULES). */
export function releaseRefusalCode(code: string | null): string {
  switch (code) {
    case 'past_deadline': return 'payout_past_deadline'
    case 'hold_active': return 'payout_held'
    case 'already_paid': return 'already_paid_out'
    case 'payee_payouts_disabled': return 'payee_payouts_disabled'
    case 'unknown_payee': return 'payee_account_missing'
    case 'refunded':
    case 'not_collected':
    case 'unknown_payment': return 'settlement_missing'
    default: return 'payout_failed'
  }
}

/** The pre-checks as data — `/market/matches/[id]` and `<SettlementSummary>` render them. */
export async function settlementBlockers(tx: Tx, s: Pick<SliceFull, 'id' | 'seller_tenant_id' | 'buyer_tenant_id'>): Promise<string[]> {
  const out: string[] = []
  const st = await one<{
    hold: string | Date | null; collected: string | Date; payout_at: string | Date | null; payee: string
    processor: string | null; dispute_state: string | null; refunded_at: string | Date | null
  }>(
    tx,
    raw`select first_settlement_hold_until as hold, funds_collected_at as collected, payout_at, payee_tenant_id as payee,
               processor, dispute_state, refunded_at
          from market.settlement where slice_id = ${s.id}::uuid`,
  )
  const payee = st?.payee ?? s.seller_tenant_id
  // SEC-008: a halt covers what its scope names (the 0604 trigger reads it the same way).
  const halt = await one<{ hit: boolean }>(
    tx,
    raw`select exists (select 1 from ops.halt h where h.restored_at is null
          and (h.scope = 'all'
               or (h.scope = 'settlement_run' and (h.scope_ref is null or h.scope_ref in (${s.seller_tenant_id}, ${s.buyer_tenant_id})))
               or (h.scope = 'seller' and h.scope_ref in (${s.seller_tenant_id}, ${payee})))) as hit`,
  )
  if (halt?.hit) out.push('halt_open')
  const recon = await one<{ hit: boolean }>(
    tx,
    raw`select exists (select 1 from ops.reconciliation_run r where r.status = 'breaks_open'
          and r.blocks_counterparty_tenant_id in (${s.seller_tenant_id}::uuid, ${s.buyer_tenant_id}::uuid)) as hit`,
  )
  if (recon?.hit) out.push('recon_break_open')
  // SEC-001 / SEC-008 (fix round, verifier 2 #1): a payee that may not trade is not paid — the
  // 0604 payout trigger refuses it too. Customers only ever read `payout_under_review` for it
  // (lib/queries/transfers/slice.ts REVIEW_CODES).
  const blocked = await one<{ hit: boolean }>(tx, raw`select market.party_trading_blocked(${payee}::uuid) as hit`)
  if (blocked?.hit) out.push('party_suspended')
  if (!st) {
    out.push('settlement_missing')
    return out
  }
  const now = clock().iso()
  const hold = toIso(st.hold)
  if (hold && hold > now) out.push('payout_held')
  // SEC-007: the destination that would be paid, its own hold, and the payee's open re-verification.
  if (!st.payout_at) {
    const dest = await payeeDestination(tx, st.payee)
    if (!dest) out.push('payee_account_missing')
    else if (dest.hold_until && dest.hold_until > now && !out.includes('payout_held')) out.push('payout_held')
    // SEC2-006 (founder default Q3): an `authority_change` review re-checks who may sign or buy;
    // it does not freeze the payee's money. 0608 reads the same exemption in the trigger.
    const rekyb = await one<{ hit: boolean }>(
      tx,
      raw`select exists (select 1 from compliance.kyb_check k where k.tenant_id = ${st.payee}::uuid
            and k.status = 'pending' and k.event_trigger is not null and k.event_trigger <> 'authority_change') as hit`,
    )
    if (rekyb?.hit && !out.includes('payout_held')) out.push('payout_held')
    // 0610 (Round 4 · Part 3): the payee's account at the processor must be able to receive — the processor's own
    // switch, as processor_sync and the account.updated webhook last read it — and no dispute may be open on the
    // payment (founder F8 decides who carries one; until then the money waits).
    if (st.processor) {
      const party = await one<{ payouts_enabled: boolean }>(
        tx,
        raw`select payouts_enabled from market.processor_party where tenant_id = ${st.payee}::uuid and processor = ${st.processor}`,
      )
      if (party && !party.payouts_enabled) out.push('payee_payouts_disabled')
    }
    if (st.dispute_state === 'open') out.push('dispute_open')
    // SEAMS item 8 (founder F8 pending): a dispute a person recorded as LOST keeps the payout from going — the payer's
    // bank took the money back (./dispute.ts).
    if (st.dispute_state === 'lost') out.push('dispute_lost')
  }
  const collected = toIso(st.collected) as string
  if (payoutDeadline(collected) < now && !st.payout_at) out.push('payout_past_deadline')
  return out
}

/** The destination a payout to `payeeTenantId` goes to: its newest active account (0905
 *  leaves one per organisation, rewritten in place by an approved change). */
async function payeeDestination(tx: Tx, payeeTenantId: string): Promise<{ id: string; ref: string; hold_until: string | null } | null> {
  const row = await one<{ id: string; ref: string; hold_until: string | Date | null }>(
    tx,
    raw`select id, processor_external_account_ref as ref, first_settlement_hold_until as hold_until
          from compliance.trusted_payout_account
         where tenant_id = ${payeeTenantId}::uuid and active order by added_at desc limit 1`,
  )
  return row ? { id: row.id, ref: row.ref, hold_until: toIso(row.hold_until) } : null
}

export async function settle(input: { sliceId: string }, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'settlement.payout', actor, resource: `slice:${input.sliceId}` }, async ({ sink, setAuditTenant }) => {
    const ctx = systemCtx(actor)
    const asked = await withSession(ctx, async (tx) => {
      const parties = await sliceParties(tx, input.sliceId)
      if (!parties) throw new TransferRefusal('slice_unknown')
      setAuditTenant(parties.sellerTenantId)
      assertSliceActor(actor, parties, ['desk', 'job'], ['settlement.payout', 'slice.transition.settled'])
      const s = requireSlice(await loadSliceFull(tx, input.sliceId, true), input.sliceId)
      if (s.state === 'settled' || s.state === 'printed') return { s, replay: true as const }
      requireState(s, ['executed'])

      const st = await loadSettlement(tx, s.id)
      if (!st) throw new TransferRefusal('settlement_missing')
      // A release asked before and not yet completed (its answer never came back, or its completion did not commit):
      // the same operation is asked again by the same key — the payout was stamped when it was written.
      const open = await openOperation(tx, s.id, 'release')
      if (open) return { s, replay: false as const, opId: open.id }
      if (st.refunded_at || (await openOperation(tx, s.id, 'refund'))) throw new TransferRefusal('state_mismatch', 'the collection was refunded')
      const blockers = await settlementBlockers(tx, s)
      if (blockers.length) throw new TransferRefusal(blockers[0], blockers.join(', '))
      // SEC2-005: who signs the settled price is settled BEFORE any money moves. A side with
      // nobody who can act for it is refused by name here, and the processor is never called;
      // signersFor also refuses one person on both sides (SEC2-028). A posted offer's price is
      // proven by the signed offer and the buyer's order (ADR-0015): no signer is asked for, and
      // one person on both sides is still `self_match`.
      if (settledByOffer(s.price_mode)) {
        if (await onePersonBothSides(tx, s.seller_tenant_id, s.buyer_tenant_id)) {
          throw new TransferRefusal('self_match', 'one person can sign for the seller and buy for the buyer')
        }
      } else {
        requireBothSides(await signersFor(tx, s))
      }
      // The fee is finalised and invoiced after the money has left: what could refuse them is asked here, first —
      // the assessment exists, and every side can be invoiced in its party's currency (a dated rate).
      if (!(await loadAssessment(tx, s.id))) throw new TransferRefusal('fee_not_finalised', `no fee assessment for slice ${s.id}`)
      await planFeeInvoices(tx, s.id, { requireFinalised: false })

      const payee = await payeeDestination(tx, st.payee_tenant_id)
      if (!payee) throw new TransferRefusal('payee_account_missing')
      if (!st.processor_ref) throw new TransferRefusal('settlement_missing', 'no processor payment on the settlement')

      const transfer = dec(st.transfer_amount)
      const amount = transfer.abs()
      const processor = settlementProcessor(st, s, transfer.isNegative() ? -1 : 1)
      // Who the payee is at the processor: the account the collection named, or (a settlement from before routing)
      // the payee's processor party — adopted by the mock processor if it has none.
      let payeeRef: PayeeRef
      let adopt: AdoptSpec[] = []
      if (st.processor && st.payee_processor_ref) {
        payeeRef = { processor: st.processor, accountRef: st.payee_processor_ref }
        if (paymentsOnMock()) {
          const r = await resolvePayee(tx, st.payee_tenant_id, st.processor, { mock: true })
          if (r.ok && r.adopt && r.ref.accountRef === st.payee_processor_ref) adopt = [r.adopt]
        }
      } else {
        const r = await resolvePayee(tx, st.payee_tenant_id, processor)
        if (!r.ok) throw new TransferRefusal(r.code)
        if (!r.payoutsEnabled) throw new TransferRefusal('payee_payouts_disabled')
        payeeRef = r.ref
        adopt = r.adopt ? [r.adopt] : []
      }

      // SEC-067: the row is stamped paid FIRST, to the destination read above. The 0604 trigger re-checks halts,
      // breaks, that destination's hold and the payee's open re-verification on this very UPDATE, before any money
      // moves; a refusal here rolls back with nothing asked. Never netted: payout_amount = |transfer_amount| (CHECK).
      // Deviation 4: the release itself is an intent, asked after this commit; a processor refusal un-stamps the row
      // in the completion (completeRelease).
      const stampedAt = clock().iso()
      await rows(
        tx,
        raw`update market.settlement set payout_at = ${stampedAt}::timestamptz, payout_amount = ${money6(amount)}::numeric,
                                          state = 'paid_out', payee_account_id = ${payee.id}::uuid
             where id = ${st.id}::uuid and payout_at is null`,
      )
      const op = await writeIntent(tx, {
        kind: 'release',
        processor,
        sliceId: s.id,
        settlementId: st.id,
        payerTenantId: st.payer_tenant_id,
        payeeTenantId: st.payee_tenant_id,
        amount: money6(amount),
        currency: st.currency,
        request: {
          paymentId: st.processor_ref,
          payee: payeeRef,
          deadline: payoutDeadline(toIso(st.funds_collected_at) as string),
          ...(adopt.length ? { adopt } : {}),
        } satisfies ReleaseRequest,
        createdBy: actor.userId,
      })
      return { s, replay: false as const, opId: op.id }
    })

    if (asked.replay) return ok<Out>('already_settled', { sliceId: asked.s.id })
    const out = await settleRelease(asked.opId, actor, sink)
    if (out.outcome === 'refused') return refused<Out>(out.code)
    if (out.outcome === 'pending') return ok<Out>('payout_pending', { sliceId: asked.s.id, reason: out.reason })

    // After the commit: the fee's invoices are issued and inserted (lane L9's invoice_issue job issues whatever is
    // left pending), and the payee is told.
    const invoices = await issuePendingFeeInvoices(asked.s.id).catch((e: unknown) => {
      log.error('transfers.settlement.invoice_issue_failed', { sliceId: asked.s.id, error: e })
      return [] as IssuedInvoice[]
    })
    const a = await adapters()
    const payeeUser = await withSession(ctx, (tx) =>
      one<{ email: string; locale: string | null }>(
        tx,
        raw`select auth.email_for_mail(u.id) as email, u.locale from auth.member m join auth."user" u on u.id = m.user_id
             where m.organization_id = ${out.payeeTenantId}::uuid order by (m.role = 'owner') desc limit 1`,
      ),
    )
    if (payeeUser) {
      await a.mailer.send({
        to: payeeUser.email,
        template: 'payout.sent',
        locale: payeeUser.locale === 'tr' ? 'tr' : 'en',
        vars: payoutSentVars({ sliceRef: asked.s.id, amount: out.amount, currency: out.currency, paidAtIso: out.paidAt }),
        idempotencyKey: `payout.sent:${asked.s.id}`,
      })
    }
    return ok<Out>('settled', {
      sliceId: asked.s.id,
      paidAt: out.paidAt,
      invoices: invoices.map((i) => `${i.side}:${i.number}`).join(','),
    })
  })
}

/** What became of a release once the processor answered (deviation 4). */
export type ReleaseOutcome =
  | { outcome: 'settled'; paidAt: string; amount: string; currency: string; payeeTenantId: string }
  | { outcome: 'refused'; code: string }
  /** No answer yet: the payout stays stamped and processor_sync asks again by the same key. */
  | { outcome: 'pending'; reason: string }

/** After settle()'s commit: ask the processor for the release intent, then apply the answer (`completeRelease`). */
export async function settleRelease(opId: string, actor: Actor, sink?: AuditIntentLike[]): Promise<ReleaseOutcome> {
  const called = await callOperation(opId, { force: true, actor })
  if (called.state === 'unanswered') return { outcome: 'pending', reason: 'processor_unanswered' }
  return completeRelease(opId, actor, sink)
}

/**
 * Step 3 of a release, in its own transaction:
 *   succeeded → the payout payment event (the processor's id and instant), the ledger's payout entry, the fee
 *               finalised (its invoices issued after this commit), the settled price recorded (desk deal: its two-party
 *               envelope; posted offer: the unsigned record), `settled`, the operation completed;
 *   failed    → the stamp written before the call is taken back (`payout_at`, `payout_amount` and the destination
 *               cleared, `collected` again), the operation completed, and the processor's refusal named;
 *   otherwise → nothing yet.
 * Idempotent: a completed release answers what it did.
 */
export async function completeRelease(opId: string, actor: Actor, sink?: AuditIntentLike[]): Promise<ReleaseOutcome> {
  const ctx = systemCtx(actor)
  const intents: AuditIntentLike[] = sink ?? []
  const out = await withSession(ctx, async (tx): Promise<ReleaseOutcome> => {
    const peek = await loadOperation(tx, opId)
    if (!peek || peek.kind !== 'release' || !peek.settlementId) throw new Error(`no release operation ${opId}`)
    const s = requireSlice(await loadSliceFull(tx, peek.sliceId, true), peek.sliceId)
    const op = (await loadOperation(tx, opId, true)) ?? peek
    const st = await loadSettlement(tx, s.id)
    if (!st) throw new TransferRefusal('settlement_missing')
    const done = (): ReleaseOutcome => ({
      outcome: 'settled',
      paidAt: toIso(st.payout_at) as string,
      amount: money6(dec(st.transfer_amount).abs()),
      currency: st.currency,
      payeeTenantId: st.payee_tenant_id,
    })
    if (op.completedAt) return op.state === 'succeeded' ? done() : { outcome: 'refused', code: releaseRefusalCode(op.failureCode) }
    if (op.state === 'intent' || op.state === 'sent' || op.state === 'pending') return { outcome: 'pending', reason: 'processor_unanswered' }
    if (op.state === 'failed') {
      await rows(
        tx,
        raw`update market.settlement set payout_at = null, payout_amount = null, payee_account_id = null, state = 'collected'
             where id = ${st.id}::uuid and state = 'paid_out'`,
      )
      await markCompleted(tx, op.id)
      log.warn('transfers.settlement.release_refused', { sliceId: s.id, opId: op.id, code: op.failureCode })
      return { outcome: 'refused', code: releaseRefusalCode(op.failureCode) }
    }

    // succeeded — the money has left. Everything below records it; none of it can be refused by the processor.
    const amount = dec(st.transfer_amount).abs()
    const paidAt = toIso(st.payout_at) ?? op.resultAt ?? clock().iso()
    if (!st.payout_at) {
      // A settlement whose stamp was taken back by an earlier refused attempt and released after all.
      await rows(
        tx,
        raw`update market.settlement set payout_at = ${paidAt}::timestamptz, payout_amount = ${money6(amount)}::numeric, state = 'paid_out'
             where id = ${st.id}::uuid and payout_at is null`,
      )
    }
    await rows(
      tx,
      raw`insert into market.payment_event (settlement_id, kind, amount, currency, at, adapter_ref, idempotency_key, raw)
          values (${st.id}::uuid, 'payout', ${money6(amount)}::numeric, ${st.currency}, ${op.resultAt ?? paidAt}::timestamptz,
                  ${op.processorRef}, ${`payout:${st.id}`}, ${JSON.stringify({ payee: st.payee_tenant_id, processor: op.processor, operation: op.idempotencyKey })}::jsonb)
          on conflict (idempotency_key) do nothing`,
    )
    await postJournal(
      tx,
      payoutPosting({
        settlementId: st.id,
        sliceId: s.id,
        payerTenantId: st.payer_tenant_id,
        payeeTenantId: st.payee_tenant_id,
        transferAmount: st.transfer_amount,
        currency: st.currency,
      }),
    )

    await finaliseFees(tx, s, actor)

    // The settled price (20 §9): the document is recorded here. On a desk deal its envelope goes
    // to both parties and the evidence pack waits for both clicks; on a posted offer it is the
    // unsigned record the pack cites beside the signed offer and the buyer's order.
    if (settledByOffer(s.price_mode)) await ensurePostedSettledPrice(tx, s, actor)
    else await ensureSettledPriceEnvelope(tx, s, actor)

    mustTransition(await transition('slice', s.id, 'settled', ctx, { tx, auditSink: intents }))
    await markCompleted(tx, op.id)
    return { outcome: 'settled', paidAt, amount: money6(amount), currency: st.currency, payeeTenantId: st.payee_tenant_id }
  })
  if (!sink) for (const intent of intents) await writeAudit(intent)
  return out
}

/** Round 3 · Stage 5 (ADR-0015): is this trade proven by the seller's signed offer and the
 *  buyer's order rather than by two signatures after payout? True for a posted-offer lift only
 *  (`market.match.price_mode`); desk deals and RFQ trades keep SEC2-005's signatures. Pure. */
export function settledByOffer(priceMode: string | null | undefined): boolean {
  return priceMode === 'posted'
}

/** SEC2-005: whether a signer list names one signer for the seller AND one countersigner for
 *  the buyer — the only settled price that can be signed by both. */
export function namesBothSides(signers: readonly Signer[]): boolean {
  return signers.some((x) => x.role === 'signer') && signers.some((x) => x.role === 'countersigner')
}

/** SEC2-005: refuses the side with nobody who can act for it, by name. A settled price is signed
 *  by both sides or not at all; `settle` asks this before any money moves. */
export function requireBothSides(signers: readonly Signer[]): void {
  if (!signers.some((x) => x.role === 'signer')) {
    throw new TransferRefusal('seller_signer_missing', 'nobody who can sign for the seller is named on the settled price')
  }
  if (!signers.some((x) => x.role === 'countersigner')) {
    throw new TransferRefusal('buyer_signer_missing', 'nobody who can buy for the buyer is named on the settled price')
  }
}

/** Create (once) the settled-price document and the two-party envelope. The document id is
 *  held on the slice's evidence pack row, opened here and completed by
 *  `completeEvidencePack`; the envelope id is derived from the document and the signers, so
 *  asking twice returns the same envelope (adapters/real/esign.ts envelopeIdFor).
 *
 *  SEC-005: the signers are chosen ONCE, when the document is created, and written into the
 *  document's own body (`signers`), so the document's sha256 — and so the envelope — commits
 *  to exactly who may sign it. They are read back from those bytes on every later call, never
 *  re-derived from whoever holds a seat today. A document recorded before SEC-005 carries no
 *  list; only then does it fall back to `signersFor`, which is deterministic.
 *
 *  SEC2-005: no one-sided document is created (`seller_signer_missing` / `buyer_signer_missing`)
 *  and none is reused (`settled_price_unsigned`: a frozen list that names one side can never be
 *  signed by both). SEC2-029: bytes that are gone, or no longer hash to the document's sha256,
 *  are `signed_copy_unreadable` — the list is never re-derived to paper over them. */
export async function ensureSettledPriceEnvelope(
  tx: Tx,
  s: SliceFull,
  actor: Actor,
): Promise<{ documentId: string; envelopeId: string; signers: Signer[]; documentSha256: string }> {
  // ADR-0015: a posted offer's settled price is never put to signature — nobody is named on it.
  if (settledByOffer(s.price_mode)) {
    throw new TransferRefusal('not_a_signer', "a posted offer's settled price is proven by the signed offer and the buyer's order; nobody signs it")
  }
  const a = await adapters()
  const existing = await one<{ id: string; sha256: string; storage_key: string }>(
    tx,
    raw`select d.id, d.sha256, d.storage_key from market.evidence_pack p join core.document d on d.id = p.settled_price_document_id
         where p.slice_id = ${s.id}::uuid`,
  )
  if (existing) {
    const frozen = await frozenSigners(tx, existing)
    // A frozen one-sided list stays one-sided: that document can never be signed by both.
    if (frozen && !namesBothSides(frozen)) throw new TransferRefusal('settled_price_unsigned', 'the settled price names a signer for one side only')
    // A pre-SEC-005 document's list is today's holders: the side with nobody, by name.
    const signers = frozen ?? (await signersFor(tx, s))
    requireBothSides(signers)
    const env = await a.esign.createEnvelope({ title: `Settled price · slice ${s.id}`, sha256: existing.sha256.trim(), signers })
    return { documentId: existing.id, envelopeId: env.envelopeId, signers, documentSha256: existing.sha256.trim() }
  }
  const signers = await signersFor(tx, s)
  requireBothSides(signers)
  const doc = await recordDocument(tx, {
    tenantId: s.seller_tenant_id,
    kind: 'settled_price',
    uploadedBy: actor.userId,
    body: {
      slice_id: s.id,
      price_per_unit: s.price_per_unit,
      currency: s.settlement_currency,
      units: s.units,
      unit: s.listing_unit,
      seller: s.seller_tenant_id,
      buyer: s.buyer_tenant_id,
      signers: signers.map((x) => ({ user_id: x.userId, role: x.role })),
    },
  })
  const env = await a.esign.createEnvelope({ title: `Settled price · slice ${s.id}`, sha256: doc.sha256, signers })
  await rows(
    tx,
    raw`insert into market.evidence_pack (tenant_id, buyer_tenant_id, listing_id, slice_id, settled_price_document_id)
        values (${s.seller_tenant_id}::uuid, ${s.buyer_tenant_id}::uuid, ${s.listing_id}::uuid, ${s.id}::uuid, ${doc.id}::uuid)
        on conflict (slice_id) do update set settled_price_document_id = coalesce(market.evidence_pack.settled_price_document_id, excluded.settled_price_document_id)`,
  )
  return { documentId: doc.id, envelopeId: env.envelopeId, signers, documentSha256: doc.sha256 }
}

/** Round 3 · Stage 5 (ADR-0015): create (once) the settled-price record of a posted-offer trade —
 *  the same `settled_price` document a desk deal gets, with the price, the units and the two
 *  organisations, but `signers: []` and `price_mode: 'posted'`: nobody signs it, and an envelope
 *  is never opened over it (`ensureSettledPriceEnvelope` refuses a posted slice; a frozen empty
 *  list could never be signed by both sides anyway). Its id is held on the slice's evidence pack
 *  row, as a desk deal's is, and the pack cites it unsigned. */
export async function ensurePostedSettledPrice(tx: Tx, s: SliceFull, actor: Actor): Promise<{ documentId: string; sha256: string }> {
  const existing = await one<{ id: string; sha256: string }>(
    tx,
    raw`select d.id, trim(d.sha256) as sha256 from market.evidence_pack p join core.document d on d.id = p.settled_price_document_id
         where p.slice_id = ${s.id}::uuid`,
  )
  if (existing) return { documentId: existing.id, sha256: existing.sha256 }
  const doc = await recordDocument(tx, {
    tenantId: s.seller_tenant_id,
    kind: 'settled_price',
    uploadedBy: actor.userId,
    body: {
      slice_id: s.id,
      price_per_unit: s.price_per_unit,
      currency: s.settlement_currency,
      units: s.units,
      unit: s.listing_unit,
      seller: s.seller_tenant_id,
      buyer: s.buyer_tenant_id,
      price_mode: 'posted',
      proven_by: 'the signed offer and the buyer order (ADR-0015)',
      signers: [],
    },
  })
  await rows(
    tx,
    raw`insert into market.evidence_pack (tenant_id, buyer_tenant_id, listing_id, slice_id, settled_price_document_id)
        values (${s.seller_tenant_id}::uuid, ${s.buyer_tenant_id}::uuid, ${s.listing_id}::uuid, ${s.id}::uuid, ${doc.id}::uuid)
        on conflict (slice_id) do update set settled_price_document_id = coalesce(market.evidence_pack.settled_price_document_id, excluded.settled_price_document_id)`,
  )
  return { documentId: doc.id, sha256: doc.sha256 }
}

/** The signer list written into a settled-price document, with each person's current name and
 *  address for the envelope; null for a pre-SEC-005 document that carries no list.
 *
 *  SEC2-029: the list is read from the stored bytes only when they still hash to the document
 *  row's sha256 — the record both parties are asked to sign. Missing bytes, bytes that changed, or
 *  bytes that are not the JSON the document was filed as are refused `signed_copy_unreadable`; the
 *  signers are never re-derived in their place. */
async function frozenSigners(tx: Tx, doc: { storage_key: string; sha256: string }): Promise<Signer[] | null> {
  const a = await adapters()
  const bytes = await a.blobs.get(doc.storage_key)
  if (!bytes) throw new TransferRefusal('signed_copy_unreadable', 'the settled price bytes are missing from the store')
  if (createHash('sha256').update(bytes).digest('hex') !== doc.sha256.trim()) {
    throw new TransferRefusal('signed_copy_unreadable', 'the stored bytes no longer hash to the settled price document')
  }
  let listed: { user_id: string; role: 'signer' | 'countersigner' }[]
  try {
    const body = JSON.parse(new TextDecoder().decode(bytes)) as { signers?: unknown }
    if (!Array.isArray(body.signers)) return null
    listed = body.signers.filter(
      (x): x is { user_id: string; role: 'signer' | 'countersigner' } =>
        typeof x === 'object' && x !== null && typeof (x as { user_id?: unknown }).user_id === 'string' &&
        ((x as { role?: unknown }).role === 'signer' || (x as { role?: unknown }).role === 'countersigner'),
    )
  } catch {
    throw new TransferRefusal('signed_copy_unreadable', 'the settled price bytes are not the document that was filed')
  }
  if (listed.length === 0) return []
  const people = await rows<{ id: string; name: string; email: string }>(
    tx,
    raw`select u.id, u.name, auth.email_for_mail(u.id) as email from auth."user" u
         where u.id in (select jsonb_array_elements_text(${JSON.stringify(listed.map((x) => x.user_id))}::jsonb)::uuid)`,
  )
  const byId = new Map(people.map((p) => [p.id, p]))
  return listed.map((x) => ({ userId: x.user_id, name: byId.get(x.user_id)?.name ?? '', email: byId.get(x.user_id)?.email ?? '', role: x.role }))
}

/** ADR-0003 #9 rule 4, whole: does ONE person hold `sign` in the seller and `buy` in the buyer
 *  (an officer seat or an owner's grant on each side, `core.v_member_authority`)? The very
 *  EXISTS createMatch refuses `self_match` on (core/match.ts); asked again where the transfer
 *  binds — the buyer's confirmation (core/buyer-confirmation.ts) and the settled price
 *  (`signersFor`) — because a seat added after the match is not seen by the match (SEC2-028). */
export async function onePersonBothSides(tx: Tx, sellerTenantId: string, buyerTenantId: string): Promise<boolean> {
  const hit = await one<{ hit: boolean }>(
    tx,
    raw`select exists (
          select 1 from core.v_member_authority s
            join core.v_member_authority b on b.user_id = s.user_id
           where s.tenant_id = ${sellerTenantId}::uuid and s.authority = 'sign'
             and b.tenant_id = ${buyerTenantId}::uuid and b.authority = 'buy') as hit`,
  )
  return hit?.hit === true
}

/** Who signs the settled price (20 §9): for each side, one person who can act for it — the
 *  seller's `sign` holder, the buyer's `buy` holder. Since W2-L1 (F1, 0101) that is an officer
 *  seat OR an owner holding the grant, one SQL answer: `core.v_member_authority`.
 *
 *  SEC-005 holds unchanged: the list is chosen ONCE, when the document is created, and frozen in
 *  its bytes (`ensureSettledPriceEnvelope`); each click signs as the acting user and only a named
 *  signer may sign; and the choice is DETERMINISTIC — the officer seat before an owner's grant
 *  (`via = 'role'` first), then the longest-standing (`since`: the seat's `created_at`, the
 *  grant's `granted_at`), then the user id — so the same memberships always name the same people.
 *  No fallback to an owner WITHOUT the grant, or to any member: a side with nobody who can act
 *  names nobody (its callers refuse it by name, `requireBothSides`), and its signature cannot be
 *  forged by a seat without the verb.
 *
 *  SEC2-029: only an ACTIVE person is named — a suspended seat is not frozen into the document.
 *  SEC2-028: one person who can sign for the seller AND buy for the buyer is `self_match`,
 *  whichever of them would be picked first on each side. */
export async function signersFor(tx: Tx, s: Pick<SliceFull, 'seller_tenant_id' | 'buyer_tenant_id'>): Promise<Signer[]> {
  if (await onePersonBothSides(tx, s.seller_tenant_id, s.buyer_tenant_id)) {
    throw new TransferRefusal('self_match', 'one person can sign for the seller and buy for the buyer')
  }
  const people = await rows<{ org: string; id: string; name: string; email: string }>(
    tx,
    raw`select distinct on (v.tenant_id) v.tenant_id::text as org, u.id, u.name, auth.email_for_mail(u.id) as email
          from core.v_member_authority v join auth."user" u on u.id = v.user_id
         where u.status = 'active'
           and ((v.tenant_id = ${s.seller_tenant_id}::uuid and v.authority = 'sign')
             or (v.tenant_id = ${s.buyer_tenant_id}::uuid and v.authority = 'buy'))
         order by v.tenant_id, (v.via = 'role') desc, v.since, u.id`,
  )
  const seller = people.filter((p) => p.org === s.seller_tenant_id).map((p) => ({ userId: p.id, name: p.name, email: p.email, role: 'signer' as const }))
  const buyer = people.filter((p) => p.org === s.buyer_tenant_id).map((p) => ({ userId: p.id, name: p.name, email: p.email, role: 'countersigner' as const }))
  return [...seller, ...buyer]
}

export type RefundReason = 'expired' | 'refused' | 'failed_execution' | 'withdrawn'

export interface RefundRequested {
  /** The collection is (or already was) given back: true only once the processor answered and it was recorded. */
  refunded: boolean
  amount: string | null
  /** The refund intent written in this transaction, asked after the commit (`settleRefund`). */
  opId?: string
}

/**
 * Refund in full, no fee (20 §3 exits). Inside the exit's transaction: the fee assessment is voided and the REFUND
 * INTENT is written (deviation 4) — the processor is asked after the commit (`settleRefund`), and `completeRefund`
 * records it: the processor refund's payment event, the settlement `refunded`, the collection reversed in the ledger.
 * Idempotent: a refunded settlement answers refunded; an open refund is the same operation. Nothing collected →
 * nothing to refund.
 */
export async function refundInTx(tx: Tx, s: SliceFull, reason: RefundReason): Promise<RefundRequested> {
  await voidFees(tx, s.id, reason)
  const st = await loadSettlement(tx, s.id)
  if (!st) return { refunded: false, amount: null }
  if (st.payout_at) throw new TransferRefusal('already_paid_out')
  const amount = dec(st.transfer_amount).abs()
  if (st.refunded_at) return { refunded: true, amount: money6(amount) }
  if (!st.processor_ref) throw new TransferRefusal('settlement_missing')
  const op = await writeIntent(tx, {
    kind: 'refund',
    processor: settlementProcessor(st, s, dec(st.transfer_amount).isNegative() ? -1 : 1),
    sliceId: s.id,
    settlementId: st.id,
    payerTenantId: st.payer_tenant_id,
    payeeTenantId: st.payee_tenant_id,
    amount: money6(amount),
    currency: st.currency,
    request: { paymentId: st.processor_ref, reason } satisfies RefundRequest,
    createdBy: null,
  })
  return { refunded: false, amount: money6(amount), opId: op.id }
}

/** After the exit's commit: ask the processor for the refund and record it. Never throws for the processor's answer: an
 *  unanswered refund stays open for processor_sync; a refused one is completed and paged (Sev-2) for the desk. */
export async function settleRefund(opId: string, actor: Actor, sink?: AuditIntentLike[]): Promise<RefundRequested> {
  try {
    const called = await callOperation(opId, { force: true, actor })
    if (called.state === 'unanswered') return { refunded: false, amount: called.op.amount, opId }
    return await completeRefund(opId, actor, sink)
  } catch (e) {
    log.error('transfers.refund.completion_failed', { opId, error: e })
    return { refunded: false, amount: null, opId }
  }
}

/** Step 3 of a refund, in its own transaction. A slice at `failed_execution` completes its exit here
 *  (`failed_execution → refunded`): the 20 §3 guard asks for the recorded refund, which exists only now. Idempotent. */
export async function completeRefund(opId: string, actor: Actor, sink?: AuditIntentLike[]): Promise<RefundRequested> {
  const ctx = systemCtx(actor)
  const intents: AuditIntentLike[] = sink ?? []
  const out = await withSession(ctx, async (tx): Promise<RefundRequested & { page?: { code: string; ref: string } }> => {
    const op = await loadOperation(tx, opId, true)
    if (!op || op.kind !== 'refund') throw new Error(`no refund operation ${opId}`)
    if (op.completedAt) return { refunded: op.state === 'succeeded', amount: op.amount, opId }
    if (op.state !== 'succeeded' && op.state !== 'failed') return { refunded: false, amount: op.amount, opId }
    if (op.state === 'failed') {
      await markCompleted(tx, op.id)
      return { refunded: false, amount: op.amount, opId, page: { code: 'refund.failed', ref: `slice:${op.sliceId}` } }
    }
    if (op.settlementId) {
      // One key for the processor refund's payment event and the reversing entry; lib/queries/transfers/org.ts joins
      // the two on it to read the refund's reason.
      const key = entryKey('refund', op.settlementId)
      const reason = (op.request as RefundRequest).reason
      await rows(tx, raw`update market.settlement set refunded_at = coalesce(refunded_at, ops.now()), state = 'refunded' where id = ${op.settlementId}::uuid`)
      await rows(
        tx,
        raw`insert into market.payment_event (settlement_id, kind, amount, currency, at, adapter_ref, idempotency_key, raw)
            values (${op.settlementId}::uuid, 'refund', ${op.amount}::numeric, ${op.currency}, ops.now(), ${op.processorRef},
                    ${key}, ${JSON.stringify({ reason, processor: op.processor, operation: op.idempotencyKey })}::jsonb)
            on conflict (idempotency_key) do nothing`,
      )
      const collectEntry = await one<{ id: string }>(tx, raw`select id from ledger.journal_entry where idempotency_key = ${entryKey('collect', op.settlementId)}`)
      if (collectEntry) await reverseJournal(tx, collectEntry.id, key, `refund in full for slice ${op.sliceId} — ${reason} (20 §3)`)
      const slice = await one<{ state: string }>(tx, raw`select state::text as state from market.slice where id = ${op.sliceId}::uuid for update`)
      if (slice?.state === 'failed_execution') {
        mustTransition(await transition('slice', op.sliceId, 'refunded', ctx, { tx, auditSink: intents, reason: 'failed_execution' }))
      }
    }
    await markCompleted(tx, op.id)
    return { refunded: true, amount: op.amount, opId }
  })
  if (!sink) for (const intent of intents) await writeAudit(intent)
  if (out.page) {
    const a = await adapters()
    await a.pager.page({ severity: 'sev2', code: out.page.code, summary: 'a refund the processor refused needs the desk (20 §3)', ref: out.page.ref })
  }
  return { refunded: out.refunded, amount: out.amount, ...(out.opId ? { opId: out.opId } : {}) }
}

export async function refund(input: { sliceId: string; reason: RefundReason }, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'settlement.refund', actor, resource: `slice:${input.sliceId}` }, async ({ sink, setAuditTenant }) => {
    const ctx = systemCtx(actor)
    const asked = await withSession(ctx, async (tx) => {
      const parties = await sliceParties(tx, input.sliceId)
      if (!parties) throw new TransferRefusal('slice_unknown')
      setAuditTenant(parties.sellerTenantId)
      assertSliceActor(actor, parties, ['desk', 'job'], ['settlement.refund', 'slice.exit.refunded'])
      const s = requireSlice(await loadSliceFull(tx, input.sliceId, true), input.sliceId)
      requireState(s, ['expired', 'refused', 'failed_execution', 'withdrawn', 'refunded'])
      // A slice at failed_execution moves to `refunded` when the refund is recorded (completeRefund).
      const r = await refundInTx(tx, s, input.reason)
      return { s, r }
    })
    const r = asked.r.opId ? await settleRefund(asked.r.opId, actor, sink) : asked.r
    return ok<Out>(r.refunded ? 'refunded' : r.opId ? 'refund_pending' : 'nothing_collected', { sliceId: asked.s.id, amount: r.amount })
  })
}
