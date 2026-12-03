'use server'
/* The listing detail page's two actions: withdraw (20 §2 "two rules") and the Mode 3 ask.

   Withdraw, per the table of exits (20 §3), through P5-E's exit operations
   (`lib/actions/transfers/core/exits.ts`) — this file never moves a row itself:
     · a draft at `intake` — free (SECURITY-R2 SEC2-038, 0607): the transition service's
       `intake → withdrawn`, the move `discardDraftAction` makes, so the exits panel's button
       works on a draft too;
     · from `listed` with no live slice — free: `withdrawListing`;
     · from `matched` — only by paying the buyer's documented costs, which are a
       `fee_schedule` row tagged [EST] (ADR-18). The seller sees and confirms the amount
       first; `withdrawSlice` writes it onto the match, voids the fees and moves the slice,
       then the listing itself is withdrawn;
     · after `executed` — never. There is no reversal at the provider, so there is none here.

   The ask (20 §2): exists in Mode 3 only, editable only while `listed`, and re-screened on
   every edit — the stolen-inventory floor applies to "any ask" (20 §5 limit i). A red ask
   is refused as an edit; the listing keeps its last screened ask. An ask above the corridor
   ceiling is refused before the screen (`price_outside_corridor`, the wizard's and the
   match's word) — the transfer walk, Z9: an offer is never moved to a price nobody buys at.

   SECURITY-R2 SEC2-037: the ask is screened against the comparator the wizard and the match use
   (`screenComparatorOf`: the index point in the settlement currency, else the list-rate
   equivalent), and a written ask writes its screen basis and comparator with it — the match
   re-reads exactly those. An amber ask stands only on an offer whose amber hold was reviewed
   and approved with a signed low-price statement (the quote's and the match's rule); otherwise
   it opens a four-business-hour review and is refused `screen_amber_held`. SEC2-008: the red
   ladder is 0910's trigger on the attempt row; nothing here counts. */
import { createHash } from 'node:crypto'
import { adapters } from '@/adapters'
import { dec } from '@/domain/decimal'
import { corridorBasisOf, corridorPriceRefusal } from '@/lib/actions/market-seller/rules'
import { actorFromSession } from '@/lib/actions/transfers/actor'
import { withdrawListing, withdrawSlice } from '@/lib/actions/transfers/core/exits'
import { OFFER_DOCUMENT_KIND, offerKey } from '@/lib/actions/transfers/core/documents'
import { transition } from '@/lib/actions/lifecycle/transition'
import type { TransferState } from '@/lib/actions/transfers/state'
import { signingActOf } from '@/lib/auth/signing-act'
import { clock } from '@/lib/clock'
import { screenComparatorOf } from '@/lib/queries/market-seller/corridor'
import { listingDetail, slicesOf } from '@/lib/queries/market-seller/listings'
import { instrumentRuleById, withdrawnAfterMatchFee } from '@/lib/queries/market-seller/reference'
import { canonicalBytes, signerFor } from '@/lib/queries/market-seller/documents'
import { asSeller, raw, rows, type Tx } from '@/lib/queries/market-seller/sql'
import { asStaff } from '@/lib/queries/auth/sql'
import { MarketRefused, marketGuarded } from './guard'
import { isMarketSellerRefusalCode } from './refusals'
import { AMBER_REVIEW_BUSINESS_HOURS, addBusinessHours, askRefusal, screenBasisRecord, screenFor, withdrawPlan, type CorridorFacts } from './rules'
import { AskSchema, WithdrawSchema } from './schemas'
import { failed, ok, refused, type MarketActionState } from './state'
import { fixed } from '@/lib/queries/market-seller/fixed'

