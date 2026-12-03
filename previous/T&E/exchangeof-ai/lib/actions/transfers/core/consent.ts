/* Consent and funding. 19 §5 (the consent authority register; verbal comfort is not
   consent), 20 §3 (consent_requested → consented | refused; days_to_consent), 20 §8 A1
   (re-poll at consent request) and A2 (authority second factor), ADR-04 (funding on
   consent, in the same transaction), 08 §6 (24h first-payout hold), 03 §5 (28 days).

   `recordProviderResponse` with `consented` is two database transactions with the processor between them
   (Round 4 · Part 3, deviation 4 — every money call is an intent row first; ./processor.ts):

       transaction 1   consent_request → consented
                       consent_instrument (the DB trigger checks the signer is on the register, active,
                                           verified before receipt)
                       fundOnConsent: the route (lib/transfers/processor-route.ts; a negative price swaps
                                      payer and payee FIRST), who each side is at that processor, and the
                                      collect INTENT (`market.processor_operation`); funding_pending = true
       after commit    Payments.collect, by the intent's idempotency key (`collect:<slice>:<attempt>`)
       transaction 2   completeCollect: settlement (route, payee account, funds_collected_at, the
                       destination's first-payout hold) · payment_event(collect) · ledger collect entry ·
                       funding_pending = false · slice → consented (the 0606 guard checks the instrument AND
                       the collection) · the intent completed

   The consent therefore stands whatever the money does. A collection that FAILS completes its intent and
   leaves the slice at `consent_requested` with `funding_pending = true` and a buyer-facing retry
   (`retryFunding`, a new attempt); one that is PENDING (3-D Secure, processing) leaves it there until the
   processor answers — `processor_sync` and the processor's webhooks re-ask it and complete the intent; one
   that SUCCEEDS but whose completion did not commit is completed the same way, never collected twice (the
   processor sees the same key). Money that arrives for a slice that has meanwhile ended goes straight back
   (`late_refund`). The refusal path writes a written-refusal document and moves to `refused`; no fee is due
   and nothing was collected.

   TWO PEOPLE AND BOUND DOCUMENTS (SECURITY-R1 SEC-006, SEC-020; 0604):
     · a document handed to a step is evidence for THIS slice only (`requireBoundDocument`):
       the letter, the schedule, the consent instrument, the written refusal;
     · the desk recording a consent on the provider's behalf attaches the provider's written
       document (`consent_needs_document`), and nobody records the consent to a request they
       sent themselves (`second_person_required`) — `market.consent_request.sent_by` and
       `consent_instrument.recorded_by` are stamped by the database from the session, and a
       trigger holds the same line;
     · a recorded consent instrument embeds the letter's and the schedule's sha256;
     · the slice schedule no longer carries either tenant id (SEC-020): the counterparty is
       not named to the seller before the reveal.
   SEC-001: `fundOnConsent` collects nothing while either party is suspended or under an
   undisposed sanctions hit (`party_suspended`).

   POSTED OFFERS BY DEFAULT (Round 3 · Stage 5, founder 9 Oct 2026; ADR-0015). On a posted offer
   the buyer's Buy sends the letter: `askProviderAfterLift` runs after the lift commits, with the
   BUYER as the named sender (`sendConsentRequest` admits the `buyer` relation for posted slices
   only), to the provider's single active verified authority — instrument-specific first, then
   provider-wide. Nobody on the register leaves the slice at `matched` (Desk › Today's `no_person`);
   a failed send never fails the buy (logged and audited; the desk sees the `letter` step).

   A STANDING CARVE-OUT STANDS AS CONSENT (Round 4 · Part 2, L-TRANSFERS; 0609; 19 §3 Phase B).
   When the provider SIGNED a standing carve-out for the slice's class, the desk APPLIED it (the
   instrument rule reads `consent_status = 'standing'`), it is marked as the consent record, its
   signer is still on the register and this quarter's total under it plus this slice stays within
   its cap in its own currency (`market.carve_out_covers`, asked again by the 0609 trigger), the
   slice is consented IN THE SAME TRANSACTION as the request:

       consent_request (sent, then consented at once)
       consent_instrument  basis 'standing_carve_out', the carve-out named, recorded_by = the
                           person who signed the carve-out (stamped by the trigger, never the
                           session's user), per_transaction false
       fundOnConsent       exactly as an answered letter
       slice → consented

   The letter is recorded as a NOTICE ("Consent to this transfer is recorded under the standing
   carve-out you signed on {date}. No answer is needed. If this transfer is outside it, tell T&E."),
   the authority gets `consent.recorded_by_carve_out` instead of `consent.request`, and the audit
   chain gets `transfers.consent.recorded {basis, proposal_id, terms_sha256, quarter_used}`. A
   carve-out on file that does not cover the slice is still named on today's letter, and the
   operation's own `consent.request` row says why it did not (`carveOut`, `carveOutReason`). */
import { createHash } from 'node:crypto'

import { dec, type Decimal } from '@/domain/decimal'
import { payoutDeadline } from '@/domain/lifecycle'
import { adapters } from '@/adapters'
import { withSession } from '@/lib/db/withSession'
import { clock } from '@/lib/clock'
import { date as fmtDate } from '@/lib/fmt/fmt-v0'
import { log } from '@/lib/log'
import { noticePaymentAction } from '@/lib/payments/action'
import { writeAudit } from '@/lib/queries/auth/audit'
import { collectPosting, postJournal } from '@/lib/ledger'
import { transition } from '@/lib/actions/lifecycle/transition'
import type { AuditIntentLike } from '@/lib/actions/lifecycle/types'
import { one, raw, rows, toIso, toIsoDate, type Tx } from '@/lib/queries/transfers/sql'
import { assertSliceActor, sliceParties, systemCtx, type Actor } from '../actor'
import { operation } from '../run'
import { ok, TransferRefusal, type TransferState } from '../state'
import { requireBuyerConfirmed } from './buyer-confirmation'
import { bookOfCurrency, IYZICO_FX_SETTLEMENT_CONFIRMED, routeTrade, type RoutedProcessor } from '@/lib/transfers/processor-route'
import { EVIDENCE_KIND, loadSliceFull, money6, mustTransition, recordDocument, requireBoundDocument, requireSlice, requireState, usdReference, type SliceFull } from './common'
import {
  callOperation, loadOperation, markCompleted, paymentsOnMock, resolvePayee, resolvePayer, writeIntent,
  type AdoptSpec, type CollectRequest, type PayeeResolution, type PayerResolution, type RefundRequest,
} from './processor'

type Out = Record<string, string | number | boolean | null>

export interface SendConsentRequestInput {
  sliceId: string
  authorityId: string
  letterDocId?: string | null
  scheduleDocId?: string | null
  channel?: string
}

