/* Sign in.

   Three properties the corpus asks for and one this page cannot give away:

   1. LOCKOUT (PRD §2.9; SECURITY-R1 SEC-012). Two buckets per attempt in
      `ops.rate_limit_bucket` (lib/queries/auth/rate-limit.ts): the address the attempt comes
      from (20 in 15 minutes) and the address × the hashed account (five in fifteen). The
      account half is hashed whether or not an account exists, so the lockout reads the same
      for a real and an unknown address. A success REFUNDS the token it took — it no longer
      clears the address's bucket, which let one correct sign-in to your own waitlisted account
      reset the count on someone else's. The address is `clientIp()` (SEC-013), never the
      leftmost X-Forwarded-For hop.
   2. NO ENUMERATION. One message for an unknown address, a wrong password and a suspended
      account (Better Auth refuses a suspended account's session, lib/auth/server.ts, and the
      throw lands here like any other).
   3. Every attempt is audited — the failures especially. A success writes a row naming the
      person on the platform chain and on every organisation chain they hold a seat in
      (lib/auth/sign-in-record.ts, SEC-033); a failure keeps the platform chain and names the
      target account there when the address resolves — never on the screen.
   4. TWO-STEP SIGN-IN (SEC-011). A person with it on gets no session from the password alone:
      Better Auth's plugin answers `twoFactorRedirect` and sets a signed challenge cookie, and
      this action answers `ok('mfa_required')` with `to` = the code step (`routes.auth.mfa`),
      where `verifySignInCodeAction` (lib/actions/auth/mfa.ts) finishes it.

   On success the action names where the seat lands (lib/auth/landing.ts, the same resolver
   `/` redirects with): the role is read from the membership the next request's session will
   resolve to (lib/auth/session.ts takes the first membership when none is active), so a
   desk seat goes to /desk, not to `/`. */
'use server'

import { headers } from 'next/headers'
import { z } from 'zod'

import { failed, ok, type ActionState } from '@/components/auth/action-state'
import { guardedPublic } from '@/lib/actions/auth/guard'
import { clientIp } from '@/lib/auth/client-ip'
import { landingForRole } from '@/lib/auth/landing'
import { recordSignIn } from '@/lib/auth/sign-in-record'
import { auth } from '@/lib/auth/server'
import { log } from '@/lib/log'
import { clearSignInTokens, takeSignInToken } from '@/lib/queries/auth/rate-limit'
import { writeAudit } from '@/lib/queries/auth/audit'
import { membershipsOf, userIdByEmail } from '@/lib/queries/auth/tenant'
import { routes } from '@/lib/routes'

const SignInInput = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  idempotencyKey: z.string().min(8),
})

/** What `auth.api.signInEmail` hands back: a session, or the two-step challenge. */
type SignInResult = { user?: { id?: string }; twoFactorRedirect?: boolean }

export async function signInAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guardedPublic({ action: 'auth.sign_in', schema: SignInInput, form }, async ({ input }) => {
    const h = await headers()
    const ip = clientIp(h)

    const bucket = await takeSignInToken(ip, input.email)
    if (!bucket.allowed) {
      const ref = await writeAudit({
        tenantId: null,
        actorUserId: null,
        action: 'auth.sign_in',
        ip,
        meta: { outcome: 'locked', retryAfterMinutes: bucket.retryAfterMinutes },
      })
      return failed('sign_in_locked', ref ?? undefined)
    }

    let result: SignInResult
    try {
      result = (await auth.api.signInEmail({
        body: { email: input.email, password: input.password },
        headers: h,
      })) as SignInResult
    } catch (e) {
      // Deliberately one message. The reason goes to the log and the audit row, not to
      // the screen (PRD §2.9).
      log.warn('auth.sign_in.failed', { reason: 'credentials', error: e })
      const target = await userIdByEmail(input.email).catch(() => null)
      await writeAudit({
        tenantId: null,
        actorUserId: null,
        action: 'auth.sign_in',
        ip,
        meta: { outcome: 'failed', attemptsRemaining: bucket.remaining, target_user_id: target },
      })
      return failed('sign_in_failed')
    }

    await clearSignInTokens(ip, input.email)

    if (result.twoFactorRedirect === true) {
      const pending = await userIdByEmail(input.email).catch(() => null)
      await writeAudit({
        tenantId: null,
        actorUserId: pending,
        action: 'auth.sign_in',
        resource: pending ? `user:${pending}` : undefined,
        ip,
        meta: { outcome: 'code_required' },
      })
      return ok('mfa_required', undefined, routes.auth.mfa)
    }

    const userId = result.user?.id
    if (!userId) {
      log.error('auth.sign_in.no_user', {})
      return failed('sign_in_failed')
    }
    await recordSignIn({ userId, ip, userAgent: h.get('user-agent'), method: 'password' })
    const seat = (await membershipsOf(userId))[0] ?? null
    return ok('signed_in', undefined, landingForRole(seat?.role ?? null))
  })
}
