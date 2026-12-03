/* `lib/actions/compliance/appeals.ts` — 08 §3.5/§6. Wave-3 fix for P5-H#1/P5-H-DE1: the
   database's own `sanction_lift_needs_four_eyes` CHECK (0009) refuses `lifted_at` without a
   `lift_four_eyes_id` — so overturning an appeal must never write `lifted_at` as a side
   effect of one officer's decision. It is written only once `requireFourEyes(
   'lift_suspension', 'sanction_event:<id>')` returns an approved, distinct, non-revenue-
   owning verdict — requested through `requestAppealLiftAction` and approved by a second person
   (`approveAndApplyAppealLiftAction`, which lifts the step in the same press — the same
   `lift_suspension` kind `/compliance/ladder`'s own lift flow uses).

   The database side of the guarantee (the real CHECK, the real `requireFourEyes` SQL) is
   exercised against Postgres in `tests/db/compliance.test.ts`; this file is the action
   logic — every branch `decideAppealAction` can take given a verdict, scripted the same way
   `tests/actions/index/actions.test.ts` scripts its four-eyes `restore` action. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SystemClock } from '@/lib/clock'

type Row = Record<string, unknown>
type Responder = (text: string, params: unknown[]) => Row[] | Error | undefined
type FourEyesVerdict = { ok: true; actionId: string } | { ok: false; reason: 'not_requested' | 'same_person' | 'revenue_owner' | 'not_approved' | 'unavailable' | 'already_executed' }

const h = vi.hoisted(() => ({
  audited: [] as { action: string; meta?: Record<string, unknown> }[],
  executed: [] as string[],
  responders: [] as Responder[],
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
    impersonatedBy: null,
    /* SECURITY-R1 SEC-011: a confirmation inside the last ten minutes (lib/auth/step-up.ts),
       stamped fresh in beforeEach from the wall clock; a case that needs it stale sets it. */
    stepUpAt: null as string | null,
    ip: '203.0.113.9',
  },
  fourEyes: { ok: true, actionId: '33333333-3333-4333-8333-333333333333' } as FourEyesVerdict,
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
// `@/lib/queries/auth/sql` (transitively imported by both mocks below, via `importOriginal`
// so their real, pure exports — `assert`, the SQL helpers' types — stay real) pulls in
// `@/lib/db/client`, which opens a real Postgres pool at module top level. Faked the same
// way `tests/actions/index/actions.test.ts` fakes it, so no test file needs a live database.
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
// `requireFourEyes`'s own SQL (the distinct-approver / not-revenue-owner check) is real
// production code exercised against Postgres in tests/db/compliance.test.ts; here it is a
// scripted verdict so every branch of `decideAppealAction`'s handling of it is covered
// without re-deriving the SQL. `assert`/`can`/`permissionsOf` stay real — permission
// checking is pure and worth exercising as written.
vi.mock('@/lib/auth/access', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/access')>()
  return { ...actual, requireFourEyes: async () => h.fourEyes }
})
vi.mock('@/lib/queries/compliance/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/compliance/sql')>()
  const dialect = new PgDialect()
  function run(query: Parameters<typeof dialect.sqlToQuery>[0]): Row[] {
    const { sql, params } = dialect.sqlToQuery(query)
    const text = sql.replace(/\s+/g, ' ').trim()
    h.executed.push(text)
    for (const r of h.responders) {
      const out = r(text, params)
      if (out instanceof Error) throw out
      if (out) return out
    }
    return []
  }
  return {
    ...actual,
    asCompliance: async (_session: unknown, fn: (tx: { execute: (q: unknown) => Promise<Row[]> }) => Promise<unknown>) =>
      fn({ execute: async (q) => run(q as never) }),
    rows: async (_tx: unknown, q: unknown) => run(q as never),
  }
})

const appealsModule = await import('@/lib/actions/compliance/appeals')

const KEY = 'idem-key-0001'
const APPEAL_ID = '44444444-4444-4444-8444-444444444444'
const SANCTION_EVENT = '55555555-5555-4555-8555-555555555555'
const FOUR_EYES_ID = '33333333-3333-4333-8333-333333333333'

