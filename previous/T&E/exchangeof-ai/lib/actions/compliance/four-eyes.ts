/* The four-eyes request/approve primitive (08 §6), shared by `/compliance/ladder` and
   `/compliance/ladder/appeals` (lift) and `/compliance/halts` (restore). Two steps, always in
   this order:

     1. REQUEST — a compliance/head_compliance person opens `ops.four_eyes_action`
        (`requested_by = session.userId`) for ONE subject in the kind's own format
        (`FOUR_EYES_SUBJECT`, lib/auth/access.ts). One open request per subject: "open" means
        not yet EXECUTED, so a second request cannot sit beside an approved, unapplied one
        and take its place in the verdict.
     2. APPROVE — a DIFFERENT person, holding the same permission, approves it. The builder
        is bound to its kind: an id posted from another kind's page answers `not_found`
        rather than approving a row the seat does not hold the verb for. The
        not-the-revenue-owner rule runs HERE as well as at use
        (`lib/auth/access.ts#requireFourEyes`), so a disqualified signature is never written.

   A payout destination change is not built on this pair. It is started by the organisation's
   OWNER on /settings/payout (lib/actions/register/payout.ts), carries the values it asks
   for, and is approved and applied in one step on /compliance/payouts (payouts.ts). The
   types below exclude its kind, and the handlers refuse it at runtime too.

   WAVE 5 (W5-S; w5-staff-lists.md §3.4, §11.2, W5-13, W5-14). The staff sheet shows a
   two-person check as "check the change, then approve and apply": one press, one transaction.
   `approveAndApplyHandler(kind, apply)` approves the request and runs the kind's own effect in
   the same transaction, then spends the approval — so a lift or a restore is never approved
   and left waiting for a third press. And a request can now be RETURNED
   (`returnFourEyesHandler`, migration 0912): a different person holding the approving verb
   closes it with a reason, and the subject is free for a new request. Every "open request"
   read treats a returned row as closed. The separate approve and apply exports are gone
   (Round 4 · Part 2, debt register #63): `approveAndApplyHandler` and `returnFourEyesHandler`
   are the only second-person verbs, and the "then approve and apply" sentence above is the
   whole protocol.

   This module is NOT "use server" — like lib/actions/compliance/guard.ts, it exports handler
   BUILDERS, not Server Actions; each area's own "use server" file (ladder.ts, halts.ts,
   appeals.ts) binds them to its own concrete permission and `kind`, and exports the
   fixed-signature `(prevState, formData)` function React's `useActionState` needs. */
import { z } from 'zod'

import { FOUR_EYES_KIND, type FourEyesKind } from '@/domain/enums'
import { approverCarriesRevenueTag, consumeFourEyes, FourEyesAlreadyExecuted, isFourEyesSubject, type FourEyesVerdict } from '@/lib/auth/access'
import type { Permission } from '@/lib/auth/roles'
import { requireStepUp } from '@/lib/auth/step-up'
import { notifySecurity } from '@/lib/notify/security'
import { asCompliance, raw, rows, type Tx } from '@/lib/queries/compliance/sql'
import type { ComplianceRefusalCode } from '@/components/compliance/refusals'
import { blank } from './input'
import { ok, Refused, type Handler } from './guard'
import type { ComplianceActionState } from '@/components/compliance/action-state'

/** The kinds compliance requests and approves in two steps. */
export type StagedFourEyesKind = Exclude<FourEyesKind, 'payout_destination_change'>

const PAYOUT_KIND: FourEyesKind = 'payout_destination_change'

const present = (v: unknown): boolean => v !== null && v !== undefined

export const RequestFourEyesInput = z.object({
  kind: z.enum(FOUR_EYES_KIND),
  subjectRef: z.string().min(1).max(300),
  note: blank(z.string().max(1000)),
  revalidate: z.string().min(1),
  idempotencyKey: z.string().min(8),
})

