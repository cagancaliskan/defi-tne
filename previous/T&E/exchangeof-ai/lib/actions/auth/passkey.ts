/* Passkeys (Round 4 · Part 2, debt register #3; founder Q4: a passkey with user verification IS
   two-step on its own; one is added only by someone with two-step on, after "Confirm it's you";
   password + code stays). Built on `@better-auth/passkey` 1.7.4 (auth.passkey, 0111); the rules
   are lib/auth/passkey-policy.ts, the plugin's configuration lib/auth/server.ts.

   Every `/passkey/*` endpoint answers 404 over HTTP, so these four Server Actions are the only
   doors. Each calls the plugin SERVER-SIDE with the request's headers: the plugin sets its signed
   challenge cookie (five minutes) and, on a sign-in, the session cookie, through `nextCookies`.
   The browser runs only the WebAuthn ceremony between two calls
   (components/auth/passkey-ceremony.ts):

     addPasskeyAction           step 'options': step-up, two-step on, under the limit → the
                                creation options. Step 'verify': the same checks again, then the
                                device's response verified (user verification required) and
                                stored. The person is told (`security.two_step_changed`).
                                `auth.passkey.add`
     removePasskeyAction        one of the person's own, after step-up; told. `auth.passkey.remove`
     passkeySignInOptionsAction signed out: the request options, metered on the address's sign-in
                                bucket. `auth.passkey.sign_in_options`
     passkeySignInAction        signed out: the assertion verified → a session, with the password
                                path's checks: the same address meter (SEC-012), one generic
                                failure (no oracle), Better Auth's suspension refusal on the new
                                session (SEC-001), the sign-in record on every chain and the new-
                                device notice (SEC-033/034), and the seat's landing.
                                `auth.passkey.sign_in`

   An impersonated session adds and removes nothing: `guarded()` refuses every permission-null
   action but three under impersonation. The idempotency store never keeps a ceremony's options
   (`persist` strips them): a replay answers `ok` without a challenge, and the form asks again. */
'use server'

import { z } from 'zod'

import { failed, ok, type ActionState } from '@/components/auth/action-state'
import { PASSKEY_NAME_MAX, PASSKEY_RESPONSE_MAX } from '@/lib/auth/passkey-policy'

/* LOADED WHEN CALLED. The Passkeys card (Account › Security) and the sign-in button are client
   components that import this file, so the pages that draw them import it too — and those pages
   are rendered in unit tests with no database (lib/db/client opens its pool at import). Every
   module behind the guard — the session, the audit chain, Better Auth's instance — is therefore
   loaded inside the action that needs it, never at the top. The checks are the same either way. */
async function deps() {
  const [guard, nextHeaders, ip, confirm, landing, mfa, policy, signInRecord, stepUp, clockMod, logMod, notify, audit, rateLimit, tenant] = await Promise.all([
    import('./guard'),
    import('next/headers'),
    import('@/lib/auth/client-ip'),
    import('@/lib/auth/confirm'),
    import('@/lib/auth/landing'),
    import('@/lib/auth/mfa'),
    import('@/lib/auth/passkey-policy'),
    import('@/lib/auth/sign-in-record'),
    import('@/lib/auth/step-up'),
    import('@/lib/clock'),
    import('@/lib/log'),
    import('@/lib/notify/security'),
    import('@/lib/queries/auth/audit'),
    import('@/lib/queries/auth/rate-limit'),
    import('@/lib/queries/auth/tenant'),
  ])
  return {
    Refused: guard.Refused,
    guarded: guard.guarded,
    guardedPublic: guard.guardedPublic,
    headers: nextHeaders.headers,
    clientIp: ip.clientIp,
    apiErrorCode: confirm.apiErrorCode,
    landingForRole: landing.landingForRole,
    twoStepEnabled: mfa.twoStepEnabled,
    policy,
    recordSignIn: signInRecord.recordSignIn,
    requireStepUp: stepUp.requireStepUp,
    SystemClock: clockMod.SystemClock,
    log: logMod.log,
    notifySecurity: notify.notifySecurity,
    writeAudit: audit.writeAudit,
    takeSignInToken: rateLimit.takeSignInToken,
    clearSignInTokens: rateLimit.clearSignInTokens,
    membershipsOf: tenant.membershipsOf,
  }
}

