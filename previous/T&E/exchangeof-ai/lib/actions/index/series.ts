'use server'
/* /index/series/[id] — compute the window, publish, suspend, restore (04 §8.3; 08 §6, §11
   CB5/CB9; Invariant 20; ADR-16).

   Compute: `domain/index.assessPoint` over the window's prints (lib/index/assessment.ts),
   written as a DRAFT `series_point` with every input and exclusion in `series_point_input`
   and the deciding user on each row (P18).

   Publish: the draft as computed — unflagged when the four thresholds hold, flagged (an
   assessment) otherwise. The database is the authority on the two refusals that matter most
   and this action lifts them verbatim: `gov1_entity_missing` (no entity record before the
   first unflagged point) and `series_suspended`. An open `index_publication` halt refuses
   first, in its own name.

   Suspend: one administrator. Restore: an `index_override` — requested by one oversight
   member, approved by a different one who does not carry `revenue_owner:index` (08 §6), and
   minuted as an oversight decision, which the composition trigger checks.

   New series (Round 3 · Stage 6; plan "make it real" Part 4d): `createSeriesAction`, the index
   administrator's (`index.series.create`). A series is the 2·1 key — instrument × region × data
   class × tenor — and its code is `seriesCode()`'s. It needs two things before it exists:
     · an instrument rule in force for that instrument, region and data class
       (`no_instrument_rule`): a series nothing can trade into would publish only assessments.
       The rule table is the market's, outside the barrier and not granted to app_index, so it is
       read through the same `asStaff(null, …)` door as the revenue tag below — one yes/no, no
       party, no price;
     · a cessation fallback (P13; 04 §8.3): what a contract settles at if the series stops,
       named before the first point, so the form requires it.
   It starts a draft under the methodology in force. The key and the code are unique: either
   collision is `series_exists`. */
import { z } from 'zod'

import type { IndexActionState } from '@/components/index/action-state'
import { requireStepUp } from '@/lib/auth/step-up'
import { notifySecurity } from '@/lib/notify/security'
import { openPublicationHalt, pointById, seriesByIdOrCode } from '@/lib/queries/index/read'
import { asIndex, raw, rows } from '@/lib/queries/index/sql'
import { computeWindow, storeIndexDocument, writeDraft } from '@/lib/queries/index/write'
import { asStaff, raw as authRaw, rows as authRows } from '@/lib/queries/auth/sql'
import { guarded, ok, Refused } from './guard'
import { INSTRUMENT_KIND } from '@/domain/enums'
import { seriesCode } from '@/domain/index'
import { previewHash } from '@/lib/index/preview'

async function carriesIndexRevenueTag(userId: string): Promise<boolean> {
  const got = await asStaff(null, (tx) =>
    authRows<{ n: number }>(tx, authRaw`select count(*)::int as n from core.staff_tag where user_id = ${userId}::uuid and tag = 'revenue_owner:index'`),
  )
  return (got[0]?.n ?? 0) > 0
}

const Key = z.string().min(8)

const TENOR_BUCKETS = ['0-3', '3-6', '6-12', '12+'] as const

const CreateSeries = z.object({
  idempotencyKey: Key,
  name: z.string().trim().min(3).max(120).regex(/^[^\p{Cc}]+$/u),
  instrument: z.enum(INSTRUMENT_KIND),
  region: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$/),
  dataClass: z.string().trim().toUpperCase().regex(/^D[0-9]$/),
  tenor: z.enum(TENOR_BUCKETS),
  unit: z.string().trim().min(1).max(32).regex(/^[^\p{Cc}]+$/u),
  fallback: z.string().trim().min(3).max(500),
})

