/* Recovery from a lost phone (Round 4 · Part 2, debt register #47; founder Q-F7: a video check and
   a 72-hour hold). A state of /mfa ("Lost your phone?"): the consent tick, the liveness check
   (adapters' Liveness, mocked), then core.two_step_recovery (0112) holds for 72 hours with a cancel
   link in every mail; the `two_step_recovery` job (1009, lib/jobs/two-step-recovery.ts — the
   store, the mails and the job, and the whole flow in its header) clears two-step when the hold
   runs out uncancelled. One open and three a month; staff, index and regulator seats are excluded.

     startTwoStepRecoveryAction   signed out, between the password and the code: the challenge
                                  cookie the password step set says whose account this is — the
                                  form names nobody. `auth.two_step_recovery.start`
     cancelTwoStepRecoveryAction  signed out: the mail's cancel link's one button. The token is the
                                  authorisation, like the email confirmation link's.
                                  `auth.two_step_recovery.cancel`

   NO ORACLE. Starting needs the live challenge (a right password in the last ten minutes), so the
   refusals say nothing a stranger could not already learn. The cancel answers one sentence for an
   unknown, a used and a completed link alike (`recovery_link_invalid`). Every attempt is audited:
   the guard's row, plus a row naming the person when the action knows who it is. */
'use server'

import { z } from 'zod'

import { ok, type ActionState } from '@/components/auth/action-state'

/* LOADED WHEN CALLED (as lib/actions/auth/passkey.ts): the /mfa page's recovery forms import this
   file, and that page is rendered in unit tests with no database (lib/db/client opens its pool at
   import), so everything behind the guard is loaded inside the action. */
async function deps() {
  const [guard, nextHeaders, ip, mfa, fmt, store, logMod, audit, tenant, crypto] = await Promise.all([
    import('./guard'),
    import('next/headers'),
    import('@/lib/auth/client-ip'),
    import('@/lib/auth/mfa'),
    import('@/lib/fmt'),
    import('@/lib/jobs/two-step-recovery'),
    import('@/lib/log'),
    import('@/lib/queries/auth/audit'),
    import('@/lib/queries/auth/tenant'),
    import('node:crypto'),
  ])
  return {
    Refused: guard.Refused,
    guardedPublic: guard.guardedPublic,
    headers: nextHeaders.headers,
    clientIp: ip.clientIp,
    challengeUserId: mfa.challengeUserId,
    twoStepEnabled: mfa.twoStepEnabled,
    stamp: fmt.stamp,
    store,
    log: logMod.log,
    writeAudit: audit.writeAudit,
    memberOrgTypes: tenant.memberOrgTypes,
    randomUUID: crypto.randomUUID,
  }
}

const StartInput = z.object({
  /** J32: the explicit consent tick to the video check. Checked in the handler, so a missing
   *  tick is a refusal with its own code and row, not a field error nobody records. */
  consent: z.enum(['on', 'true']).optional(),
  idempotencyKey: z.string().min(8),
})

/** The database error under a query error: Drizzle wraps the driver's error (`code`, `message`)
 *  as the `cause` of its own "Failed query" error. */
function pgErrorOf(e: unknown): { code?: string; message: string } {
  let cur: unknown = e
  for (let i = 0; i < 4 && typeof cur === 'object' && cur !== null; i++) {
    const c = cur as { code?: unknown; message?: unknown; cause?: unknown }
    if (typeof c.code === 'string') return { code: c.code, message: typeof c.message === 'string' ? c.message : '' }
    cur = c.cause
  }
  return { message: e instanceof Error ? e.message : '' }
}

