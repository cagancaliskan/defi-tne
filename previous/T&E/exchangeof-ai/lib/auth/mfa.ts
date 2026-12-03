/* Two-step sign-in: who must have it, when it is enforced, and what a held session is
   (SECURITY-R1 SEC-011; founder question 2, built as its default).

   Better Auth's `twoFactor` plugin (lib/auth/server.ts) stores the TOTP secret and the ten
   recovery codes as ciphertext in `auth.two_factor` (0103) and turns a password sign-in into a
   code step. This module is the application's half:

     · WHO. `TWO_STEP_REQUIRED_ROLES` (lib/auth/roles.ts): every staff, index and regulator
       seat, the provider's consent authority, and the customer's owner, admin, signing
       officer and buyer officer. Everyone else may turn it on and off.
     · WHEN. Always in a hardened tier (staging and production) — production can never switch
       it off. Staging has ONE exception (the founder, 19 Oct 2026, FREE-STACK P5, quoted at
       `twoStepOffOnAllMock` below): `TWO_STEP_ON_ALL_MOCK=off`, exactly, while every adapter
       switch reads `mock` out loud. Production refuses that switch at boot (lib/env/secret.ts
       `bootEnvProblems`). In dev the `mfa` admin flag (`ops.feature_flag`, /admin/flags)
       switches it, and the seed leaves the flag off so the demo and the e2e journeys keep
       signing in with a password alone. The flag stops being decorative: this is its reader.
     · THE HOLD. A person holding any required seat without two-step sign-in gets
       `session.hold = 'mfa_enrolment'` (lib/auth/session.ts). `can()` answers false for every
       verb, every area refuses, and only the account page, sign-out, the enrolment actions
       (lib/actions/auth/mfa.ts) and the step-up action work. No grace period: a customer is
       held from the next request; the flag is the preview's grace.
     · TRUST THIS BROWSER. Offered only when every seat the person holds is in a customer or
       provider organisation (`TRUST_DEVICE_ORG_TYPES`) — never to staff, the index
       administrator or the regulator.

   Nothing here throws on a read it cannot make without saying so: the flag read logs and
   answers "off" outside production (production never reads it), and the challenge read
   answers null. */
import { everyAdapterExplicitlyMock } from '@/adapters/select'
import { SystemClock } from '@/lib/clock'
import { isHardened, isStaging } from '@/lib/env/app-env'
import { log } from '@/lib/log'
import { TRUST_DEVICE_ORG_TYPES, TWO_STEP_REQUIRED_ROLES, TWO_STEP_OPTIONAL_ROLES, type Role } from '@/lib/auth/roles'
import type { OrgType } from '@/domain/enums'

/** The hold a session can carry for two-step sign-in (a member of `SessionHold`). */
export const MFA_HOLD = 'mfa_enrolment' as const

/** The refusal an area or a verb answers while the session is held at enrolment
 *  (`auth.refusals.mfa_required`, with the action "Turn on two-step sign-in" →
 *  `/account/security`). */
export const MFA_REQUIRED = 'mfa_required' as const

/** The rule printed beside `mfa_required`. */
export const MFA_RULE = 'SEC-011 — this role needs two-step sign-in: a password and a code from an authenticator app'

const REQUIRED: ReadonlySet<string> = new Set<string>(TWO_STEP_REQUIRED_ROLES)
const OPTIONAL: ReadonlySet<string> = new Set<string>(TWO_STEP_OPTIONAL_ROLES)

/** True for a role that must have two-step sign-in. An unknown string is treated as required:
 *  the safe answer for a slug nobody classified. */
export function twoStepRequiredFor(role: Role | string | null): boolean {
  if (role === null) return false
  return REQUIRED.has(role) || !OPTIONAL.has(role)
}

/** True when any seat the person holds needs two-step sign-in. */
export function seatsRequireTwoStep(seats: readonly { role: Role | string }[]): boolean {
  return seats.some((s) => twoStepRequiredFor(s.role))
}

/** True when "Trust this browser for 30 days" may be offered: the person holds at least one
 *  seat and every seat is in a customer or provider organisation. */
export function trustDeviceAllowed(orgTypes: readonly (OrgType | string)[]): boolean {
  const allowed: ReadonlySet<string> = new Set<string>(TRUST_DEVICE_ORG_TYPES)
  return orgTypes.length > 0 && orgTypes.every((t) => allowed.has(t))
}

/** A hardened tier, asked the way lib/auth/server.ts `isProduction` asks it (lib/env/app-env.ts `isHardened`).
 *  Not imported from lib/auth/server, so a test that replaces that module can still load this one;
 *  tests/unit/auth/mfa-policy.test.ts holds the two equal. */