/** SQLSTATE 23505 — `index.series` is unique on its code and on its key. */
function isUnique(e: unknown): boolean {
  for (const err of [e, typeof e === 'object' && e !== null ? (e as { cause?: unknown }).cause : undefined]) {
    if (typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505') return true
  }
  return false
}

/** Is a rule in force for this instrument, region and data class? Read as staff (see the header). */
async function ruleInForce(instrument: string, region: string, dataClass: string): Promise<boolean> {
  const got = await asStaff(null, (tx) =>
    authRows<{ n: number }>(
      tx,
      authRaw`select count(*)::int as n from market.instrument_rule
               where instrument = ${instrument}::market.instrument_kind and region = ${region} and data_class = ${dataClass}
                 and effective_from <= ops.now() and (effective_to is null or effective_to > ops.now())`,
    ),
  )
  return (got[0]?.n ?? 0) > 0
}

export async function createSeriesAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.series.create', permission: 'index.series.create', schema: CreateSeries, form }, async ({ session, input, audit }) => {
    if (!(await ruleInForce(input.instrument, input.region, input.dataClass))) throw new Refused('no_instrument_rule')
    const code = seriesCode(input.instrument, input.region, input.dataClass, input.tenor)
    let id: string
    try {
      const made = await asIndex(session.userId, (tx) =>
        rows<{ id: string }>(
          tx,
          raw`insert into index.series (code, display_name, instrument, region, data_class, tenor_bucket, unit, methodology_id, cessation_fallback)
              values (${code}, ${input.name}, ${input.instrument}::market.instrument_kind, ${input.region}, ${input.dataClass}, ${input.tenor}, ${input.unit},
                      (select id from index.methodology where effective_from <= ops.now() order by effective_from desc limit 1),
                      ${input.fallback})
              returning id::text`,
        ), session.role)
      id = made[0]!.id
    } catch (e) {
      if (isUnique(e)) throw new Refused('series_exists', code)
      throw e
    }
    await audit('index.series.create', `series:${id}`, { code, instrument: input.instrument, region: input.region, data_class: input.dataClass, tenor: input.tenor })
    return ok('series_created', id)
  })
}

const Compute = z.object({ idempotencyKey: Key, seriesId: z.uuid(), asOf: z.iso.date().optional().or(z.literal('').transform(() => undefined)) })

export async function computeWindowAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.point.assess', permission: 'index.point.publish', schema: Compute, form, resource: `series:${String(form.get('seriesId') ?? '')}` }, async ({ session, input, audit }) => {
    const result = await asIndex(session.userId, async (tx) => {
      const series = await seriesByIdOrCode(tx, input.seriesId)
      if (!series) throw new Refused('not_found')
      if (series.suspendedAt || series.delistedAt) throw new Refused('series_suspended')
      const w = await computeWindow(tx, series, input.asOf)
      try {
        const written = await writeDraft(tx, series, w, session.userId)
        return { ...written, w }
      } catch (e) {
        if ((e as { indexRefusal?: string }).indexRefusal === 'already_published') throw new Refused('already_published')
        throw e
      }
    }, session.role)
    const d = result.w.assessment.draft
    /* NO PRE-PUBLICATION COUNTS IN THE CHAIN (SECURITY-R1 SEC-018). A draft's n_tx, n_pairs,
       flag and candidate count are the index's working, before anything is published; the
       benchmark chain (ops.audit_event) is readable by app_staff, so a desk seat learned how
       many prints a window held before the day was out. The draft row itself
       (`index.series_point`, `series_point_input`) keeps every number behind the barrier. */
    await audit('index.point.assess', `series_point:${result.pointId}`, {
      as_of: result.w.asOf,
      replaced: result.replaced,
      methodology_version: result.w.params.version,
    })
    return ok(d.flagged ? 'draft_flagged' : 'draft_unflagged', result.pointId)
  })
}

const Publish = z.object({ idempotencyKey: Key, pointId: z.uuid() })

export async function publishPointAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.point.publish', permission: 'index.point.publish', schema: Publish, form, resource: `series_point:${String(form.get('pointId') ?? '')}` }, async ({ session, input }) => {
    const published = await asIndex(session.userId, async (tx) => {
      if (await openPublicationHalt(tx)) throw new Refused('publication_halted')
      const p = await pointById(tx, input.pointId)
      if (!p) throw new Refused('no_draft')
      if (p.publishedAt) throw new Refused('already_published')
      // The database guard (0008 index.assert_publishable) runs on this UPDATE.
      await rows(tx, raw`update index.series_point set published_at = ops.now() where id = ${input.pointId}::uuid and published_at is null`)
      await rows(tx, raw`update index.series set state = 'published' where id = ${p.seriesId}::uuid and state = 'draft'`)
      return p
    }, session.role)
    return ok(published.flagged ? 'published_flagged' : 'published_unflagged', input.pointId)
  })
}

const Suspend = z.object({ idempotencyKey: Key, seriesId: z.uuid(), reason: z.string().trim().min(3).max(500) })

