'use server'
/* /index/intake — accept or reject an evidence pack (20 §9; 04 §8.2 rank 1b; ADR-03).

   Accept is the print. The print itself is P5-E's: `market.print(slice_id)` (0601) verifies
   the pack, refuses a related-party trade, inserts the `market_reference` row and moves the
   slice to `printed` through the transition trigger. This action calls P5-E's `enterPrint`
   (which owns the `print.enter` and `barrier_read` audit rows) and never the door directly.
   The administrator's own record of the decision is an `index.intake_decision` row with the
   pack hash it was decided against.

   After the print, the outlier hold (20 §5 (ii)): a rate outside the methodology band of the
   last unflagged published point on the same key is held for review. It has already settled;
   it simply is not a series input until an administrator releases it.

   And the commitment hold (Round 3 · Stage 4, plan 3b; migration 1004): selling no longer waits
   for a person to verify the commitment, so an offer can stand on the automatic committed-rate
   check alone (`market.listing.commitment_check = 'auto'`, 0402). Its print is held out of the
   series inputs until the commitment is verified — reason `commitment_unverified`. The hold is
   taken by the database AT THE PRINT (1004's trigger on index.market_reference, inside
   `market.print()`'s own transaction), because this role may not read market.listing (ADR-10)
   and because a hold written in a second transaction could be missed. This action reads it
   back from the reference row it already reads: the accept still succeeds (the print is
   recorded), it answers `accepted_held`, and it audits `index.point.hold` with the reason code.
   When the band hold applies as well the two codes are kept side by side
   (lib/queries/index/intake.ts `withHoldReason`), so the release that follows the
   verification (`index.release_commitment_holds()`, run by the `listing_advance` job) leaves the
   band hold in place.

   Reject RETURNS the pack to the desk: `market.return_evidence_pack()` (0604 §8, fix round)
   keeps the sealed hash and manifest in `market.evidence_pack_seal` and marks the pack
   returned, which is the one thing that lets the desk seal it again — before this the 0604
   freeze made a rejected pack impossible to re-complete. The decision row records who, why and
   against which hash, the desk is paged (`ops.internal_alert`), and the re-completed pack — a
   new `pack_sha256` — reappears in the queue. A returned pack is never printed as it was. */
import { z } from 'zod'

import { dec } from '@/domain/decimal'
import { outlierHold } from '@/domain/index'
import type { IndexActionState } from '@/components/index/action-state'
import { methodologyParams } from '@/lib/index/assessment'
import { holdReasonsOf, withHoldReason } from '@/lib/queries/index/intake'
import { currentMethodology, intakeRow } from '@/lib/queries/index/read'
import { asIndex, raw, rows } from '@/lib/queries/index/sql'
import { actorFromSession } from '@/lib/actions/transfers/actor'
import { enterPrint } from '@/lib/actions/transfers/core/evidence'
import type { AppSession } from '@/lib/auth/session'
import { guarded, ok, Refused } from './guard'

const Accept = z.object({ idempotencyKey: z.string().min(8), sliceId: z.uuid() })
const Reject = z.object({ idempotencyKey: z.string().min(8), sliceId: z.uuid(), reason: z.string().trim().min(3).max(2000) })

type PrintOutcome = { referenceId: string }

const PRINT_REFUSALS = ['not_settled', 'evidence_pack_incomplete', 'desk_principal', 'ubo_overlap_not_a_print'] as const

/** The print is P5-E's operation (`enterPrint`, lib/actions/transfers/core/evidence.ts): it
 *  runs `market.print()` as app_index through the transition service, and writes the
 *  `print.enter` and `barrier_read` audit rows on the administrator's chain. This action
 *  never calls the SECURITY DEFINER door around it. */
async function printSlice(sliceId: string, session: AppSession, idempotencyKey: string): Promise<PrintOutcome> {
  const result = await enterPrint({ sliceId }, { ...actorFromSession(session, idempotencyKey) })
  if (result.status === 'refused') {
    if (result.code === 'actor_not_index_admin') throw new Refused('permission_denied', result.detail ?? result.code)
    const known = PRINT_REFUSALS.find((c) => c === result.code)
    throw new Refused(known ?? 'print_refused', result.detail ? `${result.code}: ${result.detail}` : result.code)
  }
  if (result.status !== 'ok') {
    throw new Error(`enterPrint returned ${result.status}${'code' in result ? ` (${result.code})` : ''}`)
  }
  const fromData = result.data?.marketReferenceId
  if (typeof fromData === 'string' && fromData) return { referenceId: fromData }
  const ref = await asIndex(session.userId, (tx) =>
    rows<{ id: string }>(tx, raw`select id::text from index.market_reference where slice_id = ${sliceId}::uuid and is_print order by created_at limit 1`),
  session.role)
  if (!ref[0]) throw new Refused('print_refused', 'the print returned no reference row')
  return { referenceId: ref[0].id }
}

