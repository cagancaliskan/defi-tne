/* Who may act on a slice (lib/actions/transfers/actor.ts): the permission verb AND the
   relationship to THIS slice. Invariant 14 in TypeScript, before the broker's transaction
   opens. */
import { describe, expect, it, vi } from 'vitest'

// No database in the unit config: the modules under test import the query layer, whose
// client opens a pool at import. The functions exercised here never touch it.
vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), loadClockOverride: async () => null }))
import { assertSliceActor, jobActor, type Actor, type SliceParties } from '@/lib/actions/transfers/actor'
import { TransferRefusal } from '@/lib/actions/transfers/state'
import { registrableDomain } from '@/lib/actions/transfers/core/match'

const P: SliceParties = {
  sliceId: 's1',
  listingId: 'l1',
  sellerTenantId: 'seller',
  buyerTenantId: 'buyer',
  state: 'consent_requested',
  authorityId: 'a1',
  authorityUserId: 'u-authority',
  authorityProviderTenantId: 'provider',
}

const person = (over: Partial<Actor>): Actor => ({ userId: 'u', role: null, tenantId: null, orgType: 'customer', ...over })

function code(fn: () => unknown): string | null {
  try {
    fn()
    return null
  } catch (e) {
    return e instanceof TransferRefusal ? e.code : 'thrown'
  }
}

describe('assertSliceActor', () => {
  it('the named authority signs; another seat at the same provider may not (19 §5)', () => {
    expect(assertSliceActor(person({ userId: 'u-authority', role: 'account_owner', tenantId: 'provider', orgType: 'provider' }), P, ['authority', 'desk'], ['provider.consent.sign'])).toBe('authority')
    expect(code(() => assertSliceActor(person({ userId: 'u-other', role: 'account_owner', tenantId: 'provider', orgType: 'provider' }), P, ['authority', 'desk'], ['provider.consent.sign']))).toBe('actor_not_authority')
  })

  it('the provider’s engineer confirms execution for its own slices only', () => {
    expect(assertSliceActor(person({ role: 'provider_engineer', tenantId: 'provider', orgType: 'provider' }), P, ['provider', 'authority', 'desk'], ['provider.execution.confirm'])).toBe('provider')
    expect(code(() => assertSliceActor(person({ role: 'provider_engineer', tenantId: 'other-provider', orgType: 'provider' }), P, ['provider', 'authority', 'desk'], ['provider.execution.confirm']))).toBe('not_party')
  })

  it('a buyer acts on its own slice, never on another org’s', () => {
    expect(assertSliceActor(person({ role: 'buyer_officer', tenantId: 'buyer' }), P, ['buyer', 'seller', 'desk'], ['quote.accept'])).toBe('buyer')
    expect(code(() => assertSliceActor(person({ role: 'buyer_officer', tenantId: 'someone-else' }), P, ['buyer', 'seller', 'desk'], ['quote.accept']))).toBe('not_party')
  })

  it('without the verb there is no relationship to check', () => {
    expect(code(() => assertSliceActor(person({ role: 'viewer', tenantId: 'seller' }), P, ['seller'], ['slice.withdraw']))).toBe('permission_denied')
  })

  it('the desk acts where the desk is allowed; a job only where a job is', () => {
    expect(assertSliceActor(person({ role: 'desk', tenantId: 'staff', orgType: 'te_staff' }), P, ['desk'], ['settlement.payout'])).toBe('desk')
    expect(assertSliceActor(jobActor('settlement_run'), P, ['desk', 'job'], ['settlement.payout'])).toBe('job')
    expect(code(() => assertSliceActor(jobActor('x'), P, ['desk'], ['evidence_pack.write']))).toBe('permission_denied')
  })

  it('a staff seat without the desk relationship is not a party', () => {
    expect(code(() => assertSliceActor(person({ role: 'desk', tenantId: 'staff', orgType: 'te_staff' }), P, ['seller', 'buyer'], ['slice.withdraw']))).toBe('permission_denied')
  })
})

describe('registrableDomain — the shared-domain limb of the UBO overlap check (20 §8 A6)', () => {
  it('two arms of one group share the registrable domain', () => {
    expect(registrableDomain('enerji.anadolu.example')).toBe('anadolu.example')
    expect(registrableDomain('perakende.anadolu.example')).toBe('anadolu.example')
  })
  it('no domain is no evidence', () => {
    expect(registrableDomain(null)).toBeNull()
    expect(registrableDomain('localhost')).toBeNull()
  })
})
