/* `buyAction` — the "Before you buy" sheet's one submit (Round 3 · Stage 5, lane B;
   lib/actions/market-buyer/buy.ts).

   The claims:
     · with nothing missing, one press lifts the offer through lane A's `liftPostedOffer`, at the
       ask the sheet showed, and answers with the new slice (the sheet becomes the transfer's);
     · the missing steps run IN ORDER — own-use pledge, confidentiality agreement — each with its
       own audit row naming the step's action and `via: market_buyer.buy`, before the lift;
     · THE PAYMENT METHOD IS THE PROCESSOR'S (Round 4 · Part 3, lane L3b): it is added on the
       processor's own page through the sheet's card step (`/go/payment-method?id=<offer>`), never in
       this press — so a press while none is verified is refused `payment_method_missing` (or
       `payment_method_unverified` for one the processor has not verified) BEFORE anything is
       written, typed card fields or not;
     · what the form did not supply (an unticked act) and a verb the seat lacks are answered BEFORE
       anything is written;
     · a refusal later in the submit keeps the earlier steps (a lift refused `ask_changed` keeps
       the pledge);
     · ONE PRESS (walk loop 2, E5): the agreement accepted in this submit is followed by the lift in
       the same call — no `review_total` stop; a lift refused after it keeps the agreement's row and
       buys nothing; an offer that bills the buyer nothing never asks for it;
     · the blockers (below T1, no provider account) stay refusals, and nothing is written.

   Pure TypeScript, no database (tests/actions/** convention): the session, the permission check,
   the audit writer, the idempotency store, the three SQL doors, the eligibility read and the
   Transfers core are mocked, as in ./payment-method.test.ts. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Elig = { kybTierOk: boolean; hasProviderAccount: boolean; paymentMethodVerified: boolean; paymentMethodElsewhere?: boolean; mirrorAckSigned: boolean; ndaAccepted: boolean; paymentMethod: null | { id: string; last4: string | null; verifiedAt: string | null } }

const h = vi.hoisted(() => ({
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  /** Every write, in order: what the submit did, step by step. */
  writes: [] as string[],
  elig: {} as Elig,
  listing: { mode: 'posted', state: 'listed', ask: '95.0000000000', bills_buyer: false } as null | { mode: string; state: string; ask: string | null; bills_buyer: boolean },
  /** Verbs the seat does NOT hold. */
  denied: new Set<string>(),
  lifts: [] as { input: Record<string, unknown>; actor: Record<string, unknown> }[],
  liftAnswer: { status: 'ok', code: 'matched', data: { sliceId: 'slice-1', letter: 'consent_requested' } } as Record<string, unknown>,
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Ayse Buyer',
    email: 'buyer@anadolu.example',
    status: 'active' as const,
    locale: 'en' as const,
    organizationId: '33333333-3333-4333-8333-333333333333',
    organizationName: 'Anadolu Enerji',
    role: 'buyer_officer' as const,
    orgType: 'buyer' as const,
    accountKind: 'company' as 'company' | 'personal',
    kybTier: 'T1' as const,
    memberships: [],
    impersonatedBy: null,
    ip: '203.0.113.9',
  },
}))

const LISTING = '44444444-4444-4444-8444-444444444444'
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
  activeTenant: (s: typeof h.session) => ({ tenantId: s.organizationId, userId: s.userId, orgType: s.orgType, role: s.role, kybTier: s.kybTier, accountKind: s.accountKind }),
}))

vi.mock('@/lib/auth/access', () => ({
  assert: (_s: unknown, p: string) => {
    if (h.denied.has(p)) throw new NotPermitted('permission_denied')
  },
  permissionRefusal: (_s: unknown, code: string, p: string | null) => ({ code: 'permission_denied', detail: p ?? code, meta: { outcome: 'refused', reason: code, permission: p }, hold: null }),
}))

vi.mock('@/lib/auth/grant-audit', () => ({ grantBehind: () => null, withGrant: (_g: unknown, m: unknown) => m }))

vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: { action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push(input)
    return `audit-${h.audited.length}`
  },
}))

vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T>(_key: string, _action: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))

vi.mock('@/lib/queries/auth/sql', () => ({
  asStaff: async <T>(_userId: unknown, fn: (tx: unknown) => Promise<T>) => fn({ door: 'staff' }),
}))

