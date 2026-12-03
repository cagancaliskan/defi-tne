/* Trading waits for the authority review (Round 4 · Part 2, lane L-AUTHORITY; debt register #48;
   founder Q2, 11 Oct 2026). lib/actions/market-seller/wizard.ts `sellAction`,
   lib/actions/market-buyer/buy.ts `buyAction`, migration 0113.

   The claims, with the session, the permission check, the audit writer, the idempotency store and
   the SQL doors replaced (no database in tests/actions — tests/db/authority-review-trading.test.ts
   proves the SQL answer and the backstop on a clone):
     · Sell: a person whose authority waits for compliance (`core.authority_review_pending` true)
       is refused `authority_review_pending` BEFORE anything is written — the one read asked is
       the review's, in the seller's own session, about this person in this organisation; the
       refusal is audited with its reason;
     · Sell: the personal texts and the seat's verbs are asked first, as before; a person who is
       not under review goes on (the next answer is the flow's own, never this one);
     · Buy: the same refusal, after the T1 blocker and before the provider account, the payment
       method, the pledge, the agreement and the lift — nothing written, no lift;
     · the code is in both Market refusal catalogues with a corpus rule, answered at the offer on
       Sell's checklist, and its sentence names the two-business-day review in both locales. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const ME = '11111111-1111-4111-8111-111111111111'
const ORG = '22222222-2222-4222-8222-222222222222'
const LISTING = '44444444-4444-4444-8444-444444444444'

type Query = { door: string; text: string; values: unknown[] }

const h = vi.hoisted(() => ({
  audited: [] as { action: string; meta?: Record<string, unknown> }[],
  queries: [] as { door: string; text: string; values: unknown[] }[],
  pending: false,
  accountKind: 'company' as 'company' | 'personal',
  /** Verbs the seat does NOT hold. */
  denied: new Set<string>(),
  lifts: 0,
  role: 'trader',
}))

class NotSignedIn extends Error {}
class NotPermitted extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  requireSession: async () => ({
    sessionId: 's1', userId: ME, name: 'Deniz Trader', email: 'deniz@anadolu.example', status: 'active', locale: 'en',
    organizationId: ORG, organizationName: 'Anadolu', role: h.role, orgType: 'customer',
    kybTier: 'T2', grants: [], accountKind: h.accountKind, activeMembers: 3, memberships: [], impersonatedBy: null, ip: null,
  }),
  activeTenant: () => ({ tenantId: ORG, orgType: 'customer', dbRole: 'app_tenant', role: h.role, kybTier: 'T2', userId: ME, grants: [], accountKind: h.accountKind, activeMembers: 3 }),
}))
vi.mock('@/lib/auth/access', () => ({
  assert: (_s: unknown, p: string) => {
    if (h.denied.has(p)) throw new NotPermitted('permission_denied')
  },
  can: (_s: unknown, p: string) => !h.denied.has(p),
  permissionRefusal: (_s: unknown, code: string, p: string | null) => ({ code: 'permission_denied', detail: p ?? code, meta: { outcome: 'refused', reason: code, permission: p }, hold: null }),
}))
vi.mock('@/lib/auth/grant-audit', () => ({ grantBehind: () => null, withGrant: (_g: unknown, m: unknown) => m }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/log', () => ({ log: { error: () => {}, warn: () => {}, info: () => {}, debug: () => {} } }))
vi.mock('@/lib/db/client', () => ({ loadClockOverride: async () => null }))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))
vi.mock('@/adapters', () => ({ adapters: async () => ({}) }))

/** Every read either door asks: the review's answers `h.pending`; anything else answers nothing. */
function answer(door: string) {
  return async (_tx: unknown, query: { strings: readonly string[]; values: unknown[] }) => {
    const text = query.strings.join('?').replace(/\s+/g, ' ').trim().toLowerCase()
    h.queries.push({ door, text, values: query.values })
    if (text.includes('core.authority_review_pending')) return [{ pending: h.pending }]
    if (door === 'reader' && text.includes('from market.listing')) return [{ mode: 'posted', state: 'listed', ask: '95.0000000000', bills_buyer: false }]
    return []
  }
}
const raw = (strings: readonly string[], ...values: unknown[]) => ({ strings, values })