const IDLE = { status: 'idle' } as const
const respond = (r: Responder) => h.responders.push(r)

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

function appealLookupResponder(row: { decision: string | null; sanction_event_id: string } | null) {
  respond((t) => (t.startsWith('select decision, sanction_event_id from compliance.appeal') ? (row ? [row] : []) : undefined))
}

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.responders.length = 0
  h.session.role = 'compliance'
  h.fourEyes = { ok: true, actionId: FOUR_EYES_ID }
  h.session.stepUpAt = new SystemClock().now().toISOString()
  notices.length = 0
})

describe('decideAppealAction — overturned requires an approved four-eyes lift verdict (08 §3.5/§6)', () => {
  const decide = (decision: 'upheld' | 'overturned') =>
    appealsModule.decideAppealAction(IDLE, form({ idempotencyKey: KEY, appealId: APPEAL_ID, decision }))

  it('publishes the restoration and lifts the sanction once the verdict is approved, distinct, non-revenue-owning', async () => {
    appealLookupResponder({ decision: null, sanction_event_id: SANCTION_EVENT })
    // Wave 0 (24 Sep 2026): the approval is CONSUMED in the decide transaction — the stamp
    // returns the row it stamped, or the approval was already used.
    respond((t) => (t.startsWith('update ops.four_eyes_action set executed_at') ? [{ id: FOUR_EYES_ID }] : undefined))
    const state = await decide('overturned')
    expect(state).toMatchObject({ status: 'ok', code: 'appeal_overturned' })
    expect(h.executed.some((t) => t.startsWith('update compliance.appeal') && t.includes('restored_at'))).toBe(true)
    expect(h.executed.some((t) => t.startsWith('update compliance.sanction_event') && t.includes('lift_four_eyes_id') && t.includes('lifted_at'))).toBe(true)
    expect(h.executed.some((t) => t.startsWith('update ops.four_eyes_action') && t.includes('executed_at'))).toBe(true)
  })

  it('refuses `four_eyes_already_executed` when the approval was used before this decision (Wave 0)', async () => {
    appealLookupResponder({ decision: null, sanction_event_id: SANCTION_EVENT })
    h.fourEyes = { ok: false, reason: 'already_executed' }
    expect(await decide('overturned')).toMatchObject({ status: 'refused', code: 'four_eyes_already_executed' })
    expect(h.executed.some((t) => t.startsWith('update compliance.appeal'))).toBe(false)
  })

  it('an already-lifted sanction needs no approval: the overturn publishes and consumes nothing (Wave 0)', async () => {
    appealLookupResponder({ decision: null, sanction_event_id: SANCTION_EVENT })
    respond((t) => (t.startsWith('select lifted_at from compliance.sanction_event') ? [{ lifted_at: '2026-09-13 09:00:00+00' }] : undefined))
    h.fourEyes = { ok: false, reason: 'not_requested' }
    expect(await decide('overturned')).toMatchObject({ status: 'ok', code: 'appeal_overturned' })
    expect(h.executed.some((t) => t.startsWith('update ops.four_eyes_action'))).toBe(false)
    expect(h.executed.some((t) => t.startsWith('update compliance.sanction_event'))).toBe(false)
  })

  it('refuses `four_eyes_required` — and never publishes the decision — when no lift verdict exists yet', async () => {
    appealLookupResponder({ decision: null, sanction_event_id: SANCTION_EVENT })
    h.fourEyes = { ok: false, reason: 'not_requested' }
    const state = await decide('overturned')
    expect(state).toMatchObject({ status: 'refused', code: 'four_eyes_required' })
    expect(h.executed.some((t) => t.startsWith('update compliance.appeal'))).toBe(false)
    expect(h.executed.some((t) => t.startsWith('update compliance.sanction_event'))).toBe(false)
  })

  it('refuses `four_eyes_required` when a request exists but is not yet approved', async () => {
    appealLookupResponder({ decision: null, sanction_event_id: SANCTION_EVENT })
    h.fourEyes = { ok: false, reason: 'not_approved' }
    expect(await decide('overturned')).toMatchObject({ status: 'refused', code: 'four_eyes_required' })
  })

  it('refuses `four_eyes_same_person` — the approver may not be the requester', async () => {
    appealLookupResponder({ decision: null, sanction_event_id: SANCTION_EVENT })
    h.fourEyes = { ok: false, reason: 'same_person' }
    expect(await decide('overturned')).toMatchObject({ status: 'refused', code: 'four_eyes_same_person' })
  })

  it('refuses `four_eyes_revenue_owner` — the approver may not carry the revenue-owner tag', async () => {
    appealLookupResponder({ decision: null, sanction_event_id: SANCTION_EVENT })
    h.fourEyes = { ok: false, reason: 'revenue_owner' }
    expect(await decide('overturned')).toMatchObject({ status: 'refused', code: 'four_eyes_revenue_owner' })
  })

  it('upholding never consults the four-eyes gate at all', async () => {
    appealLookupResponder({ decision: null, sanction_event_id: SANCTION_EVENT })
    h.fourEyes = { ok: false, reason: 'not_requested' }
    const state = await decide('upheld')
    expect(state).toMatchObject({ status: 'ok', code: 'appeal_upheld' })
    expect(h.executed.some((t) => t.startsWith('update compliance.sanction_event'))).toBe(false)
  })

  it('refuses a second decision on an already-decided appeal', async () => {
    appealLookupResponder({ decision: 'upheld', sanction_event_id: SANCTION_EVENT })
    expect(await decide('overturned')).toMatchObject({ status: 'refused', code: 'appeal_already_decided' })
  })

  it('refuses `not_found` for an appeal id that does not exist', async () => {
    appealLookupResponder(null)
    expect(await decide('overturned')).toMatchObject({ status: 'refused', code: 'not_found' })
  })

  it('refuses a customer seat with `permission_denied`, audited', async () => {
    h.session.role = 'owner'
    appealLookupResponder({ decision: null, sanction_event_id: SANCTION_EVENT })
    const state = await decide('overturned')
    expect(state).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.audited.at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'permission_denied' })
  })
})

