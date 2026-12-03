/* Confirm it's you — the step-up (SECURITY-R1 SEC-011).

   The one door `requireStepUp` (lib/auth/step-up.ts) sends a person through. A sensitive act —
   a payout change, an invitation, a role change, a suspension, an impersonation, a four-eyes
   approval — refuses `step_up_required` unless this session confirmed within the last ten
   minutes; the refusal links to `/account/confirm?next=<the page>` (SEC-L8), whose form posts
   here. On success the session's `step_up_at` is stamped with the WALL clock and the person is
   sent back to `next` — only when `safeNextPath` accepts it (a same-origin, locale-prefixed
   path) — and submits again.

   What is confirmed: the password, and the two-step code when two-step sign-in is on (six
   digits from the app, or a recovery code, which is then spent). Five wrong in fifteen minutes
   locks confirmation for this person and mails them (`security.password_attempts`,
   lib/auth/confirm.ts). Under impersonation it is refused by `guarded()` like every
   `permission: null` action but three: the operator does not hold the person's password. It is
   allowed under a hold — a held session may still need to confirm before enrolling. */
'use server'

import { headers } from 'next/headers'
import { z } from 'zod'

import { ok, type ActionState } from '@/components/auth/action-state'
import type { AuthRefusalCode } from '@/components/auth/refusals'
import { Refused, guarded } from '@/lib/actions/auth/guard'
import { confirmPerson, stampStepUp } from '@/lib/auth/confirm'
import { twoStepEnabled } from '@/lib/auth/mfa'
import { safeNextPath } from '@/lib/auth/step-up'

const StepUpInput = z.object({
  password: z.string().min(1).max(512),
  /** The six digits from the authenticator app, or a recovery code. Required when two-step
   *  sign-in is on. */
  code: z.string().trim().max(32).optional(),
  /** Where to go back to — validated by `safeNextPath`, dropped when it fails. */
  next: z.string().max(512).optional(),
  idempotencyKey: z.string().min(8),
})

/** The codes this action refuses with join AUTH_REFUSALS with W1-L3 (SECURITY-R1 §3); until
 *  then they travel as the strings they are. */
const code = (c: string) => c as AuthRefusalCode

export async function stepUpAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded({ action: 'auth.step_up', permission: null, schema: StepUpInput, form }, async ({ session, input, audit }) => {
    const h = await headers()
    const needCode = await twoStepEnabled(session.userId)
    const confirmed = await confirmPerson({ userId: session.userId, headers: h, ip: session.ip, password: input.password, code: input.code, needCode })
    if (!confirmed.ok) throw new Refused(code(confirmed.code))

    await stampStepUp(session.sessionId)
    const ref = await audit('auth.step_up', `user:${session.userId}`, { outcome: 'ok', method: confirmed.method })
    // `to` is locale-less: the forms follow it with @/i18n/navigation's router, which adds the
    // locale itself.
    const next = safeNextPath(input.next)
    const to = next === null ? null : next.replace(/^\/(en|tr)(?=\/|\?|$)/, '') || '/'
    return to === null ? ok('stepped_up', ref ?? undefined) : ok('stepped_up', ref ?? undefined, to)
  })
}
