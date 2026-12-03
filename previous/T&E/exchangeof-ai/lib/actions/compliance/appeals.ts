'use server'
/* `/compliance/ladder/appeals` — 08 §3.5: filed within the window, decided within 10
   business days, published, and — when overturned — retroactively restored with a fee
   credit. Filing itself is recorded by compliance on the member's behalf (no customer-
   facing appeal form exists in this wave — flagged in this package's report as a request
   to whichever package eventually builds `/settings` or a member-facing ladder view). */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { requireFourEyes } from '@/lib/auth/access'
import { requireStepUp } from '@/lib/auth/step-up'
import { routes } from '@/lib/routes'
import { asCompliance, raw, rows } from '@/lib/queries/compliance/sql'
import {
  applySanctionLift,
  approveAndApplyHandler,
  consumeOrRefuse,
  fourEyesRefusal,
  requestFourEyesHandler,
  returnFourEyesHandler,
  ApproveAndApplyFourEyesInput,
  RequestFourEyesInput,
  ReturnFourEyesInput,
} from './four-eyes'
import { blank } from './input'
import { guarded, ok, Refused, type Handler } from './guard'
import type { ComplianceActionState } from '@/components/compliance/action-state'

/* THE APPEAL BELONGS TO THE LADDER STEP'S ORGANISATION (SECURITY-R1 SEC-053). The tenant used
   to come from the form, so an appeal could be filed against one organisation's ladder step
   under another's name. It is now read from the sanction event itself; a posted `tenantId`
   (the page still sends one) must agree or the step does not exist for this request. The
   check-then-insert pair became one INSERT … ON CONFLICT on 0906's
   `appeal_one_per_sanction_event`, so two submits file one appeal. */
const FileAppealInput = z.object({
  sanctionEventId: z.string().uuid(),
  tenantId: z.string().uuid().optional(),
  idempotencyKey: z.string().min(8),
})

const fileHandler: Handler<z.output<typeof FileAppealInput>, ComplianceActionState> = async ({ session, input, audit }) => {
  const filed = await asCompliance(session, async (tx) => {
    const event = await rows<{ tenant_id: string }>(tx, raw`select tenant_id::text as tenant_id from compliance.sanction_event where id = ${input.sanctionEventId}::uuid`)
    const tenantId = event[0]?.tenant_id
    if (!tenantId) throw new Refused('not_found')
    if (input.tenantId !== undefined && input.tenantId !== tenantId) throw new Refused('not_found', 'the ladder step belongs to another organisation')
    const inserted = await rows<{ id: string }>(
      tx,
      raw`
        insert into compliance.appeal (tenant_id, sanction_event_id, filed_by)
        values (${tenantId}::uuid, ${input.sanctionEventId}::uuid, ${session.userId}::uuid)
        on conflict (sanction_event_id) do nothing
        returning id::text
      `,
    )
    if (!inserted[0]) throw new Refused('already_decided', 'an appeal is already on file for this ladder step')
    return { id: inserted[0].id, tenantId }
  })
  await audit('compliance.appeals.filed', `appeal:${filed.id}`, { sanctionEventId: input.sanctionEventId, tenantId: filed.tenantId })
  revalidatePath(routes.compliance.root)
  return ok('appeal_filed', filed.id)
}
export async function fileAppealAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  return guarded({ action: 'compliance.appeals.filed', permission: 'compliance.appeal.decide', schema: FileAppealInput, form }, fileHandler)
}

/* Overturning an appeal lifts the sanction (08 §3.5), and `compliance.sanction_event`
   carries `sanction_lift_needs_four_eyes` (0009) — the same CHECK `/compliance/ladder`'s own
   lift flow satisfies via `requestLadderLiftAction` and `approveAndApplyLadderLiftAction`. The
   request below binds the identical `lift_suspension` four-eyes kind to the appeal, so an
   appeal's sanction event can be authorised for lift without sending the officer to the ladder
   page; the second person approves and lifts in one press (`approveAndApplyAppealLiftAction`,
   below), and `decideAppealAction` spends an approved verdict only when the step is not lifted
   yet. */
export async function requestAppealLiftAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  const state = await guarded(
    { action: 'compliance.four_eyes.requested', permission: 'compliance.ladder.lift', schema: RequestFourEyesInput, form },
    requestFourEyesHandler('lift_suspension', 'compliance.ladder.lift'),
  )
  revalidatePath(routes.compliance.root)
  return state
}

const DecideAppealInput = z.object({
  appealId: z.string().uuid(),
  decision: z.enum(['upheld', 'overturned']),
  note: blank(z.string().max(2000)),
  feeCreditAmount: blank(z.string().max(30)),
  feeCreditCurrency: blank(z.string().length(3)),
  idempotencyKey: z.string().min(8),
})

