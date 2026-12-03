/* The two-person "refund now" (Round 4 · Part 3 · Stage A, lane L3a; 03 §5, Invariant 2; founder F7; migration 0614)
   — lib/actions/compliance/refund-now.ts through `guarded()` with the database replaced by a scripted transaction (the
   technique of tests/actions/compliance/approve-and-apply.test.ts) and the transfers core replaced by spies.

   What each case pins:
     · the request: the subject is `slice:<uuid>` and nothing else; the kind is `refund_now`; the verb is
       `compliance.payout.approve`;
     · approve and apply: ONE compliance transaction — lock, sign, the refund INTENT written through
       `refundNowInTx` with the slice the REQUEST names, spend — then `compliance.four_eyes.approved` and
       `compliance.refund.now` audited, and only AFTER the transaction the processor asked (`settleRefundNow`), whose
       answer is the action's code (`refunded` / `refund_pending`);
     · a collection the clock did not leave for a person refuses `refund_not_due` before anything is signed; the
       requester and a wrong-kind request refuse as every two-person check does, and the processor is never asked.
   The database side (the real refund on a clone, the halt left in force) is tests/db/transfers-money.test.ts. */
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
  /** The transfers core, as spies: what `refundNowInTx` answers and when `settleRefundNow` was asked. */
  core: {
    asked: [] as { sliceId: string; inTransaction: boolean }[],
    answer: null as null | Record<string, unknown>,
    settled: [] as { opId: string; transactionsAtCall: number }[],
    settleAnswer: { refunded: true, amount: '60.000000' },
  },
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
  inTransaction: false,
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
      h.inTransaction = true
      try {
        return await fn(auth.__tx)
      } finally {
        h.inTransaction = false
      }
    },
  }
})
vi.mock('@/lib/actions/transfers/core/refund-clock', () => ({
  refundNowInTx: async (_tx: unknown, sliceId: string) => {
    h.core.asked.push({ sliceId, inTransaction: h.inTransaction })
    return h.core.answer ?? { ok: false, code: 'refund_not_due' }
  },
  settleRefundNow: async (opId: string) => {
    h.core.settled.push({ opId, transactionsAtCall: h.transactions })
    if (h.inTransaction) throw new Error('the processor was asked inside the approval transaction')
    return h.core.settleAnswer
  },
}))

const refundNow = await import('@/lib/actions/compliance/refund-now')

const KEY = 'idem-key-0001'
const ID = '33333333-3333-4333-8333-333333333333'
const SLICE = '44444444-4444-4444-8444-444444444444'
const SETTLEMENT = '55555555-5555-4555-8555-555555555555'
const OTHER = '66666666-6666-4666-8666-666666666666'
const SELLER = '88888888-8888-4888-8888-888888888888'
const OP = '99999999-9999-4999-8999-999999999999'
const IDLE = { status: 'idle' } as const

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
const OPEN = 'select id from ops.four_eyes_action where kind ='
const INSERT = 'insert into ops.four_eyes_action'

type Req = { kind: string; subject_ref: string; requested_by: string; approved_by: string | null; approved_at: string | null; executed_at: string | null; returned_at: string | null }
const refundRequest: Req = { kind: 'refund_now', subject_ref: `slice:${SLICE}`, requested_by: OTHER, approved_by: null, approved_at: null, executed_at: null, returned_at: null }

function request(row: Req | null) {
  respond((t) => (t.startsWith(LOCK) ? (row ? [row as unknown as Row] : []) : undefined))
}
function tagged(...users: string[]) {
  respond((t, p) => (t.startsWith('select exists (select 1 from core.staff_tag') ? [{ hit: users.includes(String(p[0])) }] : undefined))
}
function signs() {
  respond((t) => (t.startsWith(SIGN) ? [{ id: ID }] : undefined))
  respond((t) => (t.startsWith(SPEND) ? [{ id: ID }] : undefined))
}
const asked = { ok: true, sliceId: SLICE, settlementId: SETTLEMENT, sellerTenantId: SELLER, opId: OP, amount: '60.000000', currency: 'USD' }

const approve = () => refundNow.approveAndApplyRefundNowAction(IDLE, form({ idempotencyKey: KEY, fourEyesActionId: ID }))
const ask = (subjectRef: string, kind = 'refund_now') =>
  refundNow.requestRefundNowAction(IDLE, form({ idempotencyKey: KEY, kind, subjectRef, note: 'day 28 under the seller halt', revalidate: '/compliance' }))

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.responders.length = 0
  h.transactions = 0
  h.inTransaction = false
  h.core.asked.length = 0
  h.core.settled.length = 0
  h.core.answer = null
  h.core.settleAnswer = { refunded: true, amount: '60.000000' }
  h.session.role = 'head_compliance'
  h.session.impersonatedBy = null
  h.session.stepUpAt = new SystemClock().now().toISOString()
})

describe('the request: one open request per slice, the subject a slice', () => {
  it('opens a refund_now request for `slice:<uuid>` and audits it', async () => {
    respond((t) => (t.startsWith(INSERT) ? [{ id: ID }] : undefined))
    expect(await ask(`slice:${SLICE}`)).toMatchObject({ status: 'ok', code: 'four_eyes_requested', ref: ID })
    expect(ran(OPEN)).toHaveLength(1)
    expect(ran(INSERT)[0].params.slice(0, 2)).toEqual(['refund_now', `slice:${SLICE}`])
    expect(h.audited.find((a) => a.action === 'compliance.four_eyes.requested')).toMatchObject({ meta: { kind: 'refund_now', subjectRef: `slice:${SLICE}` } })
  })

  it('refuses a subject that is not a slice, and another kind posted to this page', async () => {
    expect(await ask(`settlement:${SETTLEMENT}`)).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(await ask(`slice:${SLICE}`, 'halt_restore')).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(ran(INSERT)).toHaveLength(0)
  })

  it('refuses when a request is already open for the slice', async () => {
    respond((t) => (t.startsWith(OPEN) ? [{ id: OTHER }] : undefined))
    expect(await ask(`slice:${SLICE}`)).toMatchObject({ status: 'refused', code: 'already_decided' })
    expect(ran(INSERT)).toHaveLength(0)
  })

  it('needs compliance.payout.approve', async () => {
    h.session.role = 'desk'
    expect(await ask(`slice:${SLICE}`)).toMatchObject({ status: 'refused', code: 'permission_denied' })
  })
})

