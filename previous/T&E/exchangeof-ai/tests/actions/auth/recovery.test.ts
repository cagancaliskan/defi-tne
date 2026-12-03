/* Recovery from a lost phone — the two doors (lib/actions/auth/recovery.ts; Round 4 · Part 2, debt
   register #47; founder Q-F7: a video check and a 72-hour hold).

   The store, the mailer and the Liveness adapter are recorders, so this proves the doors' rules:
     · START needs the live sign-in challenge (whose account it is), the consent tick BEFORE the
       video check (J32), two-step on, no staff/index/regulator seat, no recovery already open and
       fewer than three this month; the check is bound to the new recovery's id; a failed check
       opens nothing; a pass opens one 72-hour hold and mails `two_step.recovery_started` with the
       TRUE cancel link (#79: the mock mailer masks it on write) — and the person is named on a row
       of their own each time.
     · CANCEL spends the mail's token once; an unknown or used one is `recovery_link_invalid` and
       nothing is mailed. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const USER = '11111111-1111-4111-8111-111111111111'

const h = vi.hoisted(() => ({
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown>; actorUserId?: string | null }[],
  mails: [] as { template: string; vars: Record<string, string>; recoveryId: string }[],
  inserted: [] as { id: string; userId: string; livenessRef: string; cancelTokenSha256: string }[],
  livenessStarts: [] as { userId: string; referenceCaseId?: string }[],
  challengeUser: '11111111-1111-4111-8111-111111111111' as string | null,
  twoStepOn: true,
  orgTypes: ['customer'] as string[],
  open: null as null | { id: string; completesAt: string },
  recent: 0,
  liveness: 'passed' as 'passed' | 'failed',
  cancelled: null as null | { id: string; userId: string; cancelledAt: string },
  insertError: null as null | Error,
}))

vi.mock('@/lib/db/client', () => ({
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  runtimeSql: () => {
    throw new Error('no database')
  },
  authSql: () => {
    throw new Error('no database')
  },
  migratorSql: () => {
    throw new Error('no database')
  },
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class extends Error {},
  NotPermitted: class extends Error {},
  requireSession: async () => {
    throw new Error('signed out')
  },
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; resource?: string; meta?: Record<string, unknown>; actorUserId?: string | null }) => {
    h.audited.push({ action: i.action, resource: i.resource, meta: i.meta, actorUserId: i.actorUserId })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/queries/auth/tenant', () => ({ memberOrgTypes: async () => h.orgTypes }))
vi.mock('@/lib/auth/mfa', () => ({ challengeUserId: async () => h.challengeUser, twoStepEnabled: async () => h.twoStepOn }))
vi.mock('@/lib/jobs/two-step-recovery', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/jobs/two-step-recovery')>()
  return {
    ...real,
    openRecoveryOf: async () => h.open,
    recentRecoveryCount: async () => h.recent,
    insertRecovery: async (i: { id: string; userId: string; livenessRef: string; cancelTokenSha256: string }) => {
      if (h.insertError) throw h.insertError
      h.inserted.push(i)
      return { startedAt: '2026-09-14T09:00:00.000Z', completesAt: '2026-09-17T09:00:00.000Z' }
    },
    cancelRecoveryByToken: async () => h.cancelled,
    recoveryPerson: async (id: string) => ({ id, name: 'Dana Owner', email: 'dana@northwind.example', locale: 'tr' as const }),
    mailRecovery: async (_p: unknown, template: string, vars: Record<string, string>, recoveryId: string) => {
      h.mails.push({ template, vars, recoveryId })
    },
    cancelUrlFor: async (locale: string, token: string) => `http://localhost:3000/${locale}/mfa?cancel=${token}`,
  }
})
vi.mock('@/adapters', () => ({
  adapters: async () => ({
    liveness: {
      start: async (s: { userId: string; referenceCaseId?: string }) => {
        h.livenessStarts.push({ userId: s.userId, referenceCaseId: s.referenceCaseId })
        return { sessionId: 'liveness-1' }
      },
      result: async () => ({ status: h.liveness, at: '2026-09-14T09:00:00.000Z' }),
    },
  }),
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ cookie: 'better-auth.two_factor=2fa-abcdefgh12345678.sig' }) }))

const { startTwoStepRecoveryAction, cancelTwoStepRecoveryAction } = await import('@/lib/actions/auth/recovery')

const IDLE = { status: 'idle' } as const
let n = 0
function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  f.append('idempotencyKey', `idem-key-${String(++n).padStart(4, '0')}`)
  f.append('locale', 'en')
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const start = (consent = true) => startTwoStepRecoveryAction(IDLE, form(consent ? { consent: 'on' } : {}))
const personRows = () => h.audited.filter((a) => a.actorUserId === USER)

beforeEach(() => {
  h.audited.length = 0
  h.mails.length = 0
  h.inserted.length = 0
  h.livenessStarts.length = 0
  h.challengeUser = USER
  h.twoStepOn = true
  h.orgTypes = ['customer']
  h.open = null
  h.recent = 0
  h.liveness = 'passed'
  h.cancelled = null
  h.insertError = null
})

describe('starting a recovery', () => {
  it('needs the live sign-in challenge: no challenge, no recovery', async () => {
    h.challengeUser = null
    expect(await start()).toMatchObject({ status: 'refused', code: 'mfa_challenge_expired' })
    expect(h.livenessStarts).toEqual([])
  })

  it('J32: no consent tick, no video check — and the person is named on the refusal row', async () => {
    expect(await start(false)).toMatchObject({ status: 'refused', code: 'liveness_consent_missing' })
    expect(h.livenessStarts).toEqual([])
    expect(personRows().at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'liveness_consent_missing' })
  })

  it('is not for staff, index or regulator seats, nor for an account whose two-step is off', async () => {
    for (const seats of [['te_staff'], ['benchmark_admin'], ['regulator_readonly'], ['customer', 'te_staff']]) {
      h.orgTypes = seats
      expect(await start(), seats.join(',')).toMatchObject({ status: 'refused', code: 'recovery_not_available' })
    }
    h.orgTypes = ['provider']
    h.twoStepOn = false
    expect(await start()).toMatchObject({ status: 'refused', code: 'recovery_not_available' })
    expect(h.livenessStarts).toEqual([])
  })

  it('one open at a time, and three a month', async () => {
    h.open = { id: 'r-open', completesAt: '2026-09-17T09:00:00.000Z' }
    expect(await start()).toMatchObject({ status: 'refused', code: 'recovery_already_open' })
    h.open = null
    h.recent = 3
    expect(await start()).toMatchObject({ status: 'refused', code: 'recovery_limited' })
    expect(h.livenessStarts).toEqual([])
    h.recent = 2
    // As Drizzle throws them: its "Failed query" error, the driver's error as the cause.
    const wrapped = (code: string, message: string) => Object.assign(new Error('Failed query: insert into core.two_step_recovery …'), { cause: Object.assign(new Error(message), { code }) })
    h.insertError = wrapped('23505', 'duplicate key value violates unique constraint "two_step_recovery_one_open"')
    expect(await start()).toMatchObject({ status: 'refused', code: 'recovery_already_open' })
    h.insertError = wrapped('42501', 'recovery_limited: three recoveries in thirty days (0112)')
    expect(await start()).toMatchObject({ status: 'refused', code: 'recovery_limited' })
    expect(h.mails).toEqual([])
  })

  it('a failed video check opens nothing', async () => {
    h.liveness = 'failed'
    expect(await start()).toMatchObject({ status: 'refused', code: 'recovery_check_failed' })
    expect(h.inserted).toEqual([])
    expect(h.mails).toEqual([])
  })

  it('a pass opens a 72-hour hold bound to its check, and mails the true cancel link once', async () => {
    const state = await start()
    expect(state).toMatchObject({ status: 'ok', code: 'recovery_started' })
    expect(h.inserted).toHaveLength(1)
    const rec = h.inserted[0]
    expect(h.livenessStarts).toEqual([{ userId: USER, referenceCaseId: rec.id }])
    expect(rec).toMatchObject({ userId: USER, livenessRef: 'liveness-1' })
    expect(rec.cancelTokenSha256).toMatch(/^[0-9a-f]{64}$/)
    expect(h.mails).toHaveLength(1)
    const mail = h.mails[0]
    expect(mail).toMatchObject({ template: 'two_step.recovery_started', recoveryId: rec.id })
    const token = /\?cancel=([^&\s]+)/.exec(mail.vars.cancelUrl)?.[1] ?? ''
    expect(token.length).toBeGreaterThanOrEqual(32)
    // The hash kept is the hash of the token mailed; the token itself is kept nowhere.
    const { cancelTokenSha256 } = await import('@/lib/jobs/two-step-recovery')
    expect(cancelTokenSha256(token)).toBe(rec.cancelTokenSha256)
    expect(JSON.stringify(h.audited)).not.toContain(token)
    expect(mail.vars).toMatchObject({ time: expect.stringContaining('UTC'), doneAt: expect.stringContaining('UTC') })
    expect(personRows().at(-1)?.meta).toMatchObject({ outcome: 'started', recovery: rec.id, consent: true, liveness: 'passed' })
  })
})

describe('cancelling from the mail', () => {
  it('an unknown or used link is one sentence, and nothing is mailed', async () => {
    expect(await cancelTwoStepRecoveryAction(IDLE, form({ token: 'x'.repeat(43) }))).toMatchObject({ status: 'refused', code: 'recovery_link_invalid' })
    expect(h.mails).toEqual([])
  })

  it('a live link cancels the recovery, names the person and tells them', async () => {
    h.cancelled = { id: 'r-1', userId: USER, cancelledAt: '2026-09-15T10:00:00.000Z' }
    expect(await cancelTwoStepRecoveryAction(IDLE, form({ token: 'y'.repeat(43) }))).toMatchObject({ status: 'ok', code: 'recovery_cancelled' })
    expect(personRows().at(-1)).toMatchObject({ action: 'auth.two_step_recovery.cancel', meta: { outcome: 'cancelled', recovery: 'r-1' } })
    expect(h.mails).toEqual([{ template: 'two_step.recovery_cancelled', vars: { time: expect.stringContaining('UTC') }, recoveryId: 'r-1' }])
  })
})