vi.mock('@/lib/queries/market-seller/sql', () => ({
  asSeller: async <T,>(_ctx: unknown, fn: (tx: unknown) => Promise<T>) => fn({ door: 'seller' }),
  raw,
  rows: answer('seller'),
}))
vi.mock('@/lib/queries/market-buyer/sql', () => ({
  asBuyerTenant: async <T,>(_ctx: unknown, fn: (tx: unknown) => Promise<T>) => fn({ door: 'buyer' }),
  asMarketReader: async <T,>(fn: (tx: unknown) => Promise<T>) => fn({ door: 'reader' }),
  raw,
  rows: answer('reader'),
}))
vi.mock('@/lib/payments/route', () => ({ offerRoute: async () => ({ ok: true, processor: 'stripe' }) }))
vi.mock('@/lib/queries/market-buyer/eligibility', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/market-buyer/eligibility')>()
  const ready = { kybTierOk: true, hasProviderAccount: true, paymentMethodVerified: true, mirrorAckSigned: true, ndaAccepted: true, paymentMethod: null }
  return { ...actual, eligibilityFor: async () => ({ ...ready, eligible: true, missingStep: null, kybTier: 'T2', sheetSteps: actual.sheetStepsOf(ready) }) }
})
vi.mock('@/lib/actions/transfers/core/match', () => ({
  liftPostedOffer: async () => {
    h.lifts++
    return { status: 'ok', code: 'matched', data: { sliceId: 'slice-1' } }
  },
}))
vi.mock('@/lib/actions/transfers/actor', () => ({ actorFromSession: (s: { userId: string }, key?: string) => ({ userId: s.userId, idempotencyKey: key }) }))

const { sellAction } = await import('@/lib/actions/market-seller/wizard')
const { buyAction } = await import('@/lib/actions/market-buyer/buy')
const { MARKET_SELLER_REFUSALS } = await import('@/lib/actions/market-seller/refusals')
const { MARKET_BUYER_REFUSALS } = await import('@/components/market/refusals')
const { CHECK_ROW_OF } = await import('@/lib/actions/market-seller/rules')

let n = 0
function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  n += 1
  f.append('idempotencyKey', `authority-${String(n).padStart(6, '0')}`)
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const sell = () => sellAction({ status: 'idle' }, form({ listingId: LISTING, confirm: 'on', unusual: 'no', price: '90' }))
const buy = () => buyAction({ status: 'idle' }, form({ listingId: LISTING, units: '10', expectedAsk: '95.0000000000', maxTotal: '950.0000000000' }))
const reviewReads = (): Query[] => h.queries.filter((q) => q.text.includes('core.authority_review_pending'))

beforeEach(() => {
  h.audited.length = 0
  h.queries.length = 0
  h.pending = false
  h.accountKind = 'company'
  h.denied.clear()
  h.lifts = 0
  h.role = 'trader'
})

