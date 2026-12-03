/* Account › Security, read (SECURITY-R1 SEC-036, SEC-066, SEC-014, SEC-015, SEC-034).

   Four reads, each about ONE person — the one holding the session — and each answering null
   when the read failed, which is never the same answer as "nothing": on the one page somebody
   opens to look for a session they did not start, "no other session" over a failed read is a
   security-relevant falsehood (lib/queries/auth/tenant.ts `sessionsOf` says the same).

     · accountSessions   — `auth.session`, as app_auth (app_staff lost the table in 0103).
                           The TOKEN is never selected: a token is the session, and the page
                           ends one by its id (`revokeSessionAction`, which looks the token up
                           among this person's own rows). A row with `impersonated_by` set is
                           Exchange of AI support looking at the account (SEC-014) and is shown
                           as such. The device is WORDS (lib/auth/device.ts), never the raw
                           User-Agent. Last active is `last_active_at` where it is kept (staff,
                           index and regulator seats, SEC-035), else `updated_at`.
     · passwordChangedAt — the credential account's `updated_at`, as app_auth.
     · recentSecurityEvents — the last ten things that happened to this person's sign-in, from
                           the audit chain, as app_staff (0013's `staff_r`): rows whose resource
                           is `user:<me>`, plus the failed attempts that name the person only in
                           `detail.target_user_id` (a failed sign-in has no actor). Each row
                           becomes a KIND; `detail` is read only to tell kinds apart and is never
                           returned. A sign-in and a password reset are written once per chain
                           (lib/auth/sign-in-record.ts, lib/actions/auth/password.ts), so only
                           their platform-chain row is read; the guard's outcome row carries no
                           resource and is never matched.
     · prohibitionSeats  — GOV4 per staff or index seat: when the trading prohibition was last
                           signed for that organisation, and whether that is inside the year.

   Wall clock for the session read (Better Auth stamps sessions on the wall clock, and a parked
   demo clock must not make a live session look expired); `at` on an audit row is business
   time and is printed as written. */
import { SystemClock } from '@/lib/clock'
import { deviceLabel } from '@/lib/auth/device'
import { prohibitionFresh, prohibitionOrgTypes } from '@/lib/auth/trading-prohibition'
import { log } from '@/lib/log'
import { asStaff, raw, rows, toIso } from '@/lib/queries/auth/sql'
import { latestTradingProhibition, type MembershipRow } from '@/lib/queries/auth/tenant'

async function authSqlHandle() {
  const { authSql } = await import('@/lib/db/client')
  return authSql()
}

// ── sessions ──────────────────────────────────────────────────────────────

export type AccountSession = {
  /** The session id — what the per-row "Sign out" posts. Never the token. */
  id: string
  /** This browser. */
  current: boolean
  /** An Exchange of AI support session (impersonation, SEC-014). */
  support: boolean
  /** "Chrome · macOS", or null when the User-Agent names nothing this recognises. */
  device: string | null
  startedAt: string
  lastActiveAt: string
}

type SessionDbRow = {
  id: string
  created_at: Date | string
  updated_at: Date | string
  last_active_at: Date | string | null
  user_agent: string | null
  support: boolean
}

export async function accountSessions(userId: string, currentSessionId: string): Promise<AccountSession[] | null> {
  try {
    const sql = await authSqlHandle()
    const now = new SystemClock().iso()
    const found = await sql<SessionDbRow[]>`
      select id::text as id, created_at, updated_at, last_active_at, user_agent,
             impersonated_by is not null as support
        from auth.session
       where user_id = ${userId} and expires_at > ${now}::timestamptz
       order by coalesce(last_active_at, updated_at) desc, created_at desc`
    return found.map((r) => ({
      id: r.id,
      current: r.id === currentSessionId,
      support: r.support === true,
      device: deviceLabel(r.user_agent),
      startedAt: toIso(r.created_at) as string,
      lastActiveAt: (toIso(r.last_active_at) ?? toIso(r.updated_at)) as string,
    }))
  } catch (e) {
    log.error('query.swallowed', { where: 'accountSessions', message: String((e as Error)?.message ?? e) })
    return null
  }
}