export function productionEnv(env: Record<string, string | undefined> = process.env): boolean {
  // A hardened tier (staging or production; lib/env/app-env.ts), as isProduction() asks it.
  return isHardened(env)
}

/** Reads the `mfa` flag. Injected in tests. */
export type FlagReader = () => Promise<boolean | null>

async function readMfaFlag(): Promise<boolean | null> {
  const { asStaff, raw, readOrNull, rows } = await import('@/lib/queries/auth/sql')
  const found = await readOrNull('ops.feature_flag (mfa)', () =>
    asStaff(null, (tx) => rows<{ enabled: boolean }>(tx, raw`select enabled from ops.feature_flag where key = 'mfa'`)),
  )
  return found === null ? null : found[0]?.enabled === true
}

/* THE ALL-MOCK STAGING SWITCH (FREE-STACK P5). The founder, 19 Oct 2026, asked "Should two-step
   be off in the demo?", answered: "Off, only in the all-mock demo … An explicit switch that works
   only when every vendor is mocked in the staging tier. Production can never use it."

   So two-step sign-in is off only when ALL THREE hold, and enforced as before when any one fails:
     1. the tier is `staging` (lib/env/app-env.ts `isStaging`): never production, never dev — dev
        keeps reading the `mfa` flag exactly as before;
     2. every adapter switch is EXPLICITLY the mock (adapters/select.ts `everyAdapterExplicitlyMock`,
        the test lib/auth/personal-texts.ts `mockBundleInForce` uses): in staging that is every
        `ADAPTER_<NAME>=mock`, since staging ignores the dev aliases and refuses an unset switch.
        One vendor switched on brings two-step back for every required seat;
     3. `TWO_STEP_ON_ALL_MOCK` is exactly `off` — no trim, no case, like `SITE_INDEXING=on`.
   Production refuses the switch at boot (lib/env/secret.ts `bootEnvProblems`), and
   scripts/env-check.ts calls it invalid there, so it can never take effect where it is refused.

   What stays: who must have two-step (`TWO_STEP_REQUIRED_ROLES`), enrolment, passkeys, recovery,
   "trust this browser", and step-up. Step-up (lib/actions/auth/step-up.ts) never asked this
   function: it asks for the password, and for the code only when the person turned two-step on
   (`twoStepEnabled`). With the switch on, a seat that never enrolled confirms with its password
   alone — exactly as a seat with no two-step does today. */

/** The switch's name. lib/env/secret.ts and scripts/env-check.ts write it as a literal (neither
 *  may import this module); tests/unit/auth/mfa-policy.test.ts holds the three equal. */
export const TWO_STEP_ALL_MOCK_SWITCH = 'TWO_STEP_ON_ALL_MOCK' as const

/** The one value that turns two-step sign-in off, exactly. */
export const TWO_STEP_ALL_MOCK_OFF = 'off' as const

/** True only in the staging tier, with every adapter explicitly the mock and
 *  `TWO_STEP_ON_ALL_MOCK=off` exactly. Never true in production or dev. */
export function twoStepOffOnAllMock(env: Record<string, string | undefined> = process.env): boolean {
  return isStaging(env) && everyAdapterExplicitlyMock(env) && env[TWO_STEP_ALL_MOCK_SWITCH] === TWO_STEP_ALL_MOCK_OFF
}

/** True when two-step sign-in is enforced for required roles: always in a hardened tier (the flag
 *  is not even read) except staging on the all-mock switch (`twoStepOffOnAllMock`), and in dev when
 *  the `mfa` admin flag is on. A flag that cannot be read in dev is "off", logged. */
export async function mfaEnforced(env: Record<string, string | undefined> = process.env, readFlag: FlagReader = readMfaFlag): Promise<boolean> {
  if (productionEnv(env)) return !twoStepOffOnAllMock(env)
  try {
    const on = await readFlag()
    if (on === null) log.warn('auth.mfa.flag_unavailable', { reason: 'schema_pending' })
    return on === true
  } catch (e) {
    log.warn('auth.mfa.flag_unavailable', { reason: 'read_failed', error: e })
    return false
  }
}

/** The pure rule: held at enrolment when two-step sign-in is enforced, the person holds a
 *  required seat, it is not on, and the session is the person's own (an impersonation is
 *  read-only and an hour long; it looks at what the account will see once enrolled). */
export function mfaHold(input: {
  enforced: boolean
  seats: readonly { role: Role | string }[]
  twoFactorEnabled: boolean
  impersonatedBy: string | null
}): typeof MFA_HOLD | null {
  if (!input.enforced || input.impersonatedBy !== null || input.twoFactorEnabled) return null
  return seatsRequireTwoStep(input.seats) ? MFA_HOLD : null
}

// ── the sign-in challenge ─────────────────────────────────────────────────

