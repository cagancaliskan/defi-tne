/* Who signs off an accounting check (lib/actions/register/lease.ts; DECISIONS-SPEC D14, J17, J35;
   W2-L6) — the weakness the batch-1 check found: C0 gave `owner` the `register.lease.review` verb,
   and until this lane the action never asked whether the company had a finance seat.

   Pinned here, through `guardedRegister()` with the database scripted:
     · an owner with NO active finance seat reviews — the row is stamped and audited;
     · an owner WITH one is refused `finance_reviews`, naming who reviews, before any row is read;
     · a finance seat reviews without the question being asked;
     · a failed read of the finance seats fails the action — it never lets the owner through;
     · the page and the action ask the same pure question (`mayReviewLease`);
     · B1-S N-2 (plan F5): a verdict on a commitment whose terms are not entered yet is refused
       `terms_not_entered` — after `finance_reviews` and `not_found`, before any stamp. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>

const h = vi.hoisted(() => ({
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  executed: [] as { text: string; params: unknown[] }[],
  reviewers: [] as string[] | Error,
  asked: 0,
  /** `cardinality(terms_pending)` of the assessed commitment, as `execute` hands it back. */
  pending: '0' as string | null,
  found: true,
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
    activeMembers: 2,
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
    tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId, grants: [], accountKind: 'company', activeMembers: 2,
  }),
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, resource: i.resource, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/queries/register/lease-review', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/register/lease-review')>()
  return {
    ...actual,
    financeReviewersOf: async () => {
      h.asked++
      if (h.reviewers instanceof Error) throw h.reviewers
      return h.reviewers
    },
  }
})
vi.mock('@/lib/queries/register/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/register/sql')>()
  const dialect = new PgDialect()
  function run(query: Parameters<typeof dialect.sqlToQuery>[0]): Row[] {
    const { sql, params } = dialect.sqlToQuery(query)
    const text = sql.replace(/\s+/g, ' ').trim()
    h.executed.push({ text, params })
    if (text.startsWith('select id::text, commitment_id::text, reviewed_by::text')) return h.found ? [{ id: ASSESSMENT, commitment_id: COMMITMENT, reviewed_by: null, pending: h.pending }] : []
    return []
  }
  const tx = { execute: async (q: unknown) => run(q as never) }
  return {
    ...actual,
    asRegisterTenant: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx),
    one: async (_tx: unknown, q: unknown) => run(q as never)[0] ?? null,
  }
})

const ASSESSMENT = '44444444-4444-4444-8444-444444444444'
const COMMITMENT = '55555555-5555-4555-8555-555555555555'

const { reviewLeaseAction } = await import('@/lib/actions/register/lease')
const { mayReviewLease } = await import('@/lib/queries/register/lease-review')

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const review = (locale = 'en') => reviewLeaseAction({ status: 'idle' }, form({ idempotencyKey: 'idem-key-0001', locale, assessmentId: ASSESSMENT }))
const stamped = () => h.executed.filter((e) => e.text.startsWith('update register.lease_assessment set reviewed_by'))

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.reviewers = []
  h.asked = 0
  h.pending = '0'
  h.found = true
  h.session.role = 'owner'
})

