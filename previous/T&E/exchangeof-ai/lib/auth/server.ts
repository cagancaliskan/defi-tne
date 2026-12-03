/* Better Auth, configured. ADR-11 and docs/design/panel/critic.md F40 in one file.

   The five decisions that are not defaults, and why:

   1. `allowUserToCreateOrganization: false`. An organisation is never created by a user
      signing up. `core.tenant` carries NOT NULL columns — org_type, jurisdiction, tax
      residency, registered address, timezone — that a signup form cannot supply honestly,
      and the venue's whole admission story (08 §2.1) is that somebody decided. Orgs come
      from `createTenant()`: waitlist approval, an invitation, or the seed.
   2. `advanced.database.generateId: 'uuid'`. `core.tenant.id` is a uuid FK to
      `auth.organization.id`; a nanoid would not type-check against it (integrity §1.2).
   3. `databaseHooks.user.create.before` refuses free-mail domains and stamps
      `status='waitlisted'`. The first KYB tier is proved by control of a corporate domain
      (08 §2.1), so a consumer mailbox cannot reach even the reader tier — except inside
      `withFreeMailAllowed` (lib/auth/free-mail-scope.ts, DECISIONS-SPEC D9): a person's own
      account, or a domainless company on the registry path, where the proof is not the address. An invitation
      acceptance sets `active` afterwards — the invitation IS the decision.
   4. `organizationHooks.beforeAddMember` enforces ADR-09 exclusivity in TypeScript as
      well as in the trigger. Two enforcements of "no shared personnel" is the point: the
      trigger is the one that cannot be bypassed, the hook is the one that can explain.
   5. The `admin` plugin's impersonation is a real operational need and a real risk. It is
      audited as `auth.impersonate`, reaches only a person whose every seat is in a customer
      organisation (an index seat is GOV3's `barrier_crossing`), and the session it mints
      only reads — see lib/actions/auth/impersonate.ts and lib/auth/access.ts.
   6. Better Auth's own HTTP surface is closed where the application has its own door
      (Wave 0 rounds 3 and 4, 24 Sep 2026): every `/admin/*` endpoint, the organisation
      plugin's membership writes, the two self-service writes no browser code calls, and —
      for an impersonated session — everything but reading the session and ending it. Since
      Round 4 · Part 2 also `/organization/set-active` (debt register #51) and every
      `/passkey/*` endpoint (#3). See "THE HTTP PERIMETER" below.
   7. Passkeys (Round 4 · Part 2, debt register #3; founder Q4): `@better-auth/passkey` 1.7.4,
      bound to the app's own host, user verification required, every endpoint closed over HTTP —
      the ceremony runs between two Server Actions (lib/auth/passkey-policy.ts says why).

   Email is never sent. Every message goes to `ops.outbox_message` (adapters.mailer's
   contract, written directly here until P4a's `adapters/index.ts` lands — see
   lib/queries/auth/outbox.ts). */
import { betterAuth } from 'better-auth'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { createAccessControl } from 'better-auth/plugins/access'
import type { Role as AcRole } from 'better-auth/plugins/access'
import { defaultStatements as adminStatements, userAc } from 'better-auth/plugins/admin/access'
import { admin as adminPlugin, organization, twoFactor } from 'better-auth/plugins'
import { passkey } from '@better-auth/passkey'
import { nextCookies } from 'better-auth/next-js'
import { drizzle } from 'drizzle-orm/postgres-js'

import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

import { clientIp } from '@/lib/auth/client-ip'
import { invitationLinkToken } from '@/lib/auth/invitation-link'
import {
  PASSKEY_AUTHENTICATOR_SELECTION,
  assertUserVerified,
  passkeyOrigin,
  passkeyRpId,
  refuseSessionlessRegistration,
} from '@/lib/auth/passkey-policy'
import { authSql } from '@/lib/db/client'
import { requireSecret } from '@/lib/env/secret'
import { isHardened } from '@/lib/env/app-env'
import { ALL_ROLES, PERMS, type Permission, type Role } from '@/lib/auth/roles'
import { authTables } from '@/lib/db/schema/auth'
import { isFreeMail } from '@/components/auth/refusals'
import { freeMailAllowed, freeMailReason } from '@/lib/auth/free-mail-scope'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { enqueueOutbox } from '@/lib/queries/auth/outbox'
import { memberOrgTypes } from '@/lib/queries/auth/tenant'
import { routes } from '@/lib/routes'
import enAdmin from '@/messages/en/admin.json'
import trAdmin from '@/messages/tr/admin.json'

// ── environment ───────────────────────────────────────────────────────────

export function appUrl(): string {
  return process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
}

/* "Is this production?" is asked in three places in this build, and it has to be asked the
   same way in all three, or one of them is answering a different question.

   `lib/env/app-env.ts` (`appEnv`, `isHardened`, `isLive`) is the one reader: `APP_ENV` first,
   `NODE_ENV` only as the fallback when it is unset. `adapters/select.ts` (a mock in production is
   refused at call time) and `lib/db/withSession.ts` (`app.env`) both go through it. The reason is
   `next start`: Next REQUIRES `NODE_ENV=production` to serve a production build, so every e2e run — `pnpm build && pnpm start -p 3100`, every
   adapter mocked, the clock pinned to CLOCK_EPOCH — is a NODE_ENV=production process that is
   not a production ENVIRONMENT. `APP_ENV` is the variable that says which environment a
   production build is running as; `playwright.config.ts` sets `APP_ENV='dev'`, and
   `ops.clock_override`'s trigger refuses a write unless `app.env = 'dev'`.

   Nothing is loosened. A real deployment leaves `APP_ENV` unset (→ NODE_ENV=production) or
   sets it to `production`, and both still answer true; `APP_ENV=dev` on a real deployment
   would already have turned on the mocks and the writable clock override. */
