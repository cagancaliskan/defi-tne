/* Two-step sign-in: the doors (SECURITY-R1 SEC-011; the rules are in lib/auth/mfa.ts).

   Better Auth's `twoFactor` plugin does the cryptography — the TOTP secret, the ten recovery
   codes, both ciphertext in `auth.two_factor` — and every one of its HTTP endpoints answers 404
   (lib/auth/server.ts `TWO_FACTOR_HTTP_CLOSED`). These Server Actions are the only way in, so
   each one is guarded, audited (`auth.mfa.*`), throttled with the other confirmations
   (lib/auth/confirm.ts) and refused under impersonation.

     startEnrolAction        password → the QR payload, the key as text and ten recovery codes,
                             shown ONCE (the idempotency store keeps none of them)
     confirmEnrolAction      the first code from the app → two-step sign-in is on
     verifySignInCodeAction  the sign-in code step after the password (`/mfa`), signed out
     useRecoveryCodeAction   the same step with a recovery code instead
     regenerateRecoveryCodesAction  password + code → ten new codes, shown once
     disableTwoFactorAction  password + code → off; refused for a role that requires it
     resetMemberTwoStepAction  an owner or admin clears a member's two-step sign-in (step-up)

   Nothing but the actions is exported from this file: a `'use server'` module's every async
   export is a door the browser can call, so the helpers (`clearTwoStep`, `manualKeyOf`) live in
   lib/auth/mfa.ts.

   The secrets — the `otpauth://` URI, the key and the recovery codes — are returned to the one
   caller that asked and to nobody else: `persist` strips them before `ops.idempotency_key`
   stores the answer (SEC-045), so a double submit answers `ok` without them and the table never
   holds a second factor. */
'use server'

import { headers } from 'next/headers'
import { z } from 'zod'

import { ok, type ActionState } from '@/components/auth/action-state'
import type { AuthRefusalCode } from '@/components/auth/refusals'
import { Refused, guarded, guardedPublic, ownerSeatRefusal } from '@/lib/actions/auth/guard'
import { clientIp } from '@/lib/auth/client-ip'
import { apiErrorCode, confirmFailed, confirmPerson, stampStepUp } from '@/lib/auth/confirm'
import { landingForRole } from '@/lib/auth/landing'
import { challengeUserId, clearTwoStep, manualKeyOf, seatsRequireTwoStep, trustDeviceAllowed, twoStepEnabled } from '@/lib/auth/mfa'
import { recordSignIn } from '@/lib/auth/sign-in-record'
import { requireStepUp } from '@/lib/auth/step-up'
import { log } from '@/lib/log'
import { notifySecurity } from '@/lib/notify/security'
import { writeAudit } from '@/lib/queries/auth/audit'
import { memberOrgTypes, membershipsOf } from '@/lib/queries/auth/tenant'

/** The refusal codes of this file join AUTH_REFUSALS with W1-L3 (SECURITY-R1 §3); until then
 *  they travel as the strings they are, like `step_up_required` in guard.ts. */
const code = (c: string) => c as AuthRefusalCode

/** The one `ok` that carries secrets: the enrolment's QR payload, its key as text, and the ten
 *  recovery codes. Returned once, to the caller that asked. */
export type MfaSecretsState = ActionState | {
  readonly status: 'ok'
  readonly code: 'mfa_enrol_started' | 'mfa_codes_regenerated'
  readonly ref?: string
  /** `otpauth://totp/…` — the QR code's payload. Absent on new recovery codes. */
  readonly totpUri?: string
  /** The same secret as text, for an app that cannot scan (base32, in groups of four). */
  readonly manualKey?: string
  readonly recoveryCodes: readonly string[]
}

/** What `ops.idempotency_key` keeps of an answer that carried secrets: the outcome, never the
 *  secrets (SEC-045). */
function withoutSecrets(state: ActionState): ActionState {
  return state.status === 'ok' ? ok(state.code, state.ref) : state
}

type TwoFactorApi = {
  enableTwoFactor(ctx: { body: { password: string; issuer?: string }; headers: Headers }): Promise<{ totpURI?: string; backupCodes?: string[] }>
  verifyTOTP(ctx: { body: { code: string; trustDevice?: boolean }; headers: Headers }): Promise<{ user?: { id?: string } }>
  verifyBackupCode(ctx: { body: { code: string; trustDevice?: boolean }; headers: Headers }): Promise<{ user?: { id?: string } }>
  generateBackupCodes(ctx: { body: { password: string }; headers: Headers }): Promise<{ backupCodes?: string[] }>
  disableTwoFactor(ctx: { body: { password: string }; headers: Headers }): Promise<unknown>
}

