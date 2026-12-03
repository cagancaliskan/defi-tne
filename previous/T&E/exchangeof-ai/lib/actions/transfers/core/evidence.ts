/* The evidence pack and the print. 20 §9 (every item; what is published), 16 §7 and
   Invariant 11 (a desk_brokered reference carries the consent instrument AND the
   countersignature AND the pack), ADR-03 (`market.print()` is the one door through the
   barrier), 04 §8.2 (rank 1b requirements; T&E never principal), 20 §3 (print ≤ 2 bd).

   The pack's `complete` column is GENERATED from the presence of every item (0007), so
   "the pack is complete" is a fact about the rows and not a flag anyone set. This file
   fills the items from what the lifecycle already recorded — schedules, consent instrument,
   execution confirmation, settlement, the settled price signed by both parties — adds the
   broker-not-principal attestation by the desk lead, and seals the lot with `pack_sha256`
   over the canonical JSON of the item references and their document hashes.

   SECURITY ROUND 1 (SECURITY-R1; 0604):
     · SEC-005 the settled price is signed AS the person clicking, and only by a person named
       on the document (`not_a_signer`): the seller side needs `signature.sign`, the buyer
       side `quote.accept`; `acknowledgement.sign` opens nothing here any more.
     · SEC-063 the manifest `pack_sha256` covers is stored with the pack (and exported by
       the JSON download), the consent letter joins it, and a completed pack is frozen by
       the 0604 trigger — completing it again returns what was sealed.

   SECURITY ROUND 2 (SECURITY-R2 SEC2-005): the pack is sealed over the SIGNATURES, not only
   the envelope's state — one named signer and one named countersigner, each with their own
   signature row (`esign.status().signatures`); otherwise `settled_price_unsigned`. A document
   naming one side only is never created or reused (settlement.ts `requireBothSides`).

   ROUND 3 · STAGE 5 (plan 3d; ADR-0015; founder, 9 Oct 2026: "after delivery nothing to sign").
   A trade on a POSTED offer (`settledByOffer`, settlement.ts) is sealed with no human press:
     · WHO. The `evidence_assembly` job (lib/jobs/evidence-assembly.ts) calls this as a job actor
       once `settlement_run` has paid the seller. The broker-not-principal attestation is the desk
       lead's STANDING statement in force (lib/actions/desk/standing-statement.ts): the pack cites
       it by id and sha256 and names its signer as the attester. None in force ⇒
       `broker_attestation_missing`, and Desk › Today asks the desk lead to sign one. The desk
       lead's own press still seals a posted pack (Today's `proof` row after a refused assembly).
     · THE PRICE (SEC2-005 for posted trades). The two signatures are replaced by two documents
       signed BEFORE the trade, checked here against it (`postedPriceProof`): the seller's signed
       offer — the one the buyer's order names, by id and sha256, its bytes re-hashed — carries an
       `ask` equal to the trade price (in the trade's currency), and the buyer's `buyer_order`
       (lane A, ./documents.ts) names the same price and units. Anything else ⇒
       `posted_price_unproven`, with the reason in the detail. The settled-price record is cited
       unsigned, by its id.
     · WHAT IS CITED. The manifest adds `price_basis: 'posted_offer'`, the offer document (with its
       ask), the buyer order (which is also the pack's buyer schedule — the buyer's own record of
       the trade), `commitment_verified` (from `market.listing.commitment_check`, 0402) and the
       standing statement; the consent letter and record, the delivery confirmation and the
       settlement are cited as before.
   A STANDING CARVE-OUT (Round 4 · Part 2; 0609): a consent recorded under the provider's standing
   carve-out adds `consent_basis: 'standing_carve_out'` and the carve-out — its id, the terms sha256
   it was signed over and its signed document (id, sha256) — to the manifest; the consent record
   cited as `consent_instrument` names the same carve-out in its own bytes.
   A desk deal (and an RFQ trade) is sealed exactly as before — two named signatures, the desk
   lead's press, the same manifest keys — so its pack hashes exactly as it did. */