export async function sendConsentRequest(input: SendConsentRequestInput, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'consent.request', actor, resource: `slice:${input.sliceId}` }, async ({ sink, setAuditTenant, note }) => {
    const ctx = systemCtx(actor)
    const sent = await withSession(ctx, async (tx) => {
      const parties = await sliceParties(tx, input.sliceId)
      if (!parties) throw new TransferRefusal('slice_unknown')
      setAuditTenant(parties.sellerTenantId)
      const s = requireSlice(await loadSliceFull(tx, input.sliceId, true), input.sliceId)
      // Who sends the letter (0604: a NAMED sender, stamped from the session): the desk, for every
      // deal; and on a posted offer the BUYER, inside its own Buy (Round 3 · Stage 5; ADR-0015) —
      // `quote.accept` is the buy verb, and the relationship check holds it to the slice's buyer.
      const posted = consentSentByBuyer(s.price_mode)
      assertSliceActor(
        actor,
        parties,
        posted ? ['desk', 'buyer'] : ['desk'],
        posted ? ['desk.consent_request.create', 'slice.transition.consent_requested', 'quote.accept'] : ['desk.consent_request.create', 'slice.transition.consent_requested'],
      )
      requireState(s, ['matched'])
      // Founder decision 4 (0606): a buyer that asked to confirm price and units first is waited
      // for — no letter, no mail — until it has (the trigger and the guard hold the same line).
      await requireBuyerConfirmed(tx, s.id)

      const authority = await one<{ id: string; email: string | null; person_name: string; locale: string | null; active: boolean; verified: boolean; provider: string }>(
        tx,
        raw`select a.id, a.email, a.person_name, u.locale, a.active, a.verified_at is not null as verified, a.provider::text as provider
              from market.consent_authority a left join auth."user" u on u.id = a.provider_user_id
             where a.id = ${input.authorityId}::uuid`,
      )
      if (!authority || !authority.active || !authority.verified) throw new TransferRefusal('authority_not_on_register')
      if (authority.provider !== s.provider) throw new TransferRefusal('authority_not_on_register', 'the authority is not the slice provider’s')

      // A document the desk hands over is evidence for this slice only (SEC-006).
      if (input.scheduleDocId) {
        await requireBoundDocument(tx, input.scheduleDocId, { kind: EVIDENCE_KIND.schedule, tenantId: s.seller_tenant_id, sliceId: s.id })
      }
      if (input.letterDocId) {
        await requireBoundDocument(tx, input.letterDocId, { kind: EVIDENCE_KIND.letter, tenantId: s.seller_tenant_id, sliceId: s.id })
      }

      // The slice schedule is an evidence-pack item (20 §9); when the desk did not upload
      // one, the schedule is recorded from the match itself. It sits in the SELLER's inbox
      // from consent_requested on, so it names neither tenant (SEC-020): the buyer is not
      // the seller's to know before the reveal, whatever the provider answers.
      const schedule =
        input.scheduleDocId ??
        (
          await recordDocument(tx, {
            tenantId: s.seller_tenant_id,
            kind: EVIDENCE_KIND.schedule,
            uploadedBy: actor.userId,
            body: {
              slice_id: s.id,
              instrument: s.instrument,
              units: s.units,
              unit: s.listing_unit,
              price_per_unit: s.price_per_unit,
              currency: s.settlement_currency,
            },
          })
        ).id

      // A standing carve-out the provider signed for this class (19 §3). When one COVERS the slice
      // (0609 `market.carve_out_covers`; Round 4 · Part 2) the consent is recorded under it in this
      // transaction and the letter becomes a notice; otherwise the newest one on file is named on
      // the letter, which still asks per transaction, and the audit row says why it did not cover.
      // A letter the desk uploaded itself asks, whatever is on file.
      const coverage = input.letterDocId ? null : await carveOutCoverage(tx, s.id, s.provider, s.instrument)
      const covering = coverage?.covered ? coverage : null
      const carveOut = covering ? covering.carveOut : await standingCarveOutFor(tx, s.provider, s.instrument)
      if (coverage && !coverage.covered) note({ carveOut: 'not_covering', carveOutReason: coverage.reason, carveOutProposalId: coverage.carveOut.id })

      // The letter (19 §5): names both parties, the slice and its term, and says T&E is the
      // broker and not a principal (Invariant 10). Recorded from the match when the desk did
      // not upload its own, so every request carries a hashed letter. Under a covering carve-out
      // it is the NOTICE of the consent recorded under it.
      const letter =
        input.letterDocId ??
        (
          await recordDocument(tx, {
            tenantId: s.seller_tenant_id,
            kind: EVIDENCE_KIND.letter,
            uploadedBy: actor.userId,
            body: {
              slice_id: s.id,
              to_authority: authority.person_name,
              provider: s.provider,
              seller: s.seller_name,
              buyer: s.buyer_name,
              instrument: s.instrument,
              units: s.units,
              unit: s.listing_unit,
              expires_on: toIsoDate(s.expires_on),
              transfer_by: toIsoDate(s.transfer_by),
              per_transaction: covering === null,
              broker_not_principal: 'T&E is broker and not principal to this transfer.',
              // Present only when one is on file, so every letter without one hashes as before.
              ...(covering
                ? {
                    consent_basis: 'standing_carve_out',
                    notice: carveOutNoticeText(covering.carveOut.signedAt),
                    standing_carve_out: {
                      proposal_id: covering.carveOut.id,
                      class: covering.carveOut.class,
                      signed_at: covering.carveOut.signedAt,
                      terms_sha256: covering.carveOut.termsSha256,
                      signed_document_id: covering.carveOut.signedDocumentId,
                      applied: true,
                    },
                  }
                : carveOut
                  ? {
                      standing_carve_out: {
                        note: 'A standing carve-out for this class is on file. This letter still asks for consent to this transfer.',
                        proposal_id: carveOut.id,
                        class: carveOut.class,
                        signed_at: carveOut.signedAt,
                        terms_sha256: carveOut.termsSha256,
                        applied: carveOut.applied,
                      },
                    }
                  : {}),
            },
          })
        ).id

      await rows(
        tx,
        raw`insert into market.consent_request (tenant_id, listing_id, slice_id, authority_id, sent_at, channel,
                                                letter_document_id, slice_schedule_document_id, state)
            values (${s.seller_tenant_id}::uuid, ${s.listing_id}::uuid, ${s.id}::uuid, ${authority.id}::uuid, ops.now(),
                    ${input.channel ?? 'email'}, ${letter}::uuid, ${schedule}::uuid, 'sent')`,
      )
      const moved = await transition('slice', s.id, 'consent_requested', ctx, { tx, auditSink: sink })
      mustTransition(moved)
      if (!covering) return { s, authority, carveOut: carveOut !== null, recorded: null }

      // 0609: the consent stands under the carve-out — recorded now, in this transaction.
      const recorded = await recordCarveOutConsent(tx, s, covering, { letterDocId: letter, scheduleDocId: schedule }, actor, sink)
      return {
        s,
        authority,
        carveOut: true,
        recorded: { ...recorded, signedAt: covering.carveOut.signedAt, providerName: covering.carveOut.providerName, termsSha256: covering.carveOut.termsSha256 },
      }
    })

    // The money after the commit (deviation 4), then the consent's own audit row with what the money did.
    let money: TransferState<Out> | null = null
    if (sent.recorded) {
      money = await fundingState(sent.s.id, sent.recorded.funded, actor, sink)
      sink.push({
        tenantId: sent.s.seller_tenant_id,
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'transfers.consent.recorded',
        resource: `slice:${sent.s.id}`,
        ip: actor.ip ?? null,
        meta: {
          basis: 'standing_carve_out',
          proposal_id: sent.recorded.proposalId,
          terms_sha256: sent.recorded.termsSha256,
          quarter_used: sent.recorded.quarterUsed,
          currency: sent.recorded.currency,
          outcome: money.status === 'ok' && money.code === 'consented' ? 'consented' : 'funding_pending',
        },
      })
    }

    // The letter goes out after the commit: an email about a request that rolled back is
    // a fabricated request. Under a covering carve-out the authority is TOLD, not asked.
    const a = await adapters()
    if (sent.authority.email) {
      const locale = sent.authority.locale === 'tr' ? 'tr' : 'en'
      if (sent.recorded) {
        await a.mailer.send({
          to: sent.authority.email,
          template: 'consent.recorded_by_carve_out',
          locale,
          vars: {
            sliceRef: sent.s.id,
            providerName: sent.recorded.providerName,
            signedOn: sent.recorded.signedAt ? fmtDate(sent.recorded.signedAt) : '',
            instrument: sent.s.instrument,
            units: sent.s.units,
          },
          idempotencyKey: `consent.recorded_by_carve_out:${sent.s.id}`,
        })
      } else {
        await a.mailer.send({
          to: sent.authority.email,
          template: 'consent.request',
          locale,
          vars: {
            sliceRef: sent.s.id,
            buyerName: sent.s.buyer_name,
            sellerName: sent.s.seller_name,
            instrument: sent.s.instrument,
            units: sent.s.units,
          },
          idempotencyKey: `consent.request:${sent.s.id}`,
        })
      }
    }
    if (sent.recorded && money) {
      const data = money.status === 'ok' ? (money.data as Out) : {}
      const consented = money.status === 'ok' && money.code === 'consented'
      return ok<Out>(consented ? 'consented' : 'funding_pending', {
        sliceId: sent.s.id,
        authorityId: sent.authority.id,
        standingCarveOut: true,
        basis: 'standing_carve_out',
        carveOutProposalId: sent.recorded.proposalId,
        quarterUsed: sent.recorded.quarterUsed,
        ...(consented ? { settlementId: data.settlementId ?? null, payoutDeadline: data.payoutDeadline ?? null } : { reason: data.reason ?? null }),
      })
    }
    return ok<Out>('consent_requested', { sliceId: sent.s.id, authorityId: sent.authority.id, standingCarveOut: sent.carveOut })
  })
}

