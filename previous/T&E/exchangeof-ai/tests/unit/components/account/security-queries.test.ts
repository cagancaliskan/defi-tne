/* lib/queries/account/security.ts — what Account › Security reads, with the database stubbed
   (SECURITY-R1 SEC-036, SEC-066, SEC-014, SEC-034).

     1. Sessions: the token is never selected; a support row is marked; the device is words; last
        active falls back to `updated_at`; the current row is flagged; a failed read is null.
     2. Recent activity: each audit row becomes one KIND or none — a sign-in and a password reset
        counted once (the platform chain), the code step's own rows left to `auth.sign_in`, the
        guard's outcome rows and refused impersonations dropped, failed attempts found by
        `target_user_id` — newest first by the chain's id, ten at most; a failed read is null. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  sessionQueries: [] as string[],
  sessionRows: [] as Record<string, unknown>[],
  sessionFails: false,
  auditQueries: [] as string[],
  auditBatches: [] as Record<string, unknown>[][],
  auditFails: false,
}))

vi.mock('@/lib/db/client', () => ({
  authSql: () => {
    const tag = async (strings: TemplateStringsArray) => {
      db.sessionQueries.push(strings.join('?'))
      if (db.sessionFails) throw new Error('connection refused')
      return db.sessionRows
    }
    return tag
  },
}))
vi.mock('@/lib/queries/auth/sql', async () => {
  const { sql } = await import('drizzle-orm')
  const { PgDialect } = await import('drizzle-orm/pg-core')
  const dialect = new PgDialect()
  return {
    raw: sql,
    toIso: (v: string | null) => v,
    rows: async (tx: { execute: (q: unknown) => Promise<unknown> }, q: unknown) => tx.execute(q),
    asStaff: async (_u: string | null, fn: (tx: unknown) => Promise<unknown>) => {
      if (db.auditFails) throw new Error('permission denied')
      let i = 0
      return fn({
        execute: async (q: Parameters<typeof dialect.sqlToQuery>[0]) => {
          db.auditQueries.push(dialect.sqlToQuery(q).sql)
          return db.auditBatches[i++] ?? []
        },
      })
    },
  }
})
vi.mock('@/lib/queries/auth/tenant', () => ({ latestTradingProhibition: async () => null }))
vi.mock('@/lib/log', () => ({ log: { error: () => {}, warn: () => {}, info: () => {} } }))

const q = await import('@/lib/queries/account/security')

const ME = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  db.sessionQueries = []
  db.sessionRows = []
  db.sessionFails = false
  db.auditQueries = []
  db.auditBatches = []
  db.auditFails = false
})

describe('accountSessions', () => {
  it('never selects the token, and draws each row in words', async () => {
    db.sessionRows = [
      { id: 'a', created_at: '2026-09-24T08:00:00.000Z', updated_at: '2026-09-24T08:00:00.000Z', last_active_at: '2026-09-24T09:30:00.000Z', user_agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/152.0 Safari/537.36', support: false },
      { id: 'b', created_at: '2026-09-20T08:00:00.000Z', updated_at: '2026-09-21T10:00:00.000Z', last_active_at: null, user_agent: 'curl/8.0', support: true },
    ]
    const out = await q.accountSessions(ME, 'a')
    expect(db.sessionQueries[0]).not.toMatch(/\btoken\b/)
    expect(db.sessionQueries[0]).toMatch(/expires_at >/)
    expect(out).toEqual([
      { id: 'a', current: true, support: false, device: 'Chrome · macOS', startedAt: '2026-09-24T08:00:00.000Z', lastActiveAt: '2026-09-24T09:30:00.000Z' },
      { id: 'b', current: false, support: true, device: null, startedAt: '2026-09-20T08:00:00.000Z', lastActiveAt: '2026-09-21T10:00:00.000Z' },
    ])
  })

  it('answers null — not [] — when the read fails', async () => {
    db.sessionFails = true
    expect(await q.accountSessions(ME, 'a')).toBeNull()
  })
})

describe('eventKind', () => {
  const k = (action: string, extra: Partial<{ platform: boolean; outcome: string | null; method: string | null; by_target: boolean }> = {}) =>
    q.eventKind({ action, platform: true, outcome: null, method: null, by_target: false, ...extra })

  it('a sign-in once, on the platform chain, by method', () => {
    expect(k('auth.sign_in', { outcome: 'ok', method: 'password' })).toBe('signed_in')
    expect(k('auth.sign_in', { outcome: 'ok', method: 'totp' })).toBe('signed_in_code')
    expect(k('auth.sign_in', { outcome: 'ok', method: 'recovery_code' })).toBe('signed_in_recovery')
    expect(k('auth.sign_in', { outcome: 'ok', platform: false }), 'the copy on a seat chain').toBeNull()
    expect(k('auth.sign_in', { outcome: 'code_required' }), 'the password half of a code sign-in').toBeNull()
  })

  it('failed attempts come from target_user_id', () => {
    expect(k('auth.sign_in', { outcome: 'failed', by_target: true })).toBe('sign_in_failed')
    expect(k('auth.mfa.verify', { outcome: 'refused', by_target: true })).toBe('code_failed')
    expect(k('auth.mfa.recovery_code', { outcome: 'refused', by_target: true })).toBe('code_failed')
    expect(k('auth.sign_in', { outcome: 'locked', by_target: true })).toBeNull()
  })

  it('two-step, sessions, support and reports', () => {
    expect(k('auth.mfa.enable', { outcome: 'enabled', platform: false })).toBe('two_step_on')
    expect(k('auth.mfa.disable', { outcome: 'disabled' })).toBe('two_step_off')
    expect(k('auth.mfa.recovery_codes_regenerate', { outcome: 'regenerated' })).toBe('recovery_codes_new')
    expect(k('auth.mfa.reset', { outcome: 'reset' })).toBe('two_step_reset')
    expect(k('auth.password.change')).toBe('password_changed')
    expect(k('auth.password.reset')).toBe('password_reset')
    expect(k('auth.password.reset', { platform: false })).toBeNull()
    expect(k('auth.session.revoke', { outcome: 'ended' })).toBe('session_ended')
    expect(k('auth.session.revoke_others')).toBe('sessions_ended')
    expect(k('auth.session.timeout')).toBe('session_timeout')
    expect(k('auth.impersonate', { outcome: 'started', platform: false })).toBe('support_started')
    expect(k('auth.impersonate', { outcome: 'refused' }), 'a refused attempt is not an event about you').toBeNull()
    expect(k('auth.impersonate.stop', { outcome: 'stopped' })).toBe('support_stopped')
    expect(k('security.not_me')).toBe('not_me')
    expect(k('security.password_attempts')).toBe('attempts_paused')
    expect(k('auth.step_up', { outcome: 'ok' })).toBeNull()
  })

  it('every kind has words in both locales', async () => {
    const { readFileSync } = await import('node:fs')
    for (const locale of ['en', 'tr']) {
      const m = JSON.parse(readFileSync(`messages/${locale}/account.json`, 'utf8')) as { activity: { kinds: Record<string, string> } }
      expect(Object.keys(m.activity.kinds).sort()).toEqual([...q.SECURITY_EVENT_KINDS].sort())
    }
  })
})

describe('recentSecurityEvents', () => {
  it('reads by resource and by target, merges newest first by id, and stops at ten', async () => {
    const row = (id: number, action: string, extra: Record<string, unknown> = {}) => ({ id: String(id), action, at: `2026-09-2${id % 10}T08:00:00.000Z`, platform: true, outcome: 'ok', method: 'password', by_target: false, ...extra })
    db.auditBatches = [
      [
        row(100, 'auth.sign_in'),
        row(99, 'auth.sign_in', { platform: false }),
        row(90, 'auth.password.change', { outcome: null, method: null }),
        ...Array.from({ length: 12 }, (_, i) => row(50 - i, 'auth.sign_in')),
      ],
      [row(95, 'auth.sign_in', { outcome: 'failed', method: null, by_target: true })],
    ]
    const out = await q.recentSecurityEvents(ME)
    expect(out?.map((e) => e.id)).toEqual(['100', '95', '90', '50', '49', '48', '47', '46', '45', '44'])
    expect(out?.map((e) => e.kind).slice(0, 3)).toEqual(['signed_in', 'sign_in_failed', 'password_changed'])
    expect(db.auditQueries[0]).toMatch(/resource_type = 'user' and resource_id = \$1/)
    expect(db.auditQueries[0]).not.toMatch(/auth\.mfa\.verify/)
    expect(db.auditQueries[1]).toMatch(/detail->>'target_user_id' = \$\d/)
    // No `detail` value leaves the query but the outcome and the method, which pick the kind.
    expect(db.auditQueries.join('\n')).not.toMatch(/detail\s+as|select[^;]*\bdetail\b,/i)
  })

  it('answers null when the read fails', async () => {
    db.auditFails = true
    expect(await q.recentSecurityEvents(ME)).toBeNull()
  })
})