/** The one `ok` that carries a ceremony's options (the WebAuthn JSON the browser hands to
 *  navigator.credentials). Returned to the caller that asked; never stored (see the header). */
export type PasskeyOptionsState = ActionState | { readonly status: 'ok'; readonly code: 'passkey_options'; readonly ref?: string; readonly options: Record<string, unknown> }

/** What `ops.idempotency_key` keeps of an options answer: the outcome, never the challenge. */
function withoutOptions(state: ActionState): ActionState {
  return state.status === 'ok' ? ok(state.code, state.ref) : state
}

type PasskeyApi = {
  generatePasskeyRegistrationOptions(ctx: { headers: Headers; query?: Record<string, string> }): Promise<Record<string, unknown>>
  verifyPasskeyRegistration(ctx: { headers: Headers; body: { response: Record<string, unknown>; name?: string } }): Promise<{ id?: string }>
  generatePasskeyAuthenticationOptions(ctx: { headers: Headers }): Promise<Record<string, unknown>>
  verifyPasskeyAuthentication(ctx: { headers: Headers; body: { response: Record<string, unknown> } }): Promise<{ user?: { id?: string }; session?: { id?: string } }>
}

async function passkeyApi(): Promise<PasskeyApi> {
  const { auth } = await import('@/lib/auth/server')
  return auth.api as unknown as PasskeyApi
}

// ── adding one ────────────────────────────────────────────────────────────

const AddInput = z.discriminatedUnion('step', [
  z.object({ step: z.literal('options'), idempotencyKey: z.string().min(8) }),
  z.object({
    step: z.literal('verify'),
    response: z.string().min(2).max(PASSKEY_RESPONSE_MAX),
    name: z.string().trim().max(PASSKEY_NAME_MAX).optional(),
    idempotencyKey: z.string().min(8),
  }),
])

/** Settings › Account security: add a passkey, in two steps around the device's ceremony. Q4's
 *  rule — step-up, two-step on, under the limit — is asked before EACH step. */
export async function addPasskeyAction(_prev: PasskeyOptionsState, form: FormData): Promise<PasskeyOptionsState> {
  const d = await deps()
  return d.guarded(
    { action: 'auth.passkey.add', permission: null, schema: AddInput, form, persist: withoutOptions },
    async ({ session, input, audit }) => {
      d.requireStepUp(session)
      const refusal = d.policy.passkeyAddRefusal({ twoStepOn: await d.twoStepEnabled(session.userId), count: await d.policy.passkeyCount(session.userId) })
      if (refusal !== null) throw new d.Refused(refusal)
      const h = await d.headers()

      if (input.step === 'options') {
        const options = d.policy.requireVerificationInRegistration(await (await passkeyApi()).generatePasskeyRegistrationOptions({ headers: h }))
        await audit('auth.passkey.add', `user:${session.userId}`, { outcome: 'options' })
        const state: PasskeyOptionsState = { status: 'ok', code: 'passkey_options', options }
        return state as ActionState
      }

      const response = d.policy.parsePasskeyResponse(input.response)
      if (response === null) throw new d.Refused('passkey_verification_failed', 'response unreadable')
      let added: { id?: string }
      try {
        added = await (await passkeyApi()).verifyPasskeyRegistration({ headers: h, body: { response, ...(input.name ? { name: input.name } : {}) } })
      } catch (e) {
        d.log.warn('auth.passkey.add_refused', { code: d.apiErrorCode(e) })
        throw new d.Refused('passkey_verification_failed', d.apiErrorCode(e) ?? undefined)
      }
      const ref = await audit('auth.passkey.add', `user:${session.userId}`, { outcome: 'added', passkey: added.id ?? null })
      await d.notifySecurity({ event: 'two_step_changed', tenantId: null, subjectUserId: session.userId, actorUserId: session.userId, auditRowId: ref })
      return ok('passkey_added', ref ?? undefined)
    },
  )
}

// ── removing one ──────────────────────────────────────────────────────────

const RemoveInput = z.object({ passkeyId: z.string().uuid(), idempotencyKey: z.string().min(8) })