/* WHO IS TOLD (SECURITY-R1 SEC-034). A request that nobody hears about waits until someone
   happens to open the page. Each request queues `four_eyes.requested` to every seat of the
   staff organisation that holds the approving verb — the same verb the page's approve action
   asserts (`approvingPermission`) — through lib/notify/security.ts, which decides the audience
   and never fails the request. The mail names the kind and the subject reference, never the
   organisation a ladder step or a halt is about. */
export function requestFourEyesHandler(fixedKind: StagedFourEyesKind, approvingPermission: Permission): Handler<z.output<typeof RequestFourEyesInput>, ComplianceActionState> {
  return async ({ session, input, audit }) => {
    if (input.kind === PAYOUT_KIND) {
      throw new Refused('permission_denied', 'a payout destination change is requested by the organisation owner on /settings/payout (08 §6)')
    }
    if (input.kind !== fixedKind) throw new Refused('not_found', 'kind mismatch')
    if (!isFourEyesSubject(fixedKind, input.subjectRef)) throw new Refused('not_found', `the subject is not a ${fixedKind} subject`)
    const inserted = await asCompliance(session, async (tx) => {
      // Two officers pressing Request at the same moment must not both find nothing open.
      await tx.execute(raw`select pg_advisory_xact_lock(hashtextextended(${`four_eyes:${input.subjectRef}`}, 0))`)
      const open = await rows<{ id: string }>(
        tx,
        // A returned request is closed (0912): it no longer holds the subject.
        raw`select id from ops.four_eyes_action where kind = ${input.kind}::ops.four_eyes_kind and subject_ref = ${input.subjectRef} and executed_at is null and returned_at is null`,
      )
      if (open.length > 0) throw new Refused('already_decided', 'a request is already open for this subject')
      return rows<{ id: string }>(
        tx,
        raw`
          insert into ops.four_eyes_action (kind, subject_ref, requested_by, note)
          values (${input.kind}::ops.four_eyes_kind, ${input.subjectRef}, ${session.userId}::uuid, ${input.note ?? null})
          returning id::text
        `,
      )
    })
    const ref = await audit('compliance.four_eyes.requested', `four_eyes_action:${inserted[0]?.id}`, { kind: input.kind, subjectRef: input.subjectRef })
    await notifySecurity({
      event: 'four_eyes_requested',
      tenantId: session.organizationId,
      subjectUserId: null,
      actorUserId: session.userId,
      auditRowId: ref,
      meta: { permission: approvingPermission, kind: input.kind, subjectRef: input.subjectRef },
    })
    return ok('four_eyes_requested', inserted[0]?.id)
  }
}

type RequestLock = {
  kind: string
  subject_ref: string
  requested_by: string
  approved_by: string | null
  approved_at: unknown
  executed_at: unknown
  returned_at: unknown
}

/** One request, locked for this transaction: a second press of Approve and apply or Return…
 *  on the same request waits here, then reads what the first one left. */
async function lockRequest(tx: Tx, id: string): Promise<RequestLock | undefined> {
  const found = await rows<RequestLock>(
    tx,
    raw`select kind::text as kind, subject_ref, requested_by::text as requested_by, approved_by::text as approved_by,
               approved_at, executed_at, returned_at
          from ops.four_eyes_action where id = ${id}::uuid for update`,
  )
  return found[0]
}

export const ApproveAndApplyFourEyesInput = z.object({
  fourEyesActionId: z.string().uuid(),
  idempotencyKey: z.string().min(8),
})

/** What a kind's effect did: the success code the sheet reads, and its own audit row — the
 *  second of the two (the approval is the first). */
export type FourEyesApplied = {
  outcome: string
  audit: { action: string; resource: string; meta?: Record<string, string | number | boolean | null> }
}

/** The kind's effect, run inside the approving transaction: it reads the SUBJECT from the
 *  request row (never from the form) and changes exactly that subject, or refuses. */
export type FourEyesApply = (tx: Tx, request: { id: string; subjectRef: string }) => Promise<FourEyesApplied>

