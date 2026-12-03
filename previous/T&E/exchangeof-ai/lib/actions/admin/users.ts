/* /admin/users actions. `auth."user"` is Better Auth's own schema — `app_staff` holds only
   SELECT and `UPDATE (status)` on it (0012, 0022) — so this writes through `authSql()`
   (`app_auth`, the role Better Auth's own adapter uses), never through `withSession`'s staff
   role.

   Impersonation itself is P2's `lib/actions/auth/impersonate.ts` (`impersonateUserAction`/
   `stopImpersonatingAction`) — the `/admin/users` page imports those directly from that
   module rather than through this one: a `"use server"` file may only export async
   functions (Next refuses a re-export with "Only async functions are allowed to be
   exported in a 'use server' file").

   SUSPENSION STOPS SOMETHING NOW (SECURITY-R1 SEC-001, 24 Sep 2026). `setUserStatusAction` used
   to flip `status` and nothing else: no `banned`, no session touched, and no guard ever read
   `status` — a suspended, phished signing officer kept every session for a week, sliding, and
   could sign in again. Now, in ONE app_auth transaction: the status, Better Auth's own `banned`
   flag (its admin plugin refuses a banned account a session), and every session of the person —
   their own, and any they hold as an impersonating operator — is deleted. `getSession` answers
   null for a suspended person whatever cookie arrives, and Better Auth's session-create hook
   refuses them a new one (lib/auth/server.ts). Restoring clears `banned`.

   And around it: an administrator never suspends their own account (`cannot_suspend_self` — the
   last ops_admin locked out is a support ticket nobody can answer); a step-up within ten
   minutes (SEC-011); the audit row is written FIRST and is required (SEC-033 — no suspension
   without its record), naming the person and `{from, to}`; the person is told
   (`security.account_suspended`, SEC-034). */
'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { adminCode, guarded, ok, Refused } from './guard'
import { pageBurstOnce } from './search'
import { clearTwoStep } from '@/lib/auth/mfa'
import { requireStepUp } from '@/lib/auth/step-up'
import { authSql } from '@/lib/db/client'
import { clock } from '@/lib/clock'
import { notifySecurity } from '@/lib/notify/security'
import { asAdmin, raw, rows } from '@/lib/queries/admin/sql'
import { writeAudit } from '@/lib/queries/auth/audit'
import { takeToken } from '@/lib/queries/auth/rate-limit'
import { routes } from '@/lib/routes'
import type { AdminActionState } from '@/components/admin/action-state'

const SetStatusInput = z.object({
  userId: z.string().uuid(),
  status: z.enum(['active', 'suspended']),
  idempotencyKey: z.string().min(8),
})

export async function setUserStatusAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  return guarded({ action: 'admin.users.set_status', permission: 'admin.users', schema: SetStatusInput, form }, async ({ session, input }) => {
    const suspending = input.status === 'suspended'
    if (suspending && input.userId === session.userId) throw new Refused(adminCode('cannot_suspend_self'))
    requireStepUp(session)

    const sql = authSql()
    const found = await sql<{ status: string }[]>`select status from auth."user" where id = ${input.userId}`
    if (found.length === 0) throw new Refused('not_found')
    const from = found[0].status

    // SEC-033: the row first, and required — a suspension that cannot be recorded does not happen.
    const ref = await writeAudit({
      tenantId: session.organizationId,
      actorUserId: session.userId,
      action: 'admin.users.set_status',
      resource: `user:${input.userId}`,
      ip: session.ip,
      meta: { from, to: input.status, sessionsEnded: suspending },
      required: true,
    })

    await sql.begin(async (tx) => {
      await tx`
        update auth."user"
           set status = ${input.status}, banned = ${suspending}, ban_reason = ${suspending ? 'admin_suspended' : null},
               updated_at = ${clock().iso()}::timestamptz
         where id = ${input.userId}`
      if (suspending) await tx`delete from auth.session where user_id = ${input.userId} or impersonated_by = ${input.userId}`
    })

    if (suspending) {
      await notifySecurity({ event: 'account_suspended', tenantId: null, subjectUserId: input.userId, actorUserId: session.userId, auditRowId: ref })
    }
    revalidatePath(routes.admin.orgs)
    return ok(input.status, `user:${input.userId}`)
  })
}

const ResetTwoStepInput = z.object({ userId: z.string().uuid(), idempotencyKey: z.string().min(8) })

/* A LOST PHONE, FOR THE SEATS NO OWNER CAN RESET (SEC-011). An organisation's owner or admin
   resets its members (lib/actions/auth/mfa.ts `resetMemberTwoStepAction`); the LAST owner, and
   every staff, index and regulator seat, has nobody above them in their organisation, so
   ops_admin resets them here — with a step-up, never their own, the row required, and the person
   told. The person signs in with the password next and is held at enrolment until they set
   two-step sign-in up again. A second approver here is founder question 5 (not built). */