export async function startTwoStepRecoveryAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const d = await deps()
  return d.guardedPublic({ action: 'auth.two_step_recovery.start', schema: StartInput, form }, async ({ input }) => {
    const h = await d.headers()
    const ip = d.clientIp(h)
    // Whose account: the signed challenge the password step set (lib/auth/mfa.ts). No challenge,
    // no recovery — the person signs in with the password again first.
    const userId = await d.challengeUserId(h.get('cookie'))
    if (userId === null) throw new d.Refused('mfa_challenge_expired')
    const refuse = async (reason: 'liveness_consent_missing' | 'recovery_not_available' | 'recovery_already_open' | 'recovery_limited' | 'recovery_check_failed', meta: Record<string, string | number | boolean | null> = {}) => {
      await d.writeAudit({ tenantId: null, actorUserId: userId, action: 'auth.two_step_recovery.start', resource: `user:${userId}`, ip, meta: { outcome: 'refused', reason, ...meta } })
      return new d.Refused(reason)
    }

    if (input.consent === undefined) throw await refuse('liveness_consent_missing')
    if (d.store.recoveryExcluded(await d.memberOrgTypes(userId)) || !(await d.twoStepEnabled(userId))) throw await refuse('recovery_not_available')
    if ((await d.store.openRecoveryOf(userId)) !== null) throw await refuse('recovery_already_open')
    if ((await d.store.recentRecoveryCount(userId)) >= d.store.RECOVERY_MONTHLY_LIMIT) throw await refuse('recovery_limited')
    const person = await d.store.recoveryPerson(userId)
    if (person === null) throw await refuse('recovery_not_available')

    // The video check, bound to THIS recovery (SEC2-001's rule: a video is evidence for one case).
    const recoveryId = d.randomUUID()
    const { adapters } = await import('@/adapters')
    const a = await adapters()
    const { sessionId } = await a.liveness.start({ userId, name: person.name, referenceCaseId: recoveryId })
    const live = await a.liveness.result(sessionId)
    if (live.status !== 'passed') throw await refuse('recovery_check_failed', { liveness: live.status })

    const cancel = d.store.newCancelToken()
    let opened: { startedAt: string; completesAt: string }
    try {
      opened = await d.store.insertRecovery({ id: recoveryId, userId, livenessRef: sessionId, cancelTokenSha256: cancel.sha256 })
    } catch (e) {
      // 0112's belt behind the two reads above: a race to a second open one, or a fourth this month.
      const pg = pgErrorOf(e)
      if (pg.code === '23505') throw await refuse('recovery_already_open')
      if (pg.message.includes('recovery_limited')) throw await refuse('recovery_limited')
      throw e
    }

    await d.store.mailRecovery(
      person,
      'two_step.recovery_started',
      { time: d.stamp(opened.startedAt), doneAt: d.stamp(opened.completesAt), cancelUrl: await d.store.cancelUrlFor(person.locale, cancel.token) },
      recoveryId,
    )
    const ref = await d.writeAudit({
      tenantId: null,
      actorUserId: userId,
      action: 'auth.two_step_recovery.start',
      resource: `user:${userId}`,
      ip,
      meta: { outcome: 'started', recovery: recoveryId, consent: true, liveness: 'passed', completesAt: opened.completesAt },
    })
    return ok('recovery_started', ref ?? undefined)
  })
}

const CancelInput = z.object({
  /** The mail's one-time token (`/mfa?cancel=<token>`): 32 random bytes, base64url. */
  token: z.string().trim().min(16).max(128),
  idempotencyKey: z.string().min(8),
})

export async function cancelTwoStepRecoveryAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const d = await deps()
  return d.guardedPublic({ action: 'auth.two_step_recovery.cancel', schema: CancelInput, form }, async ({ input }) => {
    const ip = d.clientIp(await d.headers())
    const cancelled = await d.store.cancelRecoveryByToken(input.token)
    if (cancelled === null) {
      d.log.warn('auth.two_step_recovery.cancel_link_invalid', {})
      throw new d.Refused('recovery_link_invalid')
    }
    const ref = await d.writeAudit({
      tenantId: null,
      actorUserId: cancelled.userId,
      action: 'auth.two_step_recovery.cancel',
      resource: `user:${cancelled.userId}`,
      ip,
      meta: { outcome: 'cancelled', recovery: cancelled.id },
    })
    const person = await d.store.recoveryPerson(cancelled.userId)
    if (person) await d.store.mailRecovery(person, 'two_step.recovery_cancelled', { time: d.stamp(cancelled.cancelledAt) }, cancelled.id)
    return ok('recovery_cancelled', ref ?? undefined)
  })
}
