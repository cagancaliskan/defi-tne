/* The terms check, asked by the customer (lib/actions/register/terms-check.ts; DECISIONS-SPEC D8,
   §2.6; W2-L6) — through `guardedRegister()` with the database replaced by a scripted
   transaction (the technique tests/actions/register/payout.test.ts uses).

   Pinned here:
     · the refusal ORDER: impersonation_refused → tier_required (SEC2-023) → not_found →
       already_verified → terms_not_entered (0209: the two SELL terms only, named in `detail`) →
       order_form_required (0209: "To check the rate we need the contract.") →
       already_requested → terms_check_returned_unchanged (SEC2-022) → colleague_can_verify →
       terms_check_ask_limit (SEC2-022: ten a day per organisation, spent only by an ask that
       would be written);
     · a colleague who authored no term is `colleague_can_verify`, and the refusal names them —
       to the asker only: not in the audit row, and a refusal is never stored as a replay;
       `colleagueVerifiers` is the confirmed-only list (SEC2-006; its own test below);
     · the request is written at the commitment's current version, by the session's person, and
       audited `register.terms_check.request` on the tenant chain;
     · the database's own refusals (0204) land on the same codes when a race beats the checks;
     · withdraw takes back an open request, and anything else is `request_not_open`.
   Against a real Postgres (the trigger, RLS, (b″)): tests/db/assisted-verification.test.ts. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>
type Responder = (text: string, params: unknown[]) => Row[] | Error | undefined

const h = vi.hoisted(() => ({
  audited: [] as { action: string; tenantId?: string | null; resource?: string; meta?: Record<string, unknown> }[],
  executed: [] as { text: string; params: unknown[] }[],
  responders: [] as ((text: string, params: unknown[]) => Record<string, unknown>[] | Error | undefined)[],
  stored: [] as unknown[],
  colleagues: [] as { userId: string; name: string }[],
  colleagueCalls: 0,
  tokens: [] as { key: string; limit: number; window: number }[],
  budgetLeft: true,
  holders: { sign: [] as { userId: string; name: string }[], buy: [] as { userId: string; name: string }[] },
  holderOpts: [] as unknown[],
  run: null as null | ((q: unknown) => Record<string, unknown>[]),
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Ayşe Demir',
    email: 'ayse@demir.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Demir Yazılım',
    role: 'owner' as string,
    orgType: 'customer',
    kybTier: 'T2',
    grants: [] as string[],
    accountKind: 'company',
    activeMembers: 1,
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
  activeTenant: (s: { organizationId: string; orgType: string; role: string; kybTier: string; userId: string }) => ({
    tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId, grants: [], accountKind: 'company', activeMembers: 1,
  }),
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; tenantId?: string | null; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, tenantId: i.tenantId, resource: i.resource, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>, _scope: unknown, opts?: { persist?: (v: T) => unknown }) => {
    const value = await fn()
    h.stored.push(opts?.persist ? opts.persist(value) : value)
    return { replayed: false, value }
  },
}))
vi.mock('@/lib/queries/register/terms-check', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/register/terms-check')>()
  return {
    ...actual,
    colleagueVerifiers: async () => {
      h.colleagueCalls++
      return h.colleagues
    },
  }
})
vi.mock('@/lib/db/withSession', () => ({
  withSession: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn({ execute: async (q: unknown) => h.run!(q) }),
  withStaff: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn({ execute: async (q: unknown) => h.run!(q) }),
}))
vi.mock('@/lib/queries/auth/rate-limit', () => ({
  takeToken: async (key: string, limit: number, window: number) => {
    h.tokens.push({ key, limit, window })
    return { allowed: h.budgetLeft, remaining: h.budgetLeft ? limit - 1 : 0, retryAfterMinutes: window }
  },
}))
vi.mock('@/lib/queries/auth/authority', () => ({
  authorityHoldersOf: async (_tenant: string, opts?: unknown) => {
    h.holderOpts.push(opts)
    return h.holders
  },
}))
vi.mock('@/lib/queries/register/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/register/sql')>()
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
  h.run = (q) => run(q as never)
  return {
    ...actual,
    asRegisterTenant: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx),
    rows: async (_tx: unknown, q: unknown) => run(q as never),
    one: async (_tx: unknown, q: unknown) => run(q as never)[0] ?? null,
  }
})

const { requestTermsCheckAction, withdrawTermsCheckAction } = await import('@/lib/actions/register/terms-check')

const KEY = 'idem-key-0001'
const COMMITMENT = '44444444-4444-4444-8444-444444444444'
const REQUEST = '55555555-5555-4555-8555-555555555555'
const IDLE = { status: 'idle' } as const

const respond = (r: Responder) => h.responders.push(r)
const ran = (prefix: string) => h.executed.filter((e) => e.text.startsWith(prefix))

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

const ask = () => requestTermsCheckAction(IDLE, form({ idempotencyKey: KEY, locale: 'en', commitmentId: COMMITMENT }))
const withdraw = () => withdrawTermsCheckAction(IDLE, form({ idempotencyKey: KEY, locale: 'en', requestId: REQUEST }))

/** The commitment as the tenant session reads it (or none: another organisation's) — the facts
 *  `standingFactsIn` (lib/queries/register/terms-check.ts) selects. */
