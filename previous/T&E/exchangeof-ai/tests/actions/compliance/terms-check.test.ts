/* The terms check, decided by compliance (lib/actions/compliance/terms-check.ts; DECISIONS-SPEC D8,
   J36, §2.6; W2-L6) — through `guarded()` with a scripted transaction (the harness of
   tests/actions/compliance/payouts.test.ts).

   Pinned here:
     · only `register.commitment.verify_assisted` decides: the desk, desk_lead, ops_admin and the
       officers are `permission_denied` before anything is read;
     · CONFIRM is one transaction, in order — lock the open request, lock the commitment at the
       version asked about, stamp it verified BY THE STAFF PERSON, close the request verified, file
       the one reference through `record_observed_bilateral_assisted(request)`;
     · a moved version, a commitment verified meanwhile, a closed request are refused
       (`terms_changed`, `request_not_open`) and nothing is written; SEC-024's rate checks hold;
     · both chains: the staff chain `register.terms_check.confirm`, the customer's
       `register.commitment.verify { via: 'terms_check' }` with no staff role on it;
     · RETURN takes each of the seven reasons, audits it on both chains, and mails without it;
     · 0209 (Round 3 · Stage 5 lane D): the check compares the two SELL terms only — confirm
       refuses `terms_not_entered` for the committed rate or the model lock, and confirms with any
       other term still "Not entered yet"; both rows say `checked: 'sell_terms'`;
     · SECURITY-R2: both decisions need a fresh step-up (SEC2-025); confirm refuses
       `terms_not_entered`, `party_changed` (SEC2-023) and `order_form_not_opened` (SEC2-007: this
       person's required read row of THIS request's Order Form); both chains' decision rows are
       `required` and a row the chain cannot record answers `failed` (SEC2-026).
   Against a real Postgres — (b″), the trigger, the reference's contributor: tests/db/
   assisted-verification.test.ts. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { RETURN_REASONS } from '@/lib/queries/register/terms-check'

type Row = Record<string, unknown>
type Responder = (text: string, params: unknown[]) => Row[] | Error | undefined

const h = vi.hoisted(() => ({
  audited: [] as { action: string; tenantId?: string | null; actorRole?: string | null; resource?: string; meta?: Record<string, unknown>; required?: boolean }[],
  executed: [] as { text: string; params: unknown[] }[],
  responders: [] as ((text: string, params: unknown[]) => Record<string, unknown>[] | Error | undefined)[],
  mails: [] as { to: string; template: string; locale: string; vars: Record<string, string>; idempotencyKey: string }[],
  transactions: 0,
  fresh: true,
  failRequired: false,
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
    grants: [] as string[],
    memberships: [],
    impersonatedBy: null as string | null,
    ip: '203.0.113.9',
  },
}))

class NotSignedIn extends Error {}
class NotPermitted extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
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
  writeAudit: async (i: { action: string; tenantId?: string | null; actorRole?: string | null; resource?: string; meta?: Record<string, unknown>; required?: boolean }) => {
    if (i.required && h.failRequired) throw Object.assign(new Error(`audit_unavailable: ${i.action}`), { name: 'AuditUnavailable', code: 'audit_unavailable' })
    h.audited.push({ action: i.action, tenantId: i.tenantId, actorRole: i.actorRole, resource: i.resource, meta: i.meta, required: i.required === true })
    return `audit-${h.audited.length}`
  },
}))
// The guard's step-up question, answered by the test (lib/auth/step-up.ts reads the wall clock).
vi.mock('@/lib/auth/step-up', () => ({
  STEP_UP_REQUIRED: 'step_up_required',
  stepUpFresh: () => h.fresh,
  isStepUpRequired: (e: unknown) => (e as { code?: string } | null)?.code === 'step_up_required',
  requireStepUp: () => {},
}))
vi.mock('@/lib/queries/auth/outbox', () => ({
  enqueueOutbox: async (m: { to: string; template: string; locale: string; vars: Record<string, string>; idempotencyKey: string }) => {
    h.mails.push(m)
    return { outboxId: `outbox-${h.mails.length}` }
  },
}))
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
  return { ...actual, __tx: tx, asStaff: async (_u: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx), rows: async (_tx: unknown, q: unknown) => run(q as never) }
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

const { confirmTermsAction, returnTermsAction } = await import('@/lib/actions/compliance/terms-check')

const KEY = 'idem-key-0001'
const REQUEST = '33333333-3333-4333-8333-333333333333'
const TENANT = '88888888-8888-4888-8888-888888888888'
const COMMITMENT = '44444444-4444-4444-8444-444444444444'
const ASKER = '66666666-6666-4666-8666-666666666666'
const REFERENCE = '99999999-9999-4999-8999-999999999999'
const IDLE = { status: 'idle' } as const

const respond = (r: Responder) => h.responders.push(r)
const ran = (prefix: string) => h.executed.filter((e) => e.text.startsWith(prefix))
const index = (prefix: string) => h.executed.findIndex((e) => e.text.startsWith(prefix))

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const confirm = () => confirmTermsAction(IDLE, form({ idempotencyKey: KEY, requestId: REQUEST }))
const giveBack = (reason: string) => returnTermsAction(IDLE, form({ idempotencyKey: KEY, requestId: REQUEST, reason }))

/** The request as the lock reads it, the commitment, the asker, the reference. */
function world(
  o: { state?: string; version?: number; quality?: string; notPositive?: boolean; implausible?: boolean; pending?: readonly string[]; partyAsked?: string | null; partyNow?: string; opened?: boolean } = {},
) {
  respond((t) =>
    t.startsWith('select r.id::text as id, r.tenant_id::text as tenant_id')
      ? [{ id: REQUEST, tenant_id: TENANT, commitment_id: COMMITMENT, commitment_version: 5, state: o.state ?? 'open', requested_by: ASKER, party_name: o.partyAsked === undefined ? 'Demir Yazılım' : o.partyAsked }]
      : undefined,
  )
  respond((t) =>
    t.startsWith('select c.version, c.data_quality::text as data_quality, c.label')
      ? [
          {
            version: o.version ?? 5,
            data_quality: o.quality ?? 'unverified',
            label: 'Anthropic minimum 2026–27',
            terms_pending: o.pending ?? [],
            party_now: o.partyNow ?? 'Demir Yazılım',
            opened: o.opened ?? true,
            rate_not_positive: o.notPositive ?? false,
            rate_implausible: o.implausible ?? false,
          },
        ]
      : undefined,
  )
  respond((t) => (t.startsWith('select c.label from register.commitment') ? [{ label: 'Anthropic minimum 2026–27' }] : undefined))
  respond((t) => (t.startsWith('select register.record_observed_bilateral_assisted(') ? [{ ref: REFERENCE }] : undefined))
  respond((t) => (t.startsWith('select auth.email_for_mail(u.id) as email, u.locale from auth."user"') ? [{ email: 'ayse@demir.example', locale: 'tr' }] : undefined))
}

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.responders.length = 0
  h.mails.length = 0
  h.transactions = 0
  h.fresh = true
  h.failRequired = false
  h.session.role = 'compliance'
  h.session.impersonatedBy = null
})