describe('an owner signs off accounting checks only where nobody is in finance (D14, J17)', () => {
  it('an owner with no active finance seat reviews: the row is stamped and audited', async () => {
    expect(await review()).toMatchObject({ status: 'ok', code: 'lease_reviewed' })
    expect(stamped()).toHaveLength(1)
    expect(h.audited.find((a) => a.action === 'register.lease.review')).toMatchObject({ resource: `commitment:${COMMITMENT}` })
  })

  it('an owner with one is refused `finance_reviews`, naming who reviews, before any row is read', async () => {
    h.reviewers = ['Can Öz', 'Lin Chen']
    expect(await review()).toMatchObject({ status: 'refused', code: 'finance_reviews', detail: 'Can Öz and Lin Chen' })
    expect(h.executed).toHaveLength(0)
    expect(h.audited).toContainEqual(expect.objectContaining({ action: 'register.lease.review.request', meta: expect.objectContaining({ outcome: 'refused', reason: 'finance_reviews' }) }))
  })

  it('the names are joined in the page’s language', async () => {
    h.reviewers = ['Can Öz', 'Lin Chen']
    expect(await review('tr')).toMatchObject({ status: 'refused', code: 'finance_reviews', detail: 'Can Öz ve Lin Chen' })
  })

  it('a finance seat reviews, and the finance seats are not even read', async () => {
    h.session.role = 'finance'
    h.reviewers = ['Can Öz']
    expect(await review()).toMatchObject({ status: 'ok', code: 'lease_reviewed' })
    expect(h.asked).toBe(0)
  })

  it('a read of the finance seats that fails fails the action — it never waves the owner through', async () => {
    h.reviewers = new Error('connection lost')
    expect(await review()).toMatchObject({ status: 'error', code: 'action_failed' })
    expect(stamped()).toHaveLength(0)
  })

  it.each(['admin', 'finops', 'engineer', 'viewer', 'signing_officer', 'buyer_officer'])('%s holds no review verb: `permission_denied`', async (role) => {
    h.session.role = role
    expect(await review()).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.asked).toBe(0)
  })
})

describe('B1-S N-2 · no accounting check is signed off on terms not entered yet (plan F5)', () => {
  it('reads the assessed commitment’s pending terms in the same statement as the assessment', async () => {
    h.session.role = 'finance'
    await review()
    const read = h.executed.find((e) => e.text.startsWith('select id::text, commitment_id::text, reviewed_by::text'))
    expect(read?.text).toMatch(/\(select cardinality\(c\.terms_pending\) from register\.commitment c where c\.id = lease_assessment\.commitment_id\) as pending/)
  })

  it.each([['finance'], ['owner']])('%s: a commitment with a pending term → `terms_not_entered`, nothing stamped, the refusal audited', async (role) => {
    h.session.role = role
    h.pending = '3'
    expect(await review()).toMatchObject({ status: 'refused', code: 'terms_not_entered' })
    expect(stamped()).toHaveLength(0)
    expect(h.audited.find((a) => a.action === 'register.lease.review')).toBeUndefined()
    expect(h.audited).toContainEqual(expect.objectContaining({ action: 'register.lease.review.request', meta: expect.objectContaining({ outcome: 'refused', reason: 'terms_not_entered' }) }))
  })

  it('`finance_reviews` comes first: an owner beside a finance seat is told who reviews, whatever the terms', async () => {
    h.reviewers = ['Can Öz']
    h.pending = '3'
    expect(await review()).toMatchObject({ status: 'refused', code: 'finance_reviews' })
    expect(h.executed).toHaveLength(0)
  })

  it('`not_found` comes before it: an assessment this organisation cannot see says nothing about its terms', async () => {
    h.session.role = 'finance'
    h.found = false
    h.pending = '3'
    expect(await review()).toMatchObject({ status: 'refused', code: 'not_found' })
  })

  it('no term pending (zero, or an old row read as null): the review goes ahead', async () => {
    h.session.role = 'finance'
    for (const pending of ['0', null]) {
      h.executed.length = 0
      h.pending = pending
      expect(await review()).toMatchObject({ status: 'ok', code: 'lease_reviewed' })
      expect(stamped()).toHaveLength(1)
    }
  })
})

describe('mayReviewLease — the page draws Review exactly where the action takes it', () => {
  it('answers the same four cases', () => {
    expect(mayReviewLease('owner', true, [])).toBe(true)
    expect(mayReviewLease('owner', true, ['Can Öz'])).toBe(false)
    expect(mayReviewLease('finance', true, ['Can Öz'])).toBe(true)
    expect(mayReviewLease('engineer', false, [])).toBe(false)
  })

  // /register/lease is Commitments' accounting view since B1-R (W3).
  it('the accounting view asks it, and fails closed when the read fails', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('app/[locale]/(customer)/register/commitments/page.tsx', 'utf8')
    expect(src).toMatch(/financeReviewersOf\(tenant\.tenantId\)/)
    expect(src).toMatch(/reviewers = null/)
    expect(src).toMatch(/const canReview = reviewers !== null && mayReviewLease\(/)
  })
})
