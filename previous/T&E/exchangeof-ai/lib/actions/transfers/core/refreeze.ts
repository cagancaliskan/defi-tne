/* Re-freeze a settled price whose signed copy cannot be read back (Round 4 · Part 2, debt register
   #59; SECURITY-R2 SEC2-029; 20 §9).

   SEC2-029 made the frozen signer list a thing read from bytes that still hash to the settled-price
   document — missing or changed bytes are `signed_copy_unreadable`, never re-derived from whoever
   holds a seat today (core/settlement.ts `frozenSigners`). That left a transfer stuck for good the
   first time a stored copy is lost: nobody could sign it, pay it out or seal its pack. This is the
   one way out, and it is narrow on purpose:

     · WHO. The desk lead (`evidence_pack.write` and the `desk_lead` seat — the desk holds the verb
       too and is refused), in their own session (`operation()` refuses an impersonation first),
       having confirmed it is them in the last ten minutes (SEC-011, `stepUpFresh`; refused
       `step_up_required` with the step-up rule).
     · WHY. A written reason, kept in the new document and on the audit row.
     · WHEN. Only while the CURRENT settled-price document is unreadable — its bytes missing, no
       longer hashing to its sha256, or not the JSON it was filed as (`settledCopyProblem`). A
       readable copy is refused `state_mismatch`: there is nothing to re-freeze. Only on an RFQ or
       desk trade (a posted offer's price is proven by the signed offer and the buyer's order, and
       nobody signs it — ADR-0015), on an `executed` or `settled` slice whose evidence pack is not
       sealed (`evidence_pack_frozen`).
     · WHAT. A NEW `settled_price` document — the same price, units, currency and parties — that
       names the one it replaces (`replaces: {id, sha256}`), the reason, the desk lead and the
       instant, with the signers chosen afresh by the one deterministic rule (`signersFor`: active
       people only, `self_match` refused, both sides named or `seller_signer_missing` /
       `buyer_signer_missing`). The pack row points at the new document; the old row stays in
       core.document (append-only by grant) and the audit row names both. Both sides then sign the
       new document; nothing they signed before carries over, because what they signed is gone.

   Not `"use server"`: the door is lib/actions/transfers/refreeze.ts. */
import { createHash } from 'node:crypto'

import { adapters } from '@/adapters'
import { stepUpFresh, STEP_UP_REQUIRED, STEP_UP_RULE } from '@/lib/auth/step-up'
import type { AppSession } from '@/lib/auth/session'
import { withSession } from '@/lib/db/withSession'
import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { one, raw, rows, type Tx } from '@/lib/queries/transfers/sql'
import { actorCan, actorFromSession, assertSliceActor, sliceParties, systemCtx, type Actor } from '../actor'
import { operation } from '../run'
import { ok, TransferRefusal, type TransferState } from '../state'
import { loadSliceFull, recordDocument, requireSlice, requireState } from './common'
import { requireBothSides, settledByOffer, signersFor } from './settlement'

type Out = Record<string, string | number | boolean | null>

/** The trades whose settled price is put to two signatures (SEC2-005) — the only ones a re-freeze
 *  applies to. A posted offer's price is never signed (ADR-0015). */
export const REFREEZE_PRICE_MODES = ['rfq', 'desk'] as const

/** The slice states with a settled-price document and an unsealed pack. */
export const REFREEZE_STATES = ['executed', 'settled'] as const

/** The written reason's bounds (characters, after trimming). */
export const REFREEZE_REASON_MAX = 2000

/** Why a stored settled-price copy cannot be relied on — the same three checks `frozenSigners`
 *  makes — or null when its bytes read back as the JSON that was filed. */
export async function settledCopyProblem(doc: { storage_key: string; sha256: string }): Promise<string | null> {
  const a = await adapters()
  const bytes = await a.blobs.get(doc.storage_key)
  if (!bytes) return 'the settled price bytes are missing from the store'
  if (createHash('sha256').update(bytes).digest('hex') !== doc.sha256.trim()) return 'the stored bytes no longer hash to the settled price document'
  try {
    const body = JSON.parse(new TextDecoder().decode(bytes)) as unknown
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return 'the settled price bytes are not the document that was filed'
  } catch {
    return 'the settled price bytes are not the document that was filed'
  }
  return null
}

type CurrentPrice = { id: string; sha256: string; storage_key: string; completed: boolean }

async function currentSettledPrice(tx: Tx, sliceId: string): Promise<CurrentPrice | null> {
  return one<CurrentPrice>(
    tx,
    raw`select d.id::text as id, trim(d.sha256) as sha256, d.storage_key,
               p.completed_at is not null as completed
          from market.evidence_pack p join core.document d on d.id = p.settled_price_document_id
         where p.slice_id = ${sliceId}::uuid`,
  )
}