export async function withdrawListingAction(_prev: MarketActionState, form: FormData): Promise<MarketActionState> {
  return marketGuarded({ action: 'listing.withdraw', permission: 'listing.withdraw', schema: WithdrawSchema, form }, async ({ session, tenant, input }) => {
    const loaded = await asSeller(tenant, async (tx) => {
      const l = await listingDetail(tx, input.listingId)
      if (!l) throw new MarketRefused('listing_not_found')
      const slices = await slicesOf(tx, l.id)
      // SECURITY-R1 SEC-067: the plan below reads ONE live slice. A divisible offer with more
      // than one is refused before anything is written — withdrawing the first slice and then
      // being refused the offer (the core's `listing_has_live_slices`) would charge the seller
      // for half of what it asked.
      const running = slices.filter((s) => s.exitedAt === null && ['matched', 'consent_requested', 'consented'].includes(s.state))
      if (running.length > 1) throw new MarketRefused('listing_has_live_slices')
      const live = slices.find((s) => s.exitedAt === null) ?? null
      const plan = withdrawPlan(l.state, live ? { id: live.id, state: live.state } : null)
      const fee = plan.kind === 'buyer_costs' ? await withdrawnAfterMatchFee(tx) : null
      return { l, plan, fee }
    })

    const { l, plan, fee } = loaded
    if (plan.kind === 'refused') throw new MarketRefused(plan.code, l.sliceState ?? l.state)

    // SEC2-038: a draft has no slice and no exit operation; the seller's own move frees its units.
    if (plan.kind === 'free' && l.state === 'intake') {
      const r = await transition('listing', l.id, 'withdrawn', {
        tenantId: tenant.tenantId, userId: tenant.userId, orgType: tenant.orgType, role: tenant.role, idempotencyKey: input.idempotencyKey, ip: session.ip,
      })
      if (!r.ok) return refused(isMarketSellerRefusalCode(r.reasonCode) ? r.reasonCode : 'transition_refused', undefined, r.detail ? `${r.reasonCode}:${r.detail}` : r.reasonCode)
      return ok('withdrawn_free')
    }

    // The exits are P5-E's operations (20 §3): they authorise the seller against THIS slice,
    // write the buyer's documented costs from `fee_schedule`, void the fees and move the row
    // through `transition()`. This action decides only what the seller asked for and what
    // they confirmed; it never re-implements the move.
    const actor = actorFromSession(session, input.idempotencyKey)

    if (plan.kind === 'buyer_costs') {
      if (!fee) throw new MarketRefused('withdraw_costs_unconfirmed', 'fee_schedule')
      // The seller sees the [EST] amount and confirms it before anything is written.
      if (input.confirmCosts !== 'on') throw new MarketRefused('withdraw_costs_unconfirmed', `${fee.amount} ${fee.currency}`)
      const s = await withdrawSlice({ sliceId: plan.sliceId }, actor)
      if (s.status !== 'ok') return fromTransfer(s)
    }

    // Mode 1 carries one slice per listing (ADR-01), so withdrawing the matched slice is
    // withdrawing the offer: the listing, back at `listed`, is withdrawn with it.
    if (l.state === 'listed') {
      const r = await withdrawListing({ listingId: l.id }, actor)
      if (r.status !== 'ok') return fromTransfer(r)
    }
    return ok(plan.kind === 'free' ? 'withdrawn_free' : 'withdrawn_with_costs')
  })
}

/** A Transfers refusal or error in this package's shape: a code this catalogue knows keeps
 *  its own sentence; any other (`no_exit_after_executed`, `not_party`, …) is the transition
 *  matrix refusing, with the operation's code kept as the detail. */
function fromTransfer(s: TransferState): MarketActionState {
  if (s.status === 'refused') return refused(isMarketSellerRefusalCode(s.code) ? s.code : 'transition_refused', s.ref, s.detail ? `${s.code}:${s.detail}` : s.code)
  if (s.status === 'error') return failed(s.code, s.ref)
  return failed('action_failed')
}