/* ── a standing carve-out stands as consent (Round 4 · Part 2; 0609) ─────────────────────── */

/** The notice a covered slice's letter carries, in the words the provider reads on its request
 *  (`transfers.consent.carveOutNotice`, EN, with the signing date as `YYYY-MM-DD`). */
export function carveOutNoticeText(signedAt: string | null): string {
  const on = signedAt ? signedAt.slice(0, 10) : 'the date on the carve-out'
  return `Consent to this transfer is recorded under the standing carve-out you signed on ${on}. No answer is needed. If this transfer is outside it, tell T&E.`
}

/** Why a carve-out does not cover a slice — `market.carve_out_gap`'s codes, as data. */
export const CARVE_OUT_GAPS = [
  'proposal_unknown', 'slice_unknown', 'not_signed', 'not_applied', 'not_a_consent_record', 'provider_mismatch',
  'instrument_mismatch', 'rule_not_standing', 'signer_off_register', 'no_cap', 'currency_mismatch', 'no_price', 'cap_exceeded',
] as const
export type CarveOutGap = (typeof CARVE_OUT_GAPS)[number]

export interface CoveringCarveOut extends StandingCarveOut {
  signedByUserId: string
  signedDocumentId: string
  signedDocumentSha256: string | null
  providerName: string
  capPerQuarter: string
  capCurrency: string
}

export type CarveOutCoverage =
  | { covered: true; carveOut: CoveringCarveOut; authorityId: string }
  | { covered: false; carveOut: StandingCarveOut; reason: CarveOutGap | string }

/** Does a standing carve-out the provider signed cover this slice (0609)? Every signed one for
 *  the provider and instrument (instrument-specific first, newest first), asked of the database
 *  one by one; the first that covers wins. None on file is null; none covering names the first
 *  on file and why it does not. The answer is advisory here — the 0609 trigger asks
 *  `market.carve_out_covers` again, under the carve-out's lock, at the insert. */
export async function carveOutCoverage(tx: Tx, sliceId: string, provider: string, instrument: string): Promise<CarveOutCoverage | null> {
  const candidates = await rows<{
    id: string; class: string; signed_at: string | Date | null; terms_sha256: string | null; applied: boolean
    signed_by_user_id: string | null; signed_document_id: string | null; signed_document_sha: string | null; provider_name: string | null
    cap_per_quarter: string | null; cap_currency: string | null; authority_id: string | null
  }>(
    tx,
    raw`select p.id::text as id, p.class, p.signed_at, trim(p.terms_sha256) as terms_sha256, p.applied_at is not null as applied,
               p.signed_by_user_id::text as signed_by_user_id, p.signed_document_id::text as signed_document_id,
               trim(d.sha256) as signed_document_sha, t.display_name as provider_name,
               p.cap_per_quarter::text as cap_per_quarter, trim(p.cap_currency) as cap_currency,
               (select a.id::text from market.consent_authority a
                 where a.provider = p.provider and a.provider_user_id = p.signed_by_user_id and a.active and a.verified_at is not null
                   and (a.instrument is null or a.instrument = ${instrument}::market.instrument_kind)
                 order by (a.instrument is not null) desc, a.id limit 1) as authority_id
          from market.carve_out_proposal p
          left join core.document d on d.id = p.signed_document_id
          left join core.tenant t on t.id = p.proposed_by_tenant_id
         where p.provider = ${provider}::register.provider_kind
           and (p.instrument is null or p.instrument = ${instrument}::market.instrument_kind)
           and p.signed_at is not null
         order by (p.instrument is not null) desc, p.signed_at desc, p.id`,
  )
  if (candidates.length === 0) return null
  const base = (r: (typeof candidates)[number]): StandingCarveOut => ({
    id: r.id, class: r.class, signedAt: toIso(r.signed_at), termsSha256: r.terms_sha256, applied: r.applied,
  })
  // Most slices have no carve-out on file: the database is asked about coverage only when one is.
  const gaps: (string | null)[] = []
  for (const r of candidates) {
    const asked = await one<{ gap: string | null }>(tx, raw`select market.carve_out_gap(${sliceId}::uuid, ${r.id}::uuid) as gap`)
    const gap = asked ? asked.gap : 'proposal_unknown'
    gaps.push(gap)
    if (gap !== null || !r.authority_id || !r.signed_by_user_id || !r.signed_document_id || !r.cap_per_quarter || !r.cap_currency) continue
    return {
      covered: true,
      authorityId: r.authority_id,
      carveOut: {
        ...base(r),
        signedByUserId: r.signed_by_user_id,
        signedDocumentId: r.signed_document_id,
        signedDocumentSha256: r.signed_document_sha,
        providerName: r.provider_name ?? provider,
        capPerQuarter: r.cap_per_quarter,
        capCurrency: r.cap_currency,
      },
    }
  }
  return { covered: false, carveOut: base(candidates[0]), reason: gaps[0] ?? 'signer_off_register' }
}

type CarveOutRecorded = {
  proposalId: string
  instrumentId: string
  quarterUsed: string
  currency: string
  /** The money asked for in the same transaction (deviation 4: collected after the commit). */
  funded: FundRequest
}

/** Inside `sendConsentRequest`'s transaction, after the request row and the move to
 *  `consent_requested`: the consent recorded under the covering carve-out (0609), funded on
 *  consent exactly as an answered letter (ADR-04), the slice moved to `consented`. */
