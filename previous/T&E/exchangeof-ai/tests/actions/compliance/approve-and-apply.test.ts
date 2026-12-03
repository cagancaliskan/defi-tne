/* "Approve and apply" — one press, one transaction (W5-S; w5-staff-lists.md §3.4, §9.3, §11.2,
   W5-14). lib/actions/compliance/four-eyes.ts `approveAndApplyHandler`, bound per kind by
   halts.ts (`halt_restore`), ladder.ts and appeals.ts (`lift_suspension`), through `guarded()`
   with the database replaced by a scripted transaction — the technique
   tests/actions/compliance/four-eyes.test.ts uses.

   What each case pins:
     · refused, and nothing signed or changed: the requester, the revenue owner of the line, a
       stale confirmation, a request already executed, a request RETURNED (0912), another kind's
       request;
     · on success: ONE transaction — lock the request, sign it, change its subject, spend the
       approval, in that order — and TWO audit rows from the handler:
       `compliance.four_eyes.approved`, then the effect's own (`compliance.halts.restored`,
       `compliance.ladder.lifted`);
     · the subject comes from the request row, never from the form;
     · a request approved under the old two-step flow and never applied is applied, not signed
       again, and its approver is judged again at use.
   The database side (0912's CHECKs and trigger, the real SQL) is tests/db/four-eyes-return.test.ts. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SystemClock } from '@/lib/clock'

type Row = Record<string, unknown>
type Responder = (text: string, params: unknown[]) => Row[] | Error | undefined

const h = vi.hoisted(() => ({
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  executed: [] as { text: string; params: unknown[] }[],
  responders: [] as ((text: string, params: unknown[]) => Record<string, unknown>[] | Error | undefined)[],
  transactions: 0,
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Head of Compliance',
    email: 'head@te-staff.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Exchange of AI (staff)',
    role: 'head_compliance' as string,
    orgType: 'te_staff',
    kybTier: 'T0',
    memberships: [],
    impersonatedBy: null as string | null,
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
  writeAudit: async (i: { action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, resource: i.resource, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/notify/security', () => ({ notifySecurity: async () => ({ queued: 0, failed: 0 }) }))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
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

const halts = await import('@/lib/actions/compliance/halts')
const ladder = await import('@/lib/actions/compliance/ladder')
const appeals = await import('@/lib/actions/compliance/appeals')

const KEY = 'idem-key-0001'
const ID = '33333333-3333-4333-8333-333333333333'
const HALT = '44444444-4444-4444-8444-444444444444'
const SE = '55555555-5555-4555-8555-555555555555'
const OTHER = '66666666-6666-4666-8666-666666666666'
const EARLIER = '77777777-7777-4777-8777-777777777777'
const TENANT = '88888888-8888-4888-8888-888888888888'
const IDLE = { status: 'idle' } as const
const WHEN = '2026-09-14 09:00:00+00'

const respond = (r: Responder) => h.responders.push(r)
const ran = (prefix: string) => h.executed.filter((e) => e.text.startsWith(prefix))
const texts = () => h.executed.map((e) => e.text)

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

const LOCK = 'select kind::text as kind, subject_ref, requested_by::text as requested_by, approved_by::text as approved_by'
const SIGN = 'update ops.four_eyes_action set approved_by'
const SPEND = 'update ops.four_eyes_action set executed_at'
const RESTORE = 'update ops.halt set restored_at'
const LIFT = 'update compliance.sanction_event'

type Req = { kind: string; subject_ref: string; requested_by: string; approved_by: string | null; approved_at: string | null; executed_at: string | null; returned_at: string | null }
const haltRequest: Req = { kind: 'halt_restore', subject_ref: `halt:${HALT}`, requested_by: OTHER, approved_by: null, approved_at: null, executed_at: null, returned_at: null }
const liftRequest: Req = { ...haltRequest, kind: 'lift_suspension', subject_ref: `sanction_event:${SE}` }

function request(row: Req | null) {
  respond((t) => (t.startsWith(LOCK) ? (row ? [row as unknown as Row] : []) : undefined))
}
/** The revenue-owner tag read: `hit` for the user ids listed. */
function tagged(...users: string[]) {
  respond((t, p) => (t.startsWith('select exists (select 1 from core.staff_tag') ? [{ hit: users.includes(String(p[0])) }] : undefined))
}
function succeeds() {
  respond((t) => (t.startsWith(SIGN) ? [{ id: ID }] : undefined))
  respond((t) => (t.startsWith(SPEND) ? [{ id: ID }] : undefined))
  respond((t) => (t.startsWith(RESTORE) ? [{ id: HALT }] : undefined))
  respond((t) => (t.startsWith(LIFT) ? [{ tenant_id: TENANT }] : undefined))
}