const decideHandler: Handler<z.output<typeof DecideAppealInput>, ComplianceActionState> = async ({ session, input, audit }) => {
  const overturned = input.decision === 'overturned'
  // SECURITY-R1 SEC-011: overturning spends a four-eyes approval (the lift) — a confirmed act.
  if (overturned) requireStepUp(session)

  // 08 §6: overturning is never a side effect of one officer's decision — the sanction is
  // lifted only through an approved `lift_suspension` four-eyes action (requester ≠
  // approver, and the approver may not carry `revenue_owner:desk`), requested/approved via
  // `requestAppealLiftAction` above (or `/compliance/ladder`'s own identical request — same
  // kind, same subject_ref). Deciding "overturned"
  // without that verdict refuses rather than publishing a restoration the database would
  // then refuse (`sanction_lift_needs_four_eyes`, 0009) — the appeal stays undecided so the
  // officer can complete the four-eyes flow and retry.
  //
  // ONE transaction (Wave 0, 24 Sep 2026): the decision, the lift and the approval's
  // `executed_at` commit together or not at all, and the approval is consumed so it cannot
  // lift anything a second time. A sanction ALREADY lifted (on /compliance/ladder, say) needs
  // no fresh approval: there is nothing left to lift, so nothing is consumed.
  await asCompliance(session, async (tx) => {
    const found = await rows<{ decision: string | null; sanction_event_id: string }>(
      tx,
      raw`select decision, sanction_event_id from compliance.appeal where id = ${input.appealId}::uuid for update`,
    )
    const row = found[0]
    if (!row) throw new Refused('not_found')
    if (row.decision !== null) throw new Refused('appeal_already_decided')

    let liftFourEyesId: string | null = null
    if (overturned) {
      const sanction = await rows<{ lifted_at: unknown }>(
        tx,
        raw`select lifted_at from compliance.sanction_event where id = ${row.sanction_event_id}::uuid for update`,
      )
      const alreadyLifted = sanction[0]?.lifted_at !== null && sanction[0]?.lifted_at !== undefined
      if (!alreadyLifted) {
        const verdict = await requireFourEyes('lift_suspension', `sanction_event:${row.sanction_event_id}`, tx)
        if (!verdict.ok) throw new Refused(fourEyesRefusal(verdict.reason, 'four_eyes_required'))
        await consumeOrRefuse(tx, verdict.actionId)
        liftFourEyesId = verdict.actionId
      }
    }

    await tx.execute(raw`
      update compliance.appeal
         set decision = ${input.decision}, decided_by = ${session.userId}::uuid, decided_at = ops.now(),
             decision_note = ${input.note ?? null}, published_at = ops.now(),
             restored_at = case when ${overturned} then ops.now() else restored_at end,
             fee_credit_amount = case when ${overturned} then ${input.feeCreditAmount ?? null}::numeric else null end,
             fee_credit_currency = case when ${overturned} then ${input.feeCreditCurrency ?? null} else null end
       where id = ${input.appealId}::uuid
    `)
    if (liftFourEyesId) {
      await tx.execute(raw`
        update compliance.sanction_event
           set lifted_at = ops.now(), lift_four_eyes_id = ${liftFourEyesId}::uuid
         where id = ${row.sanction_event_id}::uuid and lifted_at is null
      `)
    }
  })
  await audit('compliance.appeals.decided', `appeal:${input.appealId}`, { decision: input.decision })
  revalidatePath(routes.compliance.root)
  revalidatePath(routes.compliance.records)
  return ok(`appeal_${input.decision}`)
}
export async function decideAppealAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  return guarded({ action: 'compliance.appeals.decided', permission: 'compliance.appeal.decide', schema: DecideAppealInput, form }, decideHandler)
}

/* WAVE 5 (W5-S; w5-staff-lists.md §3.4, §5.5, W5-14): an appeal's lift, as a two-person check
   in the To do sheet. "Approve and apply" approves the `lift_suspension` request and lifts the
   ladder step in ONE transaction — the same effect as the ladder's own (four-eyes.ts
   `applySanctionLift`) — so deciding the appeal "overturned" afterwards finds the step lifted and
   spends nothing (`decideHandler` above). "Return…" closes the request with a reason (0912). The
   separate approve export is deleted (debt register #63, Round 4 · Part 2). */
export async function approveAndApplyAppealLiftAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  const state = await guarded(
    { action: 'compliance.ladder.lifted', permission: 'compliance.ladder.lift', schema: ApproveAndApplyFourEyesInput, form },
    approveAndApplyHandler('lift_suspension', applySanctionLift),
  )
  revalidatePath(routes.compliance.root)
  revalidatePath(routes.compliance.records)
  return state
}

export async function returnAppealLiftAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  const state = await guarded(
    { action: 'compliance.four_eyes.returned', permission: 'compliance.ladder.lift', schema: ReturnFourEyesInput, form },
    returnFourEyesHandler('lift_suspension', 'compliance.ladder.lift'),
  )
  revalidatePath(routes.compliance.root)
  return state
}
