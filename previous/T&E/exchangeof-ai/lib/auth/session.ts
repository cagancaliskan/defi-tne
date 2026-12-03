/* The session, as the rest of the application sees it.

   Better Auth hands back a user and a session row. What every page and action actually
   needs is narrower and more opinionated: which organisation is active (ADR-08 — it lives
   in the session, never in the URL), what role the person holds THERE, what kind of
   organisation it is, and therefore which of the four database roles the next transaction
   runs as (ADR-10). `activeTenant()` returns exactly that, and `withSession` (P1) is
   handed it.

   Two guards live here because they are conditions on the SESSION and not on any one page:
     · GOV4 — a seat in the operating organisation or the index administrator whose
       trading-prohibition record is older than a year holds the session, rather than
       letting the person work and hoping someone notices.
     · GOV3 — a session holding a staff role cannot read the index administrator. That is
       enforced in three layers (integrity §2.4); this is the one that can explain itself,
       and it writes `barrier_crossing_attempt` when it refuses. */
import { cookies, headers } from 'next/headers'
import { cache } from 'react'

import type { AccountKind, KybTier, LocaleCode, OrgType, UserStatus } from '@/domain/enums'
import { INDEX_BARRIER_REFUSED_ROLES, SHORT_SESSION_ORG_TYPES, TRADING_PROHIBITION_MAX_AGE_DAYS, type AuthorityGrant, type Role } from '@/lib/auth/roles'
import { auth, readSupportView, SUPPORT_VIEW_COOKIE, supportViewEnding } from '@/lib/auth/server'
import { writeAudit, writeAuditOnce } from '@/lib/queries/auth/audit'
import { toIso } from '@/lib/queries/auth/sql'
import { latestTradingProhibition, membershipsOf, tenantById, type MembershipRow, type TenantRow } from '@/lib/queries/auth/tenant'
import { DB_ROLE_BY_ORG_TYPE, type DbRole } from '@/lib/db/withSession'
import { activeMembership } from '@/lib/auth/membership'
import { clientIp } from '@/lib/auth/client-ip'
import { mfaEnforced, mfaHold } from '@/lib/auth/mfa'
import { isoMs, shortSessionVerdict } from '@/lib/auth/session-limits'
import { prohibitionFresh } from '@/lib/auth/trading-prohibition'
import { SystemClock } from '@/lib/clock'
import { log } from '@/lib/log'

/** Why a session may reach only the account page, sign-out and the one action that lifts the
 *  hold (SECURITY-R1 SEC-011, SEC-015). Absent or null means no hold. The contract, for every
 *  reader: under a hold `can()` (and W2's `permits()`) answer false for every verb, and every
 *  area refuses. `getSession` sets it (see "WHAT A SESSION READ REFUSES OR HOLDS" below). */
export type SessionHold = 'mfa_enrolment' | 'trading_prohibition'

