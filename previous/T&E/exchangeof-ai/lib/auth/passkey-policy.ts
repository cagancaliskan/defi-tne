/* Passkeys: who may add one, where the ceremony is bound, and the person's own rows (Round 4 ·
   Part 2, debt register #3; founder Q4, 11 Oct 2026).

   Q4: "a passkey with user verification IS two-step on its own; added only by someone with
   two-step on, after 'Confirm it's you'; password + code stays." So:

     · WHO ADDS. A person whose two-step sign-in (TOTP) is on, inside the step-up window
       (lib/auth/step-up.ts — ten minutes), on their OWN account, never under impersonation
       (guarded() refuses every permission-null action then). At most `PASSKEY_LIMIT`.
       `passkeyAddRefusal` is the one rule; addPasskeyAction asks it before the options and
       again before the verification.
     · WHAT COUNTS. User verification is REQUIRED — the fingerprint, face or screen lock that
       makes the device a second factor. `@better-auth/passkey` 1.7.4 verifies with
       `requireUserVerification: false` and offers `userVerification: 'preferred'`, so this
       build asks for 'required' (`PASSKEY_AUTHENTICATOR_SELECTION`, and the authentication
       options are rewritten to 'required' before they reach the browser) and refuses a
       ceremony whose verification says `userVerified: false` (`assertUserVerified`, run in the
       plugin's own `afterVerification` hooks, before any row or session is written).
     · WHERE IT IS BOUND. The relying party is the app's own host and nothing a request says:
       `PASSKEY_RP_ID` / `PASSKEY_ORIGIN` when set (one per domain — CONNECT LIST row 44), else
       the hostname and origin of `BETTER_AUTH_URL` (lib/auth/server.ts `appUrl`). A pinned
       origin means the plugin never reads the request's Origin header to decide what it
       verifies against.
     · THE DOOR. Every `/passkey/*` endpoint the plugin registers answers 404 over HTTP
       (lib/auth/server.ts `PASSKEY_HTTP_CLOSED`). The ceremony itself runs in the browser
       (navigator.credentials, components/auth/passkey-ceremony.ts) between two Server Actions
       (lib/actions/auth/passkey.ts) that call the plugin server-side — so a passkey sign-in is
       metered, audited, refused for a suspended account and recorded like the password one.

   The reads here are the person's own, as app_auth (auth.passkey is app_auth's alone, 0111).
   Not a 'use server' file: nothing here is a door the browser can call. */
import { APIError } from 'better-auth/api'

/** The most passkeys one person holds. A design bound, not a corpus figure: enough for a
 *  laptop, a phone, a security key and their replacements; small enough that the list on
 *  Account › Security stays one glance (`auth.refusals.passkey_limit`). */
export const PASSKEY_LIMIT = 10

/** The longest name a person gives a passkey ("Work laptop"). */
export const PASSKEY_NAME_MAX = 64

/** The largest WebAuthn response JSON an action accepts (a registration carries the
 *  attestation object; `attestation: 'none'` keeps it well under this). */
export const PASSKEY_RESPONSE_MAX = 16_384

/** Registration asks the device to verify the person and to keep a discoverable credential, so
 *  "Sign in with a passkey" needs no address first. */
export const PASSKEY_AUTHENTICATOR_SELECTION = { residentKey: 'required', userVerification: 'required' } as const

export type PasskeyAddRefusal = 'passkey_needs_two_step' | 'passkey_limit'

/** The one rule for adding (Q4). Null when the person may add one now. The step-up and the
 *  impersonation refusal are the guard's and `requireStepUp`'s, asked before this. */
export function passkeyAddRefusal(input: { twoStepOn: boolean; count: number }): PasskeyAddRefusal | null {
  if (!input.twoStepOn) return 'passkey_needs_two_step'
  if (input.count >= PASSKEY_LIMIT) return 'passkey_limit'
  return null
}

function urlOf(value: string | undefined): URL | null {
  if (!value) return null
  try {
    return new URL(value)
  } catch {
    return null
  }
}

/** The relying party id: `PASSKEY_RP_ID`, else the app URL's hostname. */
export function passkeyRpId(env: Record<string, string | undefined> = process.env, appUrl: string = defaultAppUrl(env)): string {
  const explicit = env.PASSKEY_RP_ID?.trim()
  if (explicit) return explicit
  return urlOf(appUrl)?.hostname ?? 'localhost'
}

/** The origin a ceremony must come from: `PASSKEY_ORIGIN`, else the app URL's origin. */
export function passkeyOrigin(env: Record<string, string | undefined> = process.env, appUrl: string = defaultAppUrl(env)): string {
  const explicit = env.PASSKEY_ORIGIN?.trim()
  if (explicit) return urlOf(explicit)?.origin ?? explicit
  return urlOf(appUrl)?.origin ?? 'http://localhost:3000'
}

/** lib/auth/server.ts `appUrl`, restated so this module loads without Better Auth's instance. */
function defaultAppUrl(env: Record<string, string | undefined>): string {
  return env.BETTER_AUTH_URL ?? env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
}

/** The plugin's verification object, the one field this rule reads. */
type VerificationLike = { registrationInfo?: { userVerified?: boolean }; authenticationInfo?: { userVerified?: boolean } }

/** True when the device verified the person (Q4's "with user verification"). */
export function userVerified(verification: VerificationLike): boolean {
  return verification.registrationInfo?.userVerified === true || verification.authenticationInfo?.userVerified === true
}

/** Thrown from the plugin's `afterVerification` hooks: a ceremony without user verification
 *  writes no passkey and mints no session. The actions read the code and refuse
 *  `passkey_verification_failed`. */