describe('approve and apply: the intent inside the approval, the processor after it', () => {
  it('lock, sign, the intent for the slice the REQUEST names, spend; then two audit rows; then the processor', async () => {
    request(refundRequest)
    tagged()
    signs()
    h.core.answer = asked
    expect(await approve()).toMatchObject({ status: 'ok', code: 'refunded' })
    expect(h.transactions).toBe(1)
    const t = texts()
    const iLock = t.findIndex((x) => x.startsWith(LOCK))
    const iSign = t.findIndex((x) => x.startsWith(SIGN))
    const iSpend = t.findIndex((x) => x.startsWith(SPEND))
    expect(iLock).toBeGreaterThanOrEqual(0)
    expect(iSign).toBeGreaterThan(iLock)
    expect(iSpend).toBeGreaterThan(iSign)
    // The intent was written inside the approval's transaction, for the request's subject.
    expect(h.core.asked).toEqual([{ sliceId: SLICE, inTransaction: true }])
    expect(h.audited.slice(0, 2)).toEqual([
      { action: 'compliance.four_eyes.approved', resource: `four_eyes_action:${ID}`, meta: { kind: 'refund_now' } },
      {
        action: 'compliance.refund.now',
        resource: `slice:${SLICE}`,
        meta: { tenantId: SELLER, settlementId: SETTLEMENT, amount: '60.000000', currency: 'USD', operationId: OP, reason: 'expired', fourEyesActionId: ID },
      },
    ])
    // The processor was asked once, after the transaction, by the intent's id.
    expect(h.core.settled).toEqual([{ opId: OP, transactionsAtCall: 1 }])
  })

  it('an unanswered processor leaves the refund pending (processor_sync finishes it)', async () => {
    request(refundRequest)
    tagged()
    signs()
    h.core.answer = asked
    h.core.settleAnswer = { refunded: false, amount: '60.000000' }
    expect(await approve()).toMatchObject({ status: 'ok', code: 'refund_pending' })
    expect(h.core.settled).toHaveLength(1)
  })

  it('a collection already given back needs no processor call', async () => {
    request(refundRequest)
    tagged()
    signs()
    h.core.answer = { ...asked, opId: null }
    expect(await approve()).toMatchObject({ status: 'ok', code: 'refunded' })
    expect(h.core.settled).toHaveLength(0)
  })

  it('a collection the clock did not leave for a person: `refund_not_due`, the approval not spent, the processor not asked', async () => {
    request(refundRequest)
    tagged()
    signs()
    h.core.answer = { ok: false, code: 'state_mismatch' }
    expect(await approve()).toMatchObject({ status: 'refused', code: 'refund_not_due' })
    expect(ran(SPEND)).toHaveLength(0)
    expect(h.core.settled).toHaveLength(0)
    // The guard's own row says refused; no effect row names the slice.
    expect(h.audited.filter((a) => a.action === 'compliance.refund.now')).toEqual([{ action: 'compliance.refund.now', resource: undefined, meta: { outcome: 'refused', reason: 'refund_not_due' } }])
  })

  it('the requester, a request of another kind, a stale confirmation: refused before anything is signed', async () => {
    request({ ...refundRequest, requested_by: h.session.userId })
    expect(await approve()).toMatchObject({ status: 'refused', code: 'four_eyes_same_person' })
    h.responders.length = 0
    request({ ...refundRequest, kind: 'halt_restore', subject_ref: `halt:${SLICE}` })
    expect(await approve()).toMatchObject({ status: 'refused', code: 'not_found' })
    h.responders.length = 0
    h.session.stepUpAt = null
    request(refundRequest)
    expect(await approve()).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(ran(SIGN)).toHaveLength(0)
    expect(h.core.asked).toHaveLength(0)
    expect(h.core.settled).toHaveLength(0)
  })

  it('the revenue owner of the settlement line may not approve', async () => {
    request(refundRequest)
    tagged(h.session.userId)
    expect(await approve()).toMatchObject({ status: 'refused', code: 'four_eyes_revenue_owner' })
    expect(ran(SIGN)).toHaveLength(0)
    expect(h.core.settled).toHaveLength(0)
  })
})

describe('return', () => {
  it('a second person returns the request with a reason; nothing is refunded', async () => {
    request(refundRequest)
    tagged()
    respond((t) => (t.startsWith('update ops.four_eyes_action set returned_at') ? [{ id: ID }] : undefined))
    const r = await refundNow.returnRefundNowAction(IDLE, form({ idempotencyKey: KEY, fourEyesActionId: ID, reason: 'the halt is being lifted instead' }))
    expect(r).toMatchObject({ status: 'ok', code: 'four_eyes_returned' })
    expect(h.core.asked).toHaveLength(0)
    expect(h.core.settled).toHaveLength(0)
    expect(h.audited.find((a) => a.action === 'compliance.four_eyes.returned')).toMatchObject({ meta: { kind: 'refund_now', permission: 'compliance.payout.approve' } })
  })
})