/* APPROVE AND APPLY, ONE PRESS (W5-S; A5 §11.2, W5-14). In one transaction, in this order:

     1. the step-up (SEC-011) — before any read;
     2. the request is locked FOR UPDATE, and must be this kind's, not executed and not returned;
     3. the second person: never the requester (`four_eyes_same_person`), never the revenue
        owner of the line (`four_eyes_revenue_owner`);
     4. the approval is written (`approved_at is null` in the WHERE — two presses sign once);
     5. `apply(tx)` changes the subject;
     6. the approval is spent (`consumeOrRefuse`), so it authorises this one change.

   Then two audit rows: `compliance.four_eyes.approved`, then the effect's own.

   A request approved under the two-step flow and never applied (before W5-S the approve and the
   apply were separate presses) is applied, not approved again: the signature on it is judged
   once more at use — the approver must still not carry the revenue-owner tag, as
   `requireFourEyes` judged it — and the pressing seat must not be the requester. Only the
   effect's audit row is written then; the approval's was written when it was given. */
export function approveAndApplyHandler(fixedKind: StagedFourEyesKind, apply: FourEyesApply): Handler<z.output<typeof ApproveAndApplyFourEyesInput>, ComplianceActionState> {
  return async ({ session, input, audit }) => {
    requireStepUp(session)
    const id = input.fourEyesActionId
    const done = await asCompliance(session, async (tx) => {
      const row = await lockRequest(tx, id)
      if (!row || row.kind !== fixedKind) throw new Refused('not_found')
      if (present(row.executed_at)) throw new Refused('four_eyes_already_executed')
      if (present(row.returned_at)) throw new Refused('already_decided')
      if (row.requested_by === session.userId) throw new Refused('four_eyes_same_person')
      if (await approverCarriesRevenueTag(tx, session.userId, fixedKind)) throw new Refused('four_eyes_revenue_owner')
      let signed = false
      if (present(row.approved_at)) {
        if (row.approved_by !== null && (await approverCarriesRevenueTag(tx, row.approved_by, fixedKind))) throw new Refused('four_eyes_revenue_owner')
      } else {
        const approved = await rows<{ id: string }>(
          tx,
          raw`update ops.four_eyes_action set approved_by = ${session.userId}::uuid, approved_at = ops.now()
               where id = ${id}::uuid and approved_at is null and executed_at is null and returned_at is null
               returning id::text`,
        )
        if (!approved[0]) throw new Refused('already_decided')
        signed = true
      }
      const applied = await apply(tx, { id, subjectRef: row.subject_ref })
      await consumeOrRefuse(tx, id)
      return { applied, signed }
    })
    if (done.signed) await audit('compliance.four_eyes.approved', `four_eyes_action:${id}`, { kind: fixedKind })
    await audit(done.applied.audit.action, done.applied.audit.resource, { ...(done.applied.audit.meta ?? {}), fourEyesActionId: id })
    return ok(done.applied.outcome)
  }
}

const UUID = '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'
const HALT_SUBJECT = new RegExp(`^halt:${UUID}$`)
const SANCTION_SUBJECT = new RegExp(`^sanction_event:${UUID}$`)

/** `halt_restore`'s effect: the halt the request names is restored, bound to this approval
 *  (`restore_four_eyes_id`). A halt already restored refuses; the approval is not spent. */
export const applyHaltRestore: FourEyesApply = async (tx, request) => {
  const haltId = HALT_SUBJECT.exec(request.subjectRef)?.[1]
  if (!haltId) throw new Refused('not_found', 'the request does not name a halt')
  const done = await rows<{ id: string }>(
    tx,
    raw`update ops.halt set restored_at = ops.now(), restore_four_eyes_id = ${request.id}::uuid
         where id = ${haltId}::uuid and restored_at is null
         returning id::text`,
  )
  if (!done[0]) throw new Refused('not_found', 'this halt is already restored')
  return { outcome: 'halt_restored', audit: { action: 'compliance.halts.restored', resource: `halt:${haltId}` } }
}

/** `lift_suspension`'s effect, from the ladder or an appeal: the ladder step the request names is
 *  lifted, bound to this approval (`lift_four_eyes_id`, 0009 `sanction_lift_needs_four_eyes`). A
 *  step already lifted refuses. An appeal decided "overturned" afterwards finds it lifted and
 *  spends nothing (appeals.ts). */