/* Since Round 4 · Part 3 (ADR-0017 §3 decision 1) the question is the tier's (lib/env/app-env.ts), and the answer
   here is HARDENED — staging and production both: staging is a deployed https environment, and the endpoints this
   closes over plain HTTP stay closed there. The e2e run (APP_ENV=dev) is still not production. */
export function isProduction(): boolean {
  return isHardened()
}

// ── the auth database handle ──────────────────────────────────────────────

/** Better Auth's own pool is P1's `authSql()` — the `app_auth` role, `auth` schema only
 *  (ADR-10). The Drizzle instance here carries only the `auth` table map, so the adapter
 *  cannot reach a business table even by mistake. Lazy: importing this module must not
 *  open a socket, or `next build` would need a database to collect the route tree. */
export function authDb() {
  return drizzle(authSql(), { schema: authTables })
}

// ── the access-control statements, derived from lib/auth/roles.ts ─────────

/** `'slice.transition.matched'` → resource `'slice.transition'`, action `'matched'`. The
 *  split is mechanical so the matrix cannot drift from the catalogue: the statements ARE
 *  `PERMISSIONS`, re-shaped. */
export function splitPermission(p: Permission): { resource: string; action: string } {
  const i = p.lastIndexOf('.')
  if (i <= 0) throw new Error(`lib/auth/server: permission ${p} has no resource segment`)
  return { resource: p.slice(0, i), action: p.slice(i + 1) }
}

function buildStatements(): Record<string, readonly string[]> {
  const out: Record<string, string[]> = {
    // The organization plugin's own verbs, so its endpoints keep working under a custom ac.
    organization: ['update', 'delete'],
    member: ['create', 'update', 'delete'],
    invitation: ['create', 'cancel'],
  }
  for (const role of ALL_ROLES) {
    for (const p of PERMS[role]) {
      const { resource, action } = splitPermission(p)
      const bucket = (out[resource] ??= [])
      if (!bucket.includes(action)) bucket.push(action)
    }
  }
  for (const k of Object.keys(out)) out[k].sort()
  return out
}

export const STATEMENTS = buildStatements()
export const ac = createAccessControl(STATEMENTS)

/** The organization-plugin verbs a canonical role also gets. `owner` and `admin` run the
 *  membership of their own organisation; nobody else touches it. */
function orgVerbs(role: Role): Record<string, string[]> {
  if (role === 'owner') {
    return { organization: ['update', 'delete'], member: ['create', 'update', 'delete'], invitation: ['create', 'cancel'] }
  }
  if (role === 'admin' || role === 'ops_admin') {
    return { organization: ['update'], member: ['create', 'update', 'delete'], invitation: ['create', 'cancel'] }
  }
  return {}
}

function roleFor(role: Role): AcRole {
  const grants: Record<string, string[]> = { ...orgVerbs(role) }
  for (const p of PERMS[role]) {
    const { resource, action } = splitPermission(p)
    const bucket = (grants[resource] ??= [])
    if (!bucket.includes(action)) bucket.push(action)
  }
  return ac.newRole(grants)
}

/** Every canonical role, as a Better Auth role object. Built FROM lib/auth/roles.ts so the
 *  two cannot drift (roles.ts is frozen here, per the plan's P0/P2 note). */
export const ROLES: Record<Role, AcRole> = Object.fromEntries(ALL_ROLES.map((r) => [r, roleFor(r)])) as Record<Role, AcRole>

/* The `admin` plugin keeps its OWN access control, over `auth.user.role` rather than
   `auth.member.role`: it governs impersonation across every organisation, which is not
   something any seat inside one organisation can carry. Exactly one role holds any of it —
   `ops_admin` — and everybody else gets the library's empty `userAc`.

   THE MINIMUM THE APPLICATION USES (Wave 0 round 3). `ops_admin` held the library's whole
   `adminAc`: create, list, set-role, ban, impersonate, delete, set-password, set-email, get,
   update, and session list/revoke/delete. The application calls exactly two admin endpoints,
   both from lib/actions/auth/impersonate.ts: `impersonateUser`, which checks
   `user: ['impersonate']` (node_modules/better-auth/dist/plugins/admin/routes.mjs, the
   `impersonateUser` handler), and `stopImpersonating`, which checks no permission at all — it
   needs the admin session cookie the impersonation set. So `ops_admin` now holds
   `impersonate` and nothing else. Not `impersonate-admins`: an ops_admin never becomes
   another ops_admin. Even if a door reopened, set-password, set-role and create-user would
   answer 403 to every role in this build. */
export const adminAccess = createAccessControl(adminStatements)
export const ADMIN_ROLES = {
  ops_admin: adminAccess.newRole({ user: ['impersonate'], session: [] }),
  viewer: userAc,
} as const