export async function acceptIntakeAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.intake.accept', permission: 'index.intake.accept', schema: Accept, form, resource: `slice:${String(form.get('sliceId') ?? '')}` }, async ({ session, input, audit }) => {
    const row = await asIndex(session.userId, (tx) => intakeRow(tx, input.sliceId), session.role)
    if (!row) throw new Refused('not_found', `slice ${input.sliceId} is not visible through market.v_slice_for_index`)
    if (!row.complete) throw new Refused('evidence_pack_incomplete')
    if (row.isPrint === false || row.uboOverlapResult === true) throw new Refused('ubo_overlap_not_a_print')
    if (row.decision === 'accepted' && row.referenceId) throw new Refused('already_decided')
    // Fix round: the pack this administrator rejected went back to the desk; only its re-seal
    // (a new hash) can be accepted.
    if (row.decision === 'rejected' && row.decisionSha === row.packSha256) throw new Refused('already_decided', 'the pack was returned to the desk')

    const printed = await printSlice(input.sliceId, session, input.idempotencyKey)

    const heldFor = await asIndex(session.userId, async (tx) => {
      const m = await currentMethodology(tx)
      const params = methodologyParams(m?.version ?? 'ref-v0', m?.params ?? null)
      const ref = (await rows<{ rate: string; instrument: string; region: string; data_class: string; held_for_review?: boolean | null; hold_reason?: string | null }>(
        tx,
        raw`select rate::text, instrument::text, region, data_class, held_for_review, hold_reason from index.market_reference where id = ${printed.referenceId}::uuid`,
      ))[0]!
      // 1004: the print may already be held — the commitment behind the offer is unchecked.
      const current = { held: ref.held_for_review === true, reason: ref.hold_reason ?? null }
      const last = (await rows<{ value: string }>(
        tx,
        raw`select p.value::text as value from index.series_point p join index.series s on s.id = p.series_id
             where s.instrument::text = ${ref.instrument} and s.region = ${ref.region} and s.data_class = ${ref.data_class}
               and p.published_at is not null and not p.flagged and p.value is not null
             order by p.as_of desc, p.revision_no desc limit 1`,
      ))[0]
      const outlier = last ? outlierHold(dec(ref.rate), dec(last.value), params.outlierBand) : false
      let reason = current.held ? current.reason : null
      if (outlier) {
        reason = withHoldReason(current, 'outlier_band')
        await rows(tx, raw`update index.market_reference set held_for_review = true, hold_reason = ${reason} where id = ${printed.referenceId}::uuid`)
      }
      await rows(
        tx,
        raw`insert into index.intake_decision (slice_id, evidence_pack_id, pack_sha256, outcome, market_reference_id, decided_by)
            values (${input.sliceId}::uuid, ${row.evidencePackId}::uuid, ${row.packSha256}, 'accepted', ${printed.referenceId}::uuid, ${session.userId}::uuid)`,
      )
      return current.held || outlier ? (reason ?? 'held') : null
    }, session.role)
    // A reason CODE on the chain, never an administrator's free text (SEC-018, reference.ts).
    if (heldFor) {
      const codes = holdReasonsOf(heldFor)
      await audit('index.point.hold', `market_reference:${printed.referenceId}`, { reason: codes.length > 0 ? codes.join(',') : 'held' })
    }
    return ok(heldFor ? 'accepted_held' : 'accepted', printed.referenceId)
  })
}

export async function rejectIntakeAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.intake.reject', permission: 'index.intake.accept', schema: Reject, form, resource: `slice:${String(form.get('sliceId') ?? '')}` }, async ({ session, input }) => {
    const decided = await asIndex(session.userId, async (tx) => {
      const row = await intakeRow(tx, input.sliceId)
      if (!row || !row.evidencePackId) throw new Refused('not_found')
      if (row.referenceId) throw new Refused('already_decided', 'the slice is already printed')
      if (row.decision === 'rejected' && row.decisionSha === row.packSha256) throw new Refused('already_decided')
      const inserted = await rows<{ id: string }>(
        tx,
        raw`insert into index.intake_decision (slice_id, evidence_pack_id, pack_sha256, outcome, reason, decided_by)
            values (${input.sliceId}::uuid, ${row.evidencePackId}::uuid, ${row.packSha256}, 'rejected', ${input.reason}, ${session.userId}::uuid)
            returning id::text`,
      )
      // The pack goes back to the desk: its seal is kept, and it may be sealed again once.
      await rows(tx, raw`select market.return_evidence_pack(${input.sliceId}::uuid)`)
      await rows(
        tx,
        raw`insert into ops.internal_alert (severity, title, body, subject_ref)
            values (3, 'index.intake.rejected', ${`Evidence pack ${row.evidencePackId} returned to the desk: ${input.reason}`}, ${`index_intake:${input.sliceId}`})`,
      )
      return inserted[0]!.id
    }, session.role)
    return ok('rejected', decided)
  })
}