export function assertUserVerified(verification: VerificationLike): void {
  if (!userVerified(verification)) throw new APIError('UNAUTHORIZED', { message: 'passkey_user_not_verified', code: 'PASSKEY_USER_NOT_VERIFIED' })
}

/** Better Auth's registration needs a person; with `requireSession: false` (so its own
 *  fresh-session middleware does not override the step-up window) it asks this for one when the
 *  request carries no session — and there is never an answer: a passkey is added only by a
 *  signed-in person, through addPasskeyAction. */
export function refuseSessionlessRegistration(): never {
  throw new APIError('UNAUTHORIZED', { message: 'passkey_session_required', code: 'SESSION_REQUIRED' })
}

/* ── the authentication options, as the browser receives them ─────────────────────────────── */

/** The options `generatePasskeyAuthenticationOptions` answers, with user verification raised to
 *  'required' (the plugin hard-codes 'preferred'; the challenge it stored is unchanged). */
export function requireVerificationIn<T extends Record<string, unknown>>(options: T): T & { userVerification: 'required' } {
  return { ...options, userVerification: 'required' }
}

/** The options `generatePasskeyRegistrationOptions` answers, with the selection pinned (the
 *  plugin already merged `PASSKEY_AUTHENTICATOR_SELECTION`; this keeps a library default from
 *  ever loosening it on the way to the browser). */
export function requireVerificationInRegistration<T extends Record<string, unknown>>(options: T): T {
  const selection = (options.authenticatorSelection ?? {}) as Record<string, unknown>
  return { ...options, authenticatorSelection: { ...selection, ...PASSKEY_AUTHENTICATOR_SELECTION } }
}

/** A WebAuthn response as the browser posts it: JSON, an object with an id and a response. */
export function parsePasskeyResponse(raw: string): Record<string, unknown> | null {
  if (raw.length === 0 || raw.length > PASSKEY_RESPONSE_MAX) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
  const r = parsed as Record<string, unknown>
  if (typeof r.id !== 'string' || r.id.length === 0 || typeof r.response !== 'object' || r.response === null) return null
  return r
}

/* ── the person's own passkeys (app_auth) ─────────────────────────────────────────────────── */

export type PasskeyRow = {
  id: string
  name: string | null
  /** 'singleDevice' | 'multiDevice' — whether the credential is synced to the person's other devices. */
  deviceType: string
  createdAt: string
  lastUsedAt: string | null
}

/** The person's passkeys, newest first. Null when the table cannot be read (the card says so,
 *  and the line is logged). The runtime pool may hand a timestamptz back as a Date or as text;
 *  `toIso` reads both. */
export async function passkeysOf(userId: string): Promise<PasskeyRow[] | null> {
  const { log } = await import('@/lib/log')
  try {
    const { authSql } = await import('@/lib/db/client')
    const { toIso } = await import('@/lib/queries/auth/sql')
    const found = await authSql()<{ id: string; name: string | null; device_type: string; created_at: Date | string; last_used_at: Date | string | null }[]>`
      select id::text as id, name, device_type, created_at, last_used_at
        from auth.passkey where user_id = ${userId} order by created_at desc, id`
    return found.map((r) => ({ id: r.id, name: r.name, deviceType: r.device_type, createdAt: toIso(r.created_at) ?? '', lastUsedAt: toIso(r.last_used_at) }))
  } catch (e) {
    log.error('auth.passkey.list_failed', { userId, error: e })
    return null
  }
}

/** How many passkeys the person holds. Throws when it cannot count: the add rule is not
 *  answered on a guess. */
export async function passkeyCount(userId: string): Promise<number> {
  const { authSql } = await import('@/lib/db/client')
  const found = await authSql()<{ n: number }[]>`select count(*)::int as n from auth.passkey where user_id = ${userId}`
  return found[0]?.n ?? 0
}

/** Remove one of the person's passkeys. True when it was theirs and is gone. */
export async function removeOwnPasskey(userId: string, passkeyId: string): Promise<boolean> {
  const { authSql } = await import('@/lib/db/client')
  const gone = await authSql()<{ id: string }[]>`delete from auth.passkey where id = ${passkeyId} and user_id = ${userId} returning id::text as id`
  return gone.length === 1
}

/** Every passkey of a person, removed — a completed lost-phone recovery (lib/jobs/two-step-recovery.ts):
 *  the lost device may hold one. Answers how many went. */
export async function removeAllPasskeys(userId: string): Promise<number> {
  const { authSql } = await import('@/lib/db/client')
  const gone = await authSql()<{ id: string }[]>`delete from auth.passkey where user_id = ${userId} returning id::text as id`
  return gone.length
}

/** Stamp a passkey's "Last used" after a sign-in with it (wall clock, like every Better Auth
 *  stamp). Answers the owner, or null when no passkey has that credential id. */
export async function stampPasskeyUsed(credentialId: string, atIso: string): Promise<string | null> {
  const { authSql } = await import('@/lib/db/client')
  const found = await authSql()<{ user_id: string }[]>`
    update auth.passkey set last_used_at = ${atIso}::timestamptz where credential_id = ${credentialId} returning user_id::text as user_id`
  return found[0]?.user_id ?? null
}

/** The owner of a credential id, for the audit row of a refused sign-in. Null when unknown. */
export async function passkeyOwner(credentialId: string): Promise<string | null> {
  const { authSql } = await import('@/lib/db/client')
  const found = await authSql()<{ user_id: string }[]>`select user_id::text as user_id from auth.passkey where credential_id = ${credentialId} limit 1`
  return found[0]?.user_id ?? null
}