// ── the password ──────────────────────────────────────────────────────────

/** When the password was last set, or null (no password account, or the read failed — the
 *  card then says nothing about when, which is true of both). */
export async function passwordChangedAt(userId: string): Promise<string | null> {
  try {
    const sql = await authSqlHandle()
    const found = await sql<{ at: Date | string | null }[]>`
      select max(updated_at) as at from auth.account where user_id = ${userId} and provider_id = 'credential'`
    return toIso(found[0]?.at ?? null)
  } catch (e) {
    log.error('query.swallowed', { where: 'passwordChangedAt', message: String((e as Error)?.message ?? e) })
    return null
  }
}

// ── recent activity ───────────────────────────────────────────────────────

/** What happened, as a word the page translates (`account.activity.<kind>`). */
export const SECURITY_EVENT_KINDS = [
  'signed_in',
  'signed_in_code',
  'signed_in_recovery',
  'sign_in_failed',
  'code_failed',
  'password_changed',
  'password_reset',
  'two_step_on',
  'two_step_off',
  'recovery_codes_new',
  'two_step_reset',
  'session_ended',
  'sessions_ended',
  'session_timeout',
  'support_started',
  'support_stopped',
  'not_me',
  'attempts_paused',
] as const
export type SecurityEventKind = (typeof SECURITY_EVENT_KINDS)[number]

export type SecurityEvent = { id: string; kind: SecurityEventKind; at: string }

/** The actions read by resource (`user:<me>`). The code step's own rows (`auth.mfa.verify`,
 *  `auth.mfa.recovery_code`) are left out: a completed code step also writes `auth.sign_in`
 *  with its method, which is the one row per sign-in. */
const BY_RESOURCE = [
  'auth.sign_in',
  'auth.password.change',
  'auth.password.reset',
  'auth.mfa.enable',
  'auth.mfa.disable',
  'auth.mfa.recovery_codes_regenerate',
  'auth.mfa.reset',
  'auth.session.revoke',
  'auth.session.revoke_others',
  'auth.session.timeout',
  'auth.impersonate',
  'auth.impersonate.stop',
  'security.not_me',
  'security.password_attempts',
] as const

/** Written once per chain the person holds a seat in: read on the platform chain only. */
const PLATFORM_ONLY = new Set<string>(['auth.sign_in', 'auth.password.reset', 'auth.session.timeout', 'security.not_me', 'security.password_attempts'])

/** Failed attempts: no actor and no resource, the person named in `detail.target_user_id`. */
const BY_TARGET = ['auth.sign_in', 'auth.mfa.verify', 'auth.mfa.recovery_code'] as const

export type AuditEventRow = { id: string; action: string; at: Date | string; platform: boolean; outcome: string | null; method: string | null; by_target: boolean }

/** A row's kind, or null for a row that says nothing a person needs (the password step of a
 *  sign-in that then asked for the code, a refused impersonation, a guard's outcome row). */
export function eventKind(r: Pick<AuditEventRow, 'action' | 'platform' | 'outcome' | 'method' | 'by_target'>): SecurityEventKind | null {
  if (r.by_target) {
    if (r.action === 'auth.sign_in' && r.outcome === 'failed') return 'sign_in_failed'
    if ((r.action === 'auth.mfa.verify' || r.action === 'auth.mfa.recovery_code') && r.outcome === 'refused') return 'code_failed'
    return null
  }
  if (PLATFORM_ONLY.has(r.action) && !r.platform) return null
  switch (r.action) {
    case 'auth.sign_in':
      if (r.outcome !== 'ok') return null
      return r.method === 'totp' ? 'signed_in_code' : r.method === 'recovery_code' ? 'signed_in_recovery' : 'signed_in'
    case 'auth.password.change':
      return 'password_changed'
    case 'auth.password.reset':
      return 'password_reset'
    case 'auth.mfa.enable':
      return r.outcome === 'enabled' ? 'two_step_on' : null
    case 'auth.mfa.disable':
      return r.outcome === 'disabled' ? 'two_step_off' : null
    case 'auth.mfa.recovery_codes_regenerate':
      return r.outcome === 'regenerated' ? 'recovery_codes_new' : null
    case 'auth.mfa.reset':
      return r.outcome === 'reset' ? 'two_step_reset' : null
    case 'auth.session.revoke':
      return r.outcome === 'ended' ? 'session_ended' : null
    case 'auth.session.revoke_others':
      return 'sessions_ended'
    case 'auth.session.timeout':
      return 'session_timeout'
    case 'auth.impersonate':
      return r.outcome === 'started' ? 'support_started' : null
    case 'auth.impersonate.stop':
      return r.outcome === 'stopped' ? 'support_stopped' : null
    case 'security.not_me':
      return 'not_me'
    case 'security.password_attempts':
      return 'attempts_paused'
    default:
      return null
  }
}

