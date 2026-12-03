/* The four-eyes request builder and the one-press approve-and-apply (lib/actions/compliance/
   four-eyes.ts, ladder.ts, halts.ts; Wave 0, 24 Sep 2026; W5-S), through `guarded()` with the
   database replaced by a scripted transaction — the technique tests/actions/index/actions.test.ts and
   tests/actions/compliance/appeals.test.ts use.

   What each case pins is a rule the old code broke:
     · a request names a subject in its kind's own format, and never a payout change;
     · "open" means not yet EXECUTED, so a second request cannot sit beside an approved one;
     · an impersonated session requests, approves and applies nothing (`impersonation_refused`,
       audited, before any read) — one person impersonating two is not four eyes;
     · the second person confirmed it is them in the last ten minutes (SEC-011).
   The separate approve and apply actions are deleted (debt register #63, Round 4 · Part 2); the
   one press's kind binding, revenue-owner rule, single transaction and spent approval are
   tests/actions/compliance/approve-and-apply.test.ts.
   The same rules against a real Postgres, including the triggers that back them, are
   tests/db/four-eyes.test.ts. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { OffsetClock, SystemClock } from '@/lib/clock'

type Row = Record<string, unknown>
type Responder = (text: string, params: unknown[]) => Row[] | Error | undefined

const h = vi.hoisted(() => ({
  audited: [] as { action: string; meta?: Record<string, unknown> }[],
  executed: [] as { text: string; params: unknown[] }[],
  responders: [] as ((text: string, params: unknown[]) => Record<string, unknown>[] | Error | undefined)[],
  transactions: 0,
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Compliance Officer',
    email: 'compliance@te-staff.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Exchange of AI (staff)',
    role: 'compliance' as string,
    orgType: 'te_staff',
    kybTier: 'T0',
    memberships: [],
    impersonatedBy: null as string | null,
    /* SECURITY-R1 SEC-011: a confirmation inside the last ten minutes (lib/auth/step-up.ts),
       stamped fresh in beforeEach from the wall clock; a case that needs it stale sets it. */
    stepUpAt: null as string | null,
    ip: '203.0.113.9',
  },
}))

class NotSignedIn extends Error {
  constructor() {
    super('not_signed_in')
    this.name = 'NotSignedIn'
  }
}
class NotPermitted extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.name = 'NotPermitted'
    this.code = code
  }
}

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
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
  NotSignedIn,
  NotPermitted,
  requireSession: async () => h.session,
  getSession: async () => h.session,
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
/* SECURITY-R1 SEC-034: the security notices a request or an apply queues, captured instead
   of reaching the outbox (lib/notify/security.ts has its own tests). */
const notices = vi.hoisted(() => [] as Record<string, unknown>[])
vi.mock('@/lib/notify/security', () => ({
  notifySecurity: async (n: Record<string, unknown>) => {
    notices.push(n)
    return { queued: 1, failed: 0 }
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
/* One scripted transaction for every door: `rows()` (lib/auth/access.ts and the compliance
   files both reach it through lib/queries/auth/sql), `tx.execute`, `asStaff` and `asCompliance`. */
vi.mock('@/lib/queries/auth/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/auth/sql')>()
  const dialect = new PgDialect()
  function run(query: Parameters<typeof dialect.sqlToQuery>[0]): Row[] {
    const { sql, params } = dialect.sqlToQuery(query)
    const text = sql.replace(/\s+/g, ' ').trim()
    h.executed.push({ text, params })
    for (const r of h.responders) {
      const out = r(text, params)
      if (out instanceof Error) throw out
      if (out) return out
    }
    return []
  }
  const tx = { execute: async (q: unknown) => run(q as never) }
  return {
    ...actual,
    __tx: tx,
    asStaff: async (_u: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx),
    rows: async (_tx: unknown, q: unknown) => run(q as never),
  }
})
vi.mock('@/lib/queries/compliance/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/compliance/sql')>()
  const auth = (await import('@/lib/queries/auth/sql')) as unknown as { __tx: unknown }
  return {
    ...actual,
    asCompliance: async (_s: unknown, fn: (t: unknown) => Promise<unknown>) => {
      h.transactions++
      return fn(auth.__tx)
    },
  }
})

const ladder = await import('@/lib/actions/compliance/ladder')
const halts = await import('@/lib/actions/compliance/halts')

