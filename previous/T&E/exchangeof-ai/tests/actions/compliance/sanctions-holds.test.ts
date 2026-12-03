/* Two compliance actions whose defects were the reviewer deciding on the wrong thing —
   SECURITY-R1 SEC-008 (lib/actions/compliance/sanctions.ts) and SEC-052 (lib/actions/
   compliance/holds.ts) — through `guarded()` with the database replaced by a scripted
   transaction. The grants and the policies behind them are tests/db/compliance-perimeter.test.ts.

   SEC-008 · a sanctions disposition
     · is ONE conditional update (`disposition is null`), so a second analyst gets
       `already_decided` and a missing screen `not_found`;
     · on a hit opens the per-organisation `seller` halt — never `settlement_run`, which both
       enforcement points read as "every payout in the venue" — under a per-organisation lock,
       only when none is open, all in the disposition's own transaction;
     · on a near miss or a clear opens nothing.
   SEC-052 · the amber hold
     · the staff attestation action is a refusal (`attestation_from_seller`), audited;
     · the decision reads the review's OWN listing (for update), refuses a posted listing that
       disagrees, counts only an attestation with its document, and updates once. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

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
    asCompliance: async (_s: unknown, fn: (tx: { execute: (q: unknown) => Promise<Row[]> }) => Promise<unknown>) => {
      h.transactions++
      return fn({ execute: async (q) => run(q as never) })
    },
    rows: async (_tx: unknown, q: unknown) => run(q as never),
  }
})

const sanctions = await import('@/lib/actions/compliance/sanctions')
const holds = await import('@/lib/actions/compliance/holds')

const KEY = 'idem-key-0001'
const SCREEN = '33333333-3333-4333-8333-333333333333'
const TENANT = '44444444-4444-4444-8444-444444444444'
const REVIEW = '55555555-5555-4555-8555-555555555555'
const LISTING = '66666666-6666-4666-8666-666666666666'
const OTHER_LISTING = '77777777-7777-4777-8777-777777777777'
const IDLE = { status: 'idle' } as const
const respond = (r: Responder) => h.responders.push(r)
const ran = (prefix: string) => h.executed.filter((e) => e.text.startsWith(prefix))

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.responders.length = 0
  h.transactions = 0
  h.session.role = 'compliance'
})

describe('a sanctions disposition (SEC-008)', () => {
  const dispose = () => sanctions.disposeScreenAction(IDLE, form({ idempotencyKey: KEY, screenId: SCREEN, disposition: 'Confirmed against the OFAC entry.' }))
  const written = (row: Row | null) => respond((t) => (t.startsWith('update compliance.sanctions_screen') ? (row ? [row] : []) : undefined))

  it('a disposed hit opens the SELLER halt for that organisation — never settlement_run — in the disposition’s own transaction', async () => {
    written({ tenant_id: TENANT, result: 'hit' })
    respond((t) => (t.startsWith('insert into ops.halt') ? [{ id: 'halt-1' }] : undefined))
    expect(await dispose()).toMatchObject({ status: 'ok', code: 'sanctions_hit_frozen' })
    expect(h.transactions).toBe(1)
    const update = ran('update compliance.sanctions_screen')[0]
    expect(update.text).toContain('disposed_at = ops.now()')
    expect(update.text).toContain('and disposition is null')
    const halt = ran('insert into ops.halt')[0]
    expect(halt.text).toContain("'seller'::ops.halt_scope")
    expect(halt.text).not.toContain('settlement_run')
    expect(halt.text).toContain("where h.scope = 'seller' and h.scope_ref =")
    expect(halt.params).toContain(TENANT)
    expect(halt.params).toContain(h.session.userId)
    // The per-organisation lock comes before the insert.
    const texts = h.executed.map((e) => e.text)
    expect(texts.findIndex((t) => t.startsWith('select pg_advisory_xact_lock'))).toBeLessThan(texts.findIndex((t) => t.startsWith('insert into ops.halt')))
    // Fix round (verifier 3 #11): the required intent row is written FIRST, before the transaction.
    expect(h.audited.map((a) => a.action)).toEqual(['compliance.sanctions.dispose', 'compliance.sanctions.dispose', 'compliance.halts.halted', 'compliance.sanctions.dispose'])
    expect(h.audited[0].meta).toMatchObject({ stage: 'intent', outcome: 'confirmed' })
    expect(h.audited[1].meta).toMatchObject({ result: 'hit', outcome: 'confirmed', halted: true })
    expect(h.audited[2].meta).toMatchObject({ scope: 'seller', scopeRef: TENANT, trigger: 'sanctions_hit' })
  })

  it('a hit on an organisation already under a seller halt opens no second one', async () => {
    written({ tenant_id: TENANT, result: 'hit' })
    expect(await dispose()).toMatchObject({ status: 'ok', code: 'sanctions_hit_frozen' })
    expect(h.audited[1].meta).toMatchObject({ result: 'hit', halted: false })
    expect(h.audited.map((a) => a.action)).not.toContain('compliance.halts.halted')
  })

  it('fix round: a hit the analyst finds a FALSE POSITIVE is recorded with its outcome and opens nothing', async () => {
    written({ tenant_id: TENANT, result: 'hit' })
    const state = await sanctions.disposeScreenAction(IDLE, form({ idempotencyKey: KEY, screenId: SCREEN, disposition: 'Different entity: other date of birth.', outcome: 'false_positive' }))
    expect(state).toMatchObject({ status: 'ok', code: 'sanctions_disposed' })
    expect(ran('insert into ops.halt')).toHaveLength(0)
    const update = ran('update compliance.sanctions_screen')[0]
    expect(update.text).toContain('disposition_outcome = case when result =')
    expect(update.params).toContain('false_positive')
    expect(h.audited[1].meta).toMatchObject({ result: 'hit', outcome: 'false_positive', halted: false })
  })

  it('an outcome that is neither is invalid; none at all reads as confirmed', async () => {
    expect((await sanctions.disposeScreenAction(IDLE, form({ idempotencyKey: KEY, screenId: SCREEN, disposition: 'x x x', outcome: 'cleared' }))).status).toBe('invalid')
  })

  it('a near miss is disposed and opens nothing', async () => {
    written({ tenant_id: TENANT, result: 'near_miss' })
    expect(await dispose()).toMatchObject({ status: 'ok', code: 'sanctions_disposed' })
    expect(ran('insert into ops.halt')).toHaveLength(0)
  })

  it('a second disposition is `already_decided`; a screen that does not exist is `not_found`', async () => {
    written(null)
    respond((t) => (t.startsWith('select id::text from compliance.sanctions_screen') ? [{ id: SCREEN }] : undefined))
    expect(await dispose()).toMatchObject({ status: 'refused', code: 'already_decided' })
    h.responders.length = 0
    written(null)
    expect(await dispose()).toMatchObject({ status: 'refused', code: 'not_found' })
  })
})

describe('the amber hold (SEC-052)', () => {
  const decide = (decision: 'release' | 'reject', listingId?: string) =>
    holds.decideHoldAction(IDLE, form({ idempotencyKey: KEY, reviewId: REVIEW, decision, ...(listingId ? { listingId } : {}) }))
  const review = (row: Row | null) =>
    respond((t) => (t.startsWith('select listing_id::text as listing_id, outcome from compliance.screen_review') ? (row ? [row] : []) : undefined))
  const attested = (n: number) =>
    respond((t) => (t.startsWith('select id::text from compliance.distress_attestation') ? Array.from({ length: n }, () => ({ id: 'att' })) : undefined))
  const updated = (ok: boolean) => respond((t) => (t.startsWith('update compliance.screen_review') ? (ok ? [{ id: REVIEW }] : []) : undefined))

  it('compliance can no longer record the seller’s attestation: `attestation_from_seller`, audited, nothing written', async () => {
    const state = await holds.recordDistressAttestationAction(IDLE, form({ idempotencyKey: KEY, listingId: LISTING, tenantId: TENANT, expiryWithinDays: '30' }))
    expect(state).toMatchObject({ status: 'refused', code: 'attestation_from_seller' })
    expect(h.executed).toHaveLength(0)
    expect(h.audited).toEqual([{ action: 'compliance.holds.distress_attestation_recorded', meta: { outcome: 'refused', reason: 'attestation_from_seller' } }])
  })

  it('a release reads the review FOR UPDATE and counts only its own listing’s attestation, with a document', async () => {
    review({ listing_id: LISTING, outcome: null })
    attested(1)
    updated(true)
    expect(await decide('release', LISTING)).toMatchObject({ status: 'ok', code: 'hold_released' })
    expect(h.transactions).toBe(1)
    expect(ran('select listing_id::text as listing_id, outcome from compliance.screen_review')[0].text).toContain('for update')
    const att = ran('select id::text from compliance.distress_attestation')[0]
    expect(att.params).toEqual([LISTING])
    expect(att.text).toContain('document_id is not null')
    expect(ran('update compliance.screen_review')[0].text).toContain('and outcome is null')
    expect(h.audited[0]).toEqual({ action: 'compliance.holds.decided', meta: { decision: 'release', listingId: LISTING } })
  })

  it('another listing’s attestation cannot release this hold: a posted listing that is not the review’s is `not_found`', async () => {
    review({ listing_id: LISTING, outcome: null })
    attested(1)
    expect(await decide('release', OTHER_LISTING)).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(ran('update compliance.screen_review')).toHaveLength(0)
  })

  it('no seller-signed attestation on the review’s own listing is `distress_attestation_required`', async () => {
    review({ listing_id: LISTING, outcome: null })
    attested(0)
    expect(await decide('release')).toMatchObject({ status: 'refused', code: 'distress_attestation_required' })
  })

  it('a decided review, or one decided between the read and the write, is `already_decided`', async () => {
    review({ listing_id: LISTING, outcome: 'approved' })
    expect(await decide('reject')).toMatchObject({ status: 'refused', code: 'already_decided' })
    h.responders.length = 0
    review({ listing_id: LISTING, outcome: null })
    updated(false)
    expect(await decide('reject')).toMatchObject({ status: 'refused', code: 'already_decided' })
  })
})
