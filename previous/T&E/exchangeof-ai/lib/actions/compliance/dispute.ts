'use server'
/* "Dispute settled: won | lost" (Round 4 · Part 3 · Stage A, the SEAMS lane, item 8; ADR-0017 §3 decision 5; founder F8
   — pending, so this is the manual path only).

   A payer's dispute at the processor holds the payout (`dispute_open`). Payments v2 has no dispute re-fetch, so when
   the processor closes it (Stripe `charge.dispute.closed`, Sev-2 `dispute.closed`) a compliance seat that approves
   money the venue pays (`compliance.payout.approve`, the refund-now verb) reads the outcome on the processor's
   dashboard and records it on the Compliance sheet, after confirming it is them (SEC-011: it releases money):

     · won  → `dispute_state = 'won'`: the blocker clears and the next settlement run pays out;
     · lost → `dispute_state = 'lost'`: the payer's bank took the money back, so nothing is released
              (`dispute_lost`, lib/actions/transfers/core/dispute.ts) and the desk is paged Sev-2 `dispute.lost` to
              settle the transfer by hand (orchestrator decision, pending the founder's line F8).

   One person, one press: the dispute is a fact the processor decided, recorded — not a venue decision a second person
   must check. Audited `compliance.dispute.settled` (staff chain, required) with the settlement, the outcome and the
   processor's dispute id. A dispute no longer open answers `dispute_not_open`. */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import type { ComplianceActionState } from '@/components/compliance/action-state'
import { adapters } from '@/adapters'
import { DISPUTE_OUTCOMES, settleDisputeInTx, type DisputeSettled } from '@/lib/actions/transfers/core/dispute'
import { log } from '@/lib/log'
import { asCompliance } from '@/lib/queries/compliance/sql'
import { routes } from '@/lib/routes'
import { guarded, ok, Refused } from './guard'

const SettleDisputeInput = z.object({
  sliceId: z.string().uuid(),
  outcome: z.enum(DISPUTE_OUTCOMES),
  idempotencyKey: z.string().min(8),
})

export async function settleDisputeAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  const state = await guarded(
    { action: 'compliance.dispute.settled', permission: 'compliance.payout.approve', schema: SettleDisputeInput, form, stepUp: true },
    async ({ session, input, audit }) => {
      const done = await asCompliance(session, (tx) => settleDisputeInTx(tx, input.sliceId, input.outcome))
      if (!done.ok) throw new Refused(done.code === 'slice_unknown' ? 'not_found' : 'dispute_not_open', done.code)
      const settled: DisputeSettled = done
      await audit(
        'compliance.dispute.settled',
        `slice:${settled.sliceId}`,
        { settlementId: settled.settlementId, outcome: settled.outcome, disputeRef: settled.disputeRef, tenantId: settled.payeeTenantId },
        { required: true },
      )
      if (settled.outcome === 'lost') {
        await adapters()
          .then((a) =>
            a.pager.page({
              severity: 'sev2',
              code: 'dispute.lost',
              summary: 'a dispute was lost: the payer’s bank took the money back; the payout is held — settle the transfer by hand (founder F8)',
              ref: `slice:${settled.sliceId}`,
            }),
          )
          .catch((e: unknown) => log.error('compliance.dispute.page_failed', { sliceId: settled.sliceId, error: e instanceof Error ? e.name : 'unknown' }))
      }
      return ok(settled.outcome === 'won' ? 'dispute_won' : 'dispute_lost')
    },
  )
  revalidatePath(routes.compliance.root)
  return state
}