export const applySanctionLift: FourEyesApply = async (tx, request) => {
  const eventId = SANCTION_SUBJECT.exec(request.subjectRef)?.[1]
  if (!eventId) throw new Refused('not_found', 'the request does not name a ladder step')
  const done = await rows<{ tenant_id: string }>(
    tx,
    raw`update compliance.sanction_event
           set lifted_at = ops.now(), lift_four_eyes_id = ${request.id}::uuid
         where id = ${eventId}::uuid and lifted_at is null
         returning tenant_id::text as tenant_id`,
  )
  if (!done[0]) throw new Refused('not_found', 'this ladder step is already lifted')
  return { outcome: 'ladder_step_lifted', audit: { action: 'compliance.ladder.lifted', resource: `sanction_event:${eventId}`, meta: { tenantId: done[0].tenant_id } } }
}

export const ReturnFourEyesInput = z.object({
  fourEyesActionId: z.string().uuid(),
  // Required, and kept in the record (0912 `return_reason`); never shown to a customer.
  reason: z.string().trim().min(3).max(1000),
  idempotencyKey: z.string().min(8),
})

/* RETURN… (W5-S; A5 §3.4, W5-13, migration 0912). A second person closes a request without
   approving it, with a reason. The same people who may approve it may return it: a different
   person from the requester (the requester would withdraw — not built), holding the approving
   verb (`permission`, asserted by the guard), and not the revenue owner of the line (the sheet
   shows that seat the requester's sentence and no button). A request already approved,
   executed or returned is decided. Returned is final; the subject is free for a new request.
   One audit row, `compliance.four_eyes.returned`, naming the request and never the reason. */
export function returnFourEyesHandler(fixedKind: FourEyesKind, permission: Permission): Handler<z.output<typeof ReturnFourEyesInput>, ComplianceActionState> {
  return async ({ session, input, audit }) => {
    const id = input.fourEyesActionId
    await asCompliance(session, async (tx) => {
      const row = await lockRequest(tx, id)
      if (!row || row.kind !== fixedKind) throw new Refused('not_found')
      if (present(row.executed_at)) throw new Refused('four_eyes_already_executed')
      if (present(row.approved_at) || present(row.returned_at)) throw new Refused('already_decided')
      if (row.requested_by === session.userId) throw new Refused('four_eyes_same_person')
      if (await approverCarriesRevenueTag(tx, session.userId, fixedKind)) throw new Refused('four_eyes_revenue_owner')
      const returned = await rows<{ id: string }>(
        tx,
        raw`update ops.four_eyes_action
               set returned_at = ops.now(), returned_by = ${session.userId}::uuid, return_reason = ${input.reason}
             where id = ${id}::uuid and approved_at is null and executed_at is null and returned_at is null
             returning id::text`,
      )
      if (!returned[0]) throw new Refused('already_decided')
    })
    await audit('compliance.four_eyes.returned', `four_eyes_action:${id}`, { kind: fixedKind, permission })
    return ok('four_eyes_returned')
  }
}

/** A verdict that is not `ok`, as the refusal the officer reads. `notYet` names the code for
 *  "nothing approved to use yet" — `four_eyes_not_requested` on the ladder and halt pages,
 *  `four_eyes_required` where the verdict gates a decision (appeals). */
export function fourEyesRefusal(reason: Extract<FourEyesVerdict, { ok: false }>['reason'], notYet: ComplianceRefusalCode): ComplianceRefusalCode {
  switch (reason) {
    case 'same_person':
      return 'four_eyes_same_person'
    case 'revenue_owner':
      return 'four_eyes_revenue_owner'
    case 'already_executed':
      return 'four_eyes_already_executed'
    default:
      return notYet
  }
}

/** `consumeFourEyes`, with its "already used" answer as this area's refusal. */
export async function consumeOrRefuse(tx: Tx, actionId: string): Promise<void> {
  try {
    await consumeFourEyes(tx, actionId)
  } catch (e) {
    if (e instanceof FourEyesAlreadyExecuted) throw new Refused('four_eyes_already_executed')
    throw e
  }
}