describe('Sell — a person under the authority review sells nothing yet (#48, Q2)', () => {
  it('refused authority_review_pending, audited with its reason, and the review is the only read asked', async () => {
    h.pending = true
    const out = await sell()
    expect(out).toMatchObject({ status: 'refused', code: 'authority_review_pending' })
    expect(h.queries.map((q) => q.door + ':' + (q.text.includes('authority_review_pending') ? 'review' : q.text.slice(0, 40)))).toEqual(['seller:review'])
    expect(reviewReads()[0].values, 'this person, in this organisation').toEqual([ORG, ME])
    expect(h.audited).toHaveLength(1)
    expect(h.audited[0]).toMatchObject({ action: 'listing.sell', meta: { outcome: 'refused', reason: 'authority_review_pending' } })
  })

  it('a person compliance has seen goes on: the next answer is the flow\'s own', async () => {
    const out = await sell()
    expect(reviewReads()).toHaveLength(1)
    expect(h.queries.length, 'the flow read on after the review').toBeGreaterThan(1)
    expect(out.status === 'refused' ? out.code : out.status).not.toBe('authority_review_pending')
  })

  it('the seat\'s verbs are asked first: no listing.transition.listed → permission_denied, no review read', async () => {
    h.pending = true
    h.denied.add('listing.transition.listed')
    expect(await sell()).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(reviewReads()).toEqual([])
  })

  it('a personal account whose texts are not in force is refused personal_texts_pending first (R32)', async () => {
    h.pending = true
    h.accountKind = 'personal'
    // A production build: the provisional texts are not in force there (lib/auth/personal-texts.ts).
    vi.stubEnv('APP_ENV', 'production')
    try {
      expect(await sell()).toMatchObject({ status: 'refused', code: 'personal_texts_pending' })
      expect(reviewReads()).toEqual([])
    } finally {
      vi.unstubAllEnvs()
    }
  })
})

describe('Buy — a person under the authority review buys nothing yet (#48, Q2)', () => {
  it('refused authority_review_pending before any step: nothing written, no lift', async () => {
    h.pending = true
    h.role = 'buyer_officer'
    const out = await buy()
    expect(out).toMatchObject({ status: 'refused', code: 'authority_review_pending' })
    expect(h.lifts).toBe(0)
    expect(h.queries.filter((q) => q.door !== 'reader'), 'only reads, in the staff-shaped reader').toEqual([])
    expect(reviewReads()[0].values).toEqual([ORG, ME])
    expect(h.audited.find((a) => a.action === 'market_buyer.buy')?.meta).toMatchObject({ outcome: 'refused' })
  })

  it('a person compliance has seen buys as before', async () => {
    h.role = 'buyer_officer'
    expect(await buy()).toMatchObject({ status: 'ok', code: 'matched' })
    expect(h.lifts).toBe(1)
  })
})

describe('the code, its rule and its sentence', () => {
  it('is in both Market catalogues with a corpus rule, and Sell answers it at the offer', () => {
    expect(MARKET_SELLER_REFUSALS.authority_review_pending).toMatch(/Q2.*0113/)
    expect(MARKET_BUYER_REFUSALS.authority_review_pending).toBe(MARKET_SELLER_REFUSALS.authority_review_pending)
    expect(CHECK_ROW_OF.authority_review_pending).toBe('offer')
  })

  it('its sentence names the two-business-day review, in both locales and both areas', () => {
    for (const area of ['market-seller', 'market-buyer']) {
      const en = JSON.parse(readFileSync(join(process.cwd(), 'messages', 'en', `${area}.json`), 'utf8')) as { refusals: Record<string, string> }
      const tr = JSON.parse(readFileSync(join(process.cwd(), 'messages', 'tr', `${area}.json`), 'utf8')) as { refusals: Record<string, string> }
      expect(en.refusals.authority_review_pending, `${area} en`).toMatch(/two business days/)
      expect(tr.refusals.authority_review_pending, `${area} tr`).toMatch(/[İi]ki iş günü/)
    }
  })

  it('0113 backs both doors with the same answer and the same code', () => {
    const sql = readFileSync(join(process.cwd(), 'db', 'migrations', '0113_authority_review_holds_trading.sql'), 'utf8')
    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION core\.authority_review_pending\(p_tenant uuid, p_user uuid\)[\s\S]*SECURITY DEFINER/)
    expect(sql).toMatch(/BEFORE UPDATE OF state ON market\.listing/)
    expect(sql).toMatch(/BEFORE INSERT ON market\.slice/)
    expect(sql.match(/PERFORM market\.refuse\('authority_review_pending'/g)).toHaveLength(2)
  })
})
