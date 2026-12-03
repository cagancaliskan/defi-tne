/* Who may verify, and who may ask us — the two refusal orders (lib/queries/register/terms-check.ts
   `verifyRefusalOf`, `askRefusalOf`), and `verifyCommitmentAction` refusing through them (B1-S N-2,
   N-11; SECURITY-R2 SEC2-006, SEC2-022, SEC2-023, SEC2-027; BUILD-SPEC-W3-7 V6).

   Pinned here:
     · verify: permission → already_verified → terms_not_entered → the two rate checks →
       verifier_must_differ → verification_needs_compliance → tier_required → verifier_unconfirmed →
       order_form_not_opened (at submit only — a page offers Verify before the Order Form is opened);
     · ask: permission → tier_required → already_verified → terms_not_entered (0209: the two SELL
       terms only) → order_form_required → already_requested → terms_check_returned_unchanged;
     · `verifyCommitmentAction` answers with the same code, under the row lock, and writes nothing;
       a race the database wins (0205/0206) lands on the same words;
     · `verifierStanding` is `{ canVerify, verifyRefusal, mayAskUs, askRefusal }` from those orders.
   The request's and the confirm's own `terms_not_entered`: tests/actions/register/terms-check.test.ts
   and tests/actions/compliance/terms-check.test.ts. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { StandingFacts } from '@/lib/queries/register/terms-check'

type Row = Record<string, unknown>

const h = vi.hoisted(() => ({
  audited: [] as { action: string; meta?: Record<string, unknown> }[],
  executed: [] as { text: string; params: unknown[] }[],
  facts: null as null | Record<string, unknown>,
  authors: [] as string[],
  colleagues: [] as { userId: string; name: string }[],
  updateError: null as Error | null,
  run: null as null | ((q: unknown) => Record<string, unknown>[]),
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Helen Vasquez',
    email: 'helen@northwind.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Northwind Systems',
    role: 'signing_officer' as string,
    orgType: 'customer',
    kybTier: 'T2',
    grants: [] as string[],
    accountKind: 'company',
    activeMembers: 4,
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
    tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId, grants: [], accountKind: 'company', activeMembers: 4,
  }),
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/queries/auth/authority', () => ({
  authorityHoldersOf: async () => ({ sign: h.colleagues, buy: [] }),
}))
vi.mock('@/lib/db/withSession', () => ({
  withSession: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn({ execute: async (q: unknown) => h.run!(q) }),
  withStaff: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn({ execute: async (q: unknown) => h.run!(q) }),
}))
vi.mock('@/lib/queries/register/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/register/sql')>()
  const dialect = new PgDialect()
  function run(query: Parameters<typeof dialect.sqlToQuery>[0]): Row[] {
    const { sql, params } = dialect.sqlToQuery(query)
    const text = sql.replace(/\s+/g, ' ').trim()
    h.executed.push({ text, params })
    if (text.startsWith('select c.data_quality::text as data_quality, c.version')) return h.facts ? [h.facts] : []
    if (text.startsWith('select distinct a.user_id::text as user_id')) return h.authors.map((u) => ({ user_id: u }))
    if (text.startsWith('select exists (select 1 from register.commitment_revision r0')) return [{ authored: h.facts?.authored ?? true }]
    if (text.startsWith("update register.commitment set data_quality = 'verified'") && h.updateError) throw h.updateError
    if (text.startsWith('select register.record_observed_bilateral(')) return [{ ref: null }]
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

const { verifyCommitmentAction } = await import('@/lib/actions/register/commitments')
const { verifyRefusalOf, askRefusalOf, verifierStanding } = await import('@/lib/queries/register/terms-check')

const KEY = 'idem-key-0001'
const COMMITMENT = '44444444-4444-4444-8444-444444444444'
const IDLE = { status: 'idle' } as const

const OK_FACTS: StandingFacts = {
  dataQuality: 'unverified',
  version: 3,
  evidenced: true,
  pending: 0,
  authored: true,
  isAuthor: false,
  rateNotPositive: false,
  rateImplausible: false,
  openRequest: false,
  returnedUnchanged: false,
  confirmed: true,
  orderFormOpened: true,
}
const WHO = { holdsVerb: true, tier: 'T2' as const }

function dbFacts(f: Partial<StandingFacts> = {}) {
  const x = { ...OK_FACTS, ...f }
  h.facts = {
    data_quality: x.dataQuality,
    version: x.version,
    evidenced: x.evidenced,
    pending: x.pending,
    authored: x.authored,
    rate_not_positive: x.rateNotPositive,
    rate_implausible: x.rateImplausible,
    open_request: x.openRequest,
    returned_unchanged: x.returnedUnchanged,
    confirmed: x.confirmed,
    order_form_opened: x.orderFormOpened,
  }
  h.authors = x.isAuthor ? [h.session.userId] : []
}

const verify = () => {
  const f = new FormData()
  for (const [k, v] of Object.entries({ idempotencyKey: KEY, commitmentId: COMMITMENT, confirm: 'on' })) f.append(k, v)
  return verifyCommitmentAction(IDLE, f)
}

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.facts = null
  h.authors = []
  h.colleagues = []
  h.updateError = null
  h.session.role = 'signing_officer'
  h.session.kybTier = 'T2'
  h.session.impersonatedBy = null
})

describe('verifyRefusalOf — the order verify mode and the action share', () => {
  const ORDER: [Partial<StandingFacts>, { tier?: 'T0' | 'T2'; holdsVerb?: boolean }, string][] = [
    [{ dataQuality: 'verified', pending: 2 }, { holdsVerb: false }, 'permission_denied'],
    [{ dataQuality: 'verified', pending: 2 }, {}, 'already_verified'],
    [{ pending: 2, rateNotPositive: true, isAuthor: true }, {}, 'terms_not_entered'],
    [{ rateNotPositive: true, rateImplausible: true, isAuthor: true }, {}, 'committed_rate_not_positive'],
    [{ rateImplausible: true, isAuthor: true }, {}, 'attested_rate_implausible'],
    [{ isAuthor: true, authored: false, confirmed: false }, { tier: 'T0' }, 'verifier_must_differ'],
    [{ authored: false, confirmed: false }, { tier: 'T0' }, 'verification_needs_compliance'],
    [{ confirmed: false }, { tier: 'T0' }, 'tier_required'],
    [{ confirmed: false, orderFormOpened: false }, {}, 'verifier_unconfirmed'],
    [{ orderFormOpened: false }, {}, 'order_form_not_opened'],
  ]
  it.each(ORDER)('%j %j → %s', (f, who, code) => {
    expect(verifyRefusalOf({ ...OK_FACTS, ...f }, { ...WHO, ...who }, { atSubmit: true })).toBe(code)
  })

  it('a page is told Verify before the Order Form is opened; the act is not', () => {
    const f = { ...OK_FACTS, orderFormOpened: false }
    expect(verifyRefusalOf(f, WHO, { atSubmit: false })).toBeNull()
    expect(verifyRefusalOf(f, WHO, { atSubmit: true })).toBe('order_form_not_opened')
  })
})

describe('askRefusalOf — the order the request action and the page share', () => {
  const ORDER: [Partial<StandingFacts>, { tier?: 'T0' | 'T2'; holdsVerb?: boolean }, string][] = [
    [{ dataQuality: 'verified' }, { holdsVerb: false, tier: 'T0' }, 'permission_denied'],
    [{ dataQuality: 'verified' }, { tier: 'T0' }, 'tier_required'],
    [{ dataQuality: 'verified', pending: 1 }, {}, 'already_verified'],
    [{ pending: 1, sellPending: ['model_locked'], evidenced: false, openRequest: true }, {}, 'terms_not_entered'],
    [{ pending: 16, evidenced: false, openRequest: true, returnedUnchanged: true }, {}, 'order_form_required'],
    [{ openRequest: true, returnedUnchanged: true }, {}, 'already_requested'],
    [{ returnedUnchanged: true }, {}, 'terms_check_returned_unchanged'],
  ]
  it.each(ORDER)('%j %j → %s', (f, who, code) => {
    expect(askRefusalOf({ ...OK_FACTS, ...f }, { ...WHO, ...who })).toBe(code)
  })

  it('an author may still ask; an unconfirmed person may still ask', () => {
    expect(askRefusalOf({ ...OK_FACTS, isAuthor: true, confirmed: false }, WHO)).toBeNull()
  })

  it('0209: the other terms "Not entered yet" do not stop the ask — they stop a colleague’s verify', () => {
    expect(askRefusalOf({ ...OK_FACTS, pending: 16, sellPending: [] }, WHO)).toBeNull()
    expect(verifyRefusalOf({ ...OK_FACTS, pending: 16, sellPending: [] }, WHO, { atSubmit: false })).toBe('terms_not_entered')
  })
})

describe('verifyCommitmentAction refuses through the same order, under the lock, writing nothing', () => {
  it.each([
    [{ pending: 3 }, 'terms_not_entered'],
    [{ authored: false }, 'verification_needs_compliance'],
    [{ confirmed: false }, 'verifier_unconfirmed'],
    [{ orderFormOpened: false }, 'order_form_not_opened'],
    [{ isAuthor: true }, 'verifier_must_differ'],
  ] as const)('%j → %s', async (f, code) => {
    dbFacts(f)
    expect(await verify()).toMatchObject({ status: 'refused', code })
    expect(h.executed.find((e) => e.text.startsWith('select c.data_quality::text as data_quality'))?.text).toContain('for update of c')
    expect(h.executed.filter((e) => e.text.startsWith('update register.commitment'))).toHaveLength(0)
  })

  it('an organisation not verified yet: `tier_required`', async () => {
    h.session.kybTier = 'T0'
    dbFacts()
    expect(await verify()).toMatchObject({ status: 'refused', code: 'tier_required' })
  })

  it('another organisation’s commitment: `not_found`', async () => {
    expect(await verify()).toMatchObject({ status: 'refused', code: 'not_found' })
  })

  it.each(['verifier_unconfirmed', 'verification_needs_compliance', 'terms_not_entered', 'verifier_must_differ'])('the database wins a race with %s — the same code, not an error', async (code) => {
    dbFacts()
    h.updateError = Object.assign(new Error('query failed'), { cause: Object.assign(new Error(`${code}: refused`), { code: '42501' }) })
    expect(await verify()).toMatchObject({ status: 'refused', code })
  })

  it('verifies when nothing stands in the way', async () => {
    dbFacts()
    expect(await verify()).toMatchObject({ status: 'ok', code: 'commitment_verified' })
    expect(h.audited.find((a) => a.action === 'register.commitment.verify')).toBeTruthy()
  })
})

describe('verifierStanding — what verify mode is drawn from (V6; hand-off H-9)', () => {
  it('a colleague who may verify, and may not ask us while they can', async () => {
    dbFacts({ orderFormOpened: false })
    h.colleagues = [{ userId: h.session.userId, name: 'Helen Vasquez' }]
    expect(await verifierStanding(h.session as never, COMMITMENT)).toEqual({ canVerify: true, verifyRefusal: null, mayAskUs: false, askRefusal: 'permission_denied' })
  })

  it('the one-person owner at T0: cannot verify, and is told to verify the company first', async () => {
    h.session.role = 'owner'
    h.session.kybTier = 'T0'
    dbFacts({ isAuthor: true, confirmed: false })
    expect(await verifierStanding(h.session as never, COMMITMENT)).toEqual({ canVerify: false, verifyRefusal: 'permission_denied', mayAskUs: false, askRefusal: 'tier_required' })
  })

  it('the finops author at T2 with a confirmed colleague is pointed at the colleague', async () => {
    h.session.role = 'finops'
    dbFacts({ isAuthor: true })
    h.colleagues = [{ userId: '33333333-3333-4333-8333-333333333333', name: 'Helen Vasquez' }]
    expect(await verifierStanding(h.session as never, COMMITMENT)).toMatchObject({ canVerify: false, mayAskUs: false, askRefusal: 'colleague_can_verify' })
    h.colleagues = []
    expect(await verifierStanding(h.session as never, COMMITMENT)).toMatchObject({ mayAskUs: true, askRefusal: null })
  })

  it('an impersonated session may do neither; another organisation’s id is not found', async () => {
    h.session.impersonatedBy = '77777777-7777-4777-8777-777777777777'
    dbFacts()
    expect(await verifierStanding(h.session as never, COMMITMENT)).toMatchObject({ canVerify: false, mayAskUs: false })
    h.session.impersonatedBy = null
    h.facts = null
    expect(await verifierStanding(h.session as never, COMMITMENT)).toEqual({ canVerify: false, verifyRefusal: null, mayAskUs: false, askRefusal: 'not_found' })
    expect(await verifierStanding(h.session as never, 'not-a-uuid')).toMatchObject({ askRefusal: 'not_found' })
  })
})