async function twoFactorApi(): Promise<TwoFactorApi> {
  const { auth } = await import('@/lib/auth/server')
  return auth.api as unknown as TwoFactorApi
}

// ── turning it on ─────────────────────────────────────────────────────────

const StartInput = z.object({ password: z.string().min(1).max(512), idempotencyKey: z.string().min(8) })

/** Step one of the wizard: the password, then the QR payload, the key and ten recovery codes.
 *  Two-step sign-in is NOT on yet — `confirmEnrolAction` turns it on with the first code. */
export async function startEnrolAction(_prev: MfaSecretsState, form: FormData): Promise<MfaSecretsState> {
  return guarded(
    { action: 'auth.mfa.enrol_start', permission: null, schema: StartInput, form, persist: withoutSecrets },
    async ({ session, input, audit }) => {
      if (await twoStepEnabled(session.userId)) throw new Refused(code('mfa_already_on'))
      const h = await headers()
      const confirmed = await confirmPerson({ userId: session.userId, headers: h, ip: session.ip, password: input.password, needCode: false })
      if (!confirmed.ok) throw new Refused(code(confirmed.code))

      let started: { totpURI?: string; backupCodes?: string[] }
      try {
        started = await (await twoFactorApi()).enableTwoFactor({ body: { password: input.password, issuer: 'Exchange of AI' }, headers: h })
      } catch (e) {
        if (apiErrorCode(e) === 'TOTP_ALREADY_ENABLED') throw new Refused(code('mfa_already_on'))
        throw e
      }
      const totpUri = started.totpURI ?? ''
      const recoveryCodes = started.backupCodes ?? []
      if (!totpUri.startsWith('otpauth://') || recoveryCodes.length === 0) throw new Error('mfa_enrol_incomplete')

      const ref = await audit('auth.mfa.enrol_start', `user:${session.userId}`, { outcome: 'started' })
      const secrets: MfaSecretsState = {
        status: 'ok',
        code: 'mfa_enrol_started',
        ref: ref ?? undefined,
        totpUri,
        manualKey: manualKeyOf(totpUri) ?? undefined,
        recoveryCodes,
      }
      return secrets as ActionState
    },
  )
}

const CodeInput = z.object({ code: z.string().trim().min(6).max(32), idempotencyKey: z.string().min(8) })

/** Step two: the first code the app shows. Two-step sign-in is on from here; Better Auth
 *  replaces the session (a new cookie) so the old one cannot outlive the change. */
export async function confirmEnrolAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded({ action: 'auth.mfa.enable', permission: null, schema: CodeInput, form }, async ({ session, input, audit }) => {
    if (await twoStepEnabled(session.userId)) throw new Refused(code('mfa_already_on'))
    const h = await headers()
    try {
      await (await twoFactorApi()).verifyTOTP({ body: { code: input.code }, headers: h })
    } catch (e) {
      const c = apiErrorCode(e)
      if (c === 'TOTP_NOT_ENABLED') throw new Refused(code('mfa_not_started'))
      throw new Refused(code(await confirmFailed(session.userId, session.ip, 'code')))
    }
    if (!(await twoStepEnabled(session.userId))) throw new Error('mfa_enable_not_recorded')
    const ref = await audit('auth.mfa.enable', `user:${session.userId}`, { outcome: 'enabled' })
    await notifySecurity({ event: 'two_step_changed', tenantId: null, subjectUserId: session.userId, actorUserId: session.userId, auditRowId: ref })
    return ok('mfa_enabled', ref ?? undefined)
  })
}

// ── the sign-in code step ─────────────────────────────────────────────────

const SignInCodeInput = z.object({
  code: z.string().trim().min(6).max(32),
  /** "Trust this browser for 30 days" — honoured only for a person whose every seat is in a
   *  customer or provider organisation (lib/auth/mfa.ts `trustDeviceAllowed`). */
  trustDevice: z.enum(['on', 'true']).optional(),
  idempotencyKey: z.string().min(8),
})

/** Map Better Auth's code-step errors to this product's refusals. */
function signInCodeRefusal(apiCode: string | null): string {
  switch (apiCode) {
    case 'ACCOUNT_TEMPORARILY_LOCKED':
      return 'mfa_locked'
    case 'INVALID_TWO_FACTOR_COOKIE':
    case 'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE':
      return 'mfa_challenge_expired'
    default:
      return 'mfa_code_invalid'
  }
}