export type AppSession = {
  sessionId: string
  userId: string
  name: string
  email: string
  status: UserStatus
  locale: LocaleCode
  /** ADR-08: the active organisation. Null for a person with no seat yet (a waitlisted
   *  signup) — which is a legitimate state with its own page, not an error. */
  organizationId: string | null
  organizationName: string | null
  role: Role | null
  orgType: OrgType | null
  kybTier: KybTier
  /** W2 F1 (ADR-0003 #9): the grants the ACTIVE seat holds — `sign`, `buy`, both or none. Only a
   *  customer owner's count (lib/auth/roles.ts `permits`); grant holding is membership data read
   *  at session start, the verb sets stay static. Empty with no seat. */
  grants: readonly AuthorityGrant[]
  /** 0048 (DECISIONS-SPEC D6): the active organisation's kind; `company` with no seat. */
  accountKind: AccountKind
  /** The active organisation's members whose person is not suspended; 0 with no seat. A
   *  customer with exactly one is a one-person company (lib/ui/audience.ts `isSolo`). */
  activeMembers: number
  /** Live departments of the active organisation (Round 3 · Stage 3, 0107; `MembershipRow
   *  .departments`); absent or 0 with no seat. ≥ 1 is the Departments experience
   *  (lib/ui/audience.ts `experienceOf`). */
  departments?: number
  memberships: MembershipRow[]
  /** The `admin` plugin's impersonation marker. Present ⇒ everything is audited as such. */
  impersonatedBy: string | null
  /** The client's canonical address (lib/auth/client-ip.ts `clientIp`, SEC-013). */
  ip: string | null
  /** SEC-011: when this session last confirmed the password (and the code, when two-step is
   *  on), as a WALL-CLOCK ISO instant — `auth.session.step_up_at`. Absent or null: never.
   *  Read only through `lib/auth/step-up.ts` (`requireStepUp`, 10-minute window). Optional
   *  so no fixture has to name it. */
  stepUpAt?: string | null
  /** SEC-011 / SEC-015: see `SessionHold`. Optional; absent means no hold. */
  hold?: SessionHold | null
  /** SEC-035: when this session was last used, as a WALL-CLOCK ISO instant —
   *  `auth.session.last_active_at`, touched at most once a minute for staff, index and
   *  regulator seats. Optional; absent or null means never recorded. */
  lastActiveAt?: string | null
}

/** A wall-clock stamp from Better Auth's row (a Date from the Drizzle adapter; a string when
 *  a driver hands one back) as an ISO instant, or null for none or a shape `toIso` does not
 *  recognise — a missing stamp only ever makes a session LESS privileged (no step-up). */
function wallIso(v: unknown): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString()
  if (typeof v !== 'string' || v === '') return null
  try {
    return toIso(v)
  } catch {
    return null
  }
}

/** ADR-10 / integrity §2.2, read from P1's single map so the two cannot disagree. */
export function dbRoleFor(orgType: OrgType): DbRole {
  return DB_ROLE_BY_ORG_TYPE[orgType]
}

/* WHAT A SESSION READ REFUSES OR HOLDS (SECURITY-R1, 24 Sep 2026).

   · SEC-001 — a SUSPENDED person has no session. The row may still exist for a moment (the
     suspension deletes it, `setUserStatusAction`), and a cookie minted before that moment is
     answered null here, not handed to a guard that never reads `status`. A waitlisted person
     keeps theirs: the waitlist page is theirs to read.
   · SEC-035 — a session of a person holding a staff, index or regulator seat ends after 30
     minutes without a request and 12 hours after it began (founder question 10, its default).
     `last_active_at` is touched at most once a minute. Both stamps are WALL CLOCK, like every
     Better Auth stamp: `pnpm clock advance` moves business time by days in the demo and must
     neither expire nor extend a session. The row is deleted, the read answers null, and one
     `auth.session.timeout` row records it.
   · SEC-011 / SEC-015 — `hold`. A person holding a seat that needs two-step sign-in without it
     (when enforced: lib/auth/mfa.ts) is held at `mfa_enrolment`; a staff or index seat without a
     trading-prohibition record from the last 365 days is held at `trading_prohibition`. Under a
     hold `can()` answers false for every verb and every area refuses (lib/auth/access.ts); the
     account page, sign-out and the actions that lift the hold still work. */

/** Epoch milliseconds of a wall-clock stamp as Better Auth hands it back, or null. */
function wallMs(v: unknown): number | null {
  return isoMs(wallIso(v))
}

async function endSession(sessionId: string): Promise<void> {
  const { authSql } = await import('@/lib/db/client')
  await authSql()`delete from auth.session where id = ${sessionId}`
}

async function touchSession(sessionId: string, atIso: string): Promise<void> {
  const { authSql } = await import('@/lib/db/client')
  await authSql()`update auth.session set last_active_at = ${atIso}::timestamptz where id = ${sessionId}`
}

/** GOV4 for the session read: every staff or index seat needs a record, for ITS organisation,
 *  younger than 365 days (the later of signed and reaffirmed). A read that fails holds. */
