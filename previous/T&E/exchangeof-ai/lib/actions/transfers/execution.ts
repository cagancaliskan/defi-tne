'use server'
/* Server Actions: execution (19 §2 the three operations; 20 §3; 20 §8 A7). */
import { z } from 'zod'
import { recordExecution, reportExecutionFailure } from './core/execution'
import { checkbox, runForm } from './form'
import type { TransferState } from './state'

type Out = Record<string, string | number | boolean | null>
const uuid = z.string().uuid()

const RecordExecution = z.object({
  idempotencyKey: z.string().min(8),
  sliceId: uuid,
  opProvisioned: z.unknown().transform(checkbox),
  opBillingReattributed: z.unknown().transform(checkbox),
  opObligationNetted: z.unknown().transform(checkbox),
  buyerProviderTenantRef: z.string().min(1).max(200),
  documentId: uuid.optional(),
  confirmedByAuthorityUserId: uuid.optional(),
  // The provider's statement (lane L10, 0612): what it bills the buyer for the slice, and the units — both or neither,
  // checked by the core (`statementOf`); a blank field is absent.
  statementAmount: z.string().trim().max(32).optional(),
  statementUnits: z.string().trim().max(32).optional(),
})

export async function recordExecutionAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  return runForm(RecordExecution, form, (i, actor) => recordExecution(i, actor))
}

const ReportFailure = z.object({ idempotencyKey: z.string().min(8), sliceId: uuid, reason: z.string().min(1).max(2000) })

export async function reportExecutionFailureAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  return runForm(ReportFailure, form, (i, actor) => reportExecutionFailure(i, actor))
}
