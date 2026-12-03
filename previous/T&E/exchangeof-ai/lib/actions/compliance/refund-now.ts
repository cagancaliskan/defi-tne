'use server'
/* The two-person "refund now" (Round 4 · Part 3 · Stage A, lane L3a; plan "PART 3", "Payments": "day 28 not
   released → auto refund `expired` unless a halt → Sev-1 + two-person 'refund now'; founder F7"; 03 §5 and
   Invariant 2; ADR-0017 §3 decision 5; migration 0614, four-eyes kind `refund_now`).

   A collection 28 days old that was never released cannot be held any longer, and the refund clock
   (lib/actions/transfers/core/refund-clock.ts) gives it back on its own — unless a halt covers the payout. A halt is a
   compliance decision a job does not override, so the clock pages Sev-1 `refund.due_halted` and stops. This file is
   the way out, on the four-eyes pair every other two-person check uses (./four-eyes.ts), bound to the verb that
   approves money the venue pays (`compliance.payout.approve`):

     1. REQUEST — a compliance seat asks, on the Compliance › To do sheet, with a reason (`ops.four_eyes_action`,
        subject `slice:<uuid>`; one open request per slice).
     2. APPROVE AND APPLY — a DIFFERENT seat, after the step-up: in ONE transaction the request is signed, the refund
        INTENT is written (`refundNowInTx`: the slice must be `executed`, its settlement neither paid out nor refunded
        and at the clock's day 28 — anything else is `refund_not_due`), the approval is spent. After the commit the
        processor is asked by the intent's key and the answer recorded (`settleRefundNow`) — deviation 4, the exit's
        own path: `refunded` when the processor answered, `refund_pending` when `processor_sync` will finish it.
        The slice keeps `executed` (20 §3: no exit after executed); the halt stays in force; only the payer's money
        goes back. Return… closes the request with a reason (0912) and the Sev-1 stands.

   The refund is audited twice, by design: `compliance.refund.now` here (the approval's effect, staff chain, naming
   the settlement and the amount) and the money operation's own rows (the processor refund's payment event, the
   reversed ledger entry) when it is recorded. */
import { revalidatePath } from 'next/cache'
import type { z } from 'zod'

import type { Permission } from '@/lib/auth/roles'
import { routes } from '@/lib/routes'
import { actorFromSession } from '@/lib/actions/transfers/actor'
import { refundNowInTx, settleRefundNow, type RefundNowAsked } from '@/lib/actions/transfers/core/refund-clock'
import {
  approveAndApplyHandler,
  requestFourEyesHandler,
  returnFourEyesHandler,
  ApproveAndApplyFourEyesInput,
  RequestFourEyesInput,
  ReturnFourEyesInput,
  type FourEyesApply,
} from './four-eyes'
import { guarded, ok, Refused, type Handler } from './guard'
import type { ComplianceActionState } from '@/components/compliance/action-state'

const VERB: Permission = 'compliance.payout.approve'
const SUBJECT = /^slice:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/

export async function requestRefundNowAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  const state = await guarded(
    { action: 'compliance.four_eyes.requested', permission: VERB, schema: RequestFourEyesInput, form },
    requestFourEyesHandler('refund_now', VERB),
  )
  revalidatePath(routes.compliance.root)
  return state
}

/** The one press: the approval and the refund intent in the same transaction, the processor asked after it. */
function approveAndApplyRefundNow(): Handler<z.output<typeof ApproveAndApplyFourEyesInput>, ComplianceActionState> {
  return async (ctx) => {
    const slot: { asked: RefundNowAsked | null } = { asked: null }
    const apply: FourEyesApply = async (tx, request) => {
      const sliceId = SUBJECT.exec(request.subjectRef)?.[1]
      if (!sliceId) throw new Refused('not_found', 'the request does not name a slice')
      const r = await refundNowInTx(tx, sliceId)
      if (!r.ok) throw new Refused(r.code === 'slice_unknown' ? 'not_found' : 'refund_not_due', r.code)
      slot.asked = r
      return {
        outcome: 'refund_asked',
        audit: {
          action: 'compliance.refund.now',
          resource: `slice:${sliceId}`,
          meta: { tenantId: r.sellerTenantId, settlementId: r.settlementId, amount: r.amount, currency: r.currency, operationId: r.opId, reason: 'expired' },
        },
      }
    }
    const state = await approveAndApplyHandler('refund_now', apply)(ctx)
    if (state.status !== 'ok' || !slot.asked) return state
    // Already given back before the approval: nothing to ask the processor.
    if (!slot.asked.opId) return ok('refunded')
    const r = await settleRefundNow(slot.asked.opId, actorFromSession(ctx.session, ctx.input.idempotencyKey))
    return ok(r.refunded ? 'refunded' : 'refund_pending')
  }
}

export async function approveAndApplyRefundNowAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  const state = await guarded({ action: 'compliance.refund.now', permission: VERB, schema: ApproveAndApplyFourEyesInput, form }, approveAndApplyRefundNow())
  revalidatePath(routes.compliance.root)
  return state
}

export async function returnRefundNowAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  const state = await guarded(
    { action: 'compliance.four_eyes.returned', permission: VERB, schema: ReturnFourEyesInput, form },
    returnFourEyesHandler('refund_now', VERB),
  )
  revalidatePath(routes.compliance.root)
  return state
}