async function prohibitionHeld(userId: string, seats: readonly MembershipRow[]): Promise<boolean> {
  const bound = seats.filter((m) => prohibitionRequired(m.orgType))
  for (const seat of bound) {
    try {
      const latest = await latestTradingProhibition(userId, seat.organizationId)
      if (!prohibitionFresh(latest?.ageDays ?? null)) return true
    } catch (e) {
      log.error('auth.session.prohibition_read_failed', { userId, error: e })
      return true
    }
  }
  return false
}

/* THE COOKIE THE BROWSER WILL HOLD, NOT THE ONE IT SENT (final gate, 25 Sep 2026).

   A Server Action that writes a cookie makes Next render the page again inside the same
   response. Turning two-step sign-in on is one: Better Auth's `verifyTOTP` deletes the session
   row and sets a new cookie (through `nextCookies`, lib/auth/server.ts) so the old one cannot
   outlive the change. In that render `cookies()` already carries the write — Next copies the
   action's cookies into it (`synchronizeMutableCookies`, next/dist/server/async-storage/
   request-store.js) — but `headers()` still carries the Cookie line the browser sent. Read with
   that line, the render found a deleted session and drew Account › Security signed out, and the
   ten recovery codes, shown once, went with the card that held them.

   So the session is read with the Cookie line rebuilt from `cookies()` — in an ordinary render
   the same pairs, parsed from the same header. Encoded the way Better Auth writes a Cookie line
   itself (`setRequestCookie`, better-auth/dist/cookies/cookie-utils.mjs). A cookie the action
   deleted comes back empty and is left out. Outside a request scope (a DB test that mocks
   next/headers with a `cookies` that throws) the request's own headers are used, as before. */
async function sessionHeaders(): Promise<Headers> {
  const h = await headers()
  let jar: { name: string; value: string }[]
  try {
    jar = (await cookies()).getAll()
  } catch {
    return h
  }
  const line = jar
    .filter((c) => c.value !== '')
    .map((c) => `${c.name}=${encodeURIComponent(c.value)}`)
    .join('; ')
  const merged = new Headers(h)
  if (line === '') merged.delete('cookie')
  else merged.set('cookie', line)
  return merged
}

/** The value of one cookie on a Cookie line, or null. */
function cookieValue(line: string | null, name: string): string | null {
  if (!line) return null
  for (const part of line.split(';')) {
    const i = part.indexOf('=')
    if (i === -1 || part.slice(0, i).trim() !== name) continue
    try {
      return decodeURIComponent(part.slice(i + 1).trim())
    } catch {
      return null
    }
  }
  return null
}

/* AN ENDED SUPPORT VIEW (debt register #31; lib/auth/server.ts "THE SUPPORT VIEW MARKER").
   Better Auth answered no session, and the browser still carries a valid `te_support_view`
   marker: the impersonation it marks has ended — its hour ran out, or it was signed out or
   suspended — rather than this being an ordinary signed-out visit. ONE `auth.impersonate.stop`
   row says so, on the platform chain, naming the operator and the person they looked at, with
   `reason: 'expired' | 'session_gone'`. Once: the row is keyed in `ops.idempotency_key` on the
   marker's own value (a hash of it), so every later signed-out page in the grace answers
   without writing again. The sign-in card says "Your support view ended"
   (components/auth/support-view-ended.tsx). A marker that is not ours — unsigned, forged — is
   nothing. Never throws: a page is not refused because the row could not be written. */
