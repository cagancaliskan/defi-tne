'use server'
/* Re-freeze a settled price (Round 4 · Part 2, debt register #59; L-TRANSFERS). The desk lead
   only, after step-up and with a written reason, and only once the signed copy is unreadable
   (`signed_copy_unreadable`): a NEW settled-price document naming the one it replaces — rfq and
   desk trades only. The rules live in ./core/refreeze.ts; this is the form's door (`runForm`: the
   session, the zod boundary, the client idempotency key), and the operation writes one
   `transfers.settled_price.refreeze` row. The registry row's verb is `evidence_pack.write` (desk
   and desk lead); the desk-lead-only rule and the step-up are asserted inside the operation. */
import { z } from 'zod'
import { refreezeSettledPrice, REFREEZE_REASON_MAX } from './core/refreeze'
import { runForm } from './form'
import type { TransferState } from './state'

type Out = Record<string, string | number | boolean | null>
const Refreeze = z.object({
  idempotencyKey: z.string().min(8),
  sliceId: z.string().uuid(),
  reason: z.string().trim().min(1).max(REFREEZE_REASON_MAX),
})

export async function refreezeSettledPriceAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  return runForm(Refreeze, form, (i, actor) => refreezeSettledPrice({ sliceId: i.sliceId, reason: i.reason }, actor))
}
