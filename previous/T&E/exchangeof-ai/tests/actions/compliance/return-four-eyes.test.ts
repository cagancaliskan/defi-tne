/* "Return…" — a second person closes a two-person request without approving it (W5-S;
   w5-staff-lists.md §3.4, §9.3, §11.2, W5-13; migration 0912). lib/actions/compliance/four-eyes.ts
   `returnFourEyesHandler`, bound by halts.ts, ladder.ts, appeals.ts and payouts.ts, and the
   index's own `returnRestoreAction` (lib/actions/index/series.ts), through their guards with the
   database replaced by a scripted transaction (tests/actions/compliance/four-eyes.test.ts's
   technique).

   What each case pins:
     · a reason is required (`invalid` before any read);
     · the requester cannot return their own request (they would withdraw it — not built), nor
       can the revenue owner of the line; an approved, executed or returned request is decided;
     · on success one UPDATE, guarded in its WHERE, one audit row — `compliance.four_eyes.returned`
       (`index.series.restore_returned`) — naming the request, never the reason;
     · a returned request no longer blocks a new one for its subject: every "open request" read
       says `returned_at is null`.
   The database side (0912's CHECKs, the write-once trigger, the grants) is
   tests/db/four-eyes-return.test.ts. */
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
  series: null as null | { id: string; suspendedAt: string | null; delistedAt: string | null },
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
    orgType: 'te_staff' as string,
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
/* One scripted transaction for every door: the compliance files (through lib/queries/auth/sql),
   the index action (lib/queries/index/sql) and the index revenue-tag read (auth/sql's asStaff). */
const script = vi.hoisted(() => ({
  run: null as null | ((q: unknown) => Record<string, unknown>[]),
}))
vi.mock('@/lib/queries/auth/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/auth/sql')>()
  const dialect = new PgDialect()
  script.run = (query: unknown) => {
    const { sql, params } = dialect.sqlToQuery(query as Parameters<typeof dialect.sqlToQuery>[0])
    const text = sql.replace(/\s+/g, ' ').trim()
    h.executed.push({ text, params })
    for (const r of h.responders) {
      const out = r(text, params)
      if (out instanceof Error) throw out
      if (out) return out
    }
    return []
  }
  const tx = { execute: async (q: unknown) => script.run!(q) }
  return {
    ...actual,
    __tx: tx,
    asStaff: async (_u: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx),
    rows: async (_tx: unknown, q: unknown) => script.run!(q),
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
vi.mock('@/lib/queries/index/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/index/sql')>()
  await import('@/lib/queries/auth/sql')
  return {
    ...actual,
    asIndex: async (_u: unknown, fn: (t: unknown) => Promise<unknown>) => {
      h.transactions++
      return fn({})
    },
    rows: async (_tx: unknown, q: unknown) => script.run!(q),
  }
})
vi.mock('@/lib/queries/index/read', () => ({
  seriesByIdOrCode: async () => h.series,
  openPublicationHalt: async () => null,
  pointById: async () => null,
}))
vi.mock('@/lib/queries/index/write', () => ({
  storeIndexDocument: async () => ({ id: 'doc' }),
  computeWindow: async () => {
    throw new Error('not used')
  },
  writeDraft: async () => {
    throw new Error('not used')
  },
}))

const halts = await import('@/lib/actions/compliance/halts')
const ladder = await import('@/lib/actions/compliance/ladder')
const appeals = await import('@/lib/actions/compliance/appeals')
const payouts = await import('@/lib/actions/compliance/payouts')
const series = await import('@/lib/actions/index/series')

const KEY = 'idem-key-0001'
const ID = '33333333-3333-4333-8333-333333333333'
const HALT = '44444444-4444-4444-8444-444444444444'
const SE = '55555555-5555-4555-8555-555555555555'
const OTHER = '66666666-6666-4666-8666-666666666666'
const ACCOUNT = '77777777-7777-4777-8777-777777777777'
const SERIES = '99999999-9999-4999-8999-999999999999'
const IDLE = { status: 'idle' } as const
const WHEN = '2026-09-14 09:00:00+00'
const REASON = 'The halt was called on the wrong seller; ask again for the right one.'

const respond = (r: Responder) => h.responders.push(r)
const ran = (prefix: string) => h.executed.filter((e) => e.text.startsWith(prefix))

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

const LOCK = 'select kind::text as kind, subject_ref, requested_by::text as requested_by, approved_by::text as approved_by'
const RETURN = 'update ops.four_eyes_action set returned_at'

type Req = { kind: string; subject_ref: string; requested_by: string; approved_by: string | null; approved_at: string | null; executed_at: string | null; returned_at: string | null }
const open = (kind: string, subject: string): Req => ({ kind, subject_ref: subject, requested_by: OTHER, approved_by: null, approved_at: null, executed_at: null, returned_at: null })