async function finishSignInWith(method: 'totp' | 'recovery_code', input: z.output<typeof SignInCodeInput>, audit: (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) => Promise<string | null>): Promise<ActionState> {
  const h = await headers()
  const ip = clientIp(h)
  const userId = await challengeUserId(h.get('cookie'))
  if (userId === null) throw new Refused(code('mfa_challenge_expired'))
  const trust = input.trustDevice !== undefined && trustDeviceAllowed(await memberOrgTypes(userId))

  const a = await twoFactorApi()
  try {
    if (method === 'totp') await a.verifyTOTP({ body: { code: input.code, trustDevice: trust }, headers: h })
    else await a.verifyBackupCode({ body: { code: input.code, trustDevice: trust }, headers: h })
  } catch (e) {
    const refusal = signInCodeRefusal(apiErrorCode(e))
    log.warn('auth.mfa.sign_in_code_refused', { method, code: apiErrorCode(e) })
    await writeAudit({
      tenantId: null,
      actorUserId: null,
      action: method === 'totp' ? 'auth.mfa.verify' : 'auth.mfa.recovery_code',
      ip,
      meta: { outcome: 'refused', reason: refusal, target_user_id: userId },
    })
    throw new Refused(code(refusal))
  }

  const ref = await writeAudit({
    tenantId: null,
    actorUserId: userId,
    action: method === 'totp' ? 'auth.mfa.verify' : 'auth.mfa.recovery_code',
    resource: `user:${userId}`,
    ip,
    meta: { outcome: 'ok', trustedBrowser: trust },
  })
  if (method === 'recovery_code') {
    // A recovery code is spent and the person is told: if it was not them, their codes are out.
    await notifySecurity({ event: 'two_step_changed', tenantId: null, subjectUserId: userId, actorUserId: userId, auditRowId: ref })
  }
  await recordSignIn({ userId, ip, userAgent: h.get('user-agent'), method })
  await audit(method === 'totp' ? 'auth.mfa.verify' : 'auth.mfa.recovery_code', `user:${userId}`, { outcome: 'signed_in' })
  const seat = (await membershipsOf(userId))[0] ?? null
  return ok('signed_in', ref ?? undefined, landingForRole(seat?.role ?? null))
}

/** The code step of a sign-in (`/mfa`): the six digits from the app. Signed out — the session
 *  is minted here, by Better Auth, from the signed challenge cookie the password step set. */
export async function verifySignInCodeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guardedPublic({ action: 'auth.mfa.verify', schema: SignInCodeInput, form }, async ({ input, audit }) => finishSignInWith('totp', input, audit))
}

/** The same step with a recovery code ("Use a recovery code instead"). The code is spent. */
export async function useRecoveryCodeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guardedPublic({ action: 'auth.mfa.recovery_code', schema: SignInCodeInput, form }, async ({ input, audit }) => finishSignInWith('recovery_code', input, audit))
}

// ── while it is on ────────────────────────────────────────────────────────

const ConfirmInput = z.object({
  password: z.string().min(1).max(512),
  code: z.string().trim().min(6).max(32),
  idempotencyKey: z.string().min(8),
})

/** Ten new recovery codes; the old ones stop working. The form carries its own confirmation —
 *  the password and a code, checked here and stamped as this session's step-up — because
 *  Better Auth's endpoint needs the password again whatever a recent step-up says. */
export async function regenerateRecoveryCodesAction(_prev: MfaSecretsState, form: FormData): Promise<MfaSecretsState> {
  return guarded(
    { action: 'auth.mfa.recovery_codes_regenerate', permission: null, schema: ConfirmInput, form, persist: withoutSecrets },
    async ({ session, input, audit }) => {
      if (!(await twoStepEnabled(session.userId))) throw new Refused(code('mfa_not_on'))
      const h = await headers()
      const confirmed = await confirmPerson({ userId: session.userId, headers: h, ip: session.ip, password: input.password, code: input.code, needCode: true })
      if (!confirmed.ok) throw new Refused(code(confirmed.code))
      await stampStepUp(session.sessionId)

      const made = await (await twoFactorApi()).generateBackupCodes({ body: { password: input.password }, headers: h })
      const recoveryCodes = made.backupCodes ?? []
      if (recoveryCodes.length === 0) throw new Error('mfa_codes_not_generated')
      const ref = await audit('auth.mfa.recovery_codes_regenerate', `user:${session.userId}`, { outcome: 'regenerated' })
      await notifySecurity({ event: 'two_step_changed', tenantId: null, subjectUserId: session.userId, actorUserId: session.userId, auditRowId: ref })
      const secrets: MfaSecretsState = { status: 'ok', code: 'mfa_codes_regenerated', ref: ref ?? undefined, recoveryCodes }
      return secrets as ActionState
    },
  )
}