/** Whether the desk transfer sheet offers the re-freeze for this slice: a desk lead's own session,
 *  an RFQ or desk trade at `executed`/`settled`, an unsealed pack, and a settled-price copy that
 *  does not read back. Read as the broker, like every Transfers read the desk makes. Never throws:
 *  a read that fails offers nothing (logged). */
export async function refreezeOffered(session: AppSession, sliceId: string): Promise<boolean> {
  const actor = actorFromSession(session)
  if (actor.role !== 'desk_lead' || !actorCan(actor, 'evidence_pack.write')) return false
  try {
    return await withSession(systemCtx(actor), async (tx) => {
      const s = await loadSliceFull(tx, sliceId)
      if (!s || !(REFREEZE_STATES as readonly string[]).includes(s.state)) return false
      if (!(REFREEZE_PRICE_MODES as readonly string[]).includes(s.price_mode ?? '')) return false
      const price = await currentSettledPrice(tx, s.id)
      if (!price || price.completed) return false
      return (await settledCopyProblem(price)) !== null
    })
  } catch (e) {
    log.warn('transfers.refreeze.offer_unread', { sliceId, error: e })
    return false
  }
}

export interface RefreezeInput {
  sliceId: string
  reason: string
}

export async function refreezeSettledPrice(input: RefreezeInput, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'transfers.settled_price.refreeze', actor, resource: `slice:${input.sliceId}` }, async ({ setAuditTenant, note }) => {
    // The desk lead, and nobody else: the desk holds `evidence_pack.write` too.
    if (!actorCan(actor, 'evidence_pack.write')) throw new TransferRefusal('permission_denied', 'evidence_pack.write')
    if (actor.role !== 'desk_lead') throw new TransferRefusal('permission_denied', 'a settled price is re-frozen by the desk lead')
    // SEC-011: confirmed in the last ten minutes, before anything is read.
    if (!stepUpFresh({ impersonatedBy: actor.impersonatedBy ?? null, stepUpAt: actor.stepUpAt ?? null })) {
      return { status: 'refused', code: STEP_UP_REQUIRED, rule: STEP_UP_RULE }
    }
    const reason = input.reason.trim()
    if (!reason) throw new TransferRefusal('state_mismatch', 'a re-freeze carries a written reason')

    return withSession(systemCtx(actor), async (tx) => {
      const parties = await sliceParties(tx, input.sliceId)
      if (!parties) throw new TransferRefusal('slice_unknown')
      setAuditTenant(parties.sellerTenantId)
      assertSliceActor(actor, parties, ['desk'], ['evidence_pack.write'])
      const s = requireSlice(await loadSliceFull(tx, input.sliceId, true), input.sliceId)
      if (settledByOffer(s.price_mode) || !(REFREEZE_PRICE_MODES as readonly string[]).includes(s.price_mode ?? '')) {
        throw new TransferRefusal('state_mismatch', 'only an RFQ or desk trade has a settled price two sides sign')
      }
      requireState(s, REFREEZE_STATES)

      const price = await currentSettledPrice(tx, s.id)
      if (!price) throw new TransferRefusal('state_mismatch', 'there is no settled price to re-freeze')
      if (price.completed) throw new TransferRefusal('evidence_pack_frozen')
      const problem = await settledCopyProblem(price)
      if (problem === null) throw new TransferRefusal('state_mismatch', 'the signed copy reads back byte for byte; there is nothing to re-freeze')

      // The signers, chosen afresh by the one deterministic rule — both sides or nothing.
      const signers = await signersFor(tx, s)
      requireBothSides(signers)
      const at = clock().iso()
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
          replaces: { id: price.id, sha256: price.sha256 },
          refrozen: { by: actor.userId ?? '', reason, at, cause: problem },
        },
      })
      const moved = await rows<{ id: string }>(
        tx,
        raw`update market.evidence_pack set settled_price_document_id = ${doc.id}::uuid
             where slice_id = ${s.id}::uuid and settled_price_document_id = ${price.id}::uuid and completed_at is null
            returning id`,
      )
      if (moved.length !== 1) throw new TransferRefusal('evidence_pack_frozen', 'the pack changed while the price was re-frozen')
      note({ replaces: price.id, replacesSha256: price.sha256, documentId: doc.id, reason, cause: problem })
      return ok<Out>('settled_price_refrozen', { sliceId: s.id, documentId: doc.id, replaces: price.id })
    })
  })
}