describe('requestAppealLiftAction / approveAndApplyAppealLiftAction — the same lift_suspension four-eyes request the ladder page uses', () => {
  const subjectRef = `sanction_event:${SANCTION_EVENT}`

  it('opens a lift_suspension request for the appeal\'s sanction event', async () => {
    respond((t) => (t.startsWith('select id from ops.four_eyes_action where kind') ? [] : undefined))
    respond((t) => (t.startsWith('insert into ops.four_eyes_action') ? [{ id: FOUR_EYES_ID }] : undefined))
    const state = await appealsModule.requestAppealLiftAction(
      IDLE,
      form({ idempotencyKey: KEY, kind: 'lift_suspension', subjectRef, revalidate: '/compliance/ladder/appeals' }),
    )
    expect(state).toMatchObject({ status: 'ok', code: 'four_eyes_requested', ref: FOUR_EYES_ID })
  })

  it('refuses a second open request for the same subject', async () => {
    respond((t) => (t.startsWith('select id from ops.four_eyes_action where kind') ? [{ id: 'existing' }] : undefined))
    const state = await appealsModule.requestAppealLiftAction(
      IDLE,
      form({ idempotencyKey: KEY, kind: 'lift_suspension', subjectRef, revalidate: '/compliance/ladder/appeals' }),
    )
    expect(state).toMatchObject({ status: 'refused', code: 'already_decided' })
  })

  // The second person's one press (W5-S; the separate approve export is deleted, debt register
  // #63): the request is locked and read for its KIND and requester before anything is signed.
  // The whole one-press path is tests/actions/compliance/approve-and-apply.test.ts.
  const LOCK = 'select kind::text as kind, subject_ref, requested_by::text as requested_by'
  const lock = (kind: string, requestedBy: string) =>
    respond((t) => (t.startsWith(LOCK) ? [{ kind, subject_ref: subjectRef, requested_by: requestedBy, approved_by: null, approved_at: null, executed_at: null, returned_at: null }] : undefined))

  it('refuses the requester approving their own request', async () => {
    lock('lift_suspension', h.session.userId)
    const state = await appealsModule.approveAndApplyAppealLiftAction(IDLE, form({ idempotencyKey: KEY, fourEyesActionId: FOUR_EYES_ID }))
    expect(state).toMatchObject({ status: 'refused', code: 'four_eyes_same_person' })
    expect(h.executed.some((t) => t.startsWith('update compliance.sanction_event'))).toBe(false)
  })

  it('refuses a row of another kind posted to this page as `not_found` (Wave 0)', async () => {
    lock('halt_restore', 'some-other-user')
    const state = await appealsModule.approveAndApplyAppealLiftAction(IDLE, form({ idempotencyKey: KEY, fourEyesActionId: FOUR_EYES_ID }))
    expect(state).toMatchObject({ status: 'refused', code: 'not_found' })
  })
})