describe('who decides a terms check', () => {
  it.each(['desk', 'desk_lead', 'ops_admin', 'officer_ceo', 'officer_cfo'])('%s is `permission_denied` before anything is read', async (role) => {
    h.session.role = role
    world()
    expect(await confirm()).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(await giveBack('rate_mismatch')).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.executed).toHaveLength(0)
    expect(h.transactions).toBe(0)
  })

  it('head_compliance decides too', async () => {
    h.session.role = 'head_compliance'
    world()
    expect(await confirm()).toMatchObject({ status: 'ok', code: 'terms_confirmed' })
  })
})

describe('confirmTermsAction', () => {
  it('is one transaction: lock the request, lock the commitment, verify as this person, close, file the reference', async () => {
    world()
    expect(await confirm()).toMatchObject({ status: 'ok', code: 'terms_confirmed', ref: COMMITMENT })
    expect(h.transactions).toBe(1)
    const lockReq = index('select r.id::text as id, r.tenant_id::text as tenant_id')
    const lockCom = index('select c.version, c.data_quality::text as data_quality')
    const verify = index("update register.commitment set data_quality = 'verified'")
    const close = index("update register.verification_request set state = 'verified'")
    const refer = index('select register.record_observed_bilateral_assisted(')
    expect([lockReq, lockCom, verify, close, refer].every((i) => i >= 0)).toBe(true)
    expect(lockReq < lockCom && lockCom < verify && verify < close && close < refer).toBe(true)
    expect(h.executed[lockReq].text).toContain('for update')
    expect(h.executed[lockCom].text).toContain('for update')
    // verified_by and decided_by are the STAFF person; the reference is filed for the request.
    expect(h.executed[verify].text).toContain('verified_at = ops.now()')
    expect(h.executed[verify].params).toEqual([h.session.userId, COMMITMENT])
    expect(h.executed[close].params).toEqual([h.session.userId, REQUEST])
    expect(h.executed[refer].params).toEqual([REQUEST])
    expect(ran('select register.record_observed_bilateral_assisted(')).toHaveLength(1)
  })

  it('writes both chains: ours names the request, the customer’s is `register.commitment.verify` via the terms check, with no staff role', async () => {
    world()
    await confirm()
    expect(h.audited.find((a) => a.action === 'register.terms_check.confirm' && a.meta?.market_reference_id)).toMatchObject({
      tenantId: h.session.organizationId,
      resource: `verification_request:${REQUEST}`,
      meta: { outcome: 'ok', tenant_id: TENANT, commitment_id: COMMITMENT, market_reference_id: REFERENCE },
    })
    expect(h.audited.find((a) => a.action === 'register.commitment.verify')).toMatchObject({
      tenantId: TENANT,
      actorRole: null,
      resource: `commitment:${COMMITMENT}`,
      meta: { outcome: 'ok', via: 'terms_check', requestId: REQUEST, market_reference_id: REFERENCE },
    })
  })

  it('mails the person who asked, in their language, with the commitment’s name and nothing else', async () => {
    world()
    await confirm()
    expect(h.mails).toEqual([
      { to: 'ayse@demir.example', template: 'terms_check.confirmed', locale: 'tr', vars: { commitment: 'Anthropic minimum 2026–27' }, idempotencyKey: `terms_check_confirmed:${REQUEST}`, tenantId: TENANT },
    ])
  })

  it.each([
    ['decided', { state: 'verified' }, 'request_not_open'],
    ['withdrawn', { state: 'withdrawn' }, 'request_not_open'],
    ['superseded', { state: 'superseded' }, 'request_not_open'],
    ['version moved', { version: 6 }, 'terms_changed'],
    ['a colleague verified it meanwhile', { quality: 'verified' }, 'terms_changed'],
    ['a rate of zero or below (SEC-024)', { notPositive: true }, 'committed_rate_not_positive'],
    ['a rate that is not a per-unit price (SEC-024)', { implausible: true }, 'attested_rate_implausible'],
    ['the committed rate not entered yet (0209)', { pending: ['committed_rate'] }, 'terms_not_entered'],
    ['the model lock not entered yet (0209)', { pending: ['termination_fee', 'model_locked'] }, 'terms_not_entered'],
    ['the company renamed since it asked (SEC2-023)', { partyNow: 'Başka Şirket' }, 'party_changed'],
    ['the checker never opened this Order Form (SEC2-007)', { opened: false }, 'order_form_not_opened'],
  ] as const)('%s → `%s`… nothing written, nobody told', async (_what, o, code) => {
    world(o)
    expect(await confirm()).toMatchObject({ status: 'refused', code })
    expect(ran('update ')).toHaveLength(0)
    expect(ran('select register.record_observed_bilateral_assisted(')).toHaveLength(0)
    expect(h.mails).toHaveLength(0)
    expect(h.audited.find((a) => a.action === 'register.commitment.verify')).toBeUndefined()
  })

  it('an unknown request reads as not open', async () => {
    expect(await confirm()).toMatchObject({ status: 'refused', code: 'request_not_open' })
  })

  it('refuses in order: terms not entered, then the party, then the unopened Order Form, then the rate', async () => {
    world({ pending: ['model_locked'], partyNow: 'Başka Şirket', opened: false, notPositive: true })
    expect(await confirm()).toMatchObject({ code: 'terms_not_entered' })
    h.responders.length = 0
    world({ partyNow: 'Başka Şirket', opened: false, notPositive: true })
    expect(await confirm()).toMatchObject({ code: 'party_changed' })
    h.responders.length = 0
    world({ opened: false, notPositive: true })
    expect(await confirm()).toMatchObject({ code: 'order_form_not_opened' })
  })

  it('SEC2-007: the Order Form read it looks for is THIS person’s, of THIS request, `what: order_form`', async () => {
    world()
    await confirm()
    const read = h.executed.find((e) => e.text.startsWith('select c.version, c.data_quality::text as data_quality'))!
    expect(read.text).toContain("a.action = 'register.terms_check.read'")
    expect(read.text).toContain("a.resource_type = 'verification_request'")
    expect(read.text).toContain("a.detail ->> 'what' = 'order_form'")
    expect(read.params).toEqual(expect.arrayContaining([h.session.userId, REQUEST, COMMITMENT]))
  })

  it('0209: the other terms may still be "Not entered yet" — the sell terms are what it compares', async () => {
    world({ pending: ['min_draw_per_period', 'rollover', 'region', 'data_class', 'portable', 'promotional'] })
    expect(await confirm()).toMatchObject({ status: 'ok', code: 'terms_confirmed' })
    expect(ran("update register.commitment set data_quality = 'verified'")).toHaveLength(1)
    const read = h.executed.find((e) => e.text.startsWith('select c.version, c.data_quality::text as data_quality'))!
    expect(read.text).toContain('c.terms_pending')
    expect(h.audited.find((a) => a.action === 'register.terms_check.confirm' && a.meta?.market_reference_id)?.meta).toMatchObject({ checked: 'sell_terms' })
    expect(h.audited.find((a) => a.action === 'register.commitment.verify')?.meta).toMatchObject({ via: 'terms_check', checked: 'sell_terms' })
  })

  it('a request asked before the party snapshot existed is compared with nothing (no false party_changed)', async () => {
    world({ partyAsked: null, partyNow: 'Başka Şirket' })
    expect(await confirm()).toMatchObject({ status: 'ok', code: 'terms_confirmed' })
  })
})