const KEY = 'idem-key-0001'
const ID = '33333333-3333-4333-8333-333333333333'
const SE = '55555555-5555-4555-8555-555555555555'
const IDLE = { status: 'idle' } as const

const respond = (r: Responder) => h.responders.push(r)
const ran = (prefix: string) => h.executed.filter((e) => e.text.startsWith(prefix))

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.responders.length = 0
  h.transactions = 0
  h.session.role = 'compliance'
  h.session.impersonatedBy = null
  h.session.stepUpAt = new SystemClock().now().toISOString()
  notices.length = 0
})

describe('request is bound to a subject of its kind, and never a payout change', () => {
  const requestLift = (kind: string, subjectRef: string) =>
    ladder.requestLadderLiftAction(IDLE, form({ idempotencyKey: KEY, kind, subjectRef, revalidate: '/compliance/ladder' }))

  it('refuses a malformed subject (`sanction_event:1`, `halt:<uuid>` on the ladder) as `not_found`', async () => {
    expect(await requestLift('lift_suspension', 'sanction_event:1')).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(await requestLift('lift_suspension', `halt:${SE}`)).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(ran('insert into ops.four_eyes_action')).toHaveLength(0)
  })

  it('refuses a kind the page does not own', async () => {
    expect(await requestLift('halt_restore', `halt:${SE}`)).toMatchObject({ status: 'refused', code: 'not_found' })
  })

  it('compliance cannot request a payout change: that is the owner’s, on /settings/payout', async () => {
    const state = await requestLift('payout_destination_change', `payout_account:${SE}`)
    expect(state).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(ran('insert into ops.four_eyes_action')).toHaveLength(0)
  })

  it('"open" means unexecuted: an approved, unapplied request blocks a second one', async () => {
    respond((t) => (t.startsWith('select id from ops.four_eyes_action where kind') ? [{ id: ID }] : undefined))
    expect(await requestLift('lift_suspension', `sanction_event:${SE}`)).toMatchObject({ status: 'refused', code: 'already_decided' })
    const check = ran('select id from ops.four_eyes_action where kind')[0]
    expect(check.text).toContain('executed_at is null')
    expect(check.text).not.toContain('approved_at is null')
  })

  it('opens one request, under a per-subject lock', async () => {
    respond((t) => (t.startsWith('insert into ops.four_eyes_action') ? [{ id: ID }] : undefined))
    expect(await requestLift('lift_suspension', `sanction_event:${SE}`)).toMatchObject({ status: 'ok', code: 'four_eyes_requested', ref: ID })
    expect(ran('select pg_advisory_xact_lock')).toHaveLength(1)
  })
})

describe('an impersonated session requests, approves and applies nothing (08 §6)', () => {
  const OPS = '77777777-7777-4777-8777-777777777777'
  const cases: [string, () => Promise<{ status: string }>, string][] = [
    ['ladder request', () => ladder.requestLadderLiftAction(IDLE, form({ idempotencyKey: KEY, kind: 'lift_suspension', subjectRef: `sanction_event:${SE}`, revalidate: '/compliance/ladder' })), 'compliance.ladder.lift'],
    ['ladder approve and apply', () => ladder.approveAndApplyLadderLiftAction(IDLE, form({ idempotencyKey: KEY, fourEyesActionId: ID })), 'compliance.ladder.lift'],
    ['halt request', () => halts.requestHaltRestoreAction(IDLE, form({ idempotencyKey: KEY, kind: 'halt_restore', subjectRef: `halt:${SE}`, revalidate: '/compliance/halts' })), 'halt.restore'],
    ['halt approve and apply', () => halts.approveAndApplyHaltRestoreAction(IDLE, form({ idempotencyKey: KEY, fourEyesActionId: ID })), 'halt.restore'],
  ]

  it.each(cases)('%s is `impersonation_refused`, audited with the impersonator, and reads nothing', async (_name, run, permission) => {
    h.session.impersonatedBy = OPS
    expect(await run()).toMatchObject({ status: 'refused', code: 'impersonation_refused', detail: permission })
    expect(h.executed).toHaveLength(0)
    expect(h.transactions).toBe(0)
    expect(h.audited).toHaveLength(1)
    expect(h.audited[0].meta).toMatchObject({ outcome: 'refused', reason: 'impersonation_refused', permission, impersonatedBy: OPS })
  })
})