async function recordCarveOutConsent(
  tx: Tx,
  s: SliceFull,
  covering: Extract<CarveOutCoverage, { covered: true }>,
  docs: { letterDocId: string; scheduleDocId: string },
  actor: Actor,
  sink: AuditIntentLike[],
): Promise<CarveOutRecorded> {
  const cr = await one<{ id: string; letter_sha: string | null; schedule_sha: string | null }>(
    tx,
    raw`select cr.id, ld.sha256 as letter_sha, sd.sha256 as schedule_sha
          from market.consent_request cr
          left join core.document ld on ld.id = cr.letter_document_id
          left join core.document sd on sd.id = cr.slice_schedule_document_id
         where cr.slice_id = ${s.id}::uuid and cr.letter_document_id = ${docs.letterDocId}::uuid
         order by cr.sent_at desc limit 1 for update of cr`,
  )
  if (!cr) throw new TransferRefusal('consent_request_missing')
  const c = covering.carveOut
  // The consent record names the carve-out's own signed document and terms, and the notice and
  // schedule it stands on — what the evidence pack cites (core/evidence.ts).
  const doc = await recordDocument(tx, {
    tenantId: s.seller_tenant_id,
    kind: EVIDENCE_KIND.consent,
    uploadedBy: actor.userId,
    body: {
      slice_id: s.id,
      consent_request_id: cr.id,
      authority_id: covering.authorityId,
      per_transaction: false,
      basis: 'standing_carve_out',
      standing_carve_out: {
        proposal_id: c.id,
        class: c.class,
        terms_sha256: c.termsSha256 ?? '',
        signed_document_id: c.signedDocumentId,
        signed_document_sha256: c.signedDocumentSha256 ?? '',
        signed_by: c.signedByUserId,
        signed_at: c.signedAt,
        cap_per_quarter: c.capPerQuarter,
        cap_currency: c.capCurrency,
      },
      letter_sha256: (cr.letter_sha ?? '').trim(),
      schedule_sha256: (cr.schedule_sha ?? '').trim(),
      recorded_by: 'standing_carve_out',
      at: clock().iso(),
    },
  })
  await rows(tx, raw`update market.consent_request set state = 'consented', responded_at = ops.now() where id = ${cr.id}::uuid`)
  // The trigger asks market.carve_out_covers again under the carve-out's lock, stamps the signer
  // as `recorded_by` and holds recorder ≠ sender (0609 §3).
  const instrument = await one<{ id: string }>(
    tx,
    raw`insert into market.consent_instrument (tenant_id, listing_id, slice_id, consent_request_id, signed_by_authority_id,
                                               received_at, document_id, per_transaction, basis, carve_out_proposal_id, carve_out_ref)
        values (${s.seller_tenant_id}::uuid, ${s.listing_id}::uuid, ${s.id}::uuid, ${cr.id}::uuid, ${covering.authorityId}::uuid,
                ops.now(), ${doc.id}::uuid, false, 'standing_carve_out', ${c.id}::uuid, ${c.termsSha256})
        returning id`,
  )
  if (!instrument) throw new Error('consent_instrument insert returned nothing')
  // What this quarter now holds under the carve-out, this slice included (the audit row's figure).
  const used = await one<{ used: string }>(
    tx,
    raw`select coalesce(sum(abs(m.price_per_unit * sl.units)), 0)::numeric(20,6)::text as used
          from market.consent_instrument ci
          join market.slice sl on sl.id = ci.slice_id
          join market.listing l on l.id = sl.listing_id
          join market.match m on m.slice_id = sl.id
         where ci.carve_out_proposal_id = ${c.id}::uuid and ci.basis = 'standing_carve_out'
           and btrim(l.settlement_currency) = ${c.capCurrency}
           and ci.received_at >= date_trunc('quarter', ops.now() at time zone 'UTC') at time zone 'UTC'
           and ci.received_at < (date_trunc('quarter', ops.now() at time zone 'UTC') + interval '3 months') at time zone 'UTC'`,
  )
  const recorded = { proposalId: c.id, instrumentId: instrument.id, quarterUsed: used?.used ?? '0', currency: c.capCurrency }

  // ADR-04 with deviation 4: the consent stands; the money is asked for here and collected after the commit.
  void sink
  const funded = await fundOnConsent(tx, s, actor)
  if (!(funded.ok && funded.funded)) await rows(tx, raw`update market.slice set funding_pending = true where id = ${s.id}::uuid`)
  return { ...recorded, funded }
}

/* ── the lift → letter chain (Round 3 · Stage 5; ADR-0015) ─────────────────────────────── */

/** On a posted offer the buyer's own request sends the letter (0604 needs a named sender, so no
 *  background job ever does); every other mode's letter is the desk's. */
export function consentSentByBuyer(priceMode: string | null | undefined): boolean {
  return priceMode === 'posted'
}

export interface StandingCarveOut {
  id: string
  class: string
  signedAt: string | null
  termsSha256: string | null
  /** The desk applied it to `market.instrument_rule.consent_status` (19 §3). */
  applied: boolean
}

/** The standing carve-out the provider SIGNED for this class (19 §3; 0800/0803), instrument-
 *  specific before provider-wide, newest first — or null. Read as the broker. It is named on the
 *  letter and is NOT consent this round: the per-transaction letter is still sent and answered.
 *  (Kept here rather than in lib/actions/provider/carve-outs.ts: that file is "use server", where
 *  every exported async function is a Server Action endpoint with a registry row.) */
export async function standingCarveOutFor(tx: Tx, provider: string, instrument: string): Promise<StandingCarveOut | null> {
  const row = await one<{ id: string; class: string; signed_at: string | Date | null; terms_sha256: string | null; applied: boolean }>(
    tx,
    raw`select p.id::text as id, p.class, p.signed_at, trim(p.terms_sha256) as terms_sha256, p.applied_at is not null as applied
          from market.carve_out_proposal p
         where p.provider = ${provider}::register.provider_kind
           and (p.instrument is null or p.instrument = ${instrument}::market.instrument_kind)
           and p.signed_at is not null
         order by (p.instrument is not null) desc, p.signed_at desc, p.id
         limit 1`,
  )
  if (!row) return null
  return { id: row.id, class: row.class, signedAt: toIso(row.signed_at), termsSha256: row.terms_sha256, applied: row.applied }
}

export type AuthorityChoice =
  | { kind: 'one'; id: string; scope: 'instrument' | 'provider' }
  | { kind: 'none' }
  /** More than one person could be written to: the desk chooses, the slice waits at `matched`. */
  | { kind: 'ambiguous'; count: number; scope: 'instrument' | 'provider' }

/** Pure: the one authority a lift's letter goes to, from the active verified authorities of the
 *  slice's provider — instrument-specific first, then provider-wide (19 §5). Exactly one at the
 *  first scope that has any; more than one there is the desk's choice, never a guess. */
export function chooseAuthority(candidates: readonly { id: string; instrument: string | null }[], instrument: string): AuthorityChoice {
  const specific = candidates.filter((c) => c.instrument === instrument)
  if (specific.length === 1) return { kind: 'one', id: specific[0].id, scope: 'instrument' }
  if (specific.length > 1) return { kind: 'ambiguous', count: specific.length, scope: 'instrument' }
  const wide = candidates.filter((c) => c.instrument === null)
  if (wide.length === 1) return { kind: 'one', id: wide[0].id, scope: 'provider' }
  if (wide.length > 1) return { kind: 'ambiguous', count: wide.length, scope: 'provider' }
  return { kind: 'none' }
}

/** The register's answer for a provider and instrument (active, verified — 19 §5), as the broker. */
export async function consentAuthorityFor(tx: Tx, provider: string, instrument: string): Promise<AuthorityChoice> {
  const candidates = await rows<{ id: string; instrument: string | null }>(
    tx,
    raw`select a.id::text as id, a.instrument::text as instrument from market.consent_authority a
         where a.provider = ${provider}::register.provider_kind and a.active and a.verified_at is not null
           and (a.instrument is null or a.instrument = ${instrument}::market.instrument_kind)
         order by a.id`,
  )
  return chooseAuthority(candidates, instrument)
}