function request(row: Req | null) {
  respond((t) => (t.startsWith(LOCK) ? (row ? [row as unknown as Row] : []) : undefined))
}
function tagged(hit: boolean) {
  respond((t) => (t.startsWith('select exists (select 1 from core.staff_tag') ? [{ hit }] : undefined))
}
function returns() {
  respond((t) => (t.startsWith(RETURN) ? [{ id: ID }] : undefined))
}

const returnHalt = (reason = REASON) => halts.returnHaltRestoreAction(IDLE, form({ idempotencyKey: KEY, fourEyesActionId: ID, reason }))

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.responders.length = 0
  h.transactions = 0
  h.series = null
  h.session.role = 'head_compliance'
  h.session.orgType = 'te_staff'
  h.session.impersonatedBy = null
  h.session.stepUpAt = new SystemClock().now().toISOString()
})

describe('return: each kind closes its own request, with a reason, once', () => {
  it.each([
    ['halt restore', 'halt_restore', `halt:${HALT}`, () => returnHalt(), 'halt.restore'],
    ['ladder lift', 'lift_suspension', `sanction_event:${SE}`, () => ladder.returnLadderLiftAction(IDLE, form({ idempotencyKey: KEY, fourEyesActionId: ID, reason: REASON })), 'compliance.ladder.lift'],
    ['appeal lift', 'lift_suspension', `sanction_event:${SE}`, () => appeals.returnAppealLiftAction(IDLE, form({ idempotencyKey: KEY, fourEyesActionId: ID, reason: REASON })), 'compliance.ladder.lift'],
    ['payout change', 'payout_destination_change', `payout_account:${ACCOUNT}`, () => payouts.returnPayoutChangeAction(IDLE, form({ idempotencyKey: KEY, fourEyesActionId: ID, reason: REASON })), 'compliance.payout_destination.approve'],
  ] as const)('%s: one guarded UPDATE, one audit row naming the request and never the reason', async (_n, kind, subject, run, permission) => {
    request(open(kind, subject))
    tagged(false)
    returns()
    expect(await run()).toMatchObject({ status: 'ok', code: 'four_eyes_returned' })
    expect(h.transactions).toBe(1)
    const update = ran(RETURN)
    expect(update).toHaveLength(1)
    expect(update[0].text).toContain('approved_at is null and executed_at is null and returned_at is null')
    expect(update[0].params).toEqual([h.session.userId, REASON, ID])
    expect(ran(LOCK)[0].text).toContain('for update')
    expect(h.audited[0]).toEqual({ action: 'compliance.four_eyes.returned', resource: `four_eyes_action:${ID}`, meta: { kind, permission } })
    expect(JSON.stringify(h.audited)).not.toContain(REASON)
    // Nothing is approved, restored, lifted or moved.
    expect(ran('update ops.four_eyes_action set approved_by')).toHaveLength(0)
    expect(ran('update ops.halt')).toHaveLength(0)
    expect(ran('update compliance.sanction_event')).toHaveLength(0)
    expect(ran('update compliance.trusted_payout_account')).toHaveLength(0)
  })

  it('a reason is required: `invalid` before any read', async () => {
    expect(await returnHalt('')).toMatchObject({ status: 'invalid' })
    expect(await returnHalt('  ')).toMatchObject({ status: 'invalid' })
    expect(h.executed).toHaveLength(0)
  })

  it('the requester cannot return their own request (withdrawing is not built)', async () => {
    request({ ...open('halt_restore', `halt:${HALT}`), requested_by: h.session.userId })
    expect(await returnHalt()).toMatchObject({ status: 'refused', code: 'four_eyes_same_person' })
    expect(ran(RETURN)).toHaveLength(0)
  })

  it('the revenue owner of the line cannot return it either', async () => {
    request(open('halt_restore', `halt:${HALT}`))
    tagged(true)
    expect(await returnHalt()).toMatchObject({ status: 'refused', code: 'four_eyes_revenue_owner' })
    expect(ran(RETURN)).toHaveLength(0)
  })

  it('an approved, an executed or a returned request is decided', async () => {
    for (const [over, code] of [
      [{ approved_by: OTHER, approved_at: WHEN }, 'already_decided'],
      [{ approved_by: OTHER, approved_at: WHEN, executed_at: WHEN }, 'four_eyes_already_executed'],
      [{ returned_at: WHEN }, 'already_decided'],
    ] as const) {
      h.responders.length = 0
      request({ ...open('halt_restore', `halt:${HALT}`), ...over })
      expect(await returnHalt()).toMatchObject({ status: 'refused', code })
    }
    expect(ran(RETURN)).toHaveLength(0)
  })

  it('another kind\'s request is not this page\'s: `not_found`', async () => {
    request(open('lift_suspension', `sanction_event:${SE}`))
    expect(await returnHalt()).toMatchObject({ status: 'refused', code: 'not_found' })
  })

  it('losing a race to an approval: the guarded UPDATE finds nothing — `already_decided`', async () => {
    request(open('halt_restore', `halt:${HALT}`))
    tagged(false)
    expect(await returnHalt()).toMatchObject({ status: 'refused', code: 'already_decided' })
  })

  it('a seat without the approving verb is refused before any read', async () => {
    h.session.role = 'desk'
    expect(await returnHalt()).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.executed).toHaveLength(0)
  })

  it('an impersonated session returns nothing', async () => {
    h.session.impersonatedBy = OTHER
    expect(await returnHalt()).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.executed).toHaveLength(0)
  })
})

