/* `decideKybAction` (lib/actions/compliance/kyb.ts) — SECURITY-R1 SEC-041, through `guarded()`
   with the database replaced by a scripted transaction.

   The T2 rule (08 §2.1: a bank account in the applicant's own name and jurisdiction, where
   money moves) used to check what the APPROVER typed into the decision form. Pinned here:
     · nothing the approver posts about the bank reaches the database — the approval keeps the
       facts the applicant submitted, or, on a check an event re-opened, the latest the
       applicant stated on an earlier check (`coalesce` over the applicant's own rows);
     · the 0009 trigger's refusal still reads as `kyb_t2_bank_mismatch`, never an error;
     · a decision is made once: a check that is no longer pending is `already_decided`, for
       approve, reject and defer alike — it used to answer "approved" having changed nothing. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>
type Responder = (text: string, params: unknown[]) => Row[] | Error | undefined

const h = vi.hoisted(() => ({
  audited: [] as { action: string; meta?: Record<string, unknown> }[],
  executed: [] as { text: string; params: unknown[] }[],
  responders: [] as ((text: string, params: unknown[]) => Record<string, unknown>[] | Error | undefined)[],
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
vi.mock('@/lib/auth/session', () => ({ NotSignedIn, NotPermitted, requireSession: async () => h.session, getSession: async () => h.session }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/queries/compliance/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/compliance/sql')>()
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
  return {
    ...actual,
    asCompliance: async (_s: unknown, fn: (tx: { execute: (q: unknown) => Promise<Row[]> }) => Promise<unknown>) => fn({ execute: async (q) => run(q as never) }),
    rows: async (_tx: unknown, q: unknown) => run(q as never),
  }
})

const kyb = await import('@/lib/actions/compliance/kyb')

const KEY = 'idem-key-0001'
const CHECK = '33333333-3333-4333-8333-333333333333'
const TENANT = '44444444-4444-4444-8444-444444444444'
const IDLE = { status: 'idle' } as const
const respond = (r: Responder) => h.responders.push(r)

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const decide = (extra: Record<string, string>) => kyb.decideKybAction(IDLE, form({ idempotencyKey: KEY, kybCheckId: CHECK, tenantId: TENANT, ...extra }))
const updated = (ok: boolean) => respond((t) => (t.startsWith('update compliance.kyb_check') ? (ok ? [{ id: CHECK }] : []) : undefined))

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.responders.length = 0
})

describe('the bank facts are the applicant’s (SEC-041)', () => {
  it('a T2 approval with bank facts typed into the form: none of them reaches the database', async () => {
    updated(true)
    const state = await decide({ decision: 'approve', tierGranted: 'T2', bankAccountInOwnName: 'true', bankJurisdiction: 'KY' })
    expect(state).toMatchObject({ status: 'ok', code: 'kyb_approved' })
    const update = h.executed.find((e) => e.text.startsWith('update compliance.kyb_check'))!
    for (const p of update.params) expect([true, 'true', 'KY', 'ky']).not.toContain(p)
    // The columns keep the applicant's own statement, or the latest one it made on an earlier check.
    expect(update.text).toMatch(/bank_account_in_own_name = coalesce\(k\.bank_account_in_own_name, \$\d+::boolean, \(/)
    expect(update.text).toMatch(/bank_jurisdiction = coalesce\(k\.bank_jurisdiction, \$\d+::text, \(/)
    expect(update.text).toContain('where p.tenant_id = k.tenant_id and p.id <> k.id')
    expect(h.audited.find((a) => a.action === 'compliance.kyb.approve')?.meta).toMatchObject({ tierGranted: 'T2', bankFacts: 'applicant' })
  })

  it('fix round (verifier 3 #10): a check a PAYOUT CHANGE re-opened takes the new account\'s facts, not the last check\'s', async () => {
    const opened = (holder: string, jurisdiction: string) =>
      respond((t) => (t.startsWith('select k.event_trigger') ? [{ event_trigger: 'payout_destination_change', holder, account_jurisdiction: jurisdiction, legal_name: 'Northwind Systems Inc' }] : undefined))
    const paramsOfUpdate = () => h.executed.find((e) => e.text.startsWith('update compliance.kyb_check'))!.params

    opened('NORTHWIND SYSTEMS INC', 'us')
    updated(true)
    expect(await decide({ decision: 'approve', tierGranted: 'T2' })).toMatchObject({ status: 'ok', code: 'kyb_approved' })
    expect(paramsOfUpdate()).toEqual(expect.arrayContaining([true, 'US']))

    h.executed.length = 0
    h.responders.length = 0
    opened('Somebody Else Ltd', 'KY')
    updated(true)
    await decide({ decision: 'approve', tierGranted: 'T2' })
    // The new account is not in the applicant's name: the T2 trigger reads false, never the old account's true.
    expect(paramsOfUpdate()).toEqual(expect.arrayContaining([false, 'KY']))
    expect(paramsOfUpdate()).not.toContain(true)
  })

  it('the T2 trigger’s refusal on the applicant’s facts is `kyb_t2_bank_mismatch`, not an error', async () => {
    respond((t) => (t.startsWith('update compliance.kyb_check') ? Object.assign(new Error('kyb_t2_bank_own_name: T2 requires a bank account in the applicant\'s own name (08 §2.1)'), { code: '23514' }) : undefined))
    expect(await decide({ decision: 'approve', tierGranted: 'T2' })).toMatchObject({ status: 'refused', code: 'kyb_t2_bank_mismatch', detail: 'kyb_t2_bank_own_name' })
  })
})

describe('a decision is made once', () => {
  it.each(['approve', 'reject', 'defer'] as const)('%s on a check that is no longer pending is `already_decided`, audited', async (decision) => {
    updated(false)
    const extra: Record<string, string> = decision === 'approve' ? { decision, tierGranted: 'T1' } : { decision, note: 'conditions' }
    expect(await decide(extra)).toMatchObject({ status: 'refused', code: 'already_decided' })
    expect(h.audited.at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'already_decided' })
    expect(h.executed.find((e) => e.text.startsWith('update compliance.kyb_check'))?.text).toContain("status = 'pending'")
  })
})
