/* Forgot, reset, change — and "This wasn't me".

   The reset link is written to `ops.outbox_message`, never sent: zero third-party network
   requests is an invariant, not a development convenience, and `/admin/mocks` renders the
   outbox so the walkthrough can click the link.

   `requestPasswordReset` always reports the same thing. "If that address has an account" is
   not politeness — a reset form that answers differently for a known address is an account
   enumeration endpoint with a friendlier name.

   SECURITY-R1 (24 Sep 2026):
     · SEC-003 — the link is built by lib/auth/server.ts `sendResetPassword` from the token
       itself: `<app>/<the person's locale>/reset/<token>`, the app's own page, no redirector
       hop and no nested URL in the mail. `redirectTo` is gone from here; the Better Auth
       callback it pointed at (`/reset-password/:token`) is closed over HTTP.
     · SEC-003 — forgot-password is throttled: five per address in fifteen minutes, three per
       account in an hour (lib/queries/auth/rate-limit.ts). Past either, nothing is queued and
       the answer is the same `reset_sent` — the throttle is not an oracle either.
     · SEC-002 — a reset ends every session of the account (`revokeSessionsOnPasswordReset`)
       and marks the address verified (the token reached the mailbox), so a pre-registration's
       old session cannot ride the real person's reset.
     · SEC-011 — changing the password is throttled with the other confirmations: five wrong
       current passwords in fifteen minutes lock it and mail the person.
     · SEC-033 / SEC-034 — a reset and a change are audited on the platform chain and on every
       organisation chain the person holds a seat in, and the person is told. */
'use server'

import { headers } from 'next/headers'
import { z } from 'zod'

import { ok, type ActionState } from '@/components/auth/action-state'
import type { AuthRefusalCode } from '@/components/auth/refusals'
import { Refused, guarded, guardedPublic } from '@/lib/actions/auth/guard'
import { clientIp } from '@/lib/auth/client-ip'
import { apiErrorCode, confirmFailed } from '@/lib/auth/confirm'
import { auth } from '@/lib/auth/server'
import { log } from '@/lib/log'
import { notifySecurity } from '@/lib/notify/security'
import { writeAudit } from '@/lib/queries/auth/audit'
import { confirmLocked, takeForgotToken } from '@/lib/queries/auth/rate-limit'
import { membershipsOf } from '@/lib/queries/auth/tenant'
import { routes } from '@/lib/routes'

/** The codes this file refuses with join AUTH_REFUSALS with W1-L3 (SECURITY-R1 §3). */
const code = (c: string) => c as AuthRefusalCode

const ForgotInput = z.object({
  email: z.string().email(),
  // Kept for the form's shape; the link's locale is the ACCOUNT's (lib/auth/server.ts).
  locale: z.enum(['en', 'tr']).default('en'),
  idempotencyKey: z.string().min(8),
})

export async function requestPasswordResetAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guardedPublic({ action: 'auth.password.forgot', schema: ForgotInput, form }, async ({ input, audit }) => {
    const h = await headers()
    const allowed = await takeForgotToken(clientIp(h), input.email)
    if (allowed) {
      try {
        await auth.api.requestPasswordReset({ body: { email: input.email } })
      } catch (e) {
        // Logged, never surfaced: the answer on screen is the same either way.
        log.warn('auth.password.forgot.failed', { error: e })
      }
    } else {
      log.warn('auth.password.forgot.throttled', {})
    }
    await audit('auth.password.forgot', undefined, { outcome: allowed ? 'accepted' : 'throttled' })
    return ok('reset_sent')
  })
}

const ResetInput = z.object({
  token: z.string().min(8).max(128),
  password: z.string().min(12),
  idempotencyKey: z.string().min(8),
})

/** The account a reset token names, read before the token is spent (Better Auth answers only
 *  `status: true`). Null for an unknown or spent token — Better Auth then refuses it itself. */
async function resetTokenOwner(token: string): Promise<string | null> {
  try {
    const { authSql } = await import('@/lib/db/client')
    const found = await authSql()<{ value: string }[]>`
      select value from auth.verification where identifier = ${`reset-password:${token}`} limit 1`
    return found[0]?.value ?? null
  } catch (e) {
    log.warn('auth.password.reset.owner_unread', { error: e })
    return null
  }
}

/** Audit rows on the platform chain and on every organisation chain the person holds a seat
 *  in (SEC-033); answers the platform row's id.
 *
 *  A DOCUMENTED DEGRADE (debt register #37, Round 4 · Part 2). The password is already changed
 *  when this runs, and the person's own notice (`security.password_changed`) is sent with the
 *  platform row's id, so a seat list that cannot be read must not undo or silence either. It is
 *  logged with its error (`auth.password.seats_unread`) and the organisation rows are skipped —
 *  never read as "this person holds no seat" without a line saying the read failed. */