/* SECURITY-R1 SEC-011 / SEC-034 — the confirmation the second pair of eyes needs, and the mail
   the first pair's request sends. */
describe('approve and apply need a confirmation in the last ten minutes (SEC-011)', () => {
  const approveLift = () => ladder.approveAndApplyLadderLiftAction(IDLE, form({ idempotencyKey: KEY, fourEyesActionId: ID }))
  const approveRestore = () => halts.approveAndApplyHaltRestoreAction(IDLE, form({ idempotencyKey: KEY, fourEyesActionId: ID }))

  it.each([
    ['ladder approve and apply', approveLift, 'compliance.ladder.lifted'],
    ['halt approve and apply', approveRestore, 'compliance.halts.restored'],
  ] as const)('%s with no confirmation on file is `step_up_required`, audited, and reads nothing', async (_n, run, action) => {
    h.session.role = 'head_compliance'
    h.session.stepUpAt = null
    expect(await run()).toMatchObject({ status: 'refused', code: 'step_up_required', ref: 'audit-1' })
    expect(h.executed).toHaveLength(0)
    expect(h.transactions).toBe(0)
    expect(h.audited).toEqual([{ action, meta: { outcome: 'refused', reason: 'step_up_required', confirmedBefore: false } }])
  })

  it('a confirmation eleven minutes old is stale: refused, and the row says the session had confirmed before', async () => {
    h.session.stepUpAt = new OffsetClock(new SystemClock(), -11 * 60 * 1000).iso()
    expect(await approveLift()).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(h.audited[0].meta).toEqual({ outcome: 'refused', reason: 'step_up_required', confirmedBefore: true })
  })

  it('a fresh confirmation lets the press through to its own checks (here: no such request)', async () => {
    expect(await approveLift()).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(ran('select kind::text as kind, subject_ref')).toHaveLength(1)
  })

  it('an impersonated session is still `impersonation_refused` first — the permission check runs before the confirmation', async () => {
    h.session.impersonatedBy = '77777777-7777-4777-8777-777777777777'
    h.session.stepUpAt = null
    expect(await approveLift()).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
  })
})

describe('a request tells the people who can approve it (SEC-034)', () => {
  it('a ladder lift request queues `four_eyes_requested` to the holders of compliance.ladder.lift, keyed to its audit row', async () => {
    respond((t) => (t.startsWith('insert into ops.four_eyes_action') ? [{ id: ID }] : undefined))
    const state = await ladder.requestLadderLiftAction(IDLE, form({ idempotencyKey: KEY, kind: 'lift_suspension', subjectRef: `sanction_event:${SE}`, revalidate: '/compliance/ladder' }))
    expect(state).toMatchObject({ status: 'ok', code: 'four_eyes_requested' })
    expect(notices).toEqual([
      {
        event: 'four_eyes_requested',
        tenantId: h.session.organizationId,
        subjectUserId: null,
        actorUserId: h.session.userId,
        auditRowId: 'audit-1',
        meta: { permission: 'compliance.ladder.lift', kind: 'lift_suspension', subjectRef: `sanction_event:${SE}` },
      },
    ])
  })

  it('a halt restore request names halt.restore — the verb its approve action asserts', async () => {
    h.session.role = 'head_compliance'
    respond((t) => (t.startsWith('insert into ops.four_eyes_action') ? [{ id: ID }] : undefined))
    await halts.requestHaltRestoreAction(IDLE, form({ idempotencyKey: KEY, kind: 'halt_restore', subjectRef: `halt:${SE}`, revalidate: '/compliance/halts' }))
    expect(notices).toHaveLength(1)
    expect(notices[0]).toMatchObject({ event: 'four_eyes_requested', meta: { permission: 'halt.restore', kind: 'halt_restore', subjectRef: `halt:${SE}` } })
  })

  it('a refused request tells nobody', async () => {
    respond((t) => (t.startsWith('select id from ops.four_eyes_action where kind') ? [{ id: ID }] : undefined))
    await ladder.requestLadderLiftAction(IDLE, form({ idempotencyKey: KEY, kind: 'lift_suspension', subjectRef: `sanction_event:${SE}`, revalidate: '/compliance/ladder' }))
    expect(notices).toEqual([])
  })
})