/* THE HTTP PERIMETER (Wave 0 round 3, 24 Sep 2026; verdict2 #1; BUILD-SPEC §2.5).

   `app/api/auth/[...all]/route.ts` hands every request under /api/auth to Better Auth, and
   Better Auth answers every endpoint its plugins register — including the ones the
   application has deliberately replaced with a Server Action that carries a guard, an audit
   row and a refusal. Through them one ops_admin completed a payout four-eyes change alone:
   POST /admin/set-user-password on the owner and on head_compliance, sign in as each (two
   REAL sessions, `impersonatedBy` null), request, approve. POST /admin/impersonate-user
   skipped lib/actions/auth/impersonate.ts entirely — no audit row, no customer-only check,
   an index seat impersonated across the GOV3 barrier. And /organization/update-member-role
   or /organization/invite-member accepted any configured role for a customer seat, staff
   and index slugs included.

   So two lists are closed over HTTP:
     · every endpoint the `admin` plugin registers — read from the plugin instance, not typed
       out, so an endpoint a library upgrade adds is closed the day it arrives;
     · the organisation plugin's membership and organisation WRITES. The application makes
       them through Server Actions (lib/actions/auth/invitation.ts, members.ts) or not at
       all. `/organization/set-active` was left open on 24 Sep 2026 for the org switcher's one
       browser call; the switcher has posted `setActiveOrganizationAction` (audited, SEC-070)
       since W2 and lib/auth/client.ts lost its helper, so Round 4 · Part 2 closes it too
       (debt register #51): a switch made by a hand-built request was the one unaudited one.
       The action calls `auth.api.setActiveOrganization` server-side, which never passes the
       router. The reads stay open.

   HOW THE SERVER KEEPS ITS OWN CALLS. `disabledPaths` is consulted in exactly one place: the
   HTTP router's `onRequest` (node_modules/better-auth/dist/api/index.mjs, `router` →
   `onRequest`: `if (disabledPaths.includes(normalizedPath)) return new Response("Not Found",
   { status: 404 })`). A server-side `auth.api.impersonateUser({ body, headers })` never
   passes through the router — `toAuthEndpoints` (api/to-auth-endpoints.mjs) dispatches it
   straight to the endpoint — so the application's own two calls keep working.

   THE BELT. `disabledPaths` compares one normalised string, so a route variant that reached
   a closed endpoint by another spelling would pass it. rou3 matches paths exactly today, but
   the belt does not depend on that: `hooks.before` runs on every dispatch with the
   ENDPOINT'S OWN path in `ctx.path` (api/dispatch.mjs: `path: endpoint.path`), and a request
   that came through the HTTP router carries the router's marker — `_flag: 'router'` and the
   `Request` itself (better-call/dist/router.mjs, `processRequest`). Better Auth's own
   `nextCookies` tells the two apart the same way (dist/integrations/next-js.mjs). A closed
   endpoint reached over HTTP by any spelling answers the same 404 and a warn line.

   And for the one admin endpoint the application still calls, the hook re-checks what the
   action checks before it: the target holds at least one seat and every seat is in a
   customer organisation. A future server caller that forgot lib/actions/auth/impersonate.ts
   is refused here instead of minting a staff or index session.

   Why a 404 and not an audited refusal: to the outside these routes do not exist, which is
   the same answer an unknown path gets — no oracle — and nothing about an anonymous probe
   is written to the audit chain, so nobody on the internet can grow it by knocking.

   THE PERSON'S OWN RECORD, OVER HTTP (Wave 0 round 4, verdict3-0 #3). Better Auth's core
   serves `/update-user` (name, image, locale — and `kyb.ts` reads `session.name`) and
   `/update-session` to any session, unaudited. Nothing in this application calls either: no
   browser code (the grep above), and no server code either (`auth.api.updateUser` and
   `auth.api.updateSession` have no caller). So both join the closed list, for everyone.

   AN IMPERSONATED SESSION ONLY LOOKS, OVER HTTP TOO (Wave 0 round 4, verdict3-0 #3). The
   guard refuses every held write under impersonation (lib/auth/access.ts) and every
   permission-null action but three (lib/actions/auth/guard.ts), but Better Auth's core
   endpoints never pass through either. With the impersonated cookie an ops_admin could still
   rename the customer, read `/list-sessions` — the customer's real sessions, tokens included
   (the admin plugin's after-hook hides only impersonated ones) — and end every one of them
   with `/revoke-session`, `/revoke-sessions` or `/revoke-other-sessions`, logging the real
   person out, with no audit row. So an impersonated session reaches, over HTTP, exactly
   `IMPERSONATION_HTTP_ALLOWED`: reading the session and ending it. (Choosing which of the
   person's organisations it looks at left HTTP with set-active, #51: the org switcher's Server
   Action is one of guard.ts's `IMPERSONATION_ALLOWED_ACTIONS`.) Everything
   else answers 403 `impersonation_refused` and writes an `auth.impersonate` row naming the
   endpoint and the impersonator. That one IS audited, unlike the 404s: the caller holds a
   session an operator was issued, so the row names a person, not an anonymous knock.

   How the session is known this early: `hooks.before` runs before the endpoint's own session
   middleware, so the hook reads the signed session cookie and the session row itself —
   `getSignedCookie` + `internalAdapter.findSession`, the same two steps `/get-session`
   starts with (api/routes/session.mjs, `getSession`) — without its refresh and without
   writing any cookie. No cookie, no lookup: an anonymous sign-in costs nothing more.

   And no token leaves over HTTP: `/list-sessions` is stripped of `token` by the after-hook
   below (the server-side read in lib/queries/auth/tenant.ts `sessionsOf` keeps it and renders
   it nowhere). A session token is the session. */

/** The organisation plugin's writes that no browser code calls (BUILD-SPEC §2.5). */
export const ORGANIZATION_HTTP_CLOSED = [
  '/organization/invite-member', '/organization/accept-invitation', '/organization/reject-invitation',
  '/organization/cancel-invitation', '/organization/update-member-role', '/organization/remove-member',
  '/organization/leave', '/organization/update', '/organization/delete', '/organization/create',
  '/organization/create-role', '/organization/update-role', '/organization/delete-role',
  // Debt register #51 (Round 4 · Part 2): the org switcher posts setActiveOrganizationAction.
  '/organization/set-active',
] as const

/** Every path a plugin instance registers. */
function endpointPaths(plugin: { endpoints?: Record<string, unknown> }): string[] {
  return Object.values(plugin.endpoints ?? {})
    .map((e) => (e as { path?: unknown }).path)
    .filter((p): p is string => typeof p === 'string')
}

/** True when a request arrived through Better Auth's HTTP router rather than a server-side
 *  `auth.api.*` call (see "THE BELT" above). */
export function arrivedOverHttp(ctx: { _flag?: unknown; request?: unknown }): boolean {
  return ctx._flag === 'router' || (typeof Request !== 'undefined' && ctx.request instanceof Request)
}

/** How long an impersonated session lives (SEC-014; 0103's trigger holds it), in seconds. */
export const IMPERSONATION_SECONDS = 60 * 60