function commitment(
  o: { exists?: boolean; quality?: string; evidenced?: boolean; open?: boolean; version?: number; pending?: string[]; returnedUnchanged?: boolean } = {},
) {
  respond((t) =>
    t.startsWith('select c.data_quality::text as data_quality, c.version')
      ? o.exists === false
        ? []
        : [
            {
              data_quality: o.quality ?? 'unverified',
              version: o.version ?? 3,
              evidenced: o.evidenced ?? true,
              pending: (o.pending ?? []).length,
              terms_pending: o.pending ?? [],
              authored: true,
              rate_not_positive: false,
              rate_implausible: false,
              open_request: o.open ?? false,
              returned_unchanged: o.returnedUnchanged ?? false,
              confirmed: true,
              order_form_opened: true,
            },
          ]
      : undefined,
  )
}

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.responders.length = 0
  h.stored.length = 0
  h.colleagues = []
  h.colleagueCalls = 0
  h.tokens.length = 0
  h.budgetLeft = true
  h.holders = { sign: [], buy: [] }
  h.holderOpts.length = 0
  h.session.role = 'owner'
  h.session.kybTier = 'T2'
  h.session.impersonatedBy = null
})

describe('requestTermsCheckAction — who may ask', () => {
  it('an impersonated session is `impersonation_refused` before anything is read', async () => {
    h.session.impersonatedBy = '77777777-7777-4777-8777-777777777777'
    commitment()
    expect(await ask()).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.executed).toHaveLength(0)
    expect(h.audited[0]).toMatchObject({ action: 'register.terms_check.request', meta: { reason: 'impersonation_refused' } })
  })

  it.each(['finance', 'engineer', 'viewer', 'signing_officer'])('%s keeps no commitments and is `permission_denied`', async (role) => {
    h.session.role = role
    commitment()
    expect(await ask()).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.executed).toHaveLength(0)
  })
})