export async function resetTwoStepAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  return guarded({ action: 'auth.mfa.reset', permission: 'admin.users', schema: ResetTwoStepInput, form }, async ({ session, input }) => {
    if (input.userId === session.userId) throw new Refused(adminCode('mfa_reset_self'))
    requireStepUp(session)
    const found = await authSql()<{ id: string }[]>`select id from auth."user" where id = ${input.userId}`
    if (found.length === 0) throw new Refused('not_found')

    const ref = await writeAudit({
      tenantId: session.organizationId,
      actorUserId: session.userId,
      action: 'auth.mfa.reset',
      resource: `user:${input.userId}`,
      ip: session.ip,
      meta: { outcome: 'reset', by: 'ops_admin' },
      required: true,
    })
    await clearTwoStep(input.userId)
    await notifySecurity({ event: 'two_step_changed', tenantId: null, subjectUserId: input.userId, actorUserId: session.userId, auditRowId: ref })
    revalidatePath(routes.admin.orgs)
    return ok('mfa_reset', `user:${input.userId}`)
  })
}

/* ONE ADDRESS, WITH A REASON, ON THE RECORD (25 Sep 2026, founder answer Q-F2; ADR-0012).

   /admin/users and /admin/orgs/[id] show every email masked (`d•••@northwind.example`, cut in
   SQL by lib/queries/admin/{users,orgs}.ts). Support that needs the whole address opens it for
   ONE person and says why: the reason (three to two hundred characters, like an impersonation's)
   and the person go to the actor's audit chain FIRST, and the row is required — an address
   nobody can show was read is not shown (SEC-033's rule). Then the address is returned to the
   reader, once: the idempotency store keeps the `ok` without it (`persist`, SEC-045), so a
   double submit is answered "done" and the address is not copied into `ops.idempotency_key`.
   Nothing changes for the person, so there is no step-up and nobody is told; there is no way
   to reveal more than one address per act, and no export.

   A BUDGET (SECURITY-R2 SEC2-015; founder question 10's default). One address per act, with a
   three-character reason, scripted over the ids on /admin/orgs/[id], was a full name-and-email
   export with "support" as its reason. Now an operator reveals at most twenty addresses an hour;
   the twenty-first is refused `reveal_budget` before the address is read, and the first refusal
   of the hour pages compliance once (`reveal_burst`, lib/actions/admin/search.ts
   `pageBurstOnce`). The bucket is lib/queries/auth/rate-limit.ts's, in the database.

   THE DATABASE HOLDS THE ORDER (Round 4 · Part 2, debt register #60; 0110). The address used to
   be read on Better Auth's own connection (`authSql()`), before the row, and the order was this
   function's alone. app_staff now reads no whole address; the one staff door is
   `auth.email_reveal(id)`, which answers only after the operator's own `admin.users.reveal_email`
   row for that person, with its reason, in the last five minutes — so the row is written first
   by construction: the person is found by id (a staff read), the row is written, and only then is
   the address asked for, in the operator's own staff transaction. */
const REVEAL_REASON_MIN = 3
const REVEAL_REASON_MAX = 200

/** Whole-address reveals an operator may make in `REVEAL_BUDGET_WINDOW_MINUTES` (founder Q10).
 *  Not exported: a "use server" module exports async functions only. */
const REVEAL_BUDGET = 20
const REVEAL_BUDGET_WINDOW_MINUTES = 60

const RevealEmailInput = z.object({
  userId: z.string().uuid(),
  reason: z.string().optional(),
  idempotencyKey: z.string().min(8),
})

/** The `ok` a replay may carry: the same answer without the address. */
const withoutAddress = (s: AdminActionState): AdminActionState => (s.status === 'ok' ? { status: 'ok', code: s.code, ref: s.ref } : s)

export async function revealEmailAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  return guarded(
    { action: 'admin.users.reveal_email', permission: 'admin.users', schema: RevealEmailInput, form, persist: withoutAddress },
    async ({ session, input }) => {
      const reason = (input.reason ?? '').trim()
      if (reason.length < REVEAL_REASON_MIN || reason.length > REVEAL_REASON_MAX) throw new Refused(adminCode('reveal_reason_required'))
      // SEC2-015: the budget before the address is read.
      const budget = await takeToken(`admin.reveal_email:user:${session.userId}`, REVEAL_BUDGET, REVEAL_BUDGET_WINDOW_MINUTES)
      if (!budget.allowed) {
        await pageBurstOnce(session, 'reveal_burst', 'An operator asked to see more whole email addresses this hour than the budget allows. Further reveals are refused until the hour passes.')
        throw new Refused(adminCode('reveal_budget'))
      }
      const known = await asAdmin(session, (tx) => rows<{ id: string }>(tx, raw`select id::text as id from auth."user" where id = ${input.userId}::uuid`))
      if (known.length === 0) throw new Refused('not_found')

      // The row first, and required: no address leaves this function without its record.
      const ref = await writeAudit({
        tenantId: session.organizationId,
        actorUserId: session.userId,
        action: 'admin.users.reveal_email',
        resource: `user:${input.userId}`,
        ip: session.ip,
        meta: { reason },
        required: true,
      })
      // 0110: the database's door, which refuses (42501) without the row just written.
      const found = await asAdmin(session, (tx) => rows<{ email: string | null }>(tx, raw`select auth.email_reveal(${input.userId}::uuid) as email`))
      const email = found[0]?.email
      if (!email) throw new Refused('not_found')
      return { status: 'ok', code: 'revealed', ref: ref ?? undefined, value: email }
    },
  )
}
