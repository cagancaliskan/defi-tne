/* `approveAndApplyPayoutChangeAction` (lib/actions/compliance/payouts.ts; Wave 0, 24 Sep 2026)
   through `guarded()` with a scripted transaction (the harness of
   tests/actions/compliance/four-eyes.test.ts).

   The owner asks on /settings/payout and the request carries its values; compliance approves
   and applies in ONE step, and the account moves to exactly what was asked. Pinned here:
     · the refusals, in the order the handler takes them — another kind, a used approval, an
       approved row, the requester, the settlement revenue owner, a request that names no
       account and destination, a superseded or stale request;
     · no input on this action carries a reference: the account is updated FROM the request
       row, by the database, and a posted `newProcessorRef` never reaches a parameter;
     · approve and move are one transaction; the move's own trigger spends the approval (0903),
       and the action checks that stamp rather than writing it — an unspent approval after the
       move is an error, rolled back; the audit rows carry the four-eyes id, never a reference;
     · an impersonated session is refused before anything is read (08 §6);
     · the database's own last word (a UNIQUE clash, 0902's `payout_change_unbound`) reads as
       `payout_request_stale`, not as an error.
   Against a real Postgres, with the triggers: tests/db/four-eyes.test.ts. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SystemClock } from '@/lib/clock'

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

const payouts = await import('@/lib/actions/compliance/payouts')

const KEY = 'idem-key-0001'
const ID = '33333333-3333-4333-8333-333333333333'
const ACCOUNT = '44444444-4444-4444-8444-444444444444'
const OWNER = '66666666-6666-4666-8666-666666666666'
const TENANT = '88888888-8888-4888-8888-888888888888'
const IDLE = { status: 'idle' } as const

const respond = (r: Responder) => h.responders.push(r)
const ran = (prefix: string) => h.executed.filter((e) => e.text.startsWith(prefix))

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

const PAYLOAD = { processor_ref: 'acct-new', holder: 'Northwind Systems Inc', jurisdiction: 'US', from_ref: 'acct-old', supersedes: [] }
const REQUEST = { kind: 'payout_destination_change', subject_ref: `payout_account:${ACCOUNT}`, requested_by: OWNER, approved_at: null, executed_at: null, payload: PAYLOAD }

function request(row: Row | null) {
  respond((t) => (t.startsWith('select kind::text as kind, subject_ref, requested_by::text as requested_by, approved_at, executed_at, payload') ? (row ? [row] : []) : undefined))
}
function revenueTag(hit: boolean) {
  respond((t) => (t.startsWith('select exists (select 1 from core.staff_tag') ? [{ hit }] : undefined))
}
function current(ref: string | null) {
  respond((t) => (t.startsWith('select processor_external_account_ref as ref, tenant_id::text as tenant_id') ? (ref === null ? [] : [{ ref, tenant_id: TENANT }]) : undefined))
}
function newer(exists: boolean) {
  respond((t) => (t.startsWith('select g.id::text as id from ops.four_eyes_action g') ? (exists ? [{ id: 'newer' }] : []) : undefined))
}
/** What the account trigger left on the approval: spent (0903) or not. */
function stamped(ok: boolean) {
  respond((t) => (t.startsWith('select id::text as id from ops.four_eyes_action where id =') ? (ok ? [{ id: ID }] : []) : undefined))
}

const apply = (extra: Record<string, string> = {}) =>
  payouts.approveAndApplyPayoutChangeAction(IDLE, form({ idempotencyKey: KEY, fourEyesActionId: ID, ...extra }))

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