describe('requestTermsCheckAction — the refusals, in order', () => {
  it('SEC2-023: an organisation not verified yet (T0) is `tier_required` before anything is read', async () => {
    h.session.kybTier = 'T0'
    commitment()
    expect(await ask()).toMatchObject({ status: 'refused', code: 'tier_required' })
    expect(h.executed).toHaveLength(0)
    expect(h.tokens).toHaveLength(0)
  })

  it('another organisation’s commitment reads as none: `not_found`', async () => {
    commitment({ exists: false })
    expect(await ask()).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(ran('insert into register.verification_request')).toHaveLength(0)
  })

  it('verified wins over every other reason', async () => {
    h.colleagues = [{ userId: 'u-2', name: 'Can Öz' }]
    commitment({ quality: 'verified', evidenced: false, open: true })
    expect(await ask()).toMatchObject({ status: 'refused', code: 'already_verified' })
  })

  it('0209: a SELL term not entered yet comes after verified and before everything else, and names the terms', async () => {
    h.colleagues = [{ userId: 'u-2', name: 'Can Öz' }]
    commitment({ pending: ['rollover', 'model_locked', 'committed_rate'], evidenced: false, open: true })
    expect(await ask()).toMatchObject({ status: 'refused', code: 'terms_not_entered', detail: 'committed_rate,model_locked' })
    commitment({ quality: 'verified', pending: ['model_locked'] })
    h.responders.reverse()
    expect(await ask()).toMatchObject({ status: 'refused', code: 'already_verified' })
  })

  it('0209: the other terms "Not entered yet" do not stop the ask', async () => {
    commitment({ pending: ['min_draw_per_period', 'termination_fee', 'rollover', 'region', 'portable'], version: 4 })
    respond((t) => (t.startsWith('insert into register.verification_request') ? [{ id: REQUEST }] : undefined))
    expect(await ask()).toMatchObject({ status: 'ok', code: 'terms_check_requested', ref: COMMITMENT })
    expect(ran('insert into register.verification_request')[0].params).toEqual([h.session.organizationId, COMMITMENT, 4, h.session.userId])
  })

  it('0209: no Order Form is `order_form_required` — the one place it is required — before an open request and a colleague', async () => {
    h.colleagues = [{ userId: 'u-2', name: 'Can Öz' }]
    commitment({ evidenced: false, open: true })
    expect(await ask()).toMatchObject({ status: 'refused', code: 'order_form_required' })
    expect(h.colleagueCalls).toBe(0)
    expect(h.tokens).toHaveLength(0)
    expect(h.audited.find((a) => a.meta?.reason === 'order_form_required')).toMatchObject({ action: 'register.terms_check.request' })
  })

  it('an open request comes before a colleague, and the colleagues are not even read', async () => {
    h.colleagues = [{ userId: 'u-2', name: 'Can Öz' }]
    commitment({ open: true })
    expect(await ask()).toMatchObject({ status: 'refused', code: 'already_requested' })
    expect(h.colleagueCalls).toBe(0)
  })

  it('SEC2-022: returned for its party (or another reason) and unchanged since — refused before the colleague question', async () => {
    h.colleagues = [{ userId: 'u-2', name: 'Can Öz' }]
    commitment({ returnedUnchanged: true })
    expect(await ask()).toMatchObject({ status: 'refused', code: 'terms_check_returned_unchanged' })
    expect(h.colleagueCalls).toBe(0)
    expect(ran('insert into register.verification_request')).toHaveLength(0)
  })

  it('SEC2-022: the eleventh ask of the day is refused, and no refusal above spends an ask', async () => {
    commitment({ open: true })
    await ask()
    expect(h.tokens).toHaveLength(0)
    h.responders.length = 0
    commitment()
    h.budgetLeft = false
    expect(await ask()).toMatchObject({ status: 'refused', code: 'terms_check_ask_limit' })
    expect(h.tokens).toEqual([{ key: `register.terms_check.request:tenant:${h.session.organizationId}`, limit: 10, window: 24 * 60 }])
    expect(ran('insert into register.verification_request')).toHaveLength(0)
  })

  it('a colleague who authored no term can verify it: `colleague_can_verify`, naming them', async () => {
    h.colleagues = [
      { userId: 'u-2', name: 'Can Öz' },
      { userId: 'u-3', name: 'Lin Chen' },
    ]
    commitment()
    expect(await ask()).toMatchObject({ status: 'refused', code: 'colleague_can_verify', detail: 'Can Öz and Lin Chen' })
    expect(ran('insert into register.verification_request')).toHaveLength(0)
    // The audit row carries the code, never the names; nothing is stored for a replay.
    expect(JSON.stringify(h.audited)).not.toContain('Can Öz')
    expect(h.stored).toHaveLength(0)
  })
})

describe('requestTermsCheckAction — the request', () => {
  it('is written open at the commitment’s current version, by the session’s person, and audited', async () => {
    commitment({ version: 7 })
    respond((t) => (t.startsWith('insert into register.verification_request') ? [{ id: REQUEST }] : undefined))
    expect(await ask()).toMatchObject({ status: 'ok', code: 'terms_check_requested', ref: COMMITMENT })
    const insert = ran('insert into register.verification_request')
    expect(insert).toHaveLength(1)
    expect(insert[0].text).toContain('(tenant_id, commitment_id, commitment_version, requested_by)')
    expect(insert[0].params).toEqual([h.session.organizationId, COMMITMENT, 7, h.session.userId])
    expect(h.audited.find((a) => a.meta?.request_id)).toMatchObject({
      action: 'register.terms_check.request',
      tenantId: h.session.organizationId,
      resource: `commitment:${COMMITMENT}`,
      meta: { outcome: 'ok', request_id: REQUEST, commitment_version: 7 },
    })
  })

  it.each([
    ['a term moved between the read and the insert', Object.assign(new Error('query failed'), { cause: Object.assign(new Error('terms_changed: a request names the commitment\'s current version'), { code: '23514' }) }), 'terms_changed'],
    ['a colleague verified it meanwhile', Object.assign(new Error('query failed'), { cause: Object.assign(new Error('already_verified: a verified commitment needs no terms check'), { code: '23514' }) }), 'already_verified'],
    ['a second tab asked first', Object.assign(new Error('duplicate key'), { code: '23505' }), 'already_requested'],
    ['0205: returned unchanged meanwhile', Object.assign(new Error('query failed'), { cause: Object.assign(new Error('terms_check_returned_unchanged: we returned these terms'), { code: '23514' }) }), 'terms_check_returned_unchanged'],
    ['0209: a sell term was reopened meanwhile', Object.assign(new Error('query failed'), { cause: Object.assign(new Error('terms_not_entered: the committed rate and the model lock are entered'), { code: '23514' }) }), 'terms_not_entered'],
    ['0209: the Order Form went meanwhile (the database says commitment_unevidenced)', Object.assign(new Error('query failed'), { cause: Object.assign(new Error('commitment_unevidenced: the terms are checked against the Order Form'), { code: '23514' }) }), 'order_form_required'],
  ])('the database’s own refusal lands on the same words: %s', async (_what, err, code) => {
    commitment()
    respond((t) => (t.startsWith('insert into register.verification_request') ? err : undefined))
    expect(await ask()).toMatchObject({ status: 'refused', code })
  })
})