/** Newest first, by the chain's own order (`id`, a bigint — two rows can share an `at`). */
function byIdDesc(a: { id: string }, b: { id: string }): number {
  const x = BigInt(a.id)
  const y = BigInt(b.id)
  return x === y ? 0 : x > y ? -1 : 1
}

export async function recentSecurityEvents(userId: string, limit = 10): Promise<SecurityEvent[] | null> {
  const list = (items: readonly string[]) => raw.join(items.map((a) => raw`${a}`), raw`, `)
  try {
    const found = await asStaff(null, async (tx) => {
      const mine = await rows<AuditEventRow>(
        tx,
        raw`select id::text as id, action, at, tenant_id is null as platform,
                   detail->>'outcome' as outcome, detail->>'method' as method, false as by_target
              from ops.audit_event
             where resource_type = 'user' and resource_id = ${userId}
               and action in (${list(BY_RESOURCE)})
             order by id desc
             limit ${limit * 4}`,
      )
      const failed = await rows<AuditEventRow>(
        tx,
        raw`select id::text as id, action, at, true as platform,
                   detail->>'outcome' as outcome, null::text as method, true as by_target
              from ops.audit_event
             where tenant_id is null and action in (${list(BY_TARGET)})
               and detail->>'target_user_id' = ${userId}
             order by id desc
             limit ${limit}`,
      )
      return [...mine, ...failed]
    })
    const out: SecurityEvent[] = []
    for (const r of [...found].sort(byIdDesc)) {
      const kind = eventKind(r)
      if (kind === null) continue
      out.push({ id: r.id, kind, at: toIso(r.at) as string })
      if (out.length === limit) break
    }
    return out
  } catch (e) {
    log.error('query.swallowed', { where: 'recentSecurityEvents', message: String((e as Error)?.message ?? e) })
    return null
  }
}

// ── the trading prohibition (GOV4) ────────────────────────────────────────

export type ProhibitionSeat = {
  organizationId: string
  organizationName: string
  /** The later of signed and reaffirmed, or null when there is no record for this organisation. */
  signedAt: string | null
  /** Inside the year (lib/auth/trading-prohibition.ts `prohibitionFresh`). */
  fresh: boolean
}

/** One entry per staff or index seat. A read that fails counts as not signed — the session
 *  read holds on the same failure (lib/auth/session.ts), so the card and the hold agree. */
export async function prohibitionSeats(userId: string, memberships: readonly MembershipRow[]): Promise<ProhibitionSeat[]> {
  const bound = memberships.filter((m) => prohibitionOrgTypes.has(m.orgType))
  const out: ProhibitionSeat[] = []
  for (const seat of bound) {
    let latest: { signedAt: string; ageDays: number } | null = null
    try {
      latest = await latestTradingProhibition(userId, seat.organizationId)
    } catch (e) {
      log.error('query.swallowed', { where: 'prohibitionSeats', message: String((e as Error)?.message ?? e) })
    }
    out.push({
      organizationId: seat.organizationId,
      organizationName: seat.organizationName,
      signedAt: latest?.signedAt ?? null,
      fresh: prohibitionFresh(latest?.ageDays ?? null),
    })
  }
  return out
}