describe('refusals, in order', () => {
  it('another kind’s id is `not_found`', async () => {
    request({ ...REQUEST, kind: 'lift_suspension' })
    expect(await apply()).toMatchObject({ status: 'refused', code: 'not_found' })
  })

  it('an executed request is `four_eyes_already_executed` — the replay of an applied change', async () => {
    request({ ...REQUEST, approved_at: '2026-09-14 09:00:00+00', executed_at: '2026-09-14 09:00:00+00' })
    expect(await apply()).toMatchObject({ status: 'refused', code: 'four_eyes_already_executed' })
    expect(ran('update compliance.trusted_payout_account')).toHaveLength(0)
  })

  it('an approved, unexecuted row (the retired two-step flow) is `already_decided`', async () => {
    request({ ...REQUEST, approved_at: '2026-09-14 09:00:00+00' })
    expect(await apply()).toMatchObject({ status: 'refused', code: 'already_decided' })
  })

  it('the requester may not approve their own request', async () => {
    request({ ...REQUEST, requested_by: h.session.userId })
    expect(await apply()).toMatchObject({ status: 'refused', code: 'four_eyes_same_person' })
  })

  it('the settlement revenue owner may not approve, and the tag asked about is `revenue_owner:settlement`', async () => {
    request(REQUEST)
    revenueTag(true)
    expect(await apply()).toMatchObject({ status: 'refused', code: 'four_eyes_revenue_owner' })
    expect(ran('select exists (select 1 from core.staff_tag')[0].params).toContain('revenue_owner:settlement')
    expect(ran('update ops.four_eyes_action')).toHaveLength(0)
  })

  it('a request that names no account, or carries no destination, is `not_found`', async () => {
    request({ ...REQUEST, subject_ref: `tenant:${TENANT}:payout:acct-9` })
    revenueTag(false)
    expect(await apply()).toMatchObject({ status: 'refused', code: 'not_found' })
    h.responders.length = 0
    request({ ...REQUEST, payload: null })
    revenueTag(false)
    expect(await apply()).toMatchObject({ status: 'refused', code: 'not_found' })
  })

  it('a superseded request is `payout_request_stale`', async () => {
    request(REQUEST)
    revenueTag(false)
    current('acct-old')
    newer(true)
    expect(await apply()).toMatchObject({ status: 'refused', code: 'payout_request_stale' })
    expect(ran('update compliance.trusted_payout_account')).toHaveLength(0)
  })

  it('a request made against a reference the account no longer has is `payout_request_stale`', async () => {
    request(REQUEST)
    revenueTag(false)
    current('acct-moved-since')
    newer(false)
    expect(await apply()).toMatchObject({ status: 'refused', code: 'payout_request_stale' })
  })

  it('the database’s own refusal of the move reads as `payout_request_stale`, not an error', async () => {
    request(REQUEST)
    revenueTag(false)
    current('acct-old')
    newer(false)
    respond((t) => (t.startsWith('update compliance.trusted_payout_account') ? Object.assign(new Error('duplicate key value'), { code: '23505' }) : undefined))
    expect(await apply()).toMatchObject({ status: 'refused', code: 'payout_request_stale' })
    h.responders.length = 0
    request(REQUEST)
    revenueTag(false)
    current('acct-old')
    newer(false)
    respond((t) => (t.startsWith('update compliance.trusted_payout_account') ? Object.assign(new Error('payout_change_unbound: the change must be…'), { code: '42501' }) : undefined))
    expect(await apply()).toMatchObject({ status: 'refused', code: 'payout_request_stale' })
  })
})