/** What the chain did after a lift: the letter went (`consent_requested`); nobody at the provider
 *  can consent yet (`no_person` — Desk › Today's existing row); the desk must choose between two
 *  people (`ambiguous`); or the send failed and the desk sees the `letter` step (`send_failed`). */
export type LiftLetterOutcome = 'consent_requested' | 'no_person' | 'ambiguous' | 'send_failed' | 'not_posted'

/**
 * After a posted lift has COMMITTED: the buyer's own request asks the provider. The letter is sent
 * with the buyer as the named sender (`sendConsentRequest`, which re-checks everything under the
 * slice lock) to the provider's single active verified consent authority. This never fails the
 * buy — the match has happened: every outcome but `consent_requested` leaves the slice at
 * `matched` for the desk, and a failure is logged and audited (the operation's own `consent.request`
 * row for a refusal; one `consent.request` row with outcome `error` for anything thrown here).
 */
export async function askProviderAfterLift(sliceId: string, actor: Actor): Promise<{ outcome: LiftLetterOutcome; code?: string }> {
  try {
    const found = await withSession(systemCtx(actor), async (tx) => {
      const s = await one<{ provider: string; instrument: string; state: string; price_mode: string | null }>(
        tx,
        raw`select r.provider::text as provider, r.instrument::text as instrument, s.state::text as state, m.price_mode::text as price_mode
              from market.slice s join market.listing l on l.id = s.listing_id
              join market.instrument_rule r on r.id = l.instrument_rule_id
              left join market.match m on m.slice_id = s.id
             where s.id = ${sliceId}::uuid`,
      )
      if (!s || !consentSentByBuyer(s.price_mode) || s.state !== 'matched') return null
      return { choice: await consentAuthorityFor(tx, s.provider, s.instrument), provider: s.provider }
    })
    if (!found) return { outcome: 'not_posted' }
    if (found.choice.kind === 'none') {
      log.info('transfers.lift.no_consent_authority', { sliceId, provider: found.provider })
      return { outcome: 'no_person' }
    }
    if (found.choice.kind === 'ambiguous') {
      log.info('transfers.lift.consent_authority_ambiguous', { sliceId, provider: found.provider, count: found.choice.count, scope: found.choice.scope })
      return { outcome: 'ambiguous' }
    }
    const sent = await sendConsentRequest({ sliceId, authorityId: found.choice.id }, actor)
    if (sent.status === 'ok') return { outcome: 'consent_requested' }
    const code = sent.status === 'refused' || sent.status === 'error' ? sent.code : sent.status
    log.warn('transfers.lift.consent_request_failed', { sliceId, code })
    return { outcome: 'send_failed', code }
  } catch (err) {
    log.error('transfers.lift.consent_request_failed', { sliceId, error: err })
    await writeAudit({
      tenantId: actor.tenantId,
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'consent.request',
      resource: `slice:${sliceId}`,
      ip: actor.ip ?? null,
      meta: { outcome: 'error', code: 'lift_letter_failed', actor: actor.userId ? 'person' : 'job' },
    })
    return { outcome: 'send_failed', code: 'lift_letter_failed' }
  }
}

export interface ProviderResponseInput {
  sliceId: string
  outcome: 'consented' | 'refused'
  /** The signed instrument or the written refusal; recorded from the response when absent. */
  documentId?: string | null
  /** The authority's user, when the desk records the response on the authority's behalf. */
  authorityUserId?: string | null
  reason?: string | null
  /** The written response as received, when the desk records it on the authority's behalf. */
  writtenResponse?: string | null
}

export async function recordProviderResponse(input: ProviderResponseInput, actor: Actor): Promise<TransferState<Out>> {
  const action = input.outcome === 'consented' ? 'consent.receive' : 'consent.refuse'
  return operation<Out>({ action, actor, resource: `slice:${input.sliceId}` }, async ({ sink, setAuditTenant }) => {
    const ctx = systemCtx(actor)
    const answered = await withSession(ctx, async (tx): Promise<TransferState<Out> | { sliceId: string; funded: FundRequest }> => {
      const parties = await sliceParties(tx, input.sliceId)
      if (!parties) throw new TransferRefusal('slice_unknown')
      setAuditTenant(parties.sellerTenantId)
      const relation = assertSliceActor(
        actor,
        parties,
        ['authority', 'desk'],
        input.outcome === 'consented'
          ? ['provider.consent.sign', 'slice.transition.consented']
          : ['provider.consent.refuse', 'slice.exit.refused'],
      )
      const s = requireSlice(await loadSliceFull(tx, input.sliceId, true), input.sliceId)
      requireState(s, ['consent_requested'])

      const cr = await one<{
        id: string; authority_id: string; state: string; provider_user_id: string | null; sent_by: string | null
        letter_key: string | null; letter_sha: string | null; schedule_key: string | null; schedule_sha: string | null
      }>(
        tx,
        raw`select cr.id, cr.authority_id, cr.state, a.provider_user_id, cr.sent_by,
                   ld.storage_key as letter_key, ld.sha256 as letter_sha, sd.storage_key as schedule_key, sd.sha256 as schedule_sha
              from market.consent_request cr join market.consent_authority a on a.id = cr.authority_id
              left join core.document ld on ld.id = cr.letter_document_id
              left join core.document sd on sd.id = cr.slice_schedule_document_id
             where cr.slice_id = ${s.id}::uuid order by cr.sent_at desc limit 1 for update of cr`,
      )
      if (!cr) throw new TransferRefusal('consent_request_missing')
      // A2: the desk recording on the authority's behalf names that authority's user.
      if (relation === 'desk' && input.authorityUserId && input.authorityUserId !== cr.provider_user_id) {
        throw new TransferRefusal('actor_not_authority')
      }

      /* A desk seat answering FOR the provider is a second person's act, with the provider's own
         document — for a refusal exactly as for a consent (fix round, verifier 2 #6: the refusal
         branch ran before both checks, so any desk seat, the sender included, could fabricate a
         refusal with no document, move the slice to `refused`, void the fee and let the seller
         out of the withdrawn-after-match costs). A request with no recorded sender — open when
         0604 landed and not recovered from the audit trail — is never answered by the desk
         (verifier 2 #7): "not the sender" cannot be checked against nobody. */
      if (relation === 'desk' && cr.state === 'sent') {
        if (cr.sent_by === null) throw new TransferRefusal('second_person_required', 'the consent request has no recorded sender')
        if (actor.userId !== null && actor.userId === cr.sent_by) {
          throw new TransferRefusal('second_person_required', 'the sender of the consent request does not also record the provider’s answer')
        }
      }

      if (input.outcome === 'refused') {
        if (cr.state !== 'sent') throw new TransferRefusal('consent_already_answered')
        if (relation === 'desk' && !input.documentId) throw new TransferRefusal('refusal_needs_document')
        if (input.documentId) {
          await requireBoundDocument(tx, input.documentId, { kind: EVIDENCE_KIND.refusal, tenantId: s.seller_tenant_id, sliceId: s.id })
        }
        const doc =
          input.documentId ??
          (
            await recordDocument(tx, {
              tenantId: s.seller_tenant_id,
              kind: EVIDENCE_KIND.refusal,
              uploadedBy: actor.userId,
              body: {
                slice_id: s.id,
                consent_request_id: cr.id,
                authority_id: cr.authority_id,
                reason: input.reason ?? null,
                written_response: input.writtenResponse ?? null,
                recorded_by: relation,
                at: clock().iso(),
              },
            })
          ).id
        await rows(
          tx,
          raw`update market.consent_request set state = 'refused', responded_at = ops.now(), refusal_document_id = ${doc}::uuid
               where id = ${cr.id}::uuid`,
        )
        // No fee on a refusal (20 §3): the assessment is voided, not deleted.
        await rows(tx, raw`update market.fee_assessment set status = 'void_refused' where slice_id = ${s.id}::uuid`)
        mustTransition(await transition('slice', s.id, 'refused', ctx, { tx, auditSink: sink, reason: 'refused' }))
        return ok<Out>('refused', { sliceId: s.id, documentId: doc })
      }

      if (cr.state === 'sent') {
        // SEC-006: the consent is a second person's act — never the request's sender — and a
        // consent the DESK records on the provider's behalf carries the provider's own
        // written document, bound to this slice. The trigger on consent_instrument (0604)
        // holds the first line again.
        if (actor.userId !== null && cr.sent_by !== null && actor.userId === cr.sent_by) {
          throw new TransferRefusal('second_person_required', 'the sender of the consent request does not also record the consent')
        }
        if (relation === 'desk' && !input.documentId) throw new TransferRefusal('consent_needs_document')
        if (input.documentId) {
          await requireBoundDocument(tx, input.documentId, { kind: EVIDENCE_KIND.consent, tenantId: s.seller_tenant_id, sliceId: s.id })
        }
        // Wave 0 G4: a consent is to the letter and the schedule that were sent, so both must
        // exist and still hash to what was recorded then. The provider page does not draw
        // Consent otherwise (lib/queries/provider/consents.ts); this is the same rule where it
        // cannot be skipped. The catalogued code is reused (REASON_RULES has no narrower one):
        // a request without its letter is not a 19 §5 request.
        await requireConsentDocuments(cr)
        const doc =
          input.documentId ??
          (
            await recordDocument(tx, {
              tenantId: s.seller_tenant_id,
              kind: EVIDENCE_KIND.consent,
              uploadedBy: actor.userId,
              body: {
                slice_id: s.id,
                consent_request_id: cr.id,
                authority_id: cr.authority_id,
                per_transaction: true,
                // SEC-006: the instrument names the exact letter and schedule it consents to.
                letter_sha256: (cr.letter_sha ?? '').trim(),
                schedule_sha256: (cr.schedule_sha ?? '').trim(),
                written_response: input.writtenResponse ?? null,
                recorded_by: relation,
                at: clock().iso(),
              },
            })
          ).id
        await rows(tx, raw`update market.consent_request set state = 'consented', responded_at = ops.now() where id = ${cr.id}::uuid`)
        await rows(
          tx,
          raw`insert into market.consent_instrument (tenant_id, listing_id, slice_id, consent_request_id, signed_by_authority_id,
                                                     received_at, document_id, per_transaction)
              values (${s.seller_tenant_id}::uuid, ${s.listing_id}::uuid, ${s.id}::uuid, ${cr.id}::uuid, ${cr.authority_id}::uuid,
                      ops.now(), ${doc}::uuid, true)
              on conflict (slice_id) do nothing`,
        )
      } else if (cr.state !== 'consented') {
        throw new TransferRefusal('consent_already_answered')
      }

      // ADR-04 with deviation 4: the consent stands in this transaction; the money is ASKED for here (the collect
      // intent) and collected after the commit. Until the processor answers, the slice waits at consent_requested
      // with funding_pending — and with the buyer's retry when the collection fails.
      const funded = await fundOnConsent(tx, s, actor)
      if (!(funded.ok && funded.funded)) await rows(tx, raw`update market.slice set funding_pending = true where id = ${s.id}::uuid`)
      return { sliceId: s.id, funded }
    })
    if ('status' in answered) return answered
    return fundingState(answered.sliceId, answered.funded, actor, sink)
  })
}

