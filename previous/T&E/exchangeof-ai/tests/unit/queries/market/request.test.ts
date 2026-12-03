/* requestSheet — the TENANT GUARD the request sheet stands on (plan v4.1 §1.1, 22 Sep 2026).

   SECURITY-CRITICAL. `getRfq` and `quotesFor` are staff-shaped and unfiltered: `quotesFor` on
   a request whose deadline has passed returns every seller's revealed price. The page this
   sheet replaces guarded them with one line (market/rfq/[id]/page.tsx:39-42); requestSheet
   must keep it, and must keep it BEFORE the quotes are read. These tests pin exactly that:

     · another organisation's request → null, and `quotesFor` was never called;
     · an unknown id → null, and `quotesFor` was never called;
     · a malformed id → null, and no session was opened at all;
     · the seat decides the reading: a seller reads through its OWN tenant session
       (`asSeller` → `rfqForSeller`, RLS), never through the staff-shaped buyer reads;
     · a seat holding neither verb (owner, admin, finops) reads nothing and is answered
       `{ seat: 'none' }` BEFORE any read — so the sheet names who can open requests instead
       of saying the request does not exist (Wave 0 T6). The answer depends on the seat,
       never on the id: the same for its own request, a stranger's, an unknown or a malformed
       id.

   The database modules are replaced wholesale, so these run with no connection string, and
   every call is recorded. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { TenantContext } from '@/lib/auth/session'
import { PERMS, type Permission, type Role } from '@/lib/auth/roles'

const calls: string[] = []
const state: { rfq: Record<string, unknown> | null; seller: Record<string, unknown> | null } = { rfq: null, seller: null }

vi.mock('@/lib/queries/market-buyer/sql', () => ({
  asMarketReader: async (fn: (tx: unknown) => unknown) => {
    calls.push('asMarketReader')
    return fn({})
  },
}))
vi.mock('@/lib/queries/market-buyer/rfq', () => ({
  getRfq: async (_tx: unknown, id: string) => {
    calls.push(`getRfq:${id}`)
    return state.rfq
  },
  quotesFor: async () => {
    calls.push('quotesFor')
    return { sealed: false, quotes: [{ id: 'q', sellerRef: 'seller-1', sellerKybTier: 'T2', price: '55.0000000000', currency: 'USD', units: '10', validUntil: '2026-09-16T09:00:00.000Z', state: 'revealed' }] }
  },
}))
vi.mock('@/lib/queries/market-seller/sql', () => ({
  asSeller: async (ctx: TenantContext, fn: (tx: unknown) => unknown) => {
    calls.push(`asSeller:${ctx.tenantId}`)
    return fn({})
  },
}))
vi.mock('@/lib/queries/market-seller/quotes', () => ({
  rfqForSeller: async (_tx: unknown, id: string) => {
    calls.push(`rfqForSeller:${id}`)
    return state.seller
  },
}))

const { requestSheet } = await import('@/lib/queries/market/request')

const MINE = '11111111-1111-4111-8111-111111111111'
const STRANGER = '22222222-2222-4222-8222-222222222222'
const RFQ = '33333333-3333-4333-8333-333333333333'

const ctx = (role: Role): TenantContext => ({ tenantId: MINE, orgType: 'customer', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, role, kybTier: 'T2', userId: 'u1' })
const mayFor = (role: Role) => (p: Permission) => PERMS[role].includes(p)
const rfqOf = (tenantId: string) => ({ id: RFQ, tenantId, instrument: 'openai_gc', provider: 'openai', units: '10', unit: 'USD', region: null, dataClass: null, transferBy: null, deadlineAt: '2026-09-13T09:00:00.000Z', state: 'open', openedAt: '2026-09-10T09:00:00.000Z', closedAt: null, instrumentRuleId: 'r' })

beforeEach(() => {
  calls.length = 0
  state.rfq = null
  state.seller = null
})

describe('the buyer seat (rfq.create) — the tenant guard runs before any quote is read', () => {
  it('ANOTHER organisation’s request → null, and quotesFor is never called', async () => {
    state.rfq = rfqOf(STRANGER)
    await expect(requestSheet(ctx('buyer_officer'), mayFor('buyer_officer'), RFQ)).resolves.toBeNull()
    expect(calls).toContain(`getRfq:${RFQ}`)
    expect(calls).not.toContain('quotesFor')
  })

  it('an unknown request → null, and quotesFor is never called', async () => {
    state.rfq = null
    await expect(requestSheet(ctx('buyer_officer'), mayFor('buyer_officer'), RFQ)).resolves.toBeNull()
    expect(calls).not.toContain('quotesFor')
  })

  it('its OWN request → the request and its quotes, read after the guard', async () => {
    state.rfq = rfqOf(MINE)
    const out = await requestSheet(ctx('buyer_officer'), mayFor('buyer_officer'), RFQ)
    expect(out?.seat).toBe('buyer')
    expect(calls.indexOf('quotesFor')).toBeGreaterThan(calls.indexOf(`getRfq:${RFQ}`))
  })

  it('never falls through to the seller reading when the request is foreign', async () => {
    state.rfq = rfqOf(STRANGER)
    state.seller = { id: RFQ }
    await requestSheet(ctx('buyer_officer'), mayFor('buyer_officer'), RFQ)
    expect(calls.some((c) => c.startsWith('rfqForSeller') || c.startsWith('asSeller'))).toBe(false)
  })
})

describe('one person with both authorities (an owner holding both grants, F1)', () => {
  const both = (p: Permission) => p === 'rfq.create' || p === 'quote.submit' || PERMS.owner.includes(p)

  it('a FOREIGN request → the seller reading through its own tenant session, and quotesFor is never called', async () => {
    state.rfq = rfqOf(STRANGER)
    state.seller = { id: RFQ, state: 'open' }
    const out = await requestSheet(ctx('owner'), both, RFQ)
    expect(out?.seat).toBe('seller')
    expect(calls).not.toContain('quotesFor')
    expect(calls.indexOf(`asSeller:${MINE}`)).toBeGreaterThan(calls.indexOf(`getRfq:${RFQ}`))
  })

  it('its OWN request → the buyer reading, and the seller reading is never asked', async () => {
    state.rfq = rfqOf(MINE)
    state.seller = { id: RFQ, state: 'open' }
    const out = await requestSheet(ctx('owner'), both, RFQ)
    expect(out?.seat).toBe('buyer')
    expect(calls.some((c) => c.startsWith('rfqForSeller'))).toBe(false)
  })

  it('a foreign request RLS does not admit to the seller → null, quotesFor never called', async () => {
    state.rfq = rfqOf(STRANGER)
    state.seller = null
    await expect(requestSheet(ctx('owner'), both, RFQ)).resolves.toBeNull()
    expect(calls).not.toContain('quotesFor')
  })
})

describe('the seller seat (quote.submit) reads through its own tenant session', () => {
  it('returns what RLS admits, through asSeller with ITS tenant — never the staff-shaped reads', async () => {
    state.seller = { id: RFQ, state: 'open' }
    const out = await requestSheet(ctx('signing_officer'), mayFor('signing_officer'), RFQ)
    expect(out?.seat).toBe('seller')
    expect(calls).toEqual([`asSeller:${MINE}`, `rfqForSeller:${RFQ}`])
  })

  it('a request RLS does not admit → null', async () => {
    state.seller = null
    await expect(requestSheet(ctx('signing_officer'), mayFor('signing_officer'), RFQ)).resolves.toBeNull()
    expect(calls).not.toContain('quotesFor')
    expect(calls).not.toContain(`getRfq:${RFQ}`)
  })
})

describe('everything else', () => {
  for (const role of ['owner', 'admin', 'finops'] as const) {
    it(`${role} holds neither verb → { seat: 'none' }, and neither getRfq, quotesFor nor rfqForSeller is called`, async () => {
      state.rfq = rfqOf(MINE)
      state.seller = { id: RFQ, state: 'open' }
      await expect(requestSheet(ctx(role), mayFor(role), RFQ)).resolves.toEqual({ seat: 'none' })
      expect(calls, 'no session opened, no read').toEqual([])
    })

    it(`${role}: the answer depends on the seat, never on the id — own, foreign, unknown and malformed ids read alike`, async () => {
      state.rfq = rfqOf(STRANGER)
      for (const id of [RFQ, STRANGER, 'not-a-uuid', undefined]) {
        await expect(requestSheet(ctx(role), mayFor(role), id)).resolves.toEqual({ seat: 'none' })
      }
      expect(calls).toEqual([])
    })
  }

  for (const id of ['not-a-uuid', ['a', 'b'], '', undefined, null, `${RFQ} `]) {
    it(`a malformed id (${JSON.stringify(id)}) → null before any session opens`, async () => {
      state.rfq = rfqOf(MINE)
      await expect(requestSheet(ctx('buyer_officer'), mayFor('buyer_officer'), id)).resolves.toBeNull()
      await expect(requestSheet(ctx('signing_officer'), mayFor('signing_officer'), id)).resolves.toBeNull()
      expect(calls).toEqual([])
    })
  }
})