const adminPluginInstance = adminPlugin({
  ac: adminAccess,
  roles: ADMIN_ROLES,
  defaultRole: 'viewer',
  adminRoles: ['ops_admin'],
  impersonationSessionDuration: IMPERSONATION_SECONDS,
})

/* THE SUPPORT VIEW MARKER (Round 4 · Part 2, debt register #31).

   An impersonation that lapses read as being signed out: after its hour `getSession()` answers
   null, the page draws its signed-out gate and the impersonation strip vanishes, while the
   operator's own session is still alive. The only way to tell the two apart was the admin
   plugin's `admin_session` cookie — a name that appears in no `.d.ts`, an internal that would
   break silently on an upgrade. So the application parks its OWN marker beside the
   impersonation: `te_support_view`, httpOnly, SameSite=Lax, Secure over https, signed with an
   HMAC under a sub-key of the auth secret, carrying who looked at whom and when it started —
   ids only, never a token. `impersonateUserAction` sets it, `stopImpersonatingAction` clears it,
   and lib/auth/session.ts reads it when Better Auth answers no session: a valid marker means
   "your support view ended", said on the sign-in card (`admin.supportView.ended`), with ONE
   `auth.impersonate.stop` row (`reason: 'expired'` past the hour, `'session_gone'` before it —
   a sign-out or a suspension ended it). The marker outlives the hour by `SUPPORT_VIEW_GRACE_SECONDS`
   so the ending can be said; after that the browser drops it. */
export const SUPPORT_VIEW_COOKIE = 'te_support_view'
/** How long after the impersonation's hour the marker still says "ended". */
export const SUPPORT_VIEW_GRACE_SECONDS = 12 * 60 * 60

export type SupportViewMarker = { operatorUserId: string; targetUserId: string; startedAtMs: number }

const SUPPORT_VIEW_LABEL = 'exchangeofai/support-view/v1:'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function supportViewMac(payload: string): string {
  return createHmac('sha256', requireSecret('BETTER_AUTH_SECRET')).update(SUPPORT_VIEW_LABEL + payload).digest('base64url')
}

/** The marker's cookie value: `<operator>.<target>.<startedAtMs>.<mac>`. */
export function signSupportView(m: SupportViewMarker): string {
  const payload = `${m.operatorUserId}.${m.targetUserId}.${Math.trunc(m.startedAtMs)}`
  return `${payload}.${supportViewMac(payload)}`
}

/** The marker a cookie value carries, or null for anything unsigned, forged or malformed. */
export function readSupportView(value: string | null | undefined): SupportViewMarker | null {
  if (!value) return null
  const parts = value.split('.')
  if (parts.length !== 4) return null
  const [operatorUserId, targetUserId, started, mac] = parts
  if (!UUID_RE.test(operatorUserId) || !UUID_RE.test(targetUserId) || !/^\d{1,15}$/.test(started)) return null
  const expected = Buffer.from(supportViewMac(`${operatorUserId}.${targetUserId}.${started}`))
  const presented = Buffer.from(mac)
  if (presented.length !== expected.length || !timingSafeEqual(presented, expected)) return null
  return { operatorUserId, targetUserId, startedAtMs: Number(started) }
}

/** Whether a lapsed marker's impersonation had run its whole hour (`expired`) or ended before it
 *  (`session_gone`: a sign-out, a suspension, a deleted row). */
export function supportViewEnding(m: SupportViewMarker, nowMs: number): 'expired' | 'session_gone' {
  return nowMs - m.startedAtMs >= IMPERSONATION_SECONDS * 1000 ? 'expired' : 'session_gone'
}

/** The cookie's attributes: the hour plus the grace, and Secure when the app is served over https. */
export function supportViewCookieOptions(): { httpOnly: true; sameSite: 'lax'; secure: boolean; path: '/'; maxAge: number } {
  return { httpOnly: true, sameSite: 'lax', secure: appUrl().startsWith('https://'), path: '/', maxAge: IMPERSONATION_SECONDS + SUPPORT_VIEW_GRACE_SECONDS }
}

/** Every `/admin/*` endpoint, read from the plugin (see above). */
export const ADMIN_HTTP_CLOSED: readonly string[] = endpointPaths(adminPluginInstance)

/* TWO-STEP SIGN-IN (SECURITY-R1 SEC-011; lib/auth/mfa.ts). Better Auth's `twoFactor` plugin:
   TOTP from an authenticator app plus ten recovery codes, both stored as ciphertext under Better
   Auth's symmetric encryption in `auth.two_factor` (0103; readable by app_auth only). No email
   code (`otpOptions` absent: a code sent to the mailbox a reset link also reaches is not a
   second factor). `skipVerificationOnEnable: false` — two-step sign-in is on only after the
   first code from the app is accepted, so a person who never scanned the QR code cannot lock
   themselves out. Better Auth's own lockout stays on (10 wrong codes → 15 minutes), and the
   sign-in challenge allows five tries.

   Every `/two-factor/*` endpoint is CLOSED over HTTP, read from the plugin like the admin list:
   the Server Actions in lib/actions/auth/mfa.ts are the door — each one guarded, audited,
   throttled, and refused under impersonation. The browser never calls the plugin (no
   `twoFactorClient` in lib/auth/client.ts). The one thing the plugin does on its own is the
   after-hook on `/sign-in/email`: a person with two-step on gets `twoFactorRedirect` instead of
   a session, and a signed challenge cookie the code step (`verifySignInCodeAction`) consumes. */
const twoFactorPluginInstance = twoFactor({
  issuer: 'Exchange of AI',
  skipVerificationOnEnable: false,
  backupCodeOptions: { amount: 10, storeBackupCodes: 'encrypted' },
  // "Trust this browser for 30 days" — offered to customer and provider seats only
  // (lib/auth/mfa.ts `trustDeviceAllowed`, checked by the action before it asks).
  trustDeviceMaxAge: 30 * 24 * 60 * 60,
})