/** Both consent documents present, and their bytes still hash to the recorded sha256. */
async function requireConsentDocuments(cr: { letter_key: string | null; letter_sha: string | null; schedule_key: string | null; schedule_sha: string | null }): Promise<void> {
  const docs = [
    { what: 'letter', key: cr.letter_key, sha: cr.letter_sha },
    { what: 'schedule', key: cr.schedule_key, sha: cr.schedule_sha },
  ]
  const absent = docs.filter((d) => !d.key || !d.sha).map((d) => d.what)
  if (absent.length) throw new TransferRefusal('consent_request_missing', `the consent request carries no ${absent.join(' and no ')} (19 §5)`)
  const a = await adapters()
  for (const d of docs) {
    const bytes = await a.blobs.get(d.key as string)
    const current = bytes ? createHash('sha256').update(bytes).digest('hex') : null
    if (current !== (d.sha as string).trim()) {
      throw new TransferRefusal('consent_request_missing', `the ${d.what} ${bytes ? 'changed after the request was sent' : 'is not in the document store'} (19 §5)`)
    }
  }
}

/** What asking for the money inside the consent transaction produced (ADR-04, deviation 4). */
export type FundRequest =
  /** The slice was funded before (a replay): its settlement. */
  | { ok: true; funded: true; settlementId: string; collectedAt: string; payoutDeadline: string }
  /** The collect intent is written; the processor is asked after the commit (`settleFunding`). */
  | { ok: true; funded: false; opId: string }
  /** Nothing can be asked: no payer method, no payee account, no route (`payee_processor_unavailable`). */
  | { ok: false; reason: string }

/**
 * ADR-04 with deviation 4. Called inside the consent transaction. It no longer calls the processor: it checks the
 * parties, routes the money (lib/transfers/processor-route.ts — the payer and payee are swapped for a negative price
 * BEFORE routing), resolves who each side is at that processor (the PAYER's method by tenant whatever its side) and
 * writes the collect intent (`market.processor_operation`). The caller sets `funding_pending`, commits, and calls
 * `settleFunding` — the collection, then the settlement row and `consented` in a second transaction. Idempotent: a
 * funded slice answers its settlement; an open collect for the slice is the same operation, asked again.
 */
export async function fundOnConsent(tx: Tx, s: SliceFull, actor: Actor): Promise<FundRequest> {
  // SEC-001: nothing is collected from, or for, a party that may not trade. A refusal, not a
  // failed collection: the consent is not recorded and the slice stays where it was.
  const blocked = await one<{ hit: boolean }>(
    tx,
    raw`select market.party_trading_blocked(${s.seller_tenant_id}::uuid) or market.party_trading_blocked(${s.buyer_tenant_id}::uuid) as hit`,
  )
  if (blocked?.hit) throw new TransferRefusal('party_suspended')

  const existing = await one<{ id: string; funds_collected_at: string | Date }>(
    tx,
    raw`select id, funds_collected_at from market.settlement where slice_id = ${s.id}::uuid`,
  )
  if (existing) {
    const at = toIso(existing.funds_collected_at) as string
    return { ok: true, funded: true, settlementId: existing.id, collectedAt: at, payoutDeadline: payoutDeadline(at) }
  }

  const plan = await moneyPlan(tx, s)
  if (!plan.ok) return plan
  const op = await writeIntent(tx, {
    kind: 'collect',
    processor: plan.processor,
    sliceId: s.id,
    payerTenantId: plan.payerTenantId,
    payeeTenantId: plan.payeeTenantId,
    amount: money6(plan.amount),
    currency: s.settlement_currency,
    request: {
      payer: plan.payer.ref,
      payee: plan.payee.ref,
      ref: `slice:${s.id}`,
      adopt: [plan.payer.adopt, plan.payee.adopt].filter((x): x is AdoptSpec => x !== null),
    } satisfies CollectRequest,
    createdBy: actor.userId,
  })
  return { ok: true, funded: false, opId: op.id }
}