describe('SECURITY-R2 — step-up and required rows', () => {
  it('SEC2-025: without a fresh step-up both decisions are `step_up_required`, audited, and nothing is read', async () => {
    h.fresh = false
    world()
    expect(await confirm()).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(await giveBack('other')).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(h.executed).toHaveLength(0)
    expect(h.transactions).toBe(0)
    expect(h.audited.filter((a) => a.meta?.reason === 'step_up_required')).toHaveLength(2)
  })

  it('SEC2-026: both chains’ decision rows are written `required`', async () => {
    world()
    await confirm()
    expect(h.audited.find((a) => a.action === 'register.terms_check.confirm' && a.meta?.market_reference_id)?.required).toBe(true)
    expect(h.audited.find((a) => a.action === 'register.commitment.verify')?.required).toBe(true)
    h.audited.length = 0
    h.responders.length = 0
    world()
    await giveBack('rate_mismatch')
    expect(h.audited.filter((a) => a.action === 'register.terms_check.return' && a.meta?.reason === 'rate_mismatch').map((a) => a.required)).toEqual([true, true])
  })

  it('SEC2-026: a decision the chain cannot record answers `failed`, never done', async () => {
    h.failRequired = true
    world()
    expect(await confirm()).toMatchObject({ status: 'error', code: 'action_failed' })
    h.responders.length = 0
    world()
    expect(await giveBack('other')).toMatchObject({ status: 'error', code: 'action_failed' })
  })
})