/** Every `/two-factor/*` endpoint, read from the plugin. */
export const TWO_FACTOR_HTTP_CLOSED: readonly string[] = endpointPaths(twoFactorPluginInstance)

/* PASSKEYS (Round 4 · Part 2, debt register #3; founder Q4; lib/auth/passkey-policy.ts).

   The relying party is pinned — `rpID` and `origin` from PASSKEY_RP_ID / PASSKEY_ORIGIN or the
   app URL — so the plugin never verifies against the Origin a request names. Registration asks
   for a discoverable credential with user verification REQUIRED, and both `afterVerification`
   hooks refuse a ceremony whose device did not verify the person (the plugin itself verifies
   with `requireUserVerification: false`): no row, no session. `requireSession: false` is not an
   opening — the endpoints are closed over HTTP and the add action is signed in, stepped up and
   two-step-on — it only stops the plugin's fresh-session middleware (sessions younger than a
   day) from overruling the step-up window; `resolveUser` answers nobody.

   Every endpoint is CLOSED over HTTP, read from the plugin like the admin and two-factor lists:
   the four Server Actions in lib/actions/auth/passkey.ts call it server-side and set the
   challenge and session cookies through `nextCookies`. The browser runs only the WebAuthn
   ceremony itself (components/auth/passkey-ceremony.ts). A passkey with user verification is
   two-step on its own (Q4): the twoFactor plugin's after-hook keys on the password paths and
   never sees `/passkey/verify-authentication`, and the suspension check below runs on the
   session it mints like on any other. */
const passkeyPluginInstance = passkey({
  rpID: passkeyRpId(),
  rpName: 'Exchange of AI',
  origin: passkeyOrigin(),
  authenticatorSelection: { ...PASSKEY_AUTHENTICATOR_SELECTION },
  registration: {
    requireSession: false,
    resolveUser: () => refuseSessionlessRegistration(),
    afterVerification: ({ verification }) => {
      assertUserVerified(verification)
    },
  },
  authentication: {
    afterVerification: ({ verification }) => {
      assertUserVerified(verification)
    },
  },
})

/** Every `/passkey/*` endpoint, read from the plugin. */
export const PASSKEY_HTTP_CLOSED: readonly string[] = endpointPaths(passkeyPluginInstance)

/** Better Auth's core self-service writes that nothing in the application calls (see "THE
 *  PERSON'S OWN RECORD" above). */
export const CORE_HTTP_CLOSED = [
  '/update-user',
  '/update-session',
  // Email verification is off (no sendVerificationEmail, requireEmailVerification false) and
  // nothing calls these; left open, /verify-email turns a signed JWT into a session for the
  // address it names (Wave 0 round 4, verify4 N1).
  '/verify-email',
  '/send-verification-email',
  // SECURITY-R1 SEC-002: open sign-up over HTTP was the pre-registration half of a seat
  // takeover, unaudited and unthrottled. lib/actions/auth/sign-up.ts is the door.
  '/sign-up/email',
  // SEC-003: the reset mail links to the app's own /reset/<token> page and
  // lib/actions/auth/password.ts is the door for both halves; Better Auth's redirector and its
  // unthrottled request endpoint are not needed by anything.
  '/request-password-reset',
  '/reset-password',
  '/reset-password/:token',
  // SEC-011: the server-scope password check the step-up uses; never a browser call.
  '/verify-password',
  // SEC-011 (fix round): the password change. `changePasswordAction` (lib/actions/auth/
  // password.ts) is the door — the confirm lockout, the `auth.password.change` row, the
  // `security.password_changed` notice and `revokeOtherSessions` all sit on it. Left open,
  // /change-password was an unmetered current-password oracle and a silent takeover with a
  // copied cookie: after the action had locked the person, ten more wrong guesses and the right
  // one changed the password over HTTP with no row, no mail, and every other session alive.
  // The action calls `auth.api.changePassword` server-side, which never passes the router.
  '/change-password',
  // The rest of the person's own record: nothing in the application calls any of these, email
  // change and account deletion are not features, and no social provider is configured — so
  // an account link, an unlink of the password credential or a provider token has no business
  // being served to a cookie.
  '/change-email',
  '/delete-user',
  '/delete-user/callback',
  '/link-social',
  '/unlink-account',
  '/get-access-token',
  '/refresh-token',
] as const

/* SEC-054: the organisation plugin's READS that answer "does an organisation with this slug
   exist?" to any session — including an unverified sign-up's. Nothing in the browser calls them
   (the org switcher sends an id to /organization/set-active, and the pages read
   organisations server-side). */
export const ORGANIZATION_READS_CLOSED = [
  '/organization/check-slug',
  '/organization/get-full-organization',
  '/organization/get-organization',
] as const

/* SEC-012: in production the password sign-in is served only through `signInAction`, which
   meters it (address and account buckets), audits it and answers one message. Outside
   production it stays open: the e2e fixture (e2e/fixtures/auth.ts) signs in over HTTP. */
export const PRODUCTION_HTTP_CLOSED = ['/sign-in/email'] as const

/** Everything `disabledPaths` closes in every environment. */
export const HTTP_CLOSED_PATHS: readonly string[] = [
  ...ADMIN_HTTP_CLOSED, ...ORGANIZATION_HTTP_CLOSED, ...ORGANIZATION_READS_CLOSED, ...CORE_HTTP_CLOSED, ...TWO_FACTOR_HTTP_CLOSED,
  ...PASSKEY_HTTP_CLOSED,
]
const HTTP_CLOSED_SET: ReadonlySet<string> = new Set(HTTP_CLOSED_PATHS)

/** What `disabledPaths` closes in THIS environment: everything above, plus the password sign-in
 *  in production (SEC-012). */
export function httpClosedPaths(production: boolean = isProduction()): string[] {
  return production ? [...HTTP_CLOSED_PATHS, ...PRODUCTION_HTTP_CLOSED] : [...HTTP_CLOSED_PATHS]
}