vi.mock('@/lib/queries/market-buyer/sql', () => ({
  asBuyerTenant: async <T>(_ctx: unknown, fn: (tx: unknown) => Promise<T>) => fn({ door: 'buyer' }),
  asMarketReader: async <T>(fn: (tx: unknown) => Promise<T>) => fn({ door: 'reader' }),
  raw: (strings: readonly string[], ...values: unknown[]) => ({ strings, values }),
  rows: async (tx: { door?: string }, query: { strings: readonly string[] }) => {
    const text = query.strings.join('?').replace(/\s+/g, ' ').trim().toLowerCase()
    if (tx.door === 'reader' && text.includes('from market.listing')) return h.listing ? [h.listing] : []
    if (tx.door === 'buyer' && text.startsWith('insert into market.buyer_payment_method')) {
      h.writes.push('payment_method.add')
      return [{ id: METHOD_ID }]
    }
    if (tx.door === 'buyer' && text.startsWith('insert into market.buyer_nda_acceptance')) {
      h.writes.push('nda.accept')
      return [{ id: 'nda-1' }]
    }
    if (tx.door === 'staff' && text.startsWith('update market.buyer_payment_method')) {
      h.writes.push('payment_method.verify')
      return [{ id: METHOD_ID }]
    }
    if (tx.door === 'staff' && text.startsWith('insert into core.acknowledgement')) {
      h.writes.push('pledge.sign')
      return [{ id: 'ack-1' }]
    }
    return []
  },
}))

// SEAMS item 5: the offer's processor (lib/payments/route.ts) is read before the eligibility; the route itself is
// tests/unit/transfers/processor-route.test.ts's, the processor-aware read tests/db/transfers-money.test.ts's.
vi.mock('@/lib/payments/route', () => ({ offerRoute: async () => ({ ok: true, processor: 'stripe' }) }))

vi.mock('@/lib/queries/market-buyer/eligibility', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/market-buyer/eligibility')>()
  return { ...actual, eligibilityFor: async () => ({ ...h.elig, eligible: false, missingStep: null, kybTier: 'T1', sheetSteps: actual.sheetStepsOf(h.elig) }) }
})

vi.mock('@/lib/actions/transfers/core/match', () => ({
  liftPostedOffer: async (input: Record<string, unknown>, actor: Record<string, unknown>) => {
    h.writes.push('lift')
    h.lifts.push({ input, actor })
    return h.liftAnswer
  },
}))

vi.mock('@/lib/actions/transfers/actor', () => ({
  actorFromSession: (s: { userId: string }, key?: string) => ({ userId: s.userId, idempotencyKey: key }),
}))

const { buyAction } = await import('@/lib/actions/market-buyer/buy')

