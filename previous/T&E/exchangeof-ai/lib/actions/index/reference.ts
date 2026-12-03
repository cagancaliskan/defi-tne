'use server'
/* /index/reference — Hold / Release on a reference row (20 §5 (ii) outlier hold; 04 §8.4 P18).

   A held row still settled; holding only takes it out of the series inputs until an
   administrator releases it. Both moves are audited as `index.point.hold` with the direction,
   because a hold that can be lifted silently is not a control. */
import { z } from 'zod'

import type { IndexActionState } from '@/components/index/action-state'
import { asIndex, raw, rows } from '@/lib/queries/index/sql'
import { guarded, ok, Refused } from './guard'

const Hold = z.object({
  idempotencyKey: z.string().min(8),
  referenceId: z.uuid(),
  direction: z.enum(['hold', 'release']),
  reason: z.string().trim().min(3).max(500),
})

export async function holdReferenceAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.point.hold', permission: 'index.reference.hold', schema: Hold, form, resource: `market_reference:${String(form.get('referenceId') ?? '')}` }, async ({ session, input, audit }) => {
    const changed = await asIndex(session.userId, (tx) =>
      rows<{ id: string }>(
        tx,
        input.direction === 'hold'
          ? raw`update index.market_reference set held_for_review = true, hold_reason = ${input.reason}
                 where id = ${input.referenceId}::uuid and not held_for_review returning id::text`
          : raw`update index.market_reference set held_for_review = false, hold_reason = ${`released: ${input.reason}`}
                 where id = ${input.referenceId}::uuid and held_for_review returning id::text`,
      ), session.role)
    if (!changed[0]) throw new Refused('not_found', `no ${input.direction === 'hold' ? 'unheld' : 'held'} reference ${input.referenceId}`)
    /* A REASON CODE, NOT THE TEXT (SECURITY-R1 SEC-018). The benchmark chain is readable by
       app_staff (ops.audit_event), and an administrator's free-text reason for holding a print
       is pre-publication index reasoning about a named trade. The text stays where only the
       index reads it (`index.market_reference.hold_reason`); the chain records what happened. */
    await audit(`index.reference.${input.direction}`, `market_reference:${input.referenceId}`, { reason: input.direction === 'hold' ? 'outlier_review' : 'review_complete' })
    return ok(input.direction === 'hold' ? 'held' : 'released')
  })
}