/** True for an endpoint path that is not served over HTTP. The `/admin/`, `/two-factor/` and
 *  `/passkey/` prefixes are closed whether or not the plugin listed the path. */
export function closedOverHttp(endpointPath: string, production: boolean = isProduction()): boolean {
  const p = endpointPath.toLowerCase()
  if (p.startsWith('/admin/') || p.startsWith('/two-factor/') || p.startsWith('/passkey/') || HTTP_CLOSED_SET.has(p)) return true
  return production && (PRODUCTION_HTTP_CLOSED as readonly string[]).includes(p)
}

/** The only endpoints an impersonated session reaches over HTTP (see "AN IMPERSONATED
 *  SESSION ONLY LOOKS" above): read the session and end it. Set-active left with #51. */
export const IMPERSONATION_HTTP_ALLOWED = ['/get-session', '/sign-out'] as const
const IMPERSONATION_HTTP_ALLOWED_SET: ReadonlySet<string> = new Set(IMPERSONATION_HTTP_ALLOWED)

/** True when an impersonated session may reach this endpoint over HTTP. */
export function allowedWhileImpersonating(endpointPath: string): boolean {
  return IMPERSONATION_HTTP_ALLOWED_SET.has(endpointPath.toLowerCase())
}

/** The part of a hook's context the impersonation lookup reads. Typed here rather than taken
 *  from Better Auth's middleware context, whose generic shape is not exported. */
type SessionLookupCtx = {
  getSignedCookie: (name: string, secret: string) => Promise<string | null | false>
  context: {
    secret: string
    authCookies: { sessionToken: { name: string } }
    internalAdapter: { findSession: (token: string) => Promise<{ session: Record<string, unknown> } | null> }
  }
}

type ImpersonatedCaller = { userId: string; impersonatedBy: string; organizationId: string | null }

/** The session the request's cookie names, when that session is an impersonation; null for
 *  no cookie, an unknown or expired session, or a person's own session. */
async function impersonatedCaller(ctx: SessionLookupCtx): Promise<ImpersonatedCaller | null> {
  const token = await ctx.getSignedCookie(ctx.context.authCookies.sessionToken.name, ctx.context.secret)
  if (!token) return null
  const found = await ctx.context.internalAdapter.findSession(token)
  const s = found?.session
  const by = s?.impersonatedBy
  if (!s || typeof by !== 'string' || by === '') return null
  return {
    userId: String(s.userId),
    impersonatedBy: by,
    organizationId: typeof s.activeOrganizationId === 'string' ? s.activeOrganizationId : null,
  }
}

/** The belt, the impersonated session's HTTP refusal, and the server-side re-check on
 *  impersonation (see above). */
const httpPerimeter = createAuthMiddleware(async (ctx) => {
  const path = typeof ctx.path === 'string' ? ctx.path : ''
  const overHttp = arrivedOverHttp(ctx as { _flag?: unknown; request?: unknown })
  if (overHttp && closedOverHttp(path)) {
    log.warn('auth.http.closed_path', { path, method: ctx.request?.method ?? null })
    throw new APIError('NOT_FOUND')
  }
  if (overHttp && !allowedWhileImpersonating(path)) {
    const caller = await impersonatedCaller(ctx as unknown as SessionLookupCtx)
    if (caller) {
      const method = ctx.request?.method ?? null
      log.warn('auth.http.impersonation_refused', { path, method, impersonatedBy: caller.impersonatedBy })
      await writeAudit({
        tenantId: caller.organizationId,
        actorUserId: caller.userId,
        action: 'auth.impersonate',
        resource: `endpoint:${path}`,
        ip: clientIp(ctx.headers),
        meta: { outcome: 'refused', reason: 'impersonation_refused', method, impersonatedBy: caller.impersonatedBy },
      })
      throw new APIError('FORBIDDEN', { message: 'impersonation_refused', code: 'impersonation_refused' })
    }
  }
  // SEC-054's set-active-by-slug refusal went with the path itself (#51): `/organization/set-active`
  // is in ORGANIZATION_HTTP_CLOSED, so the first branch above answers it 404 by any body.
  if (path === '/admin/impersonate-user') {
    const target = String((ctx.body as { userId?: unknown } | undefined)?.userId ?? '')
    const seats = target ? await memberOrgTypes(target) : []
    // The one rule, shared with the action and the /admin/users page (lib/actions/auth/guard.ts).
    // Imported when it is needed: guard.ts reaches this module through lib/auth/session.
    const { impersonationTargetRefusal } = await import('@/lib/actions/auth/guard')
    const refusal = impersonationTargetRefusal(seats)
    if (refusal !== null) {
      log.warn('auth.impersonate.refused_at_endpoint', { target, seats: seats.join(',') || 'none', reason: refusal })
      throw new APIError('FORBIDDEN', { message: 'impersonation_refused', code: 'impersonation_refused' })
    }
  }
})

/** `/list-sessions` over HTTP carries no token (see "And no token leaves over HTTP" above).
 *  Runs before the admin plugin's own after-hook, which then drops impersonated rows. */
const httpAfter = createAuthMiddleware(async (ctx) => {
  if (ctx.path !== '/list-sessions' || !arrivedOverHttp(ctx as { _flag?: unknown; request?: unknown })) return
  const returned: unknown = (ctx.context as { returned?: unknown }).returned
  if (!Array.isArray(returned)) return
  return ctx.json(returned.map((row: Record<string, unknown>) => Object.fromEntries(Object.entries(row).filter(([k]) => k !== 'token'))))
})

// ── the instance ──────────────────────────────────────────────────────────