describe('colleagueVerifiers — confirmed colleagues only (SEC2-006, SEC2-027)', () => {
  it('asks for the confirmed holders, drops the authors, and names nobody for an unauthored commitment', async () => {
    const actual = await vi.importActual<typeof import('@/lib/queries/register/terms-check')>('@/lib/queries/register/terms-check')
    h.holders = { sign: [{ userId: 'u-1', name: 'Ayşe Demir' }, { userId: 'u-2', name: 'Can Öz' }], buy: [] }
    // Revision 0 names someone; Ayşe authored a term.
    respond((t) => (t.startsWith('select exists (select 1 from register.commitment_revision r0') ? [{ authored: true }] : undefined))
    respond((t) => (t.startsWith('select distinct a.user_id::text as user_id') ? [{ user_id: 'u-1' }] : undefined))
    expect(await actual.colleagueVerifiers(h.session.organizationId, COMMITMENT)).toEqual([{ userId: 'u-2', name: 'Can Öz' }])
    expect(h.holderOpts).toEqual([{ confirmedOnly: true }])
    h.responders.length = 0
    respond((t) => (t.startsWith('select exists (select 1 from register.commitment_revision r0') ? [{ authored: false }] : undefined))
    expect(await actual.colleagueVerifiers(h.session.organizationId, COMMITMENT)).toEqual([])
  })

  it('0209: a commitment with a term not entered yet has no colleague verifier (a colleague verifies every term)', async () => {
    const actual = await vi.importActual<typeof import('@/lib/queries/register/terms-check')>('@/lib/queries/register/terms-check')
    h.holders = { sign: [{ userId: 'u-2', name: 'Can Öz' }], buy: [] }
    respond((t) => (t.startsWith('select exists (select 1 from register.commitment_revision r0') ? [{ authored: true, pending: 3 }] : undefined))
    expect(await actual.colleagueVerifiers(h.session.organizationId, COMMITMENT)).toEqual([])
    const read = h.executed.find((e) => e.text.startsWith('select exists (select 1 from register.commitment_revision r0'))!
    expect(read.text).toContain('cardinality(c.terms_pending) as pending')
    h.responders.length = 0
    respond((t) => (t.startsWith('select exists (select 1 from register.commitment_revision r0') ? [{ authored: true, pending: 0 }] : undefined))
    expect(await actual.colleagueVerifiers(h.session.organizationId, COMMITMENT)).toEqual([{ userId: 'u-2', name: 'Can Öz' }])
  })
})

describe('withdrawTermsCheckAction', () => {
  it('takes back an open request of this organisation, and audits it', async () => {
    respond((t) => (t.startsWith('update register.verification_request set state = \'withdrawn\'') ? [{ id: REQUEST, commitment_id: COMMITMENT }] : undefined))
    expect(await withdraw()).toMatchObject({ status: 'ok', code: 'terms_check_withdrawn' })
    const upd = ran("update register.verification_request set state = 'withdrawn'")
    expect(upd[0].text).toContain("and state = 'open'")
    expect(h.audited.find((a) => a.meta?.request_id)).toMatchObject({ action: 'register.terms_check.withdraw', resource: `commitment:${COMMITMENT}` })
  })

  it('anything else — decided, superseded, another organisation’s — is `request_not_open`', async () => {
    expect(await withdraw()).toMatchObject({ status: 'refused', code: 'request_not_open' })
  })

  it('an impersonated session withdraws nothing', async () => {
    h.session.impersonatedBy = '77777777-7777-4777-8777-777777777777'
    expect(await withdraw()).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.executed).toHaveLength(0)
  })
})