describe('the approval is the apply, and it applies the request', () => {
  it('approves, moves the account FROM the request row, and checks the trigger spent it — one transaction, in that order', async () => {
    request(REQUEST)
    revenueTag(false)
    current('acct-old')
    newer(false)
    stamped(true)
    // A form posting the retired apply fields: none of them may reach the database.
    const state = await apply({ newProcessorRef: 'acct-typed-by-staff', newHolderName: 'Someone Else', newBankJurisdiction: 'KY' })
    expect(state).toMatchObject({ status: 'ok', code: 'payout_destination_changed' })
    expect(h.transactions).toBe(1)

    const texts = h.executed.map((e) => e.text)
    const iApprove = texts.findIndex((t) => t.startsWith('update ops.four_eyes_action set approved_by'))
    const iMove = texts.findIndex((t) => t.startsWith('update compliance.trusted_payout_account'))
    const iCheck = texts.findIndex((t) => t.startsWith('select id::text as id from ops.four_eyes_action where id ='))
    expect(iApprove).toBeGreaterThanOrEqual(0)
    expect(iMove).toBeGreaterThan(iApprove)
    expect(iCheck).toBeGreaterThan(iMove)
    expect(texts[iCheck]).toContain('executed_at is not null')
    // The stamp is the trigger's (0903): the action never writes `executed_at` itself.
    expect(ran('update ops.four_eyes_action set executed_at')).toHaveLength(0)

    const move = h.executed[iMove]
    expect(move.text).toContain("processor_external_account_ref = f.payload ->> 'processor_ref'")
    expect(move.text).toContain("account_holder_name = f.payload ->> 'holder'")
    expect(move.text).toContain("bank_jurisdiction = f.payload ->> 'jurisdiction'")
    // 0917: the processor's columns are the request's too — never the old account's (a typed change names none).
    expect(move.text).toContain("then f.payload ->> 'last4' end")
    expect(move.text).toContain('payouts_enabled = null')
    expect(move.text).toContain('verified_at = null')
    expect(move.text).toContain('added_at = ops.now()')
    expect(move.params).toEqual([ACCOUNT, ID])
    for (const e of h.executed) {
      for (const p of e.params) expect(['acct-typed-by-staff', 'Someone Else', 'KY']).not.toContain(p)
    }
    expect(ran('select kind::text as kind')[0].text).toContain('for update')
  })

  it('audits the approval and the change by id — never a reference', async () => {
    request(REQUEST)
    revenueTag(false)
    current('acct-old')
    newer(false)
    stamped(true)
    await apply()
    const actions = h.audited.map((a) => a.action)
    expect(actions).toContain('compliance.four_eyes.approved')
    expect(actions).toContain('compliance.payouts.destination_changed')
    const changed = h.audited.find((a) => a.action === 'compliance.payouts.destination_changed' && a.meta?.fourEyesActionId)
    expect(changed?.meta).toMatchObject({ fourEyesActionId: ID, tenantId: TENANT })
    expect(JSON.stringify(h.audited)).not.toContain('acct-new')
    expect(JSON.stringify(h.audited)).not.toContain('acct-old')
  })

  it('a move that left the approval unspent is an error — the transaction does not commit', async () => {
    request(REQUEST)
    revenueTag(false)
    current('acct-old')
    newer(false)
    stamped(false)
    expect(await apply()).toMatchObject({ status: 'error', code: 'action_failed' })
    // No "changed" row: the only row is the error the guard records.
    expect(h.audited.filter((a) => a.meta?.fourEyesActionId)).toHaveLength(0)
    expect(h.audited.at(-1)?.meta).toMatchObject({ outcome: 'error' })
  })

  it('an impersonated session is `impersonation_refused` before anything is read, and audited as such', async () => {
    h.session.impersonatedBy = '77777777-7777-4777-8777-777777777777'
    expect(await apply()).toMatchObject({ status: 'refused', code: 'impersonation_refused', detail: 'compliance.payout_destination.approve' })
    expect(h.executed).toHaveLength(0)
    expect(h.audited).toHaveLength(1)
    expect(h.audited[0].meta).toMatchObject({
      outcome: 'refused',
      reason: 'impersonation_refused',
      permission: 'compliance.payout_destination.approve',
      impersonatedBy: '77777777-7777-4777-8777-777777777777',
    })
  })

  it('the module exports one action, and no seat outside compliance may call it', async () => {
    // W5-S (0912): Return… closes a request without moving the account.
    expect(Object.keys(payouts).sort()).toEqual(['approveAndApplyPayoutChangeAction', 'returnPayoutChangeAction'])
    h.session.role = 'officer_fin'
    expect(await apply()).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.executed).toHaveLength(0)
  })
})

/* SECURITY-R1 SEC-011 / SEC-034 — the apply is a confirmed act, and the organisation hears of it. */
describe('the apply asks for a confirmation and tells the organisation (SEC-011, SEC-034)', () => {
  it('without a confirmation in the last ten minutes it is `step_up_required`, audited, and reads nothing', async () => {
    h.session.stepUpAt = null
    expect(await apply()).toMatchObject({ status: 'refused', code: 'step_up_required', ref: 'audit-1' })
    expect(h.executed).toHaveLength(0)
    expect(h.transactions).toBe(0)
    expect(h.audited).toEqual([{ action: 'compliance.payouts.destination_changed', meta: { outcome: 'refused', reason: 'step_up_required', confirmedBefore: false } }])
    expect(notices).toEqual([])
  })

  it('a completed apply queues `payout_change_applied` for the organisation, keyed to the change’s audit row', async () => {
    request(REQUEST)
    revenueTag(false)
    current('acct-old')
    newer(false)
    stamped(true)
    await apply()
    const changedRow = h.audited.findIndex((a) => a.action === 'compliance.payouts.destination_changed' && a.meta?.fourEyesActionId)
    expect(notices).toEqual([
      { event: 'payout_change_applied', tenantId: TENANT, subjectUserId: null, actorUserId: h.session.userId, auditRowId: `audit-${changedRow + 1}` },
    ])
    // The notice carries no reference either (lib/notify/security.ts mails no link, no account).
    expect(JSON.stringify(notices)).not.toContain('acct-')
  })

  it('a refused apply tells nobody', async () => {
    request({ ...REQUEST, requested_by: h.session.userId })
    expect(await apply()).toMatchObject({ status: 'refused', code: 'four_eyes_same_person' })
    expect(notices).toEqual([])
  })
})