const restore = (extra: Record<string, string> = {}) => halts.approveAndApplyHaltRestoreAction(IDLE, form({ idempotencyKey: KEY, fourEyesActionId: ID, ...extra }))
const liftOnLadder = () => ladder.approveAndApplyLadderLiftAction(IDLE, form({ idempotencyKey: KEY, fourEyesActionId: ID }))
const liftOnAppeal = () => appeals.approveAndApplyAppealLiftAction(IDLE, form({ idempotencyKey: KEY, fourEyesActionId: ID }))

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.responders.length = 0
  h.transactions = 0
  h.session.role = 'head_compliance'
  h.session.impersonatedBy = null
  h.session.stepUpAt = new SystemClock().now().toISOString()
})

describe('approve and apply: one transaction, in order, two audit rows', () => {
  it('a halt restore: lock, sign, restore the halt the REQUEST names, spend — then approved, restored', async () => {
    request(haltRequest)
    tagged()
    succeeds()
    expect(await restore()).toMatchObject({ status: 'ok', code: 'halt_restored' })
    expect(h.transactions).toBe(1)
    const t = texts()
    const iLock = t.findIndex((x) => x.startsWith(LOCK))
    const iSign = t.findIndex((x) => x.startsWith(SIGN))
    const iRestore = t.findIndex((x) => x.startsWith(RESTORE))
    const iSpend = t.findIndex((x) => x.startsWith(SPEND))
    expect(iLock).toBeGreaterThanOrEqual(0)
    expect(iSign).toBeGreaterThan(iLock)
    expect(iRestore).toBeGreaterThan(iSign)
    expect(iSpend).toBeGreaterThan(iRestore)
    expect(t[iLock]).toContain('for update')
    expect(t[iSign]).toContain('approved_at is null and executed_at is null and returned_at is null')
    // The halt restored is the request's subject, bound to this approval.
    expect(ran(RESTORE)[0].params).toEqual([ID, HALT])
    expect(h.audited.slice(0, 2)).toEqual([
      { action: 'compliance.four_eyes.approved', resource: `four_eyes_action:${ID}`, meta: { kind: 'halt_restore' } },
      { action: 'compliance.halts.restored', resource: `halt:${HALT}`, meta: { fourEyesActionId: ID } },
    ])
  })

  it('a ladder lift and an appeal lift: the same effect on the ladder step the request names', async () => {
    for (const run of [liftOnLadder, liftOnAppeal]) {
      h.audited.length = 0
      h.executed.length = 0
      h.responders.length = 0
      h.transactions = 0
      request(liftRequest)
      tagged()
      succeeds()
      expect(await run()).toMatchObject({ status: 'ok', code: 'ladder_step_lifted' })
      expect(h.transactions).toBe(1)
      expect(ran(LIFT)[0].params).toEqual([ID, SE])
      expect(ran(LIFT)[0].text).toContain('lifted_at is null')
      expect(h.audited.slice(0, 2).map((a) => a.action)).toEqual(['compliance.four_eyes.approved', 'compliance.ladder.lifted'])
      expect(h.audited[1]).toMatchObject({ resource: `sanction_event:${SE}`, meta: { tenantId: TENANT, fourEyesActionId: ID } })
    }
  })

  it('nothing posted names the subject: a haltId in the form is ignored', async () => {
    request(haltRequest)
    tagged()
    succeeds()
    await restore({ haltId: OTHER })
    expect(ran(RESTORE)[0].params).toEqual([ID, HALT])
  })
})