import { canonicalJson } from '@/domain/audit'
import { hoursToClose } from '@/domain/lifecycle'
import { tenorBucket } from '@/domain/index'
import { adapters } from '@/adapters'
import { withIndex, withSession } from '@/lib/db/withSession'
import { clock } from '@/lib/clock'
import { writeAudit } from '@/lib/queries/auth/audit'
import { transition } from '@/lib/actions/lifecycle/transition'
import { createHash } from 'node:crypto'
import { one, raw, rows, toIso, type Tx } from '@/lib/queries/transfers/sql'
import { dec } from '@/domain/decimal'
import { brokerStatementInForce, type BrokerStatement } from '@/lib/actions/desk/standing-statement'
import { actorCan, assertSliceActor, indexCtx, isJob, sliceParties, systemCtx, type Actor } from '../actor'
import { operation } from '../run'
import { ok, TransferRefusal, type TransferState } from '../state'
import { loadSliceFull, recordDocument, requireSlice, requireState, sha256Hex, type SliceFull } from './common'
import { buyerOrderOf, offerKey, OFFER_DOCUMENT_KIND, orderMatchesTrade, type BuyerOrder } from './documents'
import { ensurePostedSettledPrice, ensureSettledPriceEnvelope, settledByOffer } from './settlement'
import { signEnvelope } from './signing'

type Out = Record<string, string | number | boolean | null>

/** A party signs the settled price (20 §9). The seller's signing officer and the buyer's
 *  buyer officer NAMED on the document are the two signers; `completeEvidencePack` waits for
 *  both. The signature row carries the clicking person's own id (SEC-005): a seat that is
 *  not the named signer for its side is `not_a_signer`, never recorded under someone else. */
export async function signSettledPrice(input: { sliceId: string }, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'signature.settled_price', actor, resource: `slice:${input.sliceId}` }, async ({ setAuditTenant }) => {
    return withSession(systemCtx(actor), async (tx) => {
      const parties = await sliceParties(tx, input.sliceId)
      if (!parties) throw new TransferRefusal('slice_unknown')
      setAuditTenant(parties.sellerTenantId)
      const relation = assertSliceActor(actor, parties, ['seller', 'buyer'], ['signature.sign', 'quote.accept'])
      // The side's own verb: a seller signs with `signature.sign`, a buyer with `quote.accept`.
      const verb = relation === 'seller' ? 'signature.sign' : 'quote.accept'
      if (!actorCan(actor, verb)) throw new TransferRefusal('permission_denied', verb)
      const s = requireSlice(await loadSliceFull(tx, input.sliceId), input.sliceId)
      requireState(s, ['settled', 'printed'])
      const { envelopeId, signers, documentSha256 } = await ensureSettledPriceEnvelope(tx, s, actor)
      const role = relation === 'seller' ? 'signer' : 'countersigner'
      const me = signers.find((x) => x.role === role && x.userId === actor.userId)
      if (!me || !actor.userId) throw new TransferRefusal('not_a_signer', `the ${role} named on the settled price is someone else`)
      // No tick on this screen: the document's sha256 under the default consent words (SEAMS item 1).
      const res = await signEnvelope(envelopeId, actor, role, { documentSha256 })
      return ok<Out>(res.state === 'countersigned' ? 'settled_price_countersigned' : 'settled_price_signed', { sliceId: s.id, envelope: res.state })
    })
  })
}

/** The seller's signed offer a buyer's order names, re-read by id: of the offer's kind, filed under
 *  the seller at the listing's key, its bytes still hashing to the recorded sha256. Null when any
 *  of that fails — a number nobody signed is never read as an ask. */
export interface NamedOffer {
  id: string
  sha256: string
  ask: string | null
  askCurrency: string | null
}

