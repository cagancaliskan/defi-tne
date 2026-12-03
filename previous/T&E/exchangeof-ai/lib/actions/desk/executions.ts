'use server'
/* `/desk/executions/[sliceId]` — the three-operation confirmation the provider gives out of
   band, entered by the desk, and the failed path (P5B-desk.md build item 5; 19 §2; 20 §3;
   20 §8 A7).

   Doors onto the Transfers core (WAVE3-FIX; `lib/actions/transfers/doors.ts`):

     · `recordExecutionAction` → `recordExecution`: all three operations or nothing (refused
       before a row is written, and the `execution_three_operations` CHECK behind it); the
       execution confirmation and its hashed document; the fee assessment FINALISED (the
       launch waiver decided here, 20 §6), which `g_settled` requires; `consented →
       executed`; and, when the desk enters it, the provider's statement of what it bills
       the buyer (amount and units, 0612) — the obligation leg of the reconciliation (05 §4.4).
     · `reportFailedExecutionAction` → `reportExecutionFailure`: logged against the
       provider's consent record at once (A7); the exit to `failed_execution` and the full
       refund follow only once the ten-business-day window has closed.

   Neither door writes `market.execution_confirmation` or a `state` column itself. */
import { revalidatePath } from 'next/cache'
import type { z } from 'zod'

import { actorFromSession } from '@/lib/actions/transfers/actor'
import { recordExecution, reportExecutionFailure } from '@/lib/actions/transfers/core/execution'
import { DeskExecutionFailureInput, DeskExecutionInput, toDeskState } from '@/lib/actions/transfers/doors'
import { routes } from '@/lib/routes'
import { guarded, type Handler } from './guard'
import type { DeskActionState } from '@/components/desk/action-state'

const confirmHandler: Handler<z.output<typeof DeskExecutionInput>, DeskActionState> = async ({ session, input }) => {
  const outcome = await recordExecution(
    {
      sliceId: input.sliceId,
      opProvisioned: input.opProvisioned === 'true',
      opBillingReattributed: input.opBillingReattributed === 'true',
      opObligationNetted: input.opObligationNetted === 'true',
      buyerProviderTenantRef: input.buyerProviderTenantRef,
      statementAmount: input.statementAmount ?? null,
      statementUnits: input.statementUnits ?? null,
    },
    actorFromSession(session, input.idempotencyKey),
  )
  if (outcome.status === 'ok') {
    revalidatePath(routes.desk.transfers)
  }
  return toDeskState(outcome, 'executionConfirmationId')
}

export async function recordExecutionAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  // SECURITY-R2 SEC2-025: a confirmed execution finalises the fee and releases the settlement — a
  // fresh step-up.
  return guarded({ action: 'desk.executions.confirmed', permission: 'slice.transition.executed', schema: DeskExecutionInput, form, stepUp: true }, confirmHandler)
}

const failedHandler: Handler<z.output<typeof DeskExecutionFailureInput>, DeskActionState> = async ({ session, input }) => {
  const outcome = await reportExecutionFailure({ sliceId: input.sliceId, reason: input.reason }, actorFromSession(session, input.idempotencyKey))
  if (outcome.status === 'ok') {
    revalidatePath(routes.desk.transfers)
  }
  return toDeskState(outcome)
}

export async function reportFailedExecutionAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.executions.reported_failed', permission: 'slice.exit.failed_execution', schema: DeskExecutionFailureInput, form }, failedHandler)
}
