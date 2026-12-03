/* GOV4 — sign the trading prohibition (04 §8; SECURITY-R1 SEC-015).

   Every te_staff and benchmark_admin seat needs a signed employee trading prohibition younger
   than 365 days. Until SECURITY-R1 nothing enforced it (`checkTradingProhibition` had no caller)
   and nothing but the seed could write one. Now a seat without a fresh record holds its session
   at `trading_prohibition` (lib/auth/session.ts): every area refuses
   `trading_prohibition_stale` and every verb is refused — except this action, which is
   `permission: null` so the hold does not stop it, and the account page that draws its card
   (Account › Security, SEC-L8).

   A signature is a NEW row (`core.trading_prohibition_record`), stamped with the business clock
   (`ops.now()`) like the staleness check that reads it, for every staff or index organisation the
   person holds a seat in. 0104's `self_sign` policy is the only write path: app_staff may insert
   a row only for the session's own user id and only for an organisation in which that person
   holds a staff or index seat. Signed as oneself, never under impersonation (only a customer
   seat is impersonated, and `guarded()` refuses the action there anyway).

   The words signed are founder question 8 (counsel). The card shows the statement; this records
   its version label (`statementVersion`) on the audit row so a later text change is traceable. */
'use server'

import { z } from 'zod'

import { ok, type ActionState } from '@/components/auth/action-state'
import { Refused, guarded } from '@/lib/actions/auth/guard'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'
import { writeAudit } from '@/lib/queries/auth/audit'
import { prohibitionOrgTypes } from '@/lib/auth/trading-prohibition'

const SignInput = z.object({
  /** The person ticks "I have read and accept the statement". */
  accept: z.enum(['on', 'true']),
  /** The version label of the statement the card showed (founder question 8). */
  statementVersion: z.string().trim().min(1).max(40).default('gov4-draft'),
  idempotencyKey: z.string().min(8),
})

export async function signTradingProhibitionAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.trading_prohibition.sign', permission: null, schema: SignInput, form },
    async ({ session, input }) => {
      const seats = session.memberships.filter((m) => prohibitionOrgTypes.has(m.orgType))
      if (seats.length === 0) throw new Refused('permission_denied', 'no staff or index seat')

      for (const seat of seats) {
        const inserted = await asStaff(session.userId, (tx) =>
          rows<{ id: string }>(
            tx,
            raw`insert into core.trading_prohibition_record (user_id, tenant_id, signed_at)
                values (${session.userId}::uuid, ${seat.organizationId}::uuid, ops.now())
                on conflict (user_id, tenant_id, signed_at) do nothing
                returning id::text`,
          ),
        )
        await writeAudit({
          tenantId: seat.organizationId,
          actorUserId: session.userId,
          action: 'auth.trading_prohibition.sign',
          resource: inserted[0] ? `trading_prohibition_record:${inserted[0].id}` : `user:${session.userId}`,
          ip: session.ip,
          meta: { outcome: 'signed', statementVersion: input.statementVersion },
        })
      }
      // One row per signed record, on its organisation's chain (above); the guard adds the outcome.
      return ok('trading_prohibition_signed')
    },
  )
}