async function namedOffer(tx: Tx, s: Pick<SliceFull, 'listing_id' | 'seller_tenant_id'>, offerId: string | null): Promise<NamedOffer | null> {
  if (!offerId) return null
  const doc = await one<{ id: string; storage_key: string; sha256: string }>(
    tx,
    raw`select id::text as id, storage_key, trim(sha256) as sha256 from core.document
         where id = ${offerId}::uuid and kind = ${OFFER_DOCUMENT_KIND} and tenant_id = ${s.seller_tenant_id}::uuid
           and storage_key like ${`${offerKey(s.listing_id)}/%`}`,
  )
  if (!doc) return null
  const a = await adapters()
  const bytes = await a.blobs.get(doc.storage_key)
  if (!bytes || createHash('sha256').update(bytes).digest('hex') !== doc.sha256) return null
  let body: Record<string, unknown>
  try {
    body = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>
  } catch {
    return null
  }
  const str = (v: unknown): string | null => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : null)
  return { id: doc.id, sha256: doc.sha256, ask: str(body.ask), askCurrency: str(body.ask_currency) }
}

/**
 * SEC2-005 for a posted offer (ADR-0015): is the trade's price proven by what both sides signed
 * before it? Null when it is; otherwise the reason, one sentence. Pure.
 *   · a buyer's order is on file, and it names a signed offer by id and sha256;
 *   · that offer is on file, unchanged, and is the one the order names (same sha256);
 *   · the offer's ask equals the trade price (decimal value) and its currency, when it states one,
 *     is the trade's;
 *   · the order names the trade's price, units and currency.
 */
export function postedPriceProof(f: {
  trade: { price: string | null; units: string; currency: string }
  order: Pick<BuyerOrder, 'body'> | null
  offer: NamedOffer | null
}): string | null {
  const { trade, order, offer } = f
  if (!trade.price) return 'the trade has no price'
  if (!order) return 'no buyer order is on file for this transfer'
  const named = order.body.offer_document
  if (!named?.id || !named.sha256) return 'the buyer order names no signed offer'
  if (!offer) return 'the signed offer the buyer order names is missing or its bytes have changed'
  if (offer.sha256 !== named.sha256.trim()) return 'the buyer order names another version of the signed offer'
  if (!offer.ask) return 'the signed offer carries no ask'
  if (!dec(offer.ask).eq(dec(trade.price))) return "the signed offer's ask is not the trade price"
  if (offer.askCurrency && offer.askCurrency.trim() !== trade.currency.trim()) return "the signed offer's currency is not the trade's"
  if (!orderMatchesTrade(order.body, { price: trade.price, units: trade.units, currency: trade.currency })) return 'the buyer order does not name the trade price and units'
  return null
}