describe('a returned request no longer blocks a new one for its subject', () => {
  it('the request builder\'s one-open-request check says `returned_at is null`', async () => {
    respond((t) => (t.startsWith('insert into ops.four_eyes_action') ? [{ id: ID }] : undefined))
    const state = await halts.requestHaltRestoreAction(IDLE, form({ idempotencyKey: KEY, kind: 'halt_restore', subjectRef: `halt:${HALT}`, revalidate: '/compliance/halts' }))
    expect(state).toMatchObject({ status: 'ok', code: 'four_eyes_requested' })
    const check = ran('select id from ops.four_eyes_action where kind')[0]
    expect(check.text).toContain('executed_at is null and returned_at is null')
  })

  // The separate apply actions are deleted (debt register #63); the verdict is still what an
  // overturned appeal spends (appeals.ts `decideHandler`), so it is read here directly.
  it('the verdict an overturned appeal spends leaves returned rows out', async () => {
    const { requireFourEyes } = await import('@/lib/auth/access')
    const { __tx } = (await import('@/lib/queries/auth/sql')) as unknown as { __tx: never }
    await requireFourEyes('lift_suspension', `sanction_event:${SE}`, __tx)
    const verdict = ran('select f.id::text as id, f.requested_by::text as requested_by')[0]
    expect(verdict.text).toContain('and f.returned_at is null')
  })
})

describe('the index: an oversight member returns a restore request', () => {
  const returnRestore = (reason = REASON) => series.returnRestoreAction(IDLE, form({ idempotencyKey: KEY, seriesId: SERIES, reason }))
  const PENDING = 'select id::text, requested_by::text from ops.four_eyes_action'

  beforeEach(() => {
    h.session.role = 'oversight_member'
    h.session.orgType = 'benchmark_admin'
    h.series = { id: SERIES, suspendedAt: '2026-09-10T00:00:00.000Z', delistedAt: null }
  })

  it('returns the pending request, locked, and writes one row naming the series and the request', async () => {
    respond((t) => (t.startsWith(PENDING) ? [{ id: ID, requested_by: OTHER }] : undefined))
    respond((t) => (t.startsWith('select count(*)::int as n from core.staff_tag') ? [{ n: 0 }] : undefined))
    respond((t) => (t.startsWith(RETURN) ? [{ id: ID }] : undefined))
    expect(await returnRestore()).toMatchObject({ status: 'ok', code: 'restore_returned', ref: ID })
    const pending = ran(PENDING)[0]
    expect(pending.text).toContain('approved_at is null and executed_at is null and returned_at is null')
    expect(pending.text).toContain('for update')
    expect(ran(RETURN)[0].params).toEqual([h.session.userId, REASON, ID])
    expect(h.audited[0]).toEqual({ action: 'index.series.restore_returned', resource: `series:${SERIES}`, meta: { fourEyesActionId: ID } })
    expect(JSON.stringify(h.audited)).not.toContain(REASON)
  })

  it('nothing pending is `not_found`; the requester and the revenue owner are refused', async () => {
    expect(await returnRestore()).toMatchObject({ status: 'refused', code: 'not_found' })
    h.responders.length = 0
    respond((t) => (t.startsWith(PENDING) ? [{ id: ID, requested_by: h.session.userId }] : undefined))
    expect(await returnRestore()).toMatchObject({ status: 'refused', code: 'four_eyes_same_person' })
    h.responders.length = 0
    respond((t) => (t.startsWith(PENDING) ? [{ id: ID, requested_by: OTHER }] : undefined))
    respond((t) => (t.startsWith('select count(*)::int as n from core.staff_tag') ? [{ n: 1 }] : undefined))
    expect(await returnRestore()).toMatchObject({ status: 'refused', code: 'four_eyes_revenue_owner' })
    expect(ran(RETURN)).toHaveLength(0)
  })

  it('a reason is required', async () => {
    expect(await returnRestore('')).toMatchObject({ status: 'invalid' })
  })

  it('the request and the approval no longer see a returned request as pending', async () => {
    respond((t) => (t.startsWith('insert into ops.four_eyes_action') ? [{ id: 'fe-new' }] : undefined))
    await series.requestRestoreAction(IDLE, form({ idempotencyKey: KEY, seriesId: SERIES }))
    expect(ran("select id::text from ops.four_eyes_action where kind = 'index_override'")[0].text).toContain('approved_at is null and returned_at is null')
  })
})