/** Better Auth's two-step challenge cookie (`two_factor`, plugins/two-factor/constant.mjs),
 *  with and without the `__Secure-` prefix it carries over https. */
const CHALLENGE_COOKIES = ['__Secure-better-auth.two_factor', 'better-auth.two_factor'] as const

/** The challenge identifier a Cookie header carries, or null. The cookie is `identifier.signature`
 *  (better-call's signed cookie), URL-encoded. The signature is NOT checked here: the identifier
 *  only decides whether the code step may OFFER "trust this browser"; the code itself is
 *  verified by Better Auth, which checks the signature, so a forged cookie gets no further. */
export function challengeIdentifier(cookieHeader: string | null | undefined): string | null {
  if (!cookieHeader) return null
  for (const part of cookieHeader.split(';')) {
    const i = part.indexOf('=')
    if (i === -1) continue
    const name = part.slice(0, i).trim()
    if (!(CHALLENGE_COOKIES as readonly string[]).includes(name)) continue
    let value = part.slice(i + 1).trim()
    try {
      value = decodeURIComponent(value)
    } catch {
      return null
    }
    const dot = value.lastIndexOf('.')
    const id = dot > 0 ? value.slice(0, dot) : value
    return /^2fa-[A-Za-z0-9_-]{8,64}$/.test(id) ? id : null
  }
  return null
}

/** The person a pending sign-in challenge belongs to, or null (no challenge, or it expired).
 *  Read as app_auth: `auth.verification` is Better Auth's table. Wall clock, like the stamp. */
export async function challengeUserId(cookieHeader: string | null | undefined): Promise<string | null> {
  const identifier = challengeIdentifier(cookieHeader)
  if (!identifier) return null
  const { authSql } = await import('@/lib/db/client')
  const now = new SystemClock().iso()
  const found = await authSql()<{ value: string }[]>`
    select value from auth.verification where identifier = ${identifier} and expires_at > ${now}::timestamptz limit 1`
  const value = found[0]?.value ?? null
  return value && /^[0-9a-f-]{36}$/i.test(value) ? value : null
}

/** What the sign-in code step (/mfa) needs to draw itself: is there a challenge at all, and
 *  may it offer "Trust this browser for 30 days". */
export async function signInChallenge(cookieHeader: string | null | undefined): Promise<{ pending: boolean; trustOffered: boolean }> {
  const userId = await challengeUserId(cookieHeader)
  if (!userId) return { pending: false, trustOffered: false }
  const { memberOrgTypes } = await import('@/lib/queries/auth/tenant')
  return { pending: true, trustOffered: trustDeviceAllowed(await memberOrgTypes(userId)) }
}

/** Whether two-step sign-in is on for this person, read as app_auth. */
export async function twoStepEnabled(userId: string): Promise<boolean> {
  const { authSql } = await import('@/lib/db/client')
  const found = await authSql()<{ on: boolean }[]>`select two_factor_enabled as on from auth."user" where id = ${userId}`
  return found[0]?.on === true
}

/** The two-step state Account › Security draws (SEC-L8). `required`: some seat needs it;
 *  `enforced`: the rule is live here (always in production); `canTurnOff`: on, and no seat
 *  needs it. */
export type TwoStepState = { enabled: boolean; required: boolean; enforced: boolean; canTurnOff: boolean }

export async function twoStepState(session: { userId: string; memberships: readonly { role: Role | string }[] }): Promise<TwoStepState> {
  const [enabled, enforced] = await Promise.all([twoStepEnabled(session.userId), mfaEnforced()])
  const required = seatsRequireTwoStep(session.memberships)
  return { enabled, required, enforced, canTurnOff: enabled && !required }
}

/** The secret an `otpauth://` URI carries, in groups of four for typing into an app that cannot
 *  scan. Null when the URI carries none. */
export function manualKeyOf(totpUri: string): string | null {
  const m = /[?&]secret=([A-Z2-7]+)/i.exec(totpUri)
  return m ? (m[1].toUpperCase().match(/.{1,4}/g) ?? []).join(' ') : null
}

/** Clear a person's two-step sign-in in one app_auth transaction: the plugin's row and the user
 *  flag. Called only by an action that has checked who may (lib/actions/auth/mfa.ts
 *  `resetMemberTwoStepAction`, lib/actions/admin/users.ts `resetTwoStepAction`) — never exported
 *  from a `'use server'` file. */
export async function clearTwoStep(userId: string): Promise<void> {
  const { authSql } = await import('@/lib/db/client')
  await authSql().begin(async (tx) => {
    await tx`delete from auth.two_factor where user_id = ${userId}`
    await tx`update auth."user" set two_factor_enabled = false where id = ${userId}`
  })
}