async function noteSupportViewEnded(h: Headers): Promise<void> {
  // The cheap test first, on the cookie's literal name (SUPPORT_VIEW_COOKIE; tests/unit/auth/
  // support-view.test.ts holds the two equal): an ordinary signed-out visit carries no marker
  // and costs nothing more.
  const line = h.get('cookie')
  if (!line || !line.includes('te_support_view=')) return
  try {
    const value = cookieValue(line, SUPPORT_VIEW_COOKIE)
    const marker = readSupportView(value)
    if (!marker || !value) return
    const { createHash } = await import('node:crypto')
    const { withIdempotency } = await import('@/lib/queries/auth/idempotency')
    const reason = supportViewEnding(marker, new SystemClock().now().getTime())
    const key = `support_view_ended:${createHash('sha256').update(value).digest('hex').slice(0, 32)}`
    await withIdempotency(key, 'auth.impersonate.stop', async () => {
      const ref = await writeAudit({
        tenantId: null,
        actorUserId: marker.operatorUserId,
        actorRole: 'staff_impersonation',
        action: 'auth.impersonate.stop',
        resource: `user:${marker.targetUserId}`,
        ip: clientIp(h),
        meta: { outcome: 'ended', reason, operator: marker.operatorUserId, target: marker.targetUserId },
      })
      return { ref }
    })
  } catch (e) {
    log.error('auth.support_view.end_unrecorded', { error: e })
  }
}

/** Read the session once per request. `cache` is React's per-request memo, not a store: two
 *  components on one page must not disagree about who is signed in. */
export const getSession = cache(async (): Promise<AppSession | null> => {
  const h = await sessionHeaders()
  const result = await auth.api.getSession({ headers: h })
  if (!result) {
    await noteSupportViewEnded(h)
    return null
  }

  const user = result.user as typeof result.user & { status?: string; locale?: string; twoFactorEnabled?: boolean | null }
  const session = result.session as typeof result.session & {
    activeOrganizationId?: string | null
    impersonatedBy?: string | null
    stepUpAt?: unknown
    lastActiveAt?: unknown
    createdAt?: unknown
  }

  // SEC-001: a suspended person holds no session, whatever the cookie says.
  if (user.status === 'suspended') return null

  const memberships = await membershipsOf(user.id)
  const active = activeMembership(memberships, session.activeOrganizationId)
  const impersonatedBy = session.impersonatedBy ?? null
  const ip = clientIp(h)

  // SEC-035: staff, index and regulator sessions are short.
  let lastActiveAt = wallIso(session.lastActiveAt)
  if (impersonatedBy === null && memberships.some((m) => (SHORT_SESSION_ORG_TYPES as readonly string[]).includes(m.orgType))) {
    const wall = new SystemClock()
    const verdict = shortSessionVerdict(wallMs(session.createdAt), wallMs(session.lastActiveAt), wall.now().getTime())
    if (verdict === 'idle' || verdict === 'absolute') {
      await endSession(session.id)
      await writeAudit({ tenantId: null, actorUserId: user.id, action: 'auth.session.timeout', resource: `user:${user.id}`, ip, meta: { reason: verdict } })
      return null
    }
    if (verdict === 'touch') {
      lastActiveAt = wall.iso()
      await touchSession(session.id, lastActiveAt)
    }
  }

  const enforced = await mfaEnforced()
  const hold =
    mfaHold({ enforced, seats: memberships, twoFactorEnabled: user.twoFactorEnabled === true, impersonatedBy }) ??
    ((await prohibitionHeld(user.id, memberships)) ? 'trading_prohibition' : null)

  return {
    sessionId: session.id,
    userId: user.id,
    name: user.name ?? user.email,
    email: user.email,
    status: (user.status === 'active' ? 'active' : 'waitlisted') as UserStatus,
    locale: user.locale === 'tr' ? 'tr' : 'en',
    organizationId: active?.organizationId ?? null,
    organizationName: active?.organizationName ?? null,
    role: active?.role ?? null,
    orgType: active?.orgType ?? null,
    kybTier: active?.kybTier ?? 'T0',
    grants: active?.grants ?? [],
    accountKind: active?.accountKind ?? 'company',
    activeMembers: active?.activeMembers ?? 0,
    departments: active?.departments ?? 0,
    memberships,
    impersonatedBy,
    // SEC-013: never the leftmost X-Forwarded-For hop (lib/auth/client-ip.ts).
    ip,
    stepUpAt: wallIso(session.stepUpAt),
    hold,
    lastActiveAt,
  }
})

export class NotSignedIn extends Error {
  constructor() {
    super('not_signed_in')
    this.name = 'NotSignedIn'
  }
}

export class NotPermitted extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.name = 'NotPermitted'
    this.code = code
  }
}