export async function suspendSeriesAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.point.suspend', permission: 'index.series.suspend', schema: Suspend, form, resource: `series:${String(form.get('seriesId') ?? '')}` }, async ({ session, input }) => {
    const done = await asIndex(session.userId, (tx) =>
      rows<{ id: string }>(
        tx,
        raw`update index.series set state = 'suspended', suspended_at = ops.now(), suspended_reason = ${input.reason}
             where id = ${input.seriesId}::uuid and suspended_at is null and delisted_at is null returning id::text`,
      ), session.role)
    if (!done[0]) throw new Refused('series_suspended', 'already suspended or de-listed')
    return ok('suspended')
  })
}

const RequestRestore = z.object({ idempotencyKey: Key, seriesId: z.uuid(), note: z.string().trim().max(500).optional() })

/* A REQUEST NOBODY HEARS ABOUT WAITS (SECURITY-R1 SEC-034). A new request queues
   `four_eyes.requested` to every member of the administrator's organisation who holds
   `index.override` — the verb the approval asserts — through lib/notify/security.ts, which
   picks the audience and never fails the request. A request already pending is not
   announced twice. */
export async function requestRestoreAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.series.restore_request', permission: 'index.override', schema: RequestRestore, form, resource: `series:${String(form.get('seriesId') ?? '')}` }, async ({ session, input, audit }) => {
    const request = await asIndex(session.userId, async (tx) => {
      const s = await seriesByIdOrCode(tx, input.seriesId)
      if (!s) throw new Refused('not_found')
      if (!s.suspendedAt || s.delistedAt) throw new Refused('series_not_suspended')
      // A returned request (0912, W5-S) is closed: it is not the pending one.
      const pending = await rows<{ id: string }>(
        tx,
        raw`select id::text from ops.four_eyes_action where kind = 'index_override' and subject_ref = ${`series:${s.id}`} and approved_at is null and returned_at is null`,
      )
      if (pending[0]) return { id: pending[0].id, subjectRef: `series:${s.id}`, created: false }
      const inserted = await rows<{ id: string }>(
        tx,
        raw`insert into ops.four_eyes_action (kind, subject_ref, requested_by, note)
            values ('index_override', ${`series:${s.id}`}, ${session.userId}::uuid, ${input.note ?? 'restore suspended series'}) returning id::text`,
      )
      return { id: inserted[0]!.id, subjectRef: `series:${s.id}`, created: true }
    }, session.role)
    if (request.created) {
      const ref = await audit('index.series.restore_request', request.subjectRef, { fourEyesActionId: request.id })
      await notifySecurity({
        event: 'four_eyes_requested',
        tenantId: session.organizationId,
        subjectUserId: null,
        actorUserId: session.userId,
        auditRowId: ref,
        meta: { permission: 'index.override', kind: 'index_override', subjectRef: request.subjectRef },
      })
    }
    return ok('restore_requested', request.id)
  })
}

const ApproveRestore = z.object({ idempotencyKey: Key, seriesId: z.uuid(), minutes: z.string().trim().min(10).max(20000) })