function form(extra: Record<string, string> = {}): FormData {
  const f = new FormData()
  const fields: Record<string, string> = { idempotencyKey: 'k'.repeat(12), listingId: LISTING, units: '10', expectedAsk: '95.0000000000', maxTotal: '950.0000000000', ...extra }
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const buy = (extra?: Record<string, string>) => buyAction({ status: 'idle' }, form(extra))
const stepRows = () => h.audited.filter((a) => a.meta?.via === 'market_buyer.buy').map((a) => a.action)

const READY: Elig = { kybTierOk: true, hasProviderAccount: true, paymentMethodVerified: true, mirrorAckSigned: true, ndaAccepted: true, paymentMethod: { id: METHOD_ID, last4: '4242', verifiedAt: '2026-10-01T00:00:00.000Z' } }

beforeEach(() => {
  h.audited.length = 0
  h.writes.length = 0
  h.lifts.length = 0
  h.denied.clear()
  h.elig = { ...READY }
  h.listing = { mode: 'posted', state: 'listed', ask: '95.0000000000', bills_buyer: false }
  h.liftAnswer = { status: 'ok', code: 'matched', data: { sliceId: 'slice-1', letter: 'consent_requested' } }
  h.session.accountKind = 'company'
})

describe('buyAction — one press buys a posted offer', () => {
  it('nothing missing: it lifts once, at the ask the sheet showed, and answers with the new slice', async () => {
    const state = await buy()
    expect(state).toMatchObject({ status: 'ok', code: 'matched', ref: 'slice-1' })
    expect(h.writes).toEqual(['lift'])
    expect(h.lifts[0]?.input).toMatchObject({ listingId: LISTING, buyerTenantId: h.session.organizationId, units: '10', expectedAsk: '95', maxTotal: '950.0000000000' })
    expect(h.lifts[0]?.actor, 'the buyer is the actor, with the submit\'s key').toMatchObject({ userId: h.session.userId, idempotencyKey: 'k'.repeat(12) })
    expect(h.audited.some((a) => a.action === 'market_buyer.buy' && a.meta?.outcome === 'ok')).toBe(true)
  })

  it('a refusal from the lift comes back as the buyer\'s refusal, unchanged in its code', async () => {
    h.liftAnswer = { status: 'refused', code: 'ask_changed', rule: 'SEC-026', ref: 'audit-x' }
    const state = await buy()
    expect(state).toMatchObject({ status: 'refused', code: 'ask_changed' })
  })
})

describe('the missing steps run in order, each with its own row, before the lift', () => {
  it('pledge → lift: the pledge is signed with its own row, then the offer is bought', async () => {
    h.elig = { ...READY, mirrorAckSigned: false }
    const state = await buy({ pledge: 'yes' })
    expect(state).toMatchObject({ status: 'ok', ref: 'slice-1' })
    expect(h.writes).toEqual(['pledge.sign', 'lift'])
    expect(stepRows()).toEqual(['onboarding.acknowledgement.sign'])
    const pledge = h.audited.find((a) => a.action === 'onboarding.acknowledgement.sign')
    expect(pledge?.meta, 'the version record of the text signed').toMatchObject({ kind: 'mirror_intermediation_ban', version: 'v1' })
  })

  it('no payment method on file: payment_method_missing before anything is written — typed card fields change nothing', async () => {
    h.elig = { ...READY, paymentMethodVerified: false, mirrorAckSigned: false, paymentMethod: null }
    const state = await buy({ brand: 'visa', last4: '4242', pledge: 'yes' })
    expect(state).toMatchObject({ status: 'refused', code: 'payment_method_missing' })
    expect(h.writes, 'no method row, no pledge, no lift').toEqual([])
  })

  it('a method the processor has not verified: payment_method_unverified, and nothing is written', async () => {
    h.elig = { ...READY, paymentMethodVerified: false, paymentMethod: { id: METHOD_ID, last4: '0000', verifiedAt: null } }
    const state = await buy()
    expect(state).toMatchObject({ status: 'refused', code: 'payment_method_unverified' })
    expect(h.writes).toEqual([])
  })

  it('a verified method held only by the other processor: payment_method_processor_mismatch, and nothing is written (SEAMS item 5)', async () => {
    h.elig = { ...READY, paymentMethodVerified: false, paymentMethodElsewhere: true, paymentMethod: null }
    const state = await buy()
    expect(state).toMatchObject({ status: 'refused', code: 'payment_method_processor_mismatch' })
    expect(h.writes).toEqual([])
  })

  it('an unticked pledge is refused before anything is written', async () => {
    h.elig = { ...READY, mirrorAckSigned: false }
    const state = await buy()
    expect(state).toMatchObject({ status: 'refused', code: 'mirror_acknowledgement_missing' })
    expect(h.writes).toEqual([])
  })

  it('a lift refused after the steps keeps them: the sheet reopens with fewer sections', async () => {
    h.elig = { ...READY, mirrorAckSigned: false }
    h.liftAnswer = { status: 'refused', code: 'ask_changed', rule: 'SEC-026' }
    const state = await buy({ pledge: 'yes' })
    expect(state).toMatchObject({ status: 'refused', code: 'ask_changed' })
    expect(h.writes).toEqual(['pledge.sign', 'lift'])
  })
})

describe('the confidentiality agreement — only when the offer needs it, and bought in the same press', () => {
  it('an offer that bills the buyer: the agreement is accepted and the offer bought in ONE call', async () => {
    h.elig = { ...READY, ndaAccepted: false }
    h.listing = { mode: 'posted', state: 'listed', ask: '95.0000000000', bills_buyer: true }
    const state = await buy({ nda: 'yes' })
    expect(state).toMatchObject({ status: 'ok', code: 'matched', ref: 'slice-1' })
    expect(state, 'no second press: the submit never stops to review').not.toMatchObject({ code: 'review_total' })
    expect(h.writes).toEqual(['nda.accept', 'lift'])
    expect(stepRows()).toEqual(['market_buyer.nda.accept'])
    expect(h.audited.find((a) => a.action === 'market_buyer.nda.accept')?.meta).toMatchObject({ version: 'nda-v1' })
    expect(h.lifts).toHaveLength(1)
  })

  it('everything the press can take on such an offer: pledge → agreement → lift, in one call, each step with its own row', async () => {
    h.elig = { ...READY, mirrorAckSigned: false, ndaAccepted: false }
    h.listing = { mode: 'posted', state: 'listed', ask: '95.0000000000', bills_buyer: true }
    const state = await buy({ pledge: 'yes', nda: 'yes' })
    expect(state).toMatchObject({ status: 'ok', ref: 'slice-1' })
    expect(h.writes).toEqual(['pledge.sign', 'nda.accept', 'lift'])
    expect(stepRows()).toEqual(['onboarding.acknowledgement.sign', 'market_buyer.nda.accept'])
  })

  it('a lift refused after the agreement keeps the agreement and its row, and nothing is bought', async () => {
    h.elig = { ...READY, mirrorAckSigned: false, ndaAccepted: false }
    h.listing = { mode: 'posted', state: 'listed', ask: '95.0000000000', bills_buyer: true }
    h.liftAnswer = { status: 'refused', code: 'ask_changed', rule: 'SEC-026' }
    const state = await buy({ pledge: 'yes', nda: 'yes' })
    expect(state).toMatchObject({ status: 'refused', code: 'ask_changed' })
    expect(h.writes, 'the pledge and the agreement are on file; the lift was refused').toEqual(['pledge.sign', 'nda.accept', 'lift'])
    expect(stepRows()).toEqual(['onboarding.acknowledgement.sign', 'market_buyer.nda.accept'])
    expect(h.audited.some((a) => a.action === 'market_buyer.buy' && a.meta?.outcome === 'ok'), 'no buy went through').toBe(false)
  })

  it('a method the processor declined stops the press before the agreement and the lift: nothing is written', async () => {
    h.elig = { ...READY, paymentMethodVerified: false, ndaAccepted: false, paymentMethod: { id: METHOD_ID, last4: '0000', verifiedAt: null } }
    h.listing = { mode: 'posted', state: 'listed', ask: '95.0000000000', bills_buyer: true }
    const state = await buy({ nda: 'yes' })
    expect(state).toMatchObject({ status: 'refused', code: 'payment_method_unverified' })
    expect(h.writes).toEqual([])
    expect(h.lifts).toHaveLength(0)
  })

  it('an unticked agreement on such an offer is refused, and nothing is written', async () => {
    h.elig = { ...READY, ndaAccepted: false }
    h.listing = { mode: 'posted', state: 'listed', ask: '95.0000000000', bills_buyer: true }
    const state = await buy()
    expect(state).toMatchObject({ status: 'refused', code: 'nda_not_accepted' })
    expect(h.writes).toEqual([])
  })

  it('an offer that bills nothing never asks for it: one press buys', async () => {
    h.elig = { ...READY, ndaAccepted: false }
    const state = await buy()
    expect(state).toMatchObject({ status: 'ok', ref: 'slice-1' })
    expect(h.writes).toEqual(['lift'])
  })

  it('a seat without `nda.accept` is refused before anything is written', async () => {
    h.elig = { ...READY, mirrorAckSigned: false, ndaAccepted: false }
    h.listing = { mode: 'posted', state: 'listed', ask: '95.0000000000', bills_buyer: true }
    h.denied.add('nda.accept')
    const state = await buy({ pledge: 'yes', nda: 'yes' })
    expect(state).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.writes).toEqual([])
  })
})

