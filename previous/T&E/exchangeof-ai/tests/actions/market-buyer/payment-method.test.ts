/* `verifyPaymentMethod` (lib/actions/market-buyer/payment-method.ts) refuses a method the
   buyer no longer holds — chip build F5, 23 Sep 2026.

   The bug: /market/payment-method lists removed (inactive) methods, rendered Verify on them,
   and painted their status chip "needs you". The action's UPDATE is guarded by `and active`,
   so it changed 0 rows — and then returned ok('verified'). A click on a removed card said
   "verified" and verified nothing. Now:

     · an inactive method is refused `payment_method_missing` before anything is written;
     · an UPDATE that changes 0 rows (the method was removed between the read and the write)
       is refused too — never ok;
     · an active method is still verified when the PROCESSOR says so, and anything else the
       processor answers (failed, pending, or "I do not hold this method") refuses
       `payment_method_unverified`.

   Round 4 · Part 3 (lane L3b): verification is the processor's answer
   (`payments.paymentMethodStatus`, through lib/payments/method.ts `methodVerdict`), never the
   mock's own rule — this module no longer imports adapters/mock/rules. The typed
   `addPaymentMethod` is gone: a method is added on the processor's own page
   (`/go/payment-method`; tests/db/payment-method-v2.test.ts drives that trip on a clone).

   Pure TypeScript, no database (tests/actions/** convention — vitest.config.ts): the session,
   permission check, audit writer, idempotency store and both SQL doors are mocked, mirroring
   tests/actions/admin/instruments.test.ts. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  /** The row the buyer's own session reads, or null for "no such method". */
  row: null as null | { id: string; processor_ref: string | null; active: boolean },
  /** What the processor answers about the row's method. */
  verdict: 'verified' as 'verified' | 'pending' | 'failed' | 'unknown',
  asked: [] as string[],
  /** How many rows the platform's UPDATE changes (0 = removed in between). */
  updatedCount: 1,
  updates: 0,
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Buyer Officer',
    email: 'buyer-officer@buyer.example',
    status: 'active' as const,
    locale: 'en' as const,
    organizationId: '33333333-3333-4333-8333-333333333333',
    organizationName: 'Buyer Org',
    role: 'buyer_officer' as const,
    orgType: 'buyer' as const,
    kybTier: 'T1' as const,
    memberships: [],
    impersonatedBy: null,
    ip: '203.0.113.9',
  },
}))

const METHOD_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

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

vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  requireSession: async () => h.session,
  activeTenant: (s: typeof h.session) => ({ tenantId: s.organizationId, userId: s.userId, orgType: s.orgType, role: s.role }),
}))

vi.mock('@/lib/auth/access', () => ({
  assert: () => {},
}))

vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: { action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push(input)
    return `audit-${h.audited.length}`
  },
}))

vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T>(_key: string, _action: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))

/* The platform's door: the UPDATE runs through it. */
vi.mock('@/lib/queries/auth/sql', () => ({
  asStaff: async <T>(_userId: unknown, fn: (tx: unknown) => Promise<T>) => {
    h.updates += 1
    return fn({ door: 'staff' })
  },
}))

/* Both statements go through this file's `rows`: the buyer's own read returns the scripted
   row (or nothing); the platform's UPDATE … returning id changes `updatedCount` rows. */
vi.mock('@/lib/queries/market-buyer/sql', () => ({
  asBuyerTenant: async <T>(_ctx: unknown, fn: (tx: unknown) => Promise<T>) => fn({ door: 'buyer' }),
  raw: (strings: readonly string[], ...values: unknown[]) => ({ strings, values }),
  rows: async (tx: { door?: string }, query: { strings: readonly string[] }) => {
    const text = query.strings.join('?').trim().toLowerCase()
    if (tx.door === 'buyer' && text.startsWith('select')) return h.row ? [h.row] : []
    if (tx.door === 'buyer' && text.startsWith('insert')) return [{ id: METHOD_ID }]
    if (tx.door === 'staff' && text.startsWith('update')) {
      expect(text, 'the write stays guarded by `active` and reports what it changed').toMatch(/\band active returning id/)
      return Array.from({ length: h.updatedCount }, () => ({ id: METHOD_ID }))
    }
    return []
  },
}))