export const auth = betterAuth({
  appName: 'Exchange of AI',
  baseURL: appUrl(),
  // Refused when missing or a published placeholder (lib/env/secret.ts; Wave 0 round 4).
  secret: requireSecret('BETTER_AUTH_SECRET'),
  database: drizzleAdapter(authDb(), { provider: 'pg', schema: authTables, usePlural: false }),

  advanced: {
    database: {
      // ADR-11 / integrity §1.2: core.tenant.id is a uuid FK to auth.organization.id.
      generateId: 'uuid',
    },
    // SEC-012 / SEC-013: Better Auth's own limiter and session rows read the client address the
    // way lib/auth/client-ip.ts does — through the proxies this deployment trusts, never the
    // leftmost X-Forwarded-For hop. Empty (the default) trusts none.
    ipAddress: { trustedProxies: trustedProxyList() },
  },

  emailAndPassword: {
    enabled: true,
    // Open signup is allowed and lands in a waitlist (founder decision "Signup"); the
    // create hook below is what makes it a waitlist rather than an account.
    disableSignUp: false,
    minPasswordLength: 12,
    requireEmailVerification: false,
    /* SECURITY-R2 SEC2-012. Sign-up never signs anyone in. A new address used to leave with a
       session cookie (`signUpEmail` → `setSessionCookie`, copied onto the action's response by
       `nextCookies`) and an existing one with none, so the bare `Set-Cookie` header answered "does
       this address have an account?" to anyone who posted the form. Now neither branch sets a
       cookie: the applicant signs in to follow the application (`auth.signup.created`). Server
       code that makes an account and then needs its session — the invitation of a brand-new
       person (lib/actions/auth/invitation.ts) — signs in with `signInEmail` itself; until it
       does, `signUpEmail` hands it no cookie and the new invitee meets `sign_in_to_accept`
       (the account exists and is verified; one sign-in later the invitation is accepted). */
    autoSignIn: false,
    /* SECURITY-R1 SEC-002. A reset ends EVERY session of the account: without it, a phished
       password stayed usable after the victim reset it, and an unverified pre-registration's
       session rode the real person's reset straight into the seat they were invited to. And a
       reset proves the mailbox — the token reached it — so the address is marked verified, which
       is what lets invitations require a verified address (`requireEmailVerificationOnInvitation`
       below) without locking the real invitee out. */
    revokeSessionsOnPasswordReset: true,
    onPasswordReset: async ({ user }) => {
      await authSql()`update auth."user" set email_verified = true where id = ${user.id}`
    },
    /* SEC-003. The link is built from the TOKEN, to the app's own page in the person's locale —
       `/<locale>/reset/<token>` — not Better Auth's `/api/auth/reset-password/<token>?callbackURL=…`
       redirector, which sent every click to a 404 (the callback carried an empty token) and put a
       URL inside a URL in the mail. The outbox key is the token's hash: it used to be the tail of
       that constant callback, so only the FIRST reset mail per person was ever kept. SEC-054: the
       write is queued after the response (`after()`), so a known address answers as fast as an
       unknown one. The body says the link works once and for an hour (mail.password.reset). */
    sendResetPassword: async ({ user, token }) => {
      const locale = readLocale(user)
      const message = {
        to: user.email,
        template: 'password.reset', // adapters/mock/templates.ts catalogue id
        locale,
        vars: { name: user.name ?? user.email, resetUrl: resetUrlFor(locale, token) },
        idempotencyKey: `reset:${user.id}:${createHash('sha256').update(token).digest('hex').slice(0, 16)}`,
      }
      await afterResponse(() => enqueueOutbox(message))
    },
  },

  user: {
    additionalFields: {
      status: { type: 'string', required: false, defaultValue: 'waitlisted', input: false },
      locale: { type: 'string', required: false, defaultValue: 'en', input: true },
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    /* SECURITY-R1 C0 (0103): two wall-clock stamps on the session row, returned with the
       session so `getSession` can hand them to the rest of the app (lib/auth/session.ts
       `stepUpAt`, `lastActiveAt`). Never input — `/update-session` is closed over HTTP
       (CORE_HTTP_CLOSED) and `input: false` refuses them on every other path; only the
       server writes them (the step-up action, the idle-timeout touch). */
    additionalFields: {
      stepUpAt: { type: 'date', required: false, input: false },
      lastActiveAt: { type: 'date', required: false, input: false },
    },
  },

  // THE HTTP PERIMETER (above): 404 from the router for every closed path; the hook is the
  // belt for any other spelling, the impersonated session's 403, and the impersonation
  // re-check for server-side calls; the after-hook keeps session tokens off the wire.
  disabledPaths: httpClosedPaths(),
  hooks: { before: httpPerimeter, after: httpAfter },

  databaseHooks: {
    /* SEC-001: a suspended account gets no session — not from a password sign-in (the action or
       raw HTTP), not from a two-step code, not from an impersonation. The status is read as
       app_auth at the moment the row would be written. `signInAction` turns the throw into its
       one generic message. */
    session: {
      create: {
        before: async (session) => {
          const found = await authSql()<{ status: string; banned: boolean }[]>`
            select status, banned from auth."user" where id = ${String(session.userId)}`
          if (found[0]?.status === 'suspended' || found[0]?.banned === true) {
            log.warn('auth.session.refused', { reason: 'account_suspended' })
            throw new APIError('FORBIDDEN', { message: 'account_suspended', code: 'account_suspended' })
          }
          return { data: session }
        },
      },
    },
    user: {
      create: {
        before: async (user) => {
          const email = String(user.email ?? '')
          if (isFreeMail(email)) {
            /* 08 §2.1: a free-mail address never proves a company. The hook stays closed for
               every path into auth.user, and opens only inside `withFreeMailAllowed`
               (lib/auth/free-mail-scope.ts; DECISIONS-SPEC D9): the sign-up of a person or of a
               domainless company on the registry path, and a new account from an invitation
               into a company with no proven domain. The address itself is never logged. */
            const domain = email.slice(email.lastIndexOf('@') + 1)
            if (!freeMailAllowed()) {
              log.warn('auth.signup.refused', { reason: 'free_mail_domain', domain })
              throw new Error('free_mail_domain')
            }
            log.info('auth.signup.free_mail_allowed', { reason: freeMailReason(), domain })
          }
          return {
            data: {
              ...user,
              // Open signup lands in a waitlist. An invitation acceptance flips this to
              // `active` (lib/actions/auth/accept-invitation.ts) because the invitation is
              // itself the decision.
              status: 'waitlisted',
              locale: readLocale(user),
            },
          }
        },
      },
    },
  },

  plugins: [
    organization({
      ac,
      roles: ROLES,
      // ADR-11: organisations come from createTenant() only.
      allowUserToCreateOrganization: false,
      creatorRole: 'owner',
      // 48 hours, in seconds.
      invitationExpiresIn: 60 * 60 * 48,
      cancelPendingInvitationsOnReInvite: true,
      /* SEC-002: an invitation is accepted only by an account whose address is verified. The
         two changes that make this safe ship with it: a reset marks the address verified
         (above), and a brand-new account created FROM the invitation is verified by it
         (lib/actions/auth/invitation.ts — the emailed id proves the mailbox). Alone, the flag
         would have locked the real invitee out; without it, a pre-registration of their
         address took their seat. */
      requireEmailVerificationOnInvitation: true,
      /* SEC-039: the mail goes in the INVITER's language (the invitee has no account and no
         language yet; the inviter chose the organisation's), with the role's name rather than
         its code, and a link in the same locale. */
      sendInvitationEmail: async (data) => {
        const locale = readLocale(data.inviter.user as Record<string, unknown>)
        await enqueueOutbox({
          to: data.email,
          template: 'invitation.sent', // adapters/mock/templates.ts catalogue id
          locale,
          vars: {
            // `<id>.<proof>` (lib/auth/invitation-link.ts): only the mail carries the proof that
            // lets a brand-new account be made — and verified — from this invitation.
            inviteUrl: `${appUrl()}/${locale}${routes.auth.invite(invitationLinkToken(data.id))}`,
            orgName: data.organization.name,
            role: roleGloss(locale, String(data.role)),
            inviterName: data.inviter.user.name ?? data.inviter.user.email,
          },
          idempotencyKey: `invitation:${data.id}`,
        })
      },
      organizationHooks: {
        /* SEC-015: Better Auth's accept path calls THIS hook, not `beforeAddMember`, so the
           exclusivity rule is stated here too (0104's trigger is the one that cannot be
           bypassed). A staff or index seat is the person's only kind of seat. */
        beforeAcceptInvitation: async ({ invitation, user }) => {
          const held = await memberOrgTypes(String(user.id))
          const joining = await orgTypeOf(String(invitation.organizationId))
          if (joining && exclusivityClash(held, joining)) throw new Error('org_type_exclusivity')
        },
        beforeAddMember: async ({ member, organization: org }) => {
          // ADR-09 / integrity §2.4 layer 2: no shared personnel across the barrier. The
          // DB trigger on auth.member is the enforcement that cannot be bypassed; this is
          // the one that can say why.
          const held = await memberOrgTypes(member.userId)
          const joining = await orgTypeOf(org.id)
          if (joining && exclusivityClash(held, joining)) {
            throw new Error('org_type_exclusivity')
          }
        },
      },
    }),
    adminPluginInstance,
    twoFactorPluginInstance,
    passkeyPluginInstance,
    // Must be last: it is what lets a Server Action set the session cookie.
    nextCookies(),
  ],
})

export type Auth = typeof auth

// ── small helpers the hooks use ───────────────────────────────────────────

function readLocale(user: Record<string, unknown>): 'en' | 'tr' {
  return user.locale === 'tr' ? 'tr' : 'en'
}

function isExclusive(orgType: string): boolean {
  return orgType === 'te_staff' || orgType === 'benchmark_admin'
}

/** SEC-015 (0104's rule, in TypeScript so the refusal can explain itself): a staff or index seat
 *  is exclusive with every other organisation type, in both directions. */
export function exclusivityClash(held: readonly string[], joining: string): boolean {
  return held.some((t) => t !== joining && (isExclusive(t) || isExclusive(joining)))
}

/** `TRUSTED_PROXIES` (comma-separated addresses or CIDRs) as Better Auth's list. */
function trustedProxyList(): string[] {
  return (process.env.TRUSTED_PROXIES ?? '').split(',').map((x) => x.trim()).filter(Boolean)
}

/** The app's own reset page for a token, in a locale (SEC-003). */
export function resetUrlFor(locale: 'en' | 'tr', token: string): string {
  return `${appUrl()}/${locale}${routes.auth.reset(encodeURIComponent(token))}`
}

/** Run after the response when a request is in flight (Next's `after`), inline otherwise — a
 *  seed, a test or a job has no response to wait for. */
async function afterResponse(task: () => Promise<unknown>): Promise<void> {
  try {
    const { after } = await import('next/server')
    after(async () => {
      await task()
    })
  } catch {
    await task()
  }
}

type RoleNames = { roleName?: Record<string, string> }
const ROLE_NAMES: Record<'en' | 'tr', Record<string, string>> = {
  en: ((enAdmin as { admin?: RoleNames }).admin ?? (enAdmin as RoleNames)).roleName ?? {},
  tr: ((trAdmin as { admin?: RoleNames }).admin ?? (trAdmin as RoleNames)).roleName ?? {},
}

/** A role's name in a locale (`admin.roleName.<role>`), or its code when the catalogue has no
 *  name for it — house rule 10: the code is never translated, the reader meets the name first. */
export function roleGloss(locale: 'en' | 'tr', role: string): string {
  return ROLE_NAMES[locale][role] ?? role
}

async function orgTypeOf(organizationId: string): Promise<string | null> {
  const { tenantOrgType } = await import('@/lib/queries/auth/tenant')
  return tenantOrgType(organizationId)
}