export async function approveRestoreAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.series.restore', permission: 'index.override', schema: ApproveRestore, form, resource: `series:${String(form.get('seriesId') ?? '')}` }, async ({ session, input }) => {
    // SECURITY-R1 SEC-011: the second member confirmed it is them in the last ten minutes
    // (lib/auth/step-up.ts) — approving IS applying here. Before any read.
    requireStepUp(session)
    const decision = await asIndex(session.userId, async (tx) => {
      const found = await seriesByIdOrCode(tx, input.seriesId)
      if (!found) throw new Refused('not_found')
      /* TWO MEMBERS PRESSING APPROVE AT ONCE (Wave 0, 24 Sep 2026). The request was read with
         no lock and approved with no `approved_at is null`, so the second approver's UPDATE
         reached 0902's write-once trigger and the member got an error screen instead of a
         refusal. Now the newest request is locked first — pending ones sort first, so a
         parked demo clock stamping two requests alike cannot put a spent one ahead — the
         second approver waits here, and then reads what the first one left. */
      const req = (await rows<{ id: string; requested_by: string; approved_at: unknown }>(
        tx,
        raw`select id::text, requested_by::text, approved_at from ops.four_eyes_action
             where kind = 'index_override' and subject_ref = ${`series:${found.id}`} and returned_at is null
             order by (approved_at is null) desc, requested_at desc limit 1
             for update`,
      ))[0]
      const approved = req !== undefined && req.approved_at !== null && req.approved_at !== undefined
      // Read after the lock: a racing approver's restore is committed and visible now.
      const s = (await seriesByIdOrCode(tx, found.id)) ?? found
      if (!s.suspendedAt || s.delistedAt) {
        // Restored while this page was open, by the request we would have approved.
        if (approved && !s.delistedAt) throw new Refused('four_eyes_already_approved')
        throw new Refused('series_not_suspended')
      }
      // Nothing pending: never requested, or the newest request was spent on an earlier restore.
      if (!req || approved) throw new Refused('four_eyes_required', 'request the restore first; a second member approves it')
      if (req.requested_by === session.userId) throw new Refused('four_eyes_same_person')
      // 08 §6: the approver may not own the index revenue line. The tag lives in
      // core.staff_tag, read the way P2's requireFourEyes reads it.
      if (await carriesIndexRevenueTag(session.userId)) throw new Refused('four_eyes_revenue_owner')
      const signed = await rows<{ id: string }>(
        tx,
        raw`update ops.four_eyes_action set approved_by = ${session.userId}::uuid, approved_at = ops.now(), executed_at = ops.now()
             where id = ${req.id}::uuid and approved_at is null and returned_at is null
             returning id::text`,
      )
      if (!signed[0]) throw new Refused('four_eyes_already_approved')
      const minutes = await storeIndexDocument(tx, { kind: 'index.minutes', body: input.minutes, uploadedBy: session.userId })
      const d = await rows<{ id: string }>(
        tx,
        raw`insert into index.oversight_decision (kind, subject_ref, outcome, minutes_document_id, four_eyes_id, note)
            values ('override', ${`series:${s.id}`}, 'accepted', ${minutes.id}::uuid, ${req.id}::uuid, 'restore suspended series') returning id::text`,
      )
      await rows(
        tx,
        raw`update index.series set suspended_at = null, suspended_reason = null,
               state = case when exists (select 1 from index.series_point p where p.series_id = ${s.id}::uuid and p.published_at is not null)
                            then 'published'::index.series_state else 'draft'::index.series_state end
             where id = ${s.id}::uuid`,
      )
      return d[0]!.id
    }, session.role)
    return ok('restored', decision)
  })
}

const ReturnRestore = z.object({ idempotencyKey: Key, seriesId: z.uuid(), reason: z.string().trim().min(3).max(1000) })

/* RETURN… (W5-S; w5-staff-lists.md §3.4, §11.2, W5-13, migration 0912). An oversight member who
   will not approve a restore closes the pending request with a reason, and the series stays
   suspended until someone asks again. The same people who may approve may return: a different
   member from the requester, holding `index.override`, not the index revenue owner. The reason
   is kept in the record, behind the barrier (`ops.four_eyes_action`, which app_index reads only
   for `index_override`); the audit row names the series and the request, never the reason. The
   approve already applies (`approveRestoreAction`), so this is the index's only new action. */
export async function returnRestoreAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.series.restore_returned', permission: 'index.override', schema: ReturnRestore, form, resource: `series:${String(form.get('seriesId') ?? '')}` }, async ({ session, input, audit }) => {
    const returned = await asIndex(session.userId, async (tx) => {
      const s = await seriesByIdOrCode(tx, input.seriesId)
      if (!s) throw new Refused('not_found')
      const subjectRef = `series:${s.id}`
      // The pending request, locked: a racing Approve waits here and then finds it returned.
      const req = (await rows<{ id: string; requested_by: string }>(
        tx,
        raw`select id::text, requested_by::text from ops.four_eyes_action
             where kind = 'index_override' and subject_ref = ${subjectRef}
               and approved_at is null and executed_at is null and returned_at is null
             order by requested_at desc limit 1
             for update`,
      ))[0]
      if (!req) throw new Refused('not_found', 'no restore request is waiting for this series')
      if (req.requested_by === session.userId) throw new Refused('four_eyes_same_person')
      if (await carriesIndexRevenueTag(session.userId)) throw new Refused('four_eyes_revenue_owner')
      const done = await rows<{ id: string }>(
        tx,
        raw`update ops.four_eyes_action
               set returned_at = ops.now(), returned_by = ${session.userId}::uuid, return_reason = ${input.reason}
             where id = ${req.id}::uuid and approved_at is null and executed_at is null and returned_at is null
             returning id::text`,
      )
      if (!done[0]) throw new Refused('four_eyes_already_approved')
      return { id: req.id, subjectRef }
    }, session.role)
    await audit('index.series.restore_returned', returned.subjectRef, { fourEyesActionId: returned.id })
    return ok('restore_returned', returned.id)
  })
}