/** Every Server Action's first line. Throws rather than returning null: an action that
 *  continues with an absent session is the bug this exists to make impossible. */
export async function requireSession(): Promise<AppSession> {
  const s = await getSession()
  if (!s) throw new NotSignedIn()
  return s
}

export function requireRole(session: AppSession, roles: readonly Role[]): void {
  if (!session.role || !roles.includes(session.role)) {
    throw new NotPermitted('role_required')
  }
}

export type TenantContext = {
  tenantId: string
  orgType: OrgType
  dbRole: DbRole
  role: Role
  kybTier: KybTier
  userId: string
  /** The seat's W2 grants (`AppSession.grants`); `permits(ctx, p)` counts them for an owner. */
  grants: readonly AuthorityGrant[]
  /** 0048: `company` or `personal` (`AppSession.accountKind`). */
  accountKind: AccountKind
  /** Members whose person is not suspended (`AppSession.activeMembers`). */
  activeMembers: number
  /** Live departments (`AppSession.departments`); absent reads 0. */
  departments?: number
}

/** The context `withSession` (P1) is handed: tenant id, database role, and who is asking.
 *  Null when the person holds no seat — the caller sends them to the waitlist. */
export function activeTenant(session: AppSession): TenantContext | null {
  if (!session.organizationId || !session.orgType || !session.role) return null
  return {
    tenantId: session.organizationId,
    orgType: session.orgType,
    dbRole: dbRoleFor(session.orgType),
    role: session.role,
    kybTier: session.kybTier,
    userId: session.userId,
    grants: session.grants,
    accountKind: session.accountKind,
    activeMembers: session.activeMembers,
    departments: session.departments ?? 0,
  }
}

export async function activeTenantRow(session: AppSession): Promise<TenantRow | null> {
  return session.organizationId ? tenantById(session.organizationId) : null
}

// ── GOV4: the trading prohibition ─────────────────────────────────────────

export type ProhibitionVerdict = { required: boolean; ok: boolean; signedAt: string | null }

export function prohibitionRequired(orgType: OrgType | null): boolean {
  return orgType === 'te_staff' || orgType === 'benchmark_admin'
}

/** A record younger than 365 days, or the session is held (04 §8 GOV4). The age comes
 *  from SQL against `ops.now()`, so a time-travelled demo ages it with everything else. The
 *  record is the one for the ACTIVE organisation, and its age is the later of signed and
 *  reaffirmed. The session read applies the same rule to every staff and index seat and sets
 *  `hold = 'trading_prohibition'` (SEC-015); this answers the one question for a page. */
export async function checkTradingProhibition(session: AppSession): Promise<ProhibitionVerdict> {
  if (!prohibitionRequired(session.orgType)) return { required: false, ok: true, signedAt: null }
  const latest = await latestTradingProhibition(session.userId, session.organizationId ?? undefined)
  if (!latest) return { required: true, ok: false, signedAt: null }
  return { required: true, ok: latest.ageDays <= TRADING_PROHIBITION_MAX_AGE_DAYS, signedAt: latest.signedAt }
}

// ── GOV3: the information barrier ─────────────────────────────────────────

/** True when this session may not read the index administrator's pages. */
export function crossesBarrier(session: AppSession): boolean {
  return session.role !== null && INDEX_BARRIER_REFUSED_ROLES.includes(session.role)
}

/** Refuse and record. The audit row is the point: an attempt that is refused silently is
 *  indistinguishable, a year later, from one that never happened. */
export async function recordBarrierAttempt(session: AppSession, resource: string): Promise<string | null> {
  // Once per request: the (index) layout and the page's frame both refuse the same attempt.
  return writeAuditOnce(`${session.sessionId}|barrier_crossing_attempt|${resource}`, {
    tenantId: session.organizationId,
    actorUserId: session.userId,
    action: 'barrier_crossing_attempt',
    resource,
    ip: session.ip,
    meta: { role: session.role ?? 'none', orgType: session.orgType ?? 'none' },
  })
}