export async function completeEvidencePack(input: { sliceId: string }, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'evidence.complete', actor, resource: `slice:${input.sliceId}` }, async ({ setAuditTenant }) => {
    // 20 §9: the broker-not-principal attestation is the desk lead's — pressed by the desk lead, or
    // (a posted offer, the `evidence_assembly` job) the desk lead's standing statement in force.
    const job = isJob(actor)
    if (!job) {
      if (!actorCan(actor, 'evidence_pack.write')) throw new TransferRefusal('permission_denied', 'evidence_pack.write')
      if (actor.role !== 'desk_lead') throw new TransferRefusal('broker_attestation_missing', 'the broker-not-principal attestation is signed by the desk lead')
    }

    return withSession(systemCtx(actor), async (tx) => {
      const parties = await sliceParties(tx, input.sliceId)
      if (!parties) throw new TransferRefusal('slice_unknown')
      setAuditTenant(parties.sellerTenantId)
      assertSliceActor(actor, parties, ['desk', 'job'], ['evidence_pack.write'])
      const s = requireSlice(await loadSliceFull(tx, input.sliceId, true), input.sliceId)
      const posted = settledByOffer(s.price_mode)
      // A desk deal's pack keeps the desk lead's press (and its two signatures): never the job's.
      if (job && !posted) throw new TransferRefusal('permission_denied', "a desk deal's proof is completed by the desk lead")
      requireState(s, ['settled'])

      // SEC-063: a sealed pack is sealed. Completing it again answers with what was sealed
      // (the 0604 trigger refuses any rewrite of a completed pack) — unless the index RETURNED
      // it (`returned_at`, market.return_evidence_pack; fix round, verifier 2 #5): then this
      // completion re-seals it once, the old seal kept in market.evidence_pack_seal.
      const sealed = await one<{ id: string; pack_sha256: string }>(
        tx,
        raw`select id, pack_sha256 from market.evidence_pack
             where slice_id = ${s.id}::uuid and completed_at is not null and returned_at is null`,
      )
      if (sealed) return ok<Out>('evidence_pack_complete', { sliceId: s.id, packId: sealed.id, packSha256: sealed.pack_sha256.trim(), isPrint: s.is_print === true })

      const items = await one<{
        consent_instrument_id: string | null
        consent_sha: string | null
        execution_confirmation_id: string | null
        execution_sha: string | null
        settlement_id: string | null
        schedule_document_id: string | null
        schedule_sha: string | null
        letter_document_id: string | null
        letter_sha: string | null
        listed_at: string | Date | null
        intake_at: string | Date
        expires_on: string | Date
        constraints: unknown
        corridor_snapshot: unknown
        corridor_reference_basis: string | null
        desk_principal: boolean
        settled_at: string | Date | null
        buyer_confirmation_id: string | null
        buyer_confirmation_sha: string | null
        commitment_check: string | null
        consent_basis: string | null
        carve_out_id: string | null
        carve_out_terms_sha: string | null
        carve_out_document_id: string | null
        carve_out_document_sha: string | null
      }>(
        tx,
        raw`select ci.id as consent_instrument_id, dci.sha256 as consent_sha,
                   ec.id as execution_confirmation_id, dec.sha256 as execution_sha,
                   st.id as settlement_id,
                   cr.slice_schedule_document_id as schedule_document_id, dsch.sha256 as schedule_sha,
                   cr.letter_document_id, dlet.sha256 as letter_sha,
                   l.listed_at, l.intake_at, l.expires_on, l.constraints, m.corridor_snapshot,
                   l.corridor_reference_basis, l.desk_principal, s.settled_at,
                   bc.document_id as buyer_confirmation_id, dbc.sha256 as buyer_confirmation_sha,
                   l.commitment_check,
                   ci.basis as consent_basis, co.id::text as carve_out_id, trim(co.terms_sha256) as carve_out_terms_sha,
                   co.signed_document_id::text as carve_out_document_id, trim(dco.sha256) as carve_out_document_sha
              from market.slice s
              join market.listing l on l.id = s.listing_id
              left join market.match m on m.slice_id = s.id
              left join market.consent_instrument ci on ci.slice_id = s.id
              left join core.document dci on dci.id = ci.document_id
              left join market.execution_confirmation ec on ec.slice_id = s.id
              left join core.document dec on dec.id = ec.document_id
              left join market.settlement st on st.slice_id = s.id
              left join lateral (select slice_schedule_document_id, letter_document_id from market.consent_request c
                                  where c.slice_id = s.id order by sent_at desc limit 1) cr on true
              left join core.document dsch on dsch.id = cr.slice_schedule_document_id
              left join core.document dlet on dlet.id = cr.letter_document_id
              -- 0606: the buyer's signed confirmation of price and units, when it gave one.
              left join market.buyer_confirmation bc on bc.slice_id = s.id and bc.state = 'confirmed'
              left join core.document dbc on dbc.id = bc.document_id
              -- 0609: a consent recorded under a standing carve-out cites the carve-out's signed document.
              left join market.carve_out_proposal co on co.id = ci.carve_out_proposal_id
              left join core.document dco on dco.id = co.signed_document_id
             where s.id = ${s.id}::uuid`,
      )
      if (!items?.consent_instrument_id) throw new TransferRefusal('consent_instrument_missing')
      if (!items.execution_confirmation_id) throw new TransferRefusal('execution_unconfirmed')
      if (!items.settlement_id) throw new TransferRefusal('settlement_missing')
      if (items.desk_principal) throw new TransferRefusal('desk_principal')

      // The broker-not-principal attestation: the desk lead's press, or — the job — the desk lead's
      // standing statement in force (refused by name when there is none; Today asks for one).
      let statement: BrokerStatement | null = null
      if (job) {
        statement = await brokerStatementInForce(tx)
        if (!statement) throw new TransferRefusal('broker_attestation_missing', 'no standing broker statement is in force; the desk lead signs one')
      }
      const attestedBy = statement ? statement.signedBy : actor.userId
      if (!attestedBy) throw new TransferRefusal('broker_attestation_missing', 'the broker-not-principal attestation names a person')

      // One schedule per side: the slice schedule sent with the consent request is the seller's.
      const sellerSchedule = items.schedule_document_id
      if (!sellerSchedule) throw new TransferRefusal('consent_request_missing', 'no slice schedule on the consent request')

      let priceDoc: string
      let priceItem: Record<string, string | boolean>
      let buyerSchedule: { id: string; sha256: string }
      let postedItems: Record<string, unknown> = {}
      if (posted) {
        // SEC2-005 for a posted offer (ADR-0015): the signed offer and the buyer's order, checked
        // against the trade, in place of two signatures after it. The settled price is cited unsigned.
        const order = await buyerOrderOf(tx, s.id)
        const offer = await namedOffer(tx, s, order?.body.offer_document?.id ?? null)
        const why = postedPriceProof({ trade: { price: s.price_per_unit, units: s.units, currency: s.settlement_currency }, order, offer })
        if (why || !order || !offer) throw new TransferRefusal('posted_price_unproven', why ?? 'the price is not proven')
        const price = await ensurePostedSettledPrice(tx, s, actor)
        priceDoc = price.documentId
        priceItem = { id: price.documentId, sha256: price.sha256, signed: false }
        // The buyer's own record of the trade is its order.
        buyerSchedule = { id: order.id, sha256: order.sha256 }
        postedItems = {
          price_basis: 'posted_offer',
          offer_document: { id: offer.id, sha256: offer.sha256, ask: offer.ask ?? '' },
          buyer_order: { id: order.id, sha256: order.sha256 },
          commitment_verified: items.commitment_check !== 'auto',
          ...(statement
            ? {
                standing_statement: {
                  id: statement.id,
                  sha256: statement.sha256,
                  signed_by: statement.signedBy,
                  signed_at: statement.signedAt,
                  valid_until: statement.validUntil,
                },
              }
            : {}),
        }
      } else {
        // The settled price, signed by BOTH parties (20 §9) — never assumed.
        const { documentId, envelopeId, signers } = await ensureSettledPriceEnvelope(tx, s, actor)
        const a = await adapters()
        const env = await a.esign.status(envelopeId)
        if (env.state !== 'countersigned') throw new TransferRefusal('settled_price_unsigned', `envelope ${env.state}`)
        // SEC2-005: the state is the vendor's word; the evidence is the clicks. One named signer and
        // one named countersigner, and a signature row from every person named, in their own role.
        const signedAsNamed = (p: { userId: string; role: 'signer' | 'countersigner' }) =>
          env.signatures.some((g) => g.userId === p.userId && g.role === p.role)
        const bothNamed = signers.some((x) => x.role === 'signer') && signers.some((x) => x.role === 'countersigner')
        if (!bothNamed || !signers.every(signedAsNamed)) {
          throw new TransferRefusal('settled_price_unsigned', 'a person named on the settled price has not signed it')
        }
        priceDoc = documentId
        priceItem = { id: documentId, countersignature_ref: env.countersignatureRef ?? '' }
        // The buyer's schedule is the seller's, countersigned, recorded against the buyer.
        buyerSchedule = await recordDocument(tx, {
          tenantId: s.buyer_tenant_id,
          kind: 'slice_schedule_buyer',
          uploadedBy: actor.userId,
          body: { slice_id: s.id, schedule_sha256: items.schedule_sha ?? '', countersigned_envelope: envelopeId },
        })
      }

      const settledAt = toIso(items.settled_at) ?? clock().iso()
      const hours = hoursToClose(toIso(items.intake_at) as string, settledAt)
      const remainingDays = Math.max(0, Math.round((Date.parse(`${String(toIso(items.expires_on)).slice(0, 10)}T00:00:00Z`) - Date.parse(settledAt)) / 86_400_000))
      const bucket = tenorBucket(remainingDays)

      const manifest = {
        slice_id: s.id,
        // SEC-006/SEC-063: the letter the provider consented to is part of what is sealed.
        consent_letter: { id: items.letter_document_id ?? '', sha256: (items.letter_sha ?? '').trim() },
        seller_schedule: { id: sellerSchedule, sha256: items.schedule_sha ?? '' },
        buyer_schedule: { id: buyerSchedule.id, sha256: buyerSchedule.sha256 },
        consent_instrument: { id: items.consent_instrument_id, sha256: items.consent_sha ?? '' },
        execution_confirmation: { id: items.execution_confirmation_id, sha256: items.execution_sha ?? '' },
        settlement: items.settlement_id,
        settled_price: priceItem,
        // Founder decision 4: the buyer's signed confirmation, when it gave one. Absent otherwise,
        // so every pack without one hashes exactly as it did before 0606.
        ...(items.buyer_confirmation_id
          ? { buyer_confirmation: { id: items.buyer_confirmation_id, sha256: (items.buyer_confirmation_sha ?? '').trim() } }
          : {}),
        units: s.units,
        unit: s.listing_unit,
        instrument: s.instrument,
        remaining_term_bucket: bucket,
        ubo_overlap: s.ubo_overlap === true,
        broker_not_principal_attested_by: attestedBy,
        // Posted offers only (absent on a desk deal, whose manifest hashes exactly as before).
        ...postedItems,
        // Round 4 · Part 2 (0609): a consent that stands under the provider's standing carve-out
        // cites the carve-out — its signed document and the terms it signed. Absent on a consent
        // answered per transaction, so every such pack hashes exactly as it did.
        ...(items.consent_basis === 'standing_carve_out' && items.carve_out_id
          ? {
              consent_basis: 'standing_carve_out',
              standing_carve_out: {
                id: items.carve_out_id,
                terms_sha256: items.carve_out_terms_sha ?? '',
                signed_document: { id: items.carve_out_document_id ?? '', sha256: items.carve_out_document_sha ?? '' },
              },
            }
          : {}),
      }
      const packSha = sha256Hex(canonicalJson(manifest))

      await rows(
        tx,
        raw`insert into market.evidence_pack (tenant_id, buyer_tenant_id, listing_id, slice_id)
            values (${s.seller_tenant_id}::uuid, ${s.buyer_tenant_id}::uuid, ${s.listing_id}::uuid, ${s.id}::uuid)
            on conflict (slice_id) do nothing`,
      )
      const pack = await one<{ id: string; complete: boolean }>(
        tx,
        raw`update market.evidence_pack set
              seller_schedule_document_id = ${sellerSchedule}::uuid,
              buyer_schedule_document_id = ${buyerSchedule.id}::uuid,
              consent_instrument_id = ${items.consent_instrument_id}::uuid,
              execution_confirmation_id = ${items.execution_confirmation_id}::uuid,
              settlement_id = ${items.settlement_id}::uuid,
              settled_price_document_id = ${priceDoc}::uuid,
              units = ${s.units}::numeric, unit = ${s.listing_unit}, instrument = ${s.instrument}::market.instrument_kind,
              constraints = ${JSON.stringify(items.constraints ?? {})}::jsonb,
              remaining_term_bucket = ${bucket},
              corridor_at_match = ${JSON.stringify(items.corridor_snapshot ?? {})}::jsonb,
              reference_basis = ${JSON.stringify({ corridor_reference_basis: items.corridor_reference_basis })}::jsonb,
              hours_to_close = ${String(Math.round(hours * 100) / 100)}::numeric,
              ubo_overlap_result = ${s.ubo_overlap === true},
              broker_not_principal_attested_by = ${attestedBy}::uuid,
              broker_not_principal_attested_at = ${statement ? raw`${statement.signedAt}::timestamptz` : raw`ops.now()`},
              pack_sha256 = ${packSha},
              manifest = ${JSON.stringify(manifest)}::jsonb,
              completed_at = ops.now(),
              returned_at = null
            where slice_id = ${s.id}::uuid
            returning id, complete`,
      )
      if (!pack?.complete) throw new TransferRefusal('evidence_pack_incomplete')
      await rows(tx, raw`update market.listing set evidence_pack_id = ${pack.id}::uuid where id = ${s.listing_id}::uuid`)
      return ok<Out>('evidence_pack_complete', { sliceId: s.id, packId: pack.id, packSha256: packSha, isPrint: s.is_print === true })
    })
  })
}

