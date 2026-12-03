/* "Confirm it's you": the password, and the two-step code when it is on (SECURITY-R1 SEC-011).

   One routine for every place a person proves again that they are at the keyboard — the
   step-up action (lib/actions/auth/step-up.ts), turning two-step sign-in on, new recovery
   codes, turning it off, and changing the password — so all of them share one throttle and
   one notice:

     · THROTTLED per person: five wrong passwords or codes in fifteen minutes and every
       confirmation refuses `step_up_locked` until the window passes
       (lib/queries/auth/rate-limit.ts `recordConfirmFailure`). `changePasswordAction` used to
       be an unthrottled current-password oracle for whoever held the session.
     · NOTIFIED: the attempt that spends the fifth token writes `security.password_attempts`
       (its audit row, then the mail to the person) — once per window.
     · A CODE is the six digits from the authenticator app, or one of the ten recovery codes
       (`xxxxx-xxxxx`), which is then spent. Both go through Better Auth's own endpoints with
       the session's cookie, server-side (the HTTP doors are closed): `verifyTOTP` and
       `verifyBackupCode` in session mode.

   Never called for an impersonated session: every caller is a `permission: null` action that
   `guarded()` refuses under impersonation, and the step-up stamp is nulled on such a row by
   0103's trigger anyway. */
import { SystemClock } from '@/lib/clock'
import { log } from '@/lib/log'
import { notifySecurity } from '@/lib/notify/security'
import { writeAudit } from '@/lib/queries/auth/audit'
import { confirmLocked, recordConfirmFailure } from '@/lib/queries/auth/rate-limit'

export type ConfirmFailure = 'step_up_failed' | 'step_up_locked' | 'mfa_code_invalid'
export type ConfirmResult = { ok: true; method: 'password' | 'password_totp' | 'password_recovery_code' } | { ok: false; code: ConfirmFailure }

/** The code Better Auth put on an `APIError` (`body.code`), or null. */
export function apiErrorCode(e: unknown): string | null {
  if (typeof e !== 'object' || e === null) return null
  const body = (e as { body?: { code?: unknown } }).body
  if (body && typeof body.code === 'string') return body.code
  const code = (e as { code?: unknown }).code
  return typeof code === 'string' ? code : null
}

/** True for the six digits an authenticator app shows. Anything else is tried as a recovery
 *  code. */
export function isTotpCode(code: string): boolean {
  return /^\d{6}$/.test(code.trim())
}

/** One wrong password or code for this person: counted, and the fifth notifies. Answers the
 *  refusal the caller returns. */
export async function confirmFailed(userId: string, ip: string | null, wrong: 'password' | 'code'): Promise<ConfirmFailure> {
  const { locked, reachedLimit } = await recordConfirmFailure(userId)
  if (reachedLimit) {
    const ref = await writeAudit({
      tenantId: null,
      actorUserId: userId,
      action: 'security.password_attempts',
      resource: `user:${userId}`,
      ip,
      meta: { outcome: 'locked', wrong },
    })
    await notifySecurity({ event: 'password_attempts', tenantId: null, subjectUserId: userId, actorUserId: userId, auditRowId: ref })
  }
  if (locked && !reachedLimit) return 'step_up_locked'
  return wrong === 'code' ? 'mfa_code_invalid' : 'step_up_failed'
}

type AuthApi = {
  verifyPassword(ctx: { body: { password: string }; headers: Headers }): Promise<unknown>
  verifyTOTP(ctx: { body: { code: string }; headers: Headers }): Promise<unknown>
  verifyBackupCode(ctx: { body: { code: string; disableSession?: boolean }; headers: Headers }): Promise<unknown>
}

async function api(): Promise<AuthApi> {
  const { auth } = await import('@/lib/auth/server')
  return auth.api as unknown as AuthApi
}

/** Check the password — and, when `needCode`, the code — for the session `headers` carries.
 *  A locked person is refused before anything is checked. */
export async function confirmPerson(args: {
  userId: string
  headers: Headers
  ip: string | null
  password: string
  code?: string | null
  needCode: boolean
}): Promise<ConfirmResult> {
  if (await confirmLocked(args.userId)) return { ok: false, code: 'step_up_locked' }
  const a = await api()
  try {
    await a.verifyPassword({ body: { password: args.password }, headers: args.headers })
  } catch (e) {
    const code = apiErrorCode(e)
    if (code !== 'INVALID_PASSWORD') log.warn('auth.confirm.password_error', { code })
    return { ok: false, code: await confirmFailed(args.userId, args.ip, 'password') }
  }
  if (!args.needCode) return { ok: true, method: 'password' }

  const code = (args.code ?? '').trim()
  if (code === '') return { ok: false, code: await confirmFailed(args.userId, args.ip, 'code') }
  try {
    if (isTotpCode(code)) {
      await a.verifyTOTP({ body: { code }, headers: args.headers })
      return { ok: true, method: 'password_totp' }
    }
    await a.verifyBackupCode({ body: { code, disableSession: true }, headers: args.headers })
    return { ok: true, method: 'password_recovery_code' }
  } catch (e) {
    log.warn('auth.confirm.code_refused', { code: apiErrorCode(e) })
    return { ok: false, code: await confirmFailed(args.userId, args.ip, 'code') }
  }
}

/** Stamp `auth.session.step_up_at` on this session with the WALL clock (lib/auth/step-up.ts
 *  reads it against the wall clock; `pnpm clock advance` must neither expire nor extend a
 *  confirmation). Written as app_auth; 0103's trigger keeps it null on an impersonated row. */
export async function stampStepUp(sessionId: string): Promise<string> {
  const at = new SystemClock().iso()
  const { authSql } = await import('@/lib/db/client')
  await authSql()`update auth.session set step_up_at = ${at}::timestamptz where id = ${sessionId}`
  return at
}