describe('approve and apply: the refusals, each before anything is signed', () => {
  const nothingChanged = () => {
    expect(ran(SIGN)).toHaveLength(0)
    expect(ran(RESTORE)).toHaveLength(0)
    expect(ran(SPEND)).toHaveLength(0)
  }

  it('the requester: `four_eyes_same_person`', async () => {
    request({ ...haltRequest, requested_by: h.session.userId })
    expect(await restore()).toMatchObject({ status: 'refused', code: 'four_eyes_same_person' })
    nothingChanged()
  })

  it('the revenue owner of the line: `four_eyes_revenue_owner`, the desk line\'s tag', async () => {
    request(haltRequest)
    tagged(h.session.userId)
    expect(await restore()).toMatchObject({ status: 'refused', code: 'four_eyes_revenue_owner' })
    expect(ran('select exists (select 1 from core.staff_tag')[0].params).toContain('revenue_owner:desk')
    nothingChanged()
  })

  it('a stale confirmation: `step_up_required`, audited, and nothing is read', async () => {
    h.session.stepUpAt = null
    expect(await restore()).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(h.executed).toHaveLength(0)
    expect(h.audited).toEqual([{ action: 'compliance.halts.restored', resource: undefined, meta: { outcome: 'refused', reason: 'step_up_required', confirmedBefore: false } }])
  })

  it('an executed request: `four_eyes_already_executed`', async () => {
    request({ ...haltRequest, approved_by: EARLIER, approved_at: WHEN, executed_at: WHEN })
    expect(await restore()).toMatchObject({ status: 'refused', code: 'four_eyes_already_executed' })
    nothingChanged()
  })

  it('a returned request (0912): `already_decided`', async () => {
    request({ ...haltRequest, returned_at: WHEN })
    expect(await restore()).toMatchObject({ status: 'refused', code: 'already_decided' })
    nothingChanged()
  })

  it('another kind\'s request, or none: `not_found`', async () => {
    request(liftRequest)
    expect(await restore()).toMatchObject({ status: 'refused', code: 'not_found' })
    h.responders.length = 0
    request(null)
    expect(await restore()).toMatchObject({ status: 'refused', code: 'not_found' })
    nothingChanged()
  })

  it('a second press racing the first: the signature finds nothing to sign — `already_decided`, nothing restored', async () => {
    request(haltRequest)
    tagged()
    // SIGN answers nothing: the other press signed between this lock and this write.
    expect(await restore()).toMatchObject({ status: 'refused', code: 'already_decided' })
    expect(ran(RESTORE)).toHaveLength(0)
    expect(ran(SPEND)).toHaveLength(0)
  })

  it('a halt already restored: the effect refuses, and the approval is not spent', async () => {
    request(haltRequest)
    tagged()
    respond((t) => (t.startsWith(SIGN) ? [{ id: ID }] : undefined))
    expect(await restore()).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(ran(SPEND)).toHaveLength(0)
  })

  it('an officer holding halt.restore but not the ladder verb cannot lift', async () => {
    h.session.role = 'officer_ceo'
    expect(await liftOnLadder()).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.executed).toHaveLength(0)
  })
})

describe('a request approved under the two-step flow and never applied', () => {
  const approvedEarlier: Req = { ...haltRequest, approved_by: EARLIER, approved_at: WHEN }

  it('is applied, not signed again: one audit row, the effect\'s', async () => {
    request(approvedEarlier)
    tagged()
    succeeds()
    expect(await restore()).toMatchObject({ status: 'ok', code: 'halt_restored' })
    expect(ran(SIGN)).toHaveLength(0)
    expect(ran(RESTORE)).toHaveLength(1)
    expect(ran(SPEND)).toHaveLength(1)
    expect(h.audited[0]).toMatchObject({ action: 'compliance.halts.restored', resource: `halt:${HALT}` })
    expect(h.audited.filter((a) => a.action === 'compliance.four_eyes.approved')).toHaveLength(0)
  })

  it('its approver is judged again at use: a revenue owner\'s signature does not count', async () => {
    request(approvedEarlier)
    tagged(EARLIER)
    expect(await restore()).toMatchObject({ status: 'refused', code: 'four_eyes_revenue_owner' })
    expect(ran(RESTORE)).toHaveLength(0)
  })

  it('the requester still may not press it', async () => {
    request({ ...approvedEarlier, requested_by: h.session.userId })
    expect(await restore()).toMatchObject({ status: 'refused', code: 'four_eyes_same_person' })
    expect(ran(RESTORE)).toHaveLength(0)
  })
})

describe('an impersonated session approves and applies nothing', () => {
  it.each([
    ['halt', () => restore(), 'halt.restore'],
    ['ladder', () => liftOnLadder(), 'compliance.ladder.lift'],
    ['appeal', () => liftOnAppeal(), 'compliance.ladder.lift'],
  ] as const)('%s: `impersonation_refused`, before any read', async (_n, run, permission) => {
    h.session.impersonatedBy = EARLIER
    expect(await run()).toMatchObject({ status: 'refused', code: 'impersonation_refused', detail: permission })
    expect(h.executed).toHaveLength(0)
    expect(h.transactions).toBe(0)
  })
})