type MoneyPlan =
  | {
      ok: true
      processor: RoutedProcessor
      transfer: Decimal
      amount: Decimal
      payerTenantId: string
      payeeTenantId: string
      payer: Extract<PayerResolution, { ok: true }>
      payee: Extract<PayeeResolution, { ok: true }>
    }
  | { ok: false; reason: string }

/** Who pays, who is paid, through which processor, and who each of them is there — for a slice's transfer price. The
 *  negative price swaps the two BEFORE the route is read (20 §5; deviation 1). Inside the caller's transaction. */
export async function moneyPlan(tx: Tx, s: Pick<SliceFull, 'price_per_unit' | 'units' | 'seller_tenant_id' | 'buyer_tenant_id' | 'settlement_currency' | 'seller_residency' | 'buyer_residency'>): Promise<MoneyPlan> {
  const transfer = dec(s.price_per_unit ?? '0').times(dec(s.units)).toDP(6)
  const sign = transfer.isNegative() ? -1 : transfer.isZero() ? 0 : 1
  const mock = paymentsOnMock()
  const route = routeTrade(
    { book: bookOfCurrency(s.settlement_currency), sellerResidency: s.seller_residency, buyerResidency: s.buyer_residency, transferAmountSign: sign },
    // The mock processor stands in for whatever the route names, F4's answer included (processor-route.ts header).
    { iyzicoFxSettlement: IYZICO_FX_SETTLEMENT_CONFIRMED || mock },
  )
  if (!route.ok) return { ok: false, reason: route.code }
  const tenants = { seller: s.seller_tenant_id, buyer: s.buyer_tenant_id }
  const payerTenantId = tenants[route.sides.payer]
  const payeeTenantId = tenants[route.sides.payee]
  // The PAYER's method, whatever side of the trade it is on: a seller paying to exit pays with its own card or bank
  // debit, never from its payout account.
  const payer = await resolvePayer(tx, payerTenantId, route.processor, { mock })
  if (!payer.ok) return { ok: false, reason: payer.code }
  const payee = await resolvePayee(tx, payeeTenantId, route.processor, { mock })
  if (!payee.ok) return { ok: false, reason: payee.code }
  return { ok: true, processor: route.processor, transfer, amount: transfer.abs(), payerTenantId, payeeTenantId, payer, payee }
}

/** What became of a collection once the processor answered (ADR-04, deviation 4). */
export type FundingOutcome =
  | { outcome: 'consented'; settlementId: string; collectedAt: string; payoutDeadline: string }
  | { outcome: 'funding_pending'; reason: string }
  /** The money arrived for a slice that had already ended (the payer finished 3-D Secure after the funding window
   *  lapsed): it goes straight back (`refundOpId`). */
  | { outcome: 'late_refund'; refundOpId: string }

/**
 * After the consent's commit: ask the processor for the collect intent, then apply the answer in a second transaction
 * (`completeCollect`). Never fails the consent — the consent is recorded whatever the money does: a collection with no
 * answer yet, or whose completion could not be written, is `funding_pending` and `processor_sync` finishes it.
 */
export async function settleFunding(opId: string, actor: Actor, sink?: AuditIntentLike[]): Promise<FundingOutcome> {
  try {
    const called = await callOperation(opId, { force: true, actor })
    if (called.state === 'unanswered') return { outcome: 'funding_pending', reason: 'processor_unanswered' }
    const done = await completeCollect(opId, actor, sink)
    if (done.outcome === 'late_refund') await settleLateRefund(done.refundOpId, actor)
    return done
  } catch (e) {
    log.error('transfers.funding.completion_failed', { opId, error: e })
    return { outcome: 'funding_pending', reason: 'completion_pending' }
  }
}

/** A late collection's refund, asked at once and completed (it carries no settlement). */
async function settleLateRefund(refundOpId: string, actor: Actor): Promise<void> {
  const called = await callOperation(refundOpId, { force: true, actor })
  if (called.state === 'succeeded' || called.state === 'failed' || called.state === 'answered') {
    await withSession(systemCtx(actor), async (tx) => {
      const op = await loadOperation(tx, refundOpId, true)
      if (op && !op.completedAt && (op.state === 'succeeded' || op.state === 'failed')) await markCompleted(tx, refundOpId)
    })
  }
}

/**
 * Step 3 of a collection, in its own transaction: the processor's answer applied.
 *   succeeded → the settlement row (the route, the payee's processor account, the first-payout hold of the destination
 *               being paid), the collect payment event, the ledger's collect entry, `funding_pending = false` and the
 *               move to `consented` (the 0606 guard reads the instrument and the collection); the operation completed.
 *               For a slice that is no longer waiting at `consent_requested`, a refund intent instead.
 *   pending   → nothing moves: the slice stays `funding_pending` until the processor answers (processor_sync, webhook).
 *   failed    → the operation is completed, the slice stays `funding_pending` and the payer's retry starts a new attempt.
 * Idempotent: a completed operation answers what it did.
 */
