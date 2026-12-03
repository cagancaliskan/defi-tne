'use server'
/* `/compliance/ladder` — 08 §3.4. Stepping the ladder forward (warning → suspended →
   delisted, the 2·1 subset) is by `compliance` alone. LIFTING a step is four-eyes
   (08 §6/§11): request → a distinct second approver who approves and lifts in ONE press
   (`approveAndApplyLadderLiftAction`, four-eyes.ts `approveAndApplyHandler`): the approval is
   read `FOR UPDATE`, consumed, and only then is `lifted_at` written — so the distinct-approver
   and not-the-revenue-owner checks hold at the moment of use, and an approval lifts one step
   once. */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { SANCTION_STEP } from '@/domain/enums'
import { routes } from '@/lib/routes'
import { asCompliance, raw, rows } from '@/lib/queries/compliance/sql'
import {
  applySanctionLift,
  approveAndApplyHandler,
  requestFourEyesHandler,
  returnFourEyesHandler,
  ApproveAndApplyFourEyesInput,
  RequestFourEyesInput,
  ReturnFourEyesInput,
} from './four-eyes'
import { guarded, ok, Refused, type Handler } from './guard'
import { ladderIndexOf, LADDER_ORDER } from '@/components/compliance/ladder'
import type { ComplianceActionState } from '@/components/compliance/action-state'

const StepInput = z.object({
  tenantId: z.string().uuid(),
  step: z.enum(SANCTION_STEP),
  trigger: z.string().min(3).max(1000),
  publicFlag: z.coerce.boolean().default(false),
  idempotencyKey: z.string().min(8),
})

const stepHandler: Handler<z.output<typeof StepInput>, ComplianceActionState> = async ({ session, input, audit }) => {
  const current = await asCompliance(session, (tx) =>
    rows<{ step: string | null }>(tx, raw`select step::text from compliance.sanction_event where tenant_id = ${input.tenantId}::uuid and lifted_at is null order by at desc limit 1`),
  )
  const currentStep = current[0]?.step ?? null
  const toIdx = LADDER_ORDER.indexOf(input.step as (typeof LADDER_ORDER)[number])
  if (toIdx >= 0 && toIdx !== ladderIndexOf(currentStep) + 1) throw new Refused('ladder_step_out_of_sequence', `current: ${currentStep ?? 'none'}`)

  const inserted = await asCompliance(session, (tx) =>
    rows<{ id: string }>(
      tx,
      raw`
        insert into compliance.sanction_event (tenant_id, step, trigger, authority_user_id, public)
        values (${input.tenantId}::uuid, ${input.step}::compliance.sanction_step, ${input.trigger}, ${session.userId}::uuid, ${input.publicFlag})
        returning id::text
      `,
    ),
  )
  await audit('compliance.ladder.step_applied', `sanction_event:${inserted[0]?.id}`, { tenantId: input.tenantId, step: input.step })
  revalidatePath(routes.compliance.records)
  return ok('ladder_step_applied', inserted[0]?.id)
}
export async function stepLadderAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  return guarded({ action: 'compliance.ladder.step_applied', permission: 'compliance.ladder.step', schema: StepInput, form }, stepHandler)
}

export async function requestLadderLiftAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  const state = await guarded(
    { action: 'compliance.four_eyes.requested', permission: 'compliance.ladder.lift', schema: RequestFourEyesInput, form },
    requestFourEyesHandler('lift_suspension', 'compliance.ladder.lift'),
  )
  revalidatePath(routes.compliance.records)
  return state
}

/* WAVE 5 (W5-S; w5-staff-lists.md §3.4, §5.5, W5-14): the lift sheet's two-person check —
   "Approve and apply" approves the lift request and lifts the ladder step it names in ONE
   transaction (four-eyes.ts `approveAndApplyHandler`), "Return…" closes the request with a
   reason (0912). The separate approve and apply exports are deleted (debt register #63, Round 4 ·
   Part 2): the one press is the only way a lift is approved and applied. */
export async function approveAndApplyLadderLiftAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  const state = await guarded(
    { action: 'compliance.ladder.lifted', permission: 'compliance.ladder.lift', schema: ApproveAndApplyFourEyesInput, form },
    approveAndApplyHandler('lift_suspension', applySanctionLift),
  )
  revalidatePath(routes.compliance.records)
  revalidatePath(routes.compliance.root)
  return state
}

export async function returnLadderLiftAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  const state = await guarded(
    { action: 'compliance.four_eyes.returned', permission: 'compliance.ladder.lift', schema: ReturnFourEyesInput, form },
    returnFourEyesHandler('lift_suspension', 'compliance.ladder.lift'),
  )
  revalidatePath(routes.compliance.records)
  revalidatePath(routes.compliance.root)
  return state
}
