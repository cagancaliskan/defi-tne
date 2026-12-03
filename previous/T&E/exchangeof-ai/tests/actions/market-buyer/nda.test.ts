/* `acceptNda` (lib/actions/market-buyer/nda.ts) after its body moved to ./steps.ts so the Buy
   sheet's one submit can run it (Round 3 · Stage 5, lane B): it still writes one acceptance at
   the current version, reads an earlier one back instead of failing, writes its own audit row
   (no `via` — it is the step's own action), and refuses a personal account whose texts are
   pending before anything is written. Mocked doors, as in ./payment-method.test.ts. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  inserts: 0,
  /** The insert finds the version already accepted (`on conflict do nothing`). */
  already: false,
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Buyer',
    email: 'buyer@buyer.example',
    status: 'active' as const,
    locale: 'en' as const,
    organizationId: '33333333-3333-4333-8333-333333333333',
    organizationName: 'Buyer Org',
    role: 'buyer_officer' as const,
    orgType: 'buyer' as const,
    accountKind: 'company' as 'company' | 'personal',
    kybTier: 'T1' as const,
    memberships: [],
    impersonatedBy: null,
    ip: '203.0.113.9',
  },
}))

class NotSignedIn extends Error {}
class NotPermitted extends Error {
  readonly code = 'permission_denied'
}

vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  requireSession: async () => h.session,
  activeTenant: (s: typeof h.session) => ({ tenantId: s.organizationId, userId: s.userId, orgType: s.orgType, role: s.role, accountKind: s.accountKind }),
}))
vi.mock('@/lib/auth/access', () => ({ assert: () => {} }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: { action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push(input)
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T>(_key: string, _action: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/queries/auth/sql', () => ({ asStaff: async () => [] }))
vi.mock('@/lib/queries/market-buyer/sql', () => ({
  asBuyerTenant: async <T>(_ctx: unknown, fn: (tx: unknown) => Promise<T>) => fn({}),
  raw: (strings: readonly string[], ...values: unknown[]) => ({ strings, values }),
  rows: async (_tx: unknown, query: { strings: readonly string[] }) => {
    const text = query.strings.join('?').trim().toLowerCase()
    if (text.startsWith('insert')) {
      h.inserts += 1
      return h.already ? [] : [{ id: 'nda-new' }]
    }
    return [{ id: 'nda-old' }]
  },
}))

const { acceptNda } = await import('@/lib/actions/market-buyer/nda')
const accept = () => {
  const f = new FormData()
  f.append('idempotencyKey', 'n'.repeat(12))
  return acceptNda({ status: 'idle' }, f)
}

beforeEach(() => {
  h.audited.length = 0
  h.inserts = 0
  h.already = false
  h.session.accountKind = 'company'
})

describe('acceptNda through the shared step body', () => {
  it('writes one acceptance at the current version, with its own audit row', async () => {
    expect(await accept()).toMatchObject({ status: 'ok', code: 'accepted' })
    expect(h.inserts).toBe(1)
    const row = h.audited.find((a) => a.action === 'market_buyer.nda.accept' && a.resource === 'buyer_nda_acceptance:nda-new')
    expect(row?.meta).toMatchObject({ version: 'nda-v1' })
    expect(row?.meta?.via, 'the step\'s own action carries no via').toBeUndefined()
  })

  it('an earlier acceptance of the version is read back, not failed', async () => {
    h.already = true
    expect(await accept()).toMatchObject({ status: 'ok', code: 'accepted' })
    expect(h.audited.some((a) => a.resource === 'buyer_nda_acceptance:nda-old')).toBe(true)
  })

  it('a personal account while its texts are pending is refused before anything is written', async () => {
    h.session.accountKind = 'personal'
    expect(await accept()).toMatchObject({ status: 'refused', code: 'personal_texts_pending' })
    expect(h.inserts).toBe(0)
  })
})