export async function removePasskeyAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const d = await deps()
  return d.guarded({ action: 'auth.passkey.remove', permission: null, schema: RemoveInput, form }, async ({ session, input, audit }) => {
    d.requireStepUp(session)
    if (!(await d.policy.removeOwnPasskey(session.userId, input.passkeyId))) throw new d.Refused('passkey_not_found')
    const ref = await audit('auth.passkey.remove', `user:${session.userId}`, { outcome: 'removed', passkey: input.passkeyId })
    await d.notifySecurity({ event: 'two_step_changed', tenantId: null, subjectUserId: session.userId, actorUserId: session.userId, auditRowId: ref })
    return ok('passkey_removed', ref ?? undefined)
  })
}

// ── signing in with one ───────────────────────────────────────────────────

const OptionsInput = z.object({ idempotencyKey: z.string().min(8) })

/** "Sign in with a passkey", step one: the request options (a discoverable credential — no
 *  address asked). Metered on the address's sign-in bucket: each call writes a challenge row. */
export async function passkeySignInOptionsAction(_prev: PasskeyOptionsState, form: FormData): Promise<PasskeyOptionsState> {
  const d = await deps()
  return d.guardedPublic({ action: 'auth.passkey.sign_in_options', schema: OptionsInput, form, persist: withoutOptions }, async () => {
    const h = await d.headers()
    const ip = d.clientIp(h)
    const bucket = await d.takeSignInToken(ip)
    if (!bucket.allowed) {
      const ref = await d.writeAudit({ tenantId: null, actorUserId: null, action: 'auth.passkey.sign_in_options', ip, meta: { outcome: 'locked', retryAfterMinutes: bucket.retryAfterMinutes } })
      return failed('sign_in_locked', ref ?? undefined)
    }
    const options = d.policy.requireVerificationIn(await (await passkeyApi()).generatePasskeyAuthenticationOptions({ headers: h }))
    const state: PasskeyOptionsState = { status: 'ok', code: 'passkey_options', options }
    return state as ActionState
  })
}

const SignInInput = z.object({ response: z.string().min(2).max(PASSKEY_RESPONSE_MAX), idempotencyKey: z.string().min(8) })

/** "Sign in with a passkey", step two: the device's assertion → a session (see the header). One
 *  answer for every failure — an unknown passkey, a wrong signature, no user verification, a
 *  suspended account — so the screen says nothing about the account; the audit row says which. */
export async function passkeySignInAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const d = await deps()
  return d.guardedPublic({ action: 'auth.passkey.sign_in', schema: SignInInput, form }, async ({ input }) => {
    const h = await d.headers()
    const ip = d.clientIp(h)
    const bucket = await d.takeSignInToken(ip)
    if (!bucket.allowed) {
      const ref = await d.writeAudit({ tenantId: null, actorUserId: null, action: 'auth.passkey.sign_in', ip, meta: { outcome: 'locked', retryAfterMinutes: bucket.retryAfterMinutes } })
      return failed('sign_in_locked', ref ?? undefined)
    }

    const response = d.policy.parsePasskeyResponse(input.response)
    const credentialId = typeof response?.id === 'string' ? response.id : null
    let userId: string | undefined
    try {
      if (response === null) throw new Error('passkey_response_unreadable')
      const result = await (await passkeyApi()).verifyPasskeyAuthentication({ headers: h, body: { response } })
      userId = result.user?.id
      if (!userId) throw new Error('passkey_no_user')
    } catch (e) {
      const code = d.apiErrorCode(e) ?? (e instanceof Error ? e.message : 'unknown')
      d.log.warn('auth.passkey.sign_in_failed', { code })
      // The row names the passkey's owner when the read works; a failed read is logged and the
      // row is still written.
      let target: string | null = null
      if (credentialId) {
        try {
          target = await d.policy.passkeyOwner(credentialId)
        } catch (err) {
          d.log.warn('auth.passkey.owner_unread', { error: err })
        }
      }
      await d.writeAudit({
        tenantId: null,
        actorUserId: null,
        action: 'auth.passkey.sign_in',
        ip,
        meta: { outcome: 'failed', reason: code, attemptsRemaining: bucket.remaining, target_user_id: target },
      })
      return failed('passkey_failed')
    }

    await d.clearSignInTokens(ip)
    if (credentialId) await d.policy.stampPasskeyUsed(credentialId, new d.SystemClock().iso())
    await d.recordSignIn({ userId, ip, userAgent: h.get('user-agent'), method: 'passkey' })
    const seat = (await d.membershipsOf(userId))[0] ?? null
    return ok('signed_in', undefined, d.landingForRole(seat?.role ?? null))
  })
}