/**
 * ADR-03. The index administrator accepts the pack: `market.print()` runs as `app_index`,
 * inserts the `market_reference` (`desk_brokered`, or `venue_print` for Mode 3), and moves
 * the slice to `printed` through the transition trigger. The audit rows `print.enter` and
 * `barrier_read` go on the index administrator's chain.
 */
export async function enterPrint(input: { sliceId: string }, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'print.enter', actor, resource: `slice:${input.sliceId}` }, async ({ sink }) => {
    if (!actorCan(actor, 'slice.transition.printed') || actor.role !== 'index_admin' || actor.orgType !== 'benchmark_admin') {
      throw new TransferRefusal('actor_not_index_admin')
    }
    const ctx = indexCtx(actor)
    const result = await withIndex({ userId: actor.userId, role: actor.role }, async (tx) => {
      const view = await one<{ state: string; evidence_complete: boolean | null; is_print: boolean | null }>(
        tx,
        raw`select state::text as state, evidence_complete, is_print from market.v_slice_for_index where slice_id = ${input.sliceId}::uuid`,
      )
      if (!view) throw new TransferRefusal('not_settled', 'the slice is not settled (market.v_slice_for_index)')
      if (view.state === 'printed') {
        const ref = await one<{ id: string }>(tx, raw`select id from index.market_reference where slice_id = ${input.sliceId}::uuid and is_print limit 1`)
        return { reference: ref?.id ?? null, replay: true }
      }
      if (!view.evidence_complete) throw new TransferRefusal('evidence_pack_incomplete')
      // Fix round: a pack the index returned to the desk is not printed until it is re-sealed.
      const returned = await one<{ hit: boolean }>(
        tx,
        raw`select exists (select 1 from market.evidence_pack where slice_id = ${input.sliceId}::uuid and returned_at is not null) as hit`,
      )
      if (returned?.hit) throw new TransferRefusal('evidence_pack_incomplete', 'the pack was returned to the desk and is not sealed again yet')
      const moved = await transition('slice', input.sliceId, 'printed', { ...ctx, tenantId: actor.tenantId }, { tx, auditSink: sink, skipRepoll: true })
      if (!moved.ok) throw new TransferRefusal(moved.reasonCode, moved.detail)
      const ref = await one<{ id: string; basis: string }>(
        tx,
        raw`select id, basis::text as basis from index.market_reference where slice_id = ${input.sliceId}::uuid and is_print limit 1`,
      )
      return { reference: ref?.id ?? null, replay: false }
    })
    await writeAudit({
      tenantId: actor.tenantId,
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'barrier_read',
      resource: `slice:${input.sliceId}`,
      ip: actor.ip ?? null,
      meta: { via: 'market.v_slice_for_index', purpose: 'print.enter' },
    })
    return ok<Out>(result.replay ? 'already_printed' : 'printed', { sliceId: input.sliceId, marketReferenceId: result.reference })
  })
}
