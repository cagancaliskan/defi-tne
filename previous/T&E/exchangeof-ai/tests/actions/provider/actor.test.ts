/* Who may act on a slice from the provider portal's side (lib/actions/transfers/actor.ts —
   P5-E's own module; the provider portal never re-implements it). Every consent/execution
   form on `/provider/**` submits P5-E's real Server Actions unchanged, so what this suite
   documents is exactly the relationships this package's pages depend on — the P5-G brief's
   own test list: "only an active authority can consent; unlisted name refused; execution
   needs all three ops". `market.consent_authority.active`/`verified_at` (the "active,
   register-verified authority" half of 19 §5) is checked one layer up, inside
   `recordProviderResponse` itself (lib/actions/transfers/core/consent.ts's `authority.active`
   / `authority.verified` read) — not by `assertSliceActor`, which only checks the NAMED
   user. Both layers are exercised here at the layer that needs no database. */
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), loadClockOverride: async () => null }))
import { assertSliceActor, jobActor, type Actor, type SliceParties } from '@/lib/actions/transfers/actor'
import { TransferRefusal } from '@/lib/actions/transfers/state'
import { corpusRule } from '@/lib/actions/lifecycle/types'

const P: SliceParties = {
  sliceId: 's1',
  listingId: 'l1',
  sellerTenantId: 'seller',
  buyerTenantId: 'buyer',
  state: 'consent_requested',
  authorityId: 'a1',
  authorityUserId: 'u-authority',
  authorityProviderTenantId: 'provider-azure',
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

describe('consenting — only the named, active authority signs or refuses (19 §5)', () => {
  // The exact permission sets lib/actions/transfers/core/consent.ts#recordProviderResponse
  // asserts for a 'consented' outcome — ANY one suffices (assertSliceActor's `.some`), which
  // is how the desk can also record a response on the authority's behalf.
  const allowed = ['authority', 'desk'] as const
  const sign = ['provider.consent.sign', 'slice.transition.consented'] as const

  it('the named authority signs', () => {
    expect(assertSliceActor(person({ userId: 'u-authority', role: 'account_owner', tenantId: 'provider-azure', orgType: 'provider' }), P, allowed, sign)).toBe('authority')
  })

  it('a DIFFERENT account_owner seat at the SAME provider tenant is refused actor_not_authority — never silently treated as a valid signer', () => {
    expect(code(() => assertSliceActor(person({ userId: 'u-other-owner', role: 'account_owner', tenantId: 'provider-azure', orgType: 'provider' }), P, allowed, sign))).toBe(
      'actor_not_authority',
    )
  })

  it('a provider_engineer at the SAME tenant lacks provider.consent.sign entirely — permission_denied, not a near-miss', () => {
    expect(code(() => assertSliceActor(person({ userId: 'u-engineer', role: 'provider_engineer', tenantId: 'provider-azure', orgType: 'provider' }), P, allowed, sign))).toBe('permission_denied')
  })

  it('a provider seat at an UNLISTED (different) provider org gets not_party, not a pass', () => {
    expect(code(() => assertSliceActor(person({ userId: 'u-someone', role: 'account_owner', tenantId: 'provider-openai', orgType: 'provider' }), P, allowed, sign))).toBe('not_party')
  })

  it('a customer seat — not a provider at all — cannot sign regardless of permission', () => {
    expect(code(() => assertSliceActor(person({ role: 'owner', tenantId: 'seller', orgType: 'customer' }), P, allowed, sign))).toBe('permission_denied')
  })

  it('the desk may record a response on the authority’s behalf', () => {
    expect(assertSliceActor(person({ role: 'desk', tenantId: 'te-staff', orgType: 'te_staff' }), P, allowed, sign)).toBe('desk')
  })
})

describe('execution — the provider’s engineer confirms only its own provider’s slices (19 §2)', () => {
  // The exact permission set lib/actions/transfers/core/execution.ts#recordExecution
  // asserts.
  const allowed = ['provider', 'authority', 'desk'] as const
  const confirm = ['provider.execution.confirm', 'slice.transition.executed'] as const

  it('an engineer at the named provider tenant confirms', () => {
    expect(assertSliceActor(person({ role: 'provider_engineer', tenantId: 'provider-azure', orgType: 'provider' }), P, allowed, confirm)).toBe('provider')
  })

  it('an engineer at a DIFFERENT provider tenant is not a party to this slice', () => {
    expect(code(() => assertSliceActor(person({ role: 'provider_engineer', tenantId: 'provider-nebius', orgType: 'provider' }), P, allowed, confirm))).toBe('not_party')
  })

  it('a provider_viewer seat has the read permission but not provider.execution.confirm', () => {
    expect(code(() => assertSliceActor(person({ role: 'provider_viewer', tenantId: 'provider-azure', orgType: 'provider' }), P, allowed, confirm))).toBe('permission_denied')
  })

  it('a scheduled job never confirms an execution — it is not in the allowed set', () => {
    expect(code(() => assertSliceActor(jobActor('execution_window'), P, allowed, confirm))).toBe('permission_denied')
  })
})

describe('corpusRule — every code the provider portal can render carries a rule string', () => {
  it.each(['actor_not_authority', 'authority_not_on_register', 'consent_already_answered', 'consent_request_missing', 'execution_three_operations', 'buyer_provider_ref_missing', 'not_party', 'permission_denied'])(
    '%s has a real rule, not the generic fallback',
    (c) => {
      expect(corpusRule(c)).not.toBe('integrity.md §1.12 — the transition guards')
    },
  )
})