export async function updateAskAction(_prev: MarketActionState, form: FormData): Promise<MarketActionState> {
  return marketGuarded({ action: 'listing.ask.update', permission: 'listing.create', schema: AskSchema, form }, async ({ session, tenant, input }) => {
    const screened = await asSeller(tenant, async (tx) => {
      const l = await listingDetail(tx, input.listingId)
      if (!l) throw new MarketRefused('listing_not_found')
      const refusal = askRefusal(l.priceMode, l.state)
      if (refusal) throw new MarketRefused(refusal.code, refusal.detail)
      const basis = corridorBasisOf(l.corridorReferenceBasis)
      const rule = await instrumentRuleById(tx, l.instrumentRuleId)
      if (!basis || !rule) throw new MarketRefused('reference_missing')
      // 20 §5 (the transfer walk, Z9): a new ask above the ceiling the corridor step recorded is
      // refused as the wizard refuses it — in the match's word, before the screen and before any
      // attempt is recorded. A live offer is never moved to a price nobody can buy at. A low ask
      // is the screen's to answer (SEC2-008: it records the attempt and steps the ladder).
      const above = l.corridorCeiling !== null ? corridorPriceRefusal(input.ask, l.corridorCeiling) : null
      if (above) throw new MarketRefused(above.code, above.detail)
      const facts: CorridorFacts = basis.facts
      // SEC2-037: the wizard's comparator, the wizard's conversion.
      const pick = await screenComparatorOf(tx, l, rule, basis)
      const s = screenFor(input.ask, facts, pick.comparator)
      return { l, s, pick, record: screenBasisRecord(s, input.ask, l.settlementCurrency, pick) }
    })
    const { l, s, pick, record } = screened
    const now = clock().iso()
    /* SEC-025 (W2 closing gate; W2-L4's residual): a new ask is a price screen like the wizard's,
       so it is an ATTEMPT too — one append-only `compliance.screen_attempt` row (surface
       'listing', 0906) whatever the band; a red one steps the 08 §2.4 ladder through 0910's
       trigger on that insert, as the wizard's and a quote's do. The refusal is returned out of
       the staff transaction and thrown after it commits, so the row survives the refusal — an
       ask update is no longer a free red → green oracle.
       The screened ask is recorded by the platform (0023): a seller session holds no UPDATE on
       `ask` or the screen columns, so an ask cannot reach the book without passing this screen. */
    const outcome = await asStaff(tenant.userId, async (tx) => {
      const max = dec('9999.9999')
      const ratio = fixed(s.ratio.gt(max) ? max : s.ratio.lt(max.negated()) ? max.negated() : s.ratio, 4)
      await rows(
        tx,
        raw`insert into compliance.screen_attempt
              (tenant_id, surface, listing_id, band, ratio, price_per_unit, currency, comparator_kind, screen_basis, attempted_by, attempted_at)
            values (${tenant.tenantId}::uuid, 'listing', ${l.id}::uuid, ${s.band}::market.screen_band, ${ratio}::numeric,
                    ${fixed(dec(input.ask), 10)}::numeric, ${l.settlementCurrency}, ${s.screenBasis.comparatorKind}::market.comparator_kind,
                    ${JSON.stringify({ ...record, via: 'listing.ask.update' })}::jsonb, ${tenant.userId}::uuid, ${now}::timestamptz)`,
      )
      if (s.band === 'red') return 'red' as const
      if (s.band === 'amber') {
        // The quote's and the match's rule (core/screen.ts `requireTradablePrice`): amber stands
        // only on an offer whose amber hold was reviewed and approved, with a signed statement.
        const hold = await rows<{ cleared: boolean; pending: boolean }>(
          tx,
          raw`select exists (select 1 from compliance.screen_review r where r.listing_id = ${l.id}::uuid and r.outcome = 'approved')
                     and exists (select 1 from compliance.distress_attestation d where d.listing_id = ${l.id}::uuid) as cleared,
                     exists (select 1 from compliance.screen_review r where r.listing_id = ${l.id}::uuid and r.outcome is null) as pending`,
        )
        if (!hold[0]?.cleared) {
          // The wizard's hold, on a live offer: compliance reviews the amber price (08 §2.4).
          if (!hold[0]?.pending) {
            await rows(
              tx,
              raw`insert into compliance.screen_review (tenant_id, listing_id, band, opened_at, due_at)
                  values (${tenant.tenantId}::uuid, ${l.id}::uuid, 'amber', ${now}::timestamptz,
                          ${addBusinessHours(now, AMBER_REVIEW_BUSINESS_HOURS, l.settlementCurrency === 'TRY' ? 'TR' : 'US')}::timestamptz)`,
            )
          }
          return 'amber' as const
        }
      }
      /* Stage 5 (ADR-0015): on a posted offer the signed offer IS the price proof — the evidence
         pack checks that the newest signed `seller_slice_schedule` carries the trade's price. A new
         ask therefore re-signs the offer in this same transaction: the schedule on file, carried
         forward with the new ask and screen, filed as the newest version and Esigned by the person
         who changed it. An offer whose signed schedule is missing or changed keeps its last ask. */
      const prior = await signedOfferOf(tx, tenant.tenantId, l.id)
      if (!prior) return 'unsigned' as const
      const written = await rows<{ id: string }>(
        tx,
        raw`update market.listing set ask = ${fixed(dec(input.ask), 10)}::numeric, ask_currency = ${l.settlementCurrency},
               screen_ratio = ${ratio}::numeric, screened_at = ${now}::timestamptz,
               screen_basis = ${JSON.stringify(record)}::jsonb,
               screen_comparator_kind = ${s.screenBasis.comparatorKind}::market.comparator_kind,
               screen_comparator_ref = ${pick.comparatorRef}::uuid
             where id = ${l.id}::uuid and tenant_id = ${tenant.tenantId}::uuid and ${l.state}::market.listing_state = state
             returning id::text`,
      )
      if (!written[0]) return 'gone' as const
      const schedule = {
        ...prior.body,
        ask: fixed(dec(input.ask), 10),
        ask_currency: l.settlementCurrency,
        screen: { band: s.band, comparator: s.screenBasis.comparatorKind, ratio, screened_at: now },
        supersedes: { id: prior.id, sha256: prior.sha256 },
        signed_by: session.userId,
        signed_at: now,
      }
      const a = await adapters()
      const put = await a.blobs.put(offerKey(l.id), canonicalBytes(schedule as never), 'application/json')
      // Strictly after the version it replaces, so `offerDocumentOf` (newest first) reads this one
      // even under a frozen business clock.
      await rows(
        tx,
        raw`insert into core.document (tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
            values (${tenant.tenantId}::uuid, ${OFFER_DOCUMENT_KIND}, ${put.storageKey}, ${put.sha256}, ${put.byteSize},
                    'application/json', ${tenant.userId}::uuid,
                    greatest(ops.now(), (select d.uploaded_at from core.document d where d.id = ${prior.id}::uuid) + interval '1 millisecond'))`,
      )
      return { sha256: put.sha256 }
    })
    if (outcome === 'red') throw new MarketRefused('stolen_inventory_red', s.reasonCode)
    if (outcome === 'amber') throw new MarketRefused('screen_amber_held', fixed(s.ratio, 4))
    if (outcome === 'gone') throw new MarketRefused('listing_not_found')
    if (outcome === 'unsigned') throw new MarketRefused('document_unavailable', 'seller_slice_schedule')
    // The signature over the new version, after the commit (the wizard's `signOfferStep` order).
    // The ask sheet has no tick (AskSchema): the act records the general consent words,
    // ESIGN_CONSENT (lib/auth/signing-act.ts) — a tick of its own is the screen's to add.
    const a = await adapters()
    const signer = signerFor({ userId: session.userId, name: session.name, email: session.email }, 'signer')
    const { envelopeId } = await a.esign.createEnvelope({ title: `seller_slice_schedule · ${l.id}`, sha256: outcome.sha256, signers: [signer] })
    await a.esign.sign(envelopeId, await signingActOf(session, 'signer', { documentSha256: outcome.sha256 }))
    return ok('ask_updated')
  })
}

/** The listing's newest signed offer under the seller, with its body — null when none is on file
 *  or its bytes no longer hash to the recorded sha256 (a new version is never built on those). */
async function signedOfferOf(tx: Tx, tenantId: string, listingId: string): Promise<{ id: string; sha256: string; body: Record<string, unknown> } | null> {
  const found = await rows<{ id: string; storage_key: string; sha256: string }>(
    tx,
    raw`select id::text as id, storage_key, trim(sha256) as sha256 from core.document
         where tenant_id = ${tenantId}::uuid and kind = ${OFFER_DOCUMENT_KIND}
           and storage_key like ${`${offerKey(listingId)}/%`}
         order by uploaded_at desc, id desc limit 1`,
  )
  const doc = found[0]
  if (!doc) return null
  const a = await adapters()
  const bytes = await a.blobs.get(doc.storage_key)
  if (!bytes || createHash('sha256').update(bytes).digest('hex') !== doc.sha256) return null
  try {
    const body: unknown = JSON.parse(new TextDecoder().decode(bytes))
    return typeof body === 'object' && body !== null && !Array.isArray(body) ? { id: doc.id, sha256: doc.sha256, body: body as Record<string, unknown> } : null
  } catch {
    return null
  }
}