export async function completeCollect(opId: string, actor: Actor, sink?: AuditIntentLike[]): Promise<FundingOutcome> {
  const ctx = systemCtx(actor)
  // The move's audit rows join the caller's operation when it has one; otherwise they are written after this commit.
  const intents: AuditIntentLike[] = sink ?? []
  const out = await withSession(ctx, async (tx): Promise<FundingOutcome> => {
    // The slice first, then the operation: the order every writer of a slice's operations takes its locks in.
    const peek = await loadOperation(tx, opId)
    if (!peek || peek.kind !== 'collect') throw new Error(`no collect operation ${opId}`)
    const s = requireSlice(await loadSliceFull(tx, peek.sliceId, true), peek.sliceId)
    const op = (await loadOperation(tx, opId, true)) ?? peek
    const existing = await one<{ id: string; funds_collected_at: string | Date }>(tx, raw`select id, funds_collected_at from market.settlement where slice_id = ${s.id}::uuid`)
    if (op.completedAt || existing) {
      if (existing) {
        if (!op.completedAt) await markCompleted(tx, op.id)
        const at = toIso(existing.funds_collected_at) as string
        return { outcome: 'consented', settlementId: existing.id, collectedAt: at, payoutDeadline: payoutDeadline(at) }
      }
      return { outcome: 'funding_pending', reason: op.failureCode ?? 'funding_failed' }
    }
    if (op.state === 'intent' || op.state === 'sent') return { outcome: 'funding_pending', reason: 'processor_unanswered' }
    if (op.state === 'pending') {
      // `state::text`: the perimeter sweep (tests/perimeter/action-registry.test.ts) reads a bare `state =` after `set` on
      // this table as a state write; this is a WHERE, and the state itself is only ever moved by the transition service.
      await rows(tx, raw`update market.slice set funding_pending = true where id = ${s.id}::uuid and state::text = 'consent_requested' and not funding_pending`)
      return { outcome: 'funding_pending', reason: op.pendingWhy === 'requires_action' ? 'payment_requires_action' : 'payment_processing' }
    }
    if (op.state === 'failed') {
      await markCompleted(tx, op.id)
      log.warn('transfers.funding.collect_failed', { sliceId: s.id, opId: op.id, code: op.failureCode })
      return { outcome: 'funding_pending', reason: op.failureCode ?? 'funding_failed' }
    }

    // succeeded
    const paymentId = op.processorRef as string
    const collectedAt = op.resultAt ?? clock().iso()
    const instrument = await one<{ id: string }>(tx, raw`select id from market.consent_instrument where slice_id = ${s.id}::uuid`)
    if (s.state !== 'consent_requested' || !instrument) {
      // The money came for a transfer that is no longer waiting for it: it goes straight back, in full.
      const refundOp = await writeIntent(tx, {
        kind: 'refund',
        processor: op.processor,
        sliceId: s.id,
        payerTenantId: op.payerTenantId,
        payeeTenantId: op.payeeTenantId,
        amount: op.amount,
        currency: op.currency,
        request: { paymentId, reason: s.state === 'refused' ? 'refused' : s.state === 'withdrawn' ? 'withdrawn' : 'expired' } satisfies RefundRequest,
        createdBy: actor.userId,
      })
      await markCompleted(tx, op.id)
      log.warn('transfers.funding.late_collection_refunded', { sliceId: s.id, opId: op.id, refundOpId: refundOp.id, state: s.state })
      return { outcome: 'late_refund', refundOpId: refundOp.id }
    }

    const req = op.request as CollectRequest
    const transfer = dec(s.price_per_unit ?? '0').times(dec(s.units)).toDP(6)
    const amount = transfer.abs()
    // A positive transfer price is paid by the buyer; a negative one is the seller paying to exit (20 §5) — the
    // operation already carries which tenant is which.
    const payer = op.payerTenantId
    const payee = op.payeeTenantId
    const triggeredBy = actor.userId ? `user:${actor.userId}` : (actor.idempotencyKey ?? 'job')

    // 08 §6: a payout to a destination waits 24 hours from when that destination was added or last changed — the
    // DESTINATION's hold, whatever the tenant was paid before (SEC-007). The payout re-reads the destination it pays.
    const dest = await one<{ hold_until: string | Date | null }>(
      tx,
      raw`select t.first_settlement_hold_until as hold_until from compliance.trusted_payout_account t
           where t.tenant_id = ${payee}::uuid and t.active order by t.added_at desc limit 1`,
    )
    const holdIso = toIso(dest?.hold_until ?? null)
    const hold = holdIso && holdIso > collectedAt ? holdIso : null
    const ref = await usdReference(tx, amount, s.settlement_currency, clock().today())

    const st = await one<{ id: string }>(
      tx,
      raw`insert into market.settlement (tenant_id, buyer_tenant_id, listing_id, slice_id, transfer_amount, currency, usd_ref,
                                         fx_rate_id, payer_tenant_id, payee_tenant_id, funds_collected_at,
                                         first_settlement_hold_until, state, processor_ref, processor, payee_processor_ref)
          values (${s.seller_tenant_id}::uuid, ${s.buyer_tenant_id}::uuid, ${s.listing_id}::uuid, ${s.id}::uuid,
                  ${money6(transfer)}::numeric, ${s.settlement_currency}, ${money6(ref.usdRef)}::numeric, ${ref.fxRateId}::uuid,
                  ${payer}::uuid, ${payee}::uuid, ${collectedAt}::timestamptz, ${hold}::timestamptz,
                  ${hold ? 'held' : 'collected'}::market.settlement_state, ${paymentId}, ${op.processor}, ${req.payee.accountRef})
          on conflict (slice_id) do update set processor_ref = excluded.processor_ref
          returning id`,
    )
    if (!st) throw new Error('settlement insert returned nothing')
    await rows(tx, raw`update market.processor_operation set settlement_id = ${st.id}::uuid where id = ${op.id}::uuid`)
    await rows(
      tx,
      raw`insert into market.payment_event (settlement_id, kind, amount, currency, at, adapter_ref, idempotency_key, raw)
          values (${st.id}::uuid, 'collect', ${money6(amount)}::numeric, ${s.settlement_currency}, ${collectedAt}::timestamptz,
                  ${paymentId}, ${`collect:${s.id}`}, ${JSON.stringify({ payer, payee, triggered_by: triggeredBy, processor: op.processor, operation: op.idempotencyKey })}::jsonb)
          on conflict (idempotency_key) do nothing`,
    )
    if (hold) {
      // `hold` is no longer a processor call (payments v2: a hold is not releasing); the event records the rule.
      await rows(
        tx,
        raw`insert into market.payment_event (settlement_id, kind, amount, currency, at, adapter_ref, idempotency_key, raw)
            values (${st.id}::uuid, 'hold', ${money6(amount)}::numeric, ${s.settlement_currency}, ops.now(),
                    ${paymentId}, ${`hold:${s.id}`}, ${JSON.stringify({ until: hold, rule: '08 §6' })}::jsonb)
            on conflict (idempotency_key) do nothing`,
      )
    }
    await postJournal(
      tx,
      collectPosting({ settlementId: st.id, sliceId: s.id, payerTenantId: payer, payeeTenantId: payee, transferAmount: transfer, currency: s.settlement_currency }),
    )
    await rows(tx, raw`update market.slice set funding_pending = false, funds_collected_at = ${collectedAt}::timestamptz where id = ${s.id}::uuid`)
    mustTransition(await transition('slice', s.id, 'consented', ctx, { tx, auditSink: intents }))
    await markCompleted(tx, op.id)
    return { outcome: 'consented', settlementId: st.id, collectedAt, payoutDeadline: payoutDeadline(collectedAt) }
  })
  if (!sink) for (const intent of intents) await writeAudit(intent)
  // Round 4 · Part 3 (lane L3b): the payer's bank wants its own step — the buying seats are told once (the mail's key
  // is per operation and person), with the door to the processor's page; the Home row says the same.
  if (out.outcome === 'funding_pending' && out.reason === 'payment_requires_action') await noticePaymentAction(opId)
  return out
}

/** ADR-04: the buyer-facing retry after a failed collection (or while a payment waits on the payer's own step). */
export async function retryFunding(input: { sliceId: string }, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'settlement.collect', actor, resource: `slice:${input.sliceId}` }, async ({ sink, setAuditTenant }) => {
    const ctx = systemCtx(actor)
    const asked = await withSession(ctx, async (tx) => {
      const parties = await sliceParties(tx, input.sliceId)
      if (!parties) throw new TransferRefusal('slice_unknown')
      setAuditTenant(parties.sellerTenantId)
      assertSliceActor(actor, parties, ['buyer', 'seller', 'desk', 'job'], ['quote.accept', 'payment_method.write', 'settlement.collect', 'slice.withdraw'])
      const s = requireSlice(await loadSliceFull(tx, input.sliceId, true), input.sliceId)
      requireState(s, ['consent_requested'])
      if (!s.funding_pending) throw new TransferRefusal('funding_not_pending')
      const instrument = await one<{ id: string }>(tx, raw`select id from market.consent_instrument where slice_id = ${s.id}::uuid`)
      if (!instrument) throw new TransferRefusal('consent_instrument_missing')
      return { s, funded: await fundOnConsent(tx, s, actor) }
    })
    return fundingState(asked.s.id, asked.funded, actor, sink)
  })
}

/** The operation's answer for a funding request made inside its transaction: asked after the commit when an intent was
 *  written, otherwise what the request already says. */
async function fundingState(sliceId: string, funded: FundRequest, actor: Actor, sink: AuditIntentLike[]): Promise<TransferState<Out>> {
  if (!funded.ok) return ok<Out>('funding_pending', { sliceId, reason: funded.reason })
  if (funded.funded) return ok<Out>('consented', { sliceId, settlementId: funded.settlementId, payoutDeadline: funded.payoutDeadline })
  const out = await settleFunding(funded.opId, actor, sink)
  if (out.outcome === 'consented') return ok<Out>('consented', { sliceId, settlementId: out.settlementId, payoutDeadline: out.payoutDeadline })
  if (out.outcome === 'late_refund') return ok<Out>('funding_pending', { sliceId, reason: 'transfer_ended' })
  return ok<Out>('funding_pending', { sliceId, reason: out.reason })
}