/* PUBLISH TODAY (Round 4 · Part 2, debt register #65): "Record today's calculation" and
   "Publish…" were two acts (A6 §13 debt 1). Now they are one: the series page shows today's value,
   computed live with nothing written, and this action computes it again, records it (the draft
   point and its whole input trail, `writeDraft`) and publishes it, in ONE `asIndex` transaction.

   CHECKED AGAINST WHAT THE READER SAW. The page sends `previewHash` — lib/index/preview.ts over the
   window it showed. The action hashes the window it is about to publish; a difference (a print
   arrived, a pack was held, the day turned, the methodology changed) is `preview_changed`, and
   nothing is written: the reader looks again, then publishes. Nobody publishes a value they did
   not see.

   ORDER, and every refusal before any write: an open index_publication halt first, in its own
   name (08 §11 CB5/CB9); then the series, locked FOR UPDATE so two administrators pressing at
   once publish once (the second waits here, then finds the day published: `already_published`);
   a suspended or de-listed series (`series_suspended`); the preview check; the day already
   published (`already_published`, from `writeDraft`). The database's own guards on the publish
   UPDATE (0008 `index.assert_publishable`: `gov1_entity_missing`, `series_suspended`) are lifted
   by the guard, and because they fire inside the same transaction the draft goes with them —
   a refused publish leaves no draft behind.

   BOTH AUDIT ROWS ARE KEPT. `index.point.assess` names the point with exactly what
   computeWindowAction wrote (as_of, replaced, methodology_version — SEC-018: no pre-publication
   count in the chain), and `index.point.publish` names the same point; the guard then writes its
   outcome row for the act. All three go on the index administrator's chain (the guard's
   audit(), `chain: 'index'`, debt #46). `computeWindowAction` and `publishPointAction` stay
   registered for their callers; the series page no longer draws either. */
const PublishToday = z.object({ idempotencyKey: Key, seriesId: z.uuid(), previewHash: z.string().regex(/^[0-9a-f]{64}$/) })

export async function publishTodayAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.point.publish', permission: 'index.point.publish', schema: PublishToday, form, resource: `series:${String(form.get('seriesId') ?? '')}` }, async ({ session, input, audit }) => {
    const done = await asIndex(session.userId, async (tx) => {
      if (await openPublicationHalt(tx)) throw new Refused('publication_halted')
      const locked = await rows<{ id: string }>(tx, raw`select id::text from index.series where id = ${input.seriesId}::uuid for update`)
      if (!locked[0]) throw new Refused('not_found')
      const series = await seriesByIdOrCode(tx, input.seriesId)
      if (!series) throw new Refused('not_found')
      if (series.suspendedAt || series.delistedAt) throw new Refused('series_suspended')
      const w = await computeWindow(tx, series)
      if (previewHash(w) !== input.previewHash) throw new Refused('preview_changed')
      let written: { pointId: string; replaced: string | null }
      try {
        written = await writeDraft(tx, series, w, session.userId)
      } catch (e) {
        if ((e as { indexRefusal?: string }).indexRefusal === 'already_published') throw new Refused('already_published')
        throw e
      }
      // The database guard (0008 index.assert_publishable) runs on this UPDATE.
      await rows(tx, raw`update index.series_point set published_at = ops.now() where id = ${written.pointId}::uuid and published_at is null`)
      await rows(tx, raw`update index.series set state = 'published' where id = ${series.id}::uuid and state = 'draft'`)
      return { ...written, w }
    }, session.role)
    const flagged = done.w.assessment.draft.flagged
    await audit('index.point.assess', `series_point:${done.pointId}`, {
      as_of: done.w.asOf,
      replaced: done.replaced,
      methodology_version: done.w.params.version,
    })
    await audit('index.point.publish', `series_point:${done.pointId}`, {
      as_of: done.w.asOf,
      flagged,
      methodology_version: done.w.params.version,
    })
    return ok(flagged ? 'published_flagged' : 'published_unflagged', done.pointId)
  })
}