/* SECURITY-R1 SEC-053 — the appeal belongs to the ladder step's own organisation; one per step. */
describe('fileAppealAction — the tenant is the sanction event’s, and a step is appealed once (SEC-053)', () => {
  const EVENT_TENANT = '66666666-6666-4666-8666-666666666666'
  const OTHER_TENANT = '77777777-7777-4777-8777-777777777777'
  const file = (extra: Record<string, string> = {}) => appealsModule.fileAppealAction(IDLE, form({ idempotencyKey: KEY, sanctionEventId: SANCTION_EVENT, ...extra }))
  const event = (tenant: string | null) =>
    respond((t) => (t.startsWith('select tenant_id::text as tenant_id from compliance.sanction_event') ? (tenant ? [{ tenant_id: tenant }] : []) : undefined))

  it('files under the sanction event’s tenant — no posted tenant needed, and none trusted', async () => {
    event(EVENT_TENANT)
    respond((t, params) => (t.startsWith('insert into compliance.appeal') ? (params[0] === EVENT_TENANT ? [{ id: APPEAL_ID }] : Error('wrong tenant')) : undefined))
    expect(await file()).toMatchObject({ status: 'ok', code: 'appeal_filed', ref: APPEAL_ID })
    expect(h.executed.find((t) => t.startsWith('insert into compliance.appeal'))).toContain('on conflict (sanction_event_id) do nothing')
    expect(h.audited.find((a) => a.action === 'compliance.appeals.filed')?.meta).toMatchObject({ sanctionEventId: SANCTION_EVENT, tenantId: EVENT_TENANT })
  })

  it('a posted tenant that is not the event’s is `not_found`, and nothing is inserted', async () => {
    event(EVENT_TENANT)
    expect(await file({ tenantId: OTHER_TENANT })).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(h.executed.filter((t) => t.startsWith('insert into compliance.appeal'))).toHaveLength(0)
  })

  it('an unknown sanction event is `not_found`', async () => {
    event(null)
    expect(await file()).toMatchObject({ status: 'refused', code: 'not_found' })
  })

  it('a step already appealed (the unique index answers nothing) is `already_decided`, audited', async () => {
    event(EVENT_TENANT)
    expect(await file({ tenantId: EVENT_TENANT })).toMatchObject({ status: 'refused', code: 'already_decided' })
    expect(h.audited.at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'already_decided' })
  })
})

/* SECURITY-R1 SEC-011 — overturning spends the lift approval, so it is a confirmed act; upholding is not. */
describe('decideAppealAction — overturning needs a confirmation in the last ten minutes (SEC-011)', () => {
  const decide = (decision: 'upheld' | 'overturned') =>
    appealsModule.decideAppealAction(IDLE, form({ idempotencyKey: KEY, appealId: APPEAL_ID, decision }))

  it('overturn without a confirmation is `step_up_required`, audited, and reads nothing', async () => {
    h.session.stepUpAt = null
    expect(await decide('overturned')).toMatchObject({ status: 'refused', code: 'step_up_required', ref: 'audit-1' })
    expect(h.executed).toHaveLength(0)
    expect(h.audited).toEqual([{ action: 'compliance.appeals.decided', meta: { outcome: 'refused', reason: 'step_up_required', confirmedBefore: false } }])
  })

  it('upholding needs none — it lifts nothing', async () => {
    h.session.stepUpAt = null
    appealLookupResponder({ decision: null, sanction_event_id: SANCTION_EVENT })
    expect(await decide('upheld')).toMatchObject({ status: 'ok', code: 'appeal_upheld' })
  })
})