async function auditOnEveryChain(userId: string, action: string, ip: string | null, meta: Record<string, string | number | boolean | null>): Promise<string | null> {
  const ref = await writeAudit({ tenantId: null, actorUserId: userId, action, resource: `user:${userId}`, ip, meta })
  let seats: Awaited<ReturnType<typeof membershipsOf>>
  try {
    seats = await membershipsOf(userId)
  } catch (e) {
    log.error('auth.password.seats_unread', { userId, action, ref, error: e })
    return ref
  }
  for (const seat of seats) {
    await writeAudit({ tenantId: seat.organizationId, actorUserId: userId, action, resource: `user:${userId}`, ip, meta })
  }
  return ref
}

export async function resetPasswordAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guardedPublic({ action: 'auth.password.reset', schema: ResetInput, form }, async ({ input }) => {
    const h = await headers()
    const userId = await resetTokenOwner(input.token)
    // Better Auth checks the token, sets the password, marks the address verified
    // (`onPasswordReset`) and ends every session of the account (SEC-002).
    await auth.api.resetPassword({ body: { token: input.token, newPassword: input.password } })
    if (userId) {
      const ref = await auditOnEveryChain(userId, 'auth.password.reset', clientIp(h), { outcome: 'ok', sessionsEnded: true })
      await notifySecurity({ event: 'password_changed', tenantId: null, subjectUserId: userId, actorUserId: userId, auditRowId: ref })
    }
    return ok('password_set')
  })
}

const ChangeInput = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(12),
  idempotencyKey: z.string().min(8),
})

/* `permission: null`, and that is the fix rather than an omission.

   Changing your own password used to assert `settings.security.write`, a verb only `owner`
   and `admin` carry. The other six customer roles — finops, finance, engineer, viewer,
   signing_officer, buyer_officer — all reach /settings/security (the gate there is on ORG
   TYPE, not on role), typed their current and new password, and were told
   `permission_denied`. There is nowhere else in the product to change a password, so a
   `viewer` simply could not.

   The subject here is `session.userId`: knowing the current password IS the authorisation,
   which is why `signOutAction` and `setActiveOrganizationAction` are already `null` in the
   same register. An org-administration verb on a self-service action was a category error. */
export async function changePasswordAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.password.change', permission: null, schema: ChangeInput, form },
    async ({ session, input, audit }) => {
      if (await confirmLocked(session.userId)) throw new Refused(code('step_up_locked'))
      const h = await headers()
      try {
        await auth.api.changePassword({
          body: { currentPassword: input.currentPassword, newPassword: input.newPassword, revokeOtherSessions: true },
          headers: h,
        })
      } catch (e) {
        if (apiErrorCode(e) === 'INVALID_PASSWORD') throw new Refused(code(await confirmFailed(session.userId, session.ip, 'password')))
        throw e
      }
      const ref = await audit('auth.password.change', `user:${session.userId}`, { revokedOtherSessions: true })
      await notifySecurity({ event: 'password_changed', tenantId: null, subjectUserId: session.userId, actorUserId: session.userId, auditRowId: ref })
      return ok('password_changed')
    },
  )
}

const NotMeInput = z.object({ idempotencyKey: z.string().min(8) })

/* "THIS WASN'T ME" (SEC-034, SEC-036). On Account › Security beside the recent activity, and the
   one thing a security notice tells a person to do. Three things at once, because a person who
   presses it has no time to find three buttons: every session of the account ends — this one
   too — a reset mail goes to the account's own address, and a `security.not_me` row lands on the
   platform chain for T&E to look at. It asks for no step-up: whoever holds the session can only
   sign everyone out and send the real owner a reset link. */
export async function reportNotMeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded({ action: 'security.not_me', permission: null, schema: NotMeInput, form }, async ({ session }) => {
    const h = await headers()
    const ref = await writeAudit({
      tenantId: null,
      actorUserId: session.userId,
      action: 'security.not_me',
      resource: `user:${session.userId}`,
      ip: session.ip,
      meta: { outcome: 'reported', sessionsEnded: true, resetQueued: true },
    })
    try {
      await auth.api.requestPasswordReset({ body: { email: session.email } })
    } catch (e) {
      log.error('security.not_me.reset_failed', { userId: session.userId, error: e })
    }
    await auth.api.revokeSessions({ headers: h })
    await notifySecurity({ event: 'sessions_ended', tenantId: null, subjectUserId: session.userId, actorUserId: session.userId, auditRowId: ref })
    return ok('not_me_recorded', ref ?? undefined, routes.auth.login)
  })
}