/** Turn two-step sign-in off — only when no seat the person holds requires it. */
export async function disableTwoFactorAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded({ action: 'auth.mfa.disable', permission: null, schema: ConfirmInput, form }, async ({ session, input, audit }) => {
    if (seatsRequireTwoStep(session.memberships)) throw new Refused(code('mfa_required_for_role'))
    if (!(await twoStepEnabled(session.userId))) throw new Refused(code('mfa_not_on'))
    const h = await headers()
    const confirmed = await confirmPerson({ userId: session.userId, headers: h, ip: session.ip, password: input.password, code: input.code, needCode: true })
    if (!confirmed.ok) throw new Refused(code(confirmed.code))

    await (await twoFactorApi()).disableTwoFactor({ body: { password: input.password }, headers: h })
    const ref = await audit('auth.mfa.disable', `user:${session.userId}`, { outcome: 'disabled' })
    await notifySecurity({ event: 'two_step_changed', tenantId: null, subjectUserId: session.userId, actorUserId: session.userId, auditRowId: ref })
    return ok('mfa_disabled', ref ?? undefined)
  })
}

// ── a member who lost their phone ─────────────────────────────────────────

const ResetInput = z.object({ memberUserId: z.string().uuid(), idempotencyKey: z.string().min(8) })

/** An owner or admin clears a member's two-step sign-in (a lost phone). The member signs in with
 *  the password next time and — if their role requires it — is held at enrolment until they set
 *  it up again. Step-up; an owner's is cleared by an owner only; never your own (turn it off, or
 *  ask another owner); the member is told. The last owner and every staff seat are reset by
 *  ops_admin on /admin/users (lib/actions/admin/users.ts `resetTwoStepAction`).
 *
 *  SECURITY-R1 fix round (verifier 1 #3): two-step sign-in belongs to the PERSON, not to the seat
 *  — one `auth.two_factor` row guards every organisation they sit in. The authority checked here
 *  is only this organisation's, so the admin of a minor organisation where somebody holds a
 *  viewer seat could strip the second factor that protects their owner seat elsewhere (probe:
 *  after the reset, password-only sign-in returned a session). An owner or admin now resets only
 *  a person whose EVERY seat is in this organisation; anyone who also sits elsewhere is reset by
 *  ops_admin (step-up, required audit), refused here `mfa_reset_elsewhere`. The refusal row says
 *  only that another seat exists — never which organisation, which this chain's readers may not
 *  know. */
export async function resetMemberTwoStepAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded({ action: 'auth.mfa.reset', permission: 'settings.members.write', schema: ResetInput, form }, async ({ session, input, audit }) => {
    requireStepUp(session)
    if (!session.organizationId || !session.orgType) throw new Refused('org_creation_refused', 'no active organisation')
    if (input.memberUserId === session.userId) throw new Refused(code('mfa_reset_self'))
    const { authSql } = await import('@/lib/db/client')
    const seat = await authSql()<{ role: string }[]>`
      select role from auth.member where organization_id = ${session.organizationId} and user_id = ${input.memberUserId}`
    const role = seat[0]?.role ?? null
    if (role === null) throw new Refused('permission_denied', 'no seat in this organisation')
    if (ownerSeatRefusal(session, [role]) !== null) throw new Refused('owner_by_owner_only', `current:${role} held:${session.role ?? 'none'}`)
    const elsewhere = await authSql()<{ n: number }[]>`
      select count(*)::int as n from auth.member where user_id = ${input.memberUserId} and organization_id <> ${session.organizationId}`
    if ((elsewhere[0]?.n ?? 0) > 0) {
      await audit('auth.mfa.reset', `user:${input.memberUserId}`, { outcome: 'refused', reason: 'mfa_reset_elsewhere', role })
      throw new Refused(code('mfa_reset_elsewhere'))
    }

    await clearTwoStep(input.memberUserId)
    const ref = await audit('auth.mfa.reset', `user:${input.memberUserId}`, { outcome: 'reset', role })
    await notifySecurity({ event: 'two_step_changed', tenantId: null, subjectUserId: input.memberUserId, actorUserId: session.userId, auditRowId: ref })
    return ok('mfa_reset', ref ?? undefined)
  })
}