describe('blockers and closed doors', () => {
  it('below Buy verification: tier_required, nothing written', async () => {
    h.elig = { ...READY, kybTierOk: false }
    expect(await buy()).toMatchObject({ status: 'refused', code: 'tier_required' })
    expect(h.writes).toEqual([])
  })

  it('no provider account of its own: provider_account_unverified, nothing written', async () => {
    h.elig = { ...READY, hasProviderAccount: false }
    expect(await buy()).toMatchObject({ status: 'refused', code: 'provider_account_unverified' })
    expect(h.writes).toEqual([])
  })

  it('a desk-priced or withdrawn listing is not bought here', async () => {
    h.listing = { mode: 'desk', state: 'listed', ask: null, bills_buyer: false }
    expect(await buy()).toMatchObject({ status: 'refused', code: 'instrument_not_posted' })
    h.listing = { mode: 'posted', state: 'withdrawn', ask: '95', bills_buyer: false }
    expect(await buy()).toMatchObject({ status: 'refused', code: 'instrument_not_posted' })
    expect(h.writes).toEqual([])
  })

  it('a personal account while its texts are pending signs no pledge: personal_texts_pending, nothing written', async () => {
    h.session.accountKind = 'personal'
    h.elig = { ...READY, mirrorAckSigned: false }
    expect(await buy({ pledge: 'yes' })).toMatchObject({ status: 'refused', code: 'personal_texts_pending' })
    expect(h.writes).toEqual([])
  })
})