/* The processor's word (lib/payments/method.ts): scripted, and every question it is asked recorded. */
vi.mock('@/lib/payments/method', () => ({
  methodVerdict: async (ref: string) => {
    h.asked.push(ref)
    return h.verdict
  },
}))

const { verifyPaymentMethod } = await import('@/lib/actions/market-buyer/payment-method')

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

const verify = () => verifyPaymentMethod({ status: 'idle' }, form({ id: METHOD_ID, idempotencyKey: 'k'.repeat(10) }))

beforeEach(() => {
  h.audited.length = 0
  h.row = { id: METHOD_ID, processor_ref: 'pm_hosted_1', active: true }
  h.verdict = 'verified'
  h.asked.length = 0
  h.updatedCount = 1
  h.updates = 0
})

describe('verifyPaymentMethod refuses a method the buyer no longer holds (chip build F5)', () => {
  it('an active, unverified method is verified when the processor says so', async () => {
    const state = await verify()
    expect(state).toMatchObject({ status: 'ok', code: 'verified' })
    expect(h.updates).toBe(1)
    expect(h.asked, 'the processor is asked about the method it holds').toEqual(['pm_hosted_1'])
  })

  it('an inactive (removed) method is refused payment_method_missing, and nothing is written', async () => {
    h.row = { id: METHOD_ID, processor_ref: 'pm_hosted_1', active: false }
    const state = await verify()
    expect(state).toMatchObject({ status: 'refused', code: 'payment_method_missing', detail: 'inactive' })
    expect(h.updates, 'no UPDATE runs for a removed method').toBe(0)
    expect(h.audited.some((a) => a.meta?.outcome === 'refused' && a.meta?.reason === 'payment_method_missing')).toBe(true)
  })

  it('an UPDATE that changes 0 rows is a refusal, never ok("verified")', async () => {
    h.updatedCount = 0
    const state = await verify()
    expect(state.status).toBe('refused')
    expect(state).toMatchObject({ code: 'payment_method_missing', detail: 'inactive' })
    expect(h.audited.some((a) => a.action === 'market_buyer.payment_method.verify' && a.meta?.outcome === 'ok')).toBe(false)
  })

  it('no such method is still refused payment_method_missing', async () => {
    h.row = null
    const state = await verify()
    expect(state).toMatchObject({ status: 'refused', code: 'payment_method_missing' })
    expect(h.updates).toBe(0)
  })

  it('a method the processor declined, still checks, or does not hold is refused payment_method_unverified — nothing written', async () => {
    for (const verdict of ['failed', 'pending', 'unknown'] as const) {
      h.verdict = verdict
      h.updates = 0
      h.audited.length = 0
      const state = await verify()
      expect(state, verdict).toMatchObject({ status: 'refused', code: 'payment_method_unverified' })
      expect(h.updates, verdict).toBe(0)
      const outcome = verdict === 'pending' ? 'verification_pending' : 'verification_failed'
      expect(h.audited.some((a) => a.action === 'market_buyer.payment_method.verify' && a.meta?.outcome === outcome), verdict).toBe(true)
    }
  })

  it('an open hosted session (no method yet) is not on file: payment_method_missing, and the processor is not asked', async () => {
    h.row = { id: METHOD_ID, processor_ref: null, active: false }
    const state = await verify()
    expect(state).toMatchObject({ status: 'refused', code: 'payment_method_missing' })
    expect(h.asked).toEqual([])
  })
})

describe('the module reaches the processor only through the adapter (Round 4 · Part 3, lane L3b)', () => {
  it('no typed add action, and no import of the mock', async () => {
    const mod = await import('@/lib/actions/market-buyer/payment-method')
    expect('addPaymentMethod' in mod).toBe(false)
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('lib/actions/market-buyer/payment-method.ts', 'utf8')
    expect(src).not.toMatch(/adapters\/mock/)
    expect(src).toMatch(/methodVerdict\(row\.processor_ref\)/)
  })
})