describe('returnTermsAction', () => {
  it.each([...RETURN_REASONS])('returns it as `%s`, on both chains, and mails without the reason', async (reason) => {
    world()
    expect(await giveBack(reason)).toMatchObject({ status: 'ok', code: 'terms_returned' })
    const upd = ran("update register.verification_request set state = 'returned'")
    expect(upd).toHaveLength(1)
    expect(upd[0].params).toEqual([h.session.userId, reason, REQUEST])
    expect(ran("update register.commitment")).toHaveLength(0)
    expect(h.audited.find((a) => a.action === 'register.terms_check.return' && a.tenantId === h.session.organizationId && a.meta?.reason)).toMatchObject({
      meta: { outcome: 'ok', tenant_id: TENANT, commitment_id: COMMITMENT, reason },
    })
    expect(h.audited.find((a) => a.action === 'register.terms_check.return' && a.tenantId === TENANT)).toMatchObject({
      actorRole: null,
      resource: `commitment:${COMMITMENT}`,
      meta: { outcome: 'ok', requestId: REQUEST, reason },
    })
    expect(h.mails).toHaveLength(1)
    expect(h.mails[0]).toMatchObject({ template: 'terms_check.returned', vars: { commitment: 'Anthropic minimum 2026–27' } })
    expect(JSON.stringify(h.mails[0])).not.toContain(reason)
  })

  it('a reason outside the closed list is invalid, and nothing is read', async () => {
    world()
    expect(await giveBack('looks_wrong')).toMatchObject({ status: 'invalid' })
    expect(h.executed).toHaveLength(0)
  })

  it('a request that is no longer open is `request_not_open`', async () => {
    world({ state: 'returned' })
    expect(await giveBack('other')).toMatchObject({ status: 'refused', code: 'request_not_open' })
    expect(ran('update ')).toHaveLength(0)
  })
})
