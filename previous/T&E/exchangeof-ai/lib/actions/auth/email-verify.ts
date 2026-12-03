/* The applicant confirms their email address (founder decision 29 Sep 2026, option A; the
   SECURITY-R1 hand-off SEC-L2 asked for exactly this).

   `approveWaitlistEntryAction` refuses `email_unverified` (SEC-040) on every basis, and until now
   nothing an applicant could do set the flag. Two actions close that:

     · `confirmEmailAction` — the button on `/<locale>/verify/<token>`. SIGNED OUT, like the
       password reset: the link is the authorisation. The PAGE only draws the button; opening it
       reads nothing and spends nothing, because mail scanners (Outlook Safe Links and the like)
       fetch every link in a message before the person does. The POST hashes the token, spends the
       row and sets `email_verified` in one transaction (lib/queries/auth/email-verify.ts), and
       writes `auth.email.verified` with the account as its subject. An unknown, a used and an
       expired link all get the same refusal, `email_link_expired`.
     · `resendVerificationAction` — "Send the link again" on the Waitlist page. The applicant's
       own session, on their own account; a new link kills the old ones; three an hour per
       account (`takeVerifyEmailToken`, the forgot-password bucket mechanism). An address already
       confirmed answers "Already confirmed." — it is the reader's own account, so saying so is no
       oracle.

   Better Auth's `/verify-email` and `/send-verification-email` stay closed over HTTP
   (lib/auth/server.ts, verify4 N1): nothing here calls them. */
'use server'

import { z } from 'zod'

import { ok, type ActionState } from '@/components/auth/action-state'
import type { AuthRefusalCode } from '@/components/auth/refusals'
import { Refused, guarded, guardedPublic } from '@/lib/actions/auth/guard'
import { appUrl } from '@/lib/auth/server'
import { writeAudit } from '@/lib/queries/auth/audit'
import {
  consumeEmailVerification,
  emailVerifiedOf,
  emailVerifyMailKey,
  emailVerifyUrl,
  issueEmailVerification,
} from '@/lib/queries/auth/email-verify'
import { enqueueOutbox } from '@/lib/queries/auth/outbox'
import { takeVerifyEmailToken } from '@/lib/queries/auth/rate-limit'

const EMAIL_LINK_EXPIRED: AuthRefusalCode = 'email_link_expired'
const EMAIL_VERIFY_LIMITED: AuthRefusalCode = 'email_verify_limited'

const ConfirmInput = z.object({
  // Any string the route could carry; a token of the wrong shape is simply not one we minted.
  token: z.string().min(1).max(256),
  idempotencyKey: z.string().min(8),
})

export async function confirmEmailAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guardedPublic({ action: 'auth.email.verify', schema: ConfirmInput, form }, async ({ input }) => {
    const userId = await consumeEmailVerification(input.token)
    if (!userId) throw new Refused(EMAIL_LINK_EXPIRED)
    // No session: the account the link named is the subject, and the mailbox that opened the link
    // is that account's — the same reading as a password reset (`auth.password.reset`).
    await writeAudit({
      tenantId: null,
      actorUserId: userId,
      action: 'auth.email.verified',
      resource: `user:${userId}`,
      meta: { outcome: 'confirmed', via: 'link' },
    })
    return ok('email_confirmed')
  })
}

const ResendInput = z.object({ idempotencyKey: z.string().min(8) })

export async function resendVerificationAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.email.verify_resend', permission: null, schema: ResendInput, form },
    async ({ session, audit }) => {
      if ((await emailVerifiedOf(session.userId)) === true) return ok('email_already_confirmed')
      if (!(await takeVerifyEmailToken(session.userId))) throw new Refused(EMAIL_VERIFY_LIMITED)

      const token = await issueEmailVerification(session.userId)
      await enqueueOutbox({
        to: session.email,
        template: 'auth.verify_email', // adapters/mock/templates.ts catalogue id
        locale: session.locale,
        vars: { name: session.name, verifyUrl: emailVerifyUrl(appUrl(), session.locale, token) },
        idempotencyKey: emailVerifyMailKey(session.userId, token),
      })
      await audit('auth.email.verify_sent', `user:${session.userId}`, { via: 'resend' })
      return ok('verify_sent')
    },
  )
}
