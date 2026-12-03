/* components/provider/access.ts — who the provider portal owes a page, a REF, or the
   sign-in E0. Pure, no database, no request context.

   The regression this pins (gate round 3): a refused seat opening `/provider` produced
   `⨯ NotAProviderSession: not_a_provider_session` — an unhandled 500 — because the page
   ran its query before the guard. `providerAccessStatus` is the single predicate the guard
   asks, and it answers `denied` for every session `lib/queries/provider/sql.ts#asProvider`
   would throw on: no provider role, OR a provider role outside a provider organisation. */
import { describe, expect, it } from 'vitest'

import { PROVIDER_VISIBLE_ROLES, providerAccessStatus } from '@/components/provider/access'
import { ALL_ROLES, PROVIDER_ROLES, ROLES_BY_ORG_TYPE, orgTypeOfRole } from '@/lib/auth/roles'

const TENANT = '00000000-0000-0000-0000-0000000000aa'

const seat = (role: string | null, orgType: string | null, organizationId: string | null = TENANT) => ({ role, orgType, organizationId })

describe('providerAccessStatus', () => {
  it('a signed-out visitor is signed_out, never denied (no audit row is owed for a stranger)', () => {
    expect(providerAccessStatus(null)).toBe('signed_out')
  })

  it.each([...PROVIDER_ROLES])('a %s seat in a provider organisation is ok', (role) => {
    expect(providerAccessStatus(seat(role, 'provider'))).toBe('ok')
  })

  it.each(ALL_ROLES.filter((r) => !(PROVIDER_ROLES as readonly string[]).includes(r)))(
    'a %s seat is denied — it is not a provider role',
    (role) => {
      expect(providerAccessStatus(seat(role, orgTypeOfRole(role)))).toBe('denied')
    },
  )

  it('a signed-in person with no seat yet (role null, no organisation) is denied, not ok', () => {
    expect(providerAccessStatus(seat(null, null, null))).toBe('denied')
  })

  /* ADR-09 pairs a provider role with a provider org (`orgTypeOfRole`), so these only occur
     when a membership row contradicts the catalogue. `asProvider` throws on exactly them, so
     the guard must refuse them rather than let a page reach the query. */
  it.each([...PROVIDER_ROLES])('a %s seat whose active organisation is NOT a provider is denied', (role) => {
    expect(providerAccessStatus(seat(role, 'customer'))).toBe('denied')
    expect(providerAccessStatus(seat(role, 'te_staff'))).toBe('denied')
    expect(providerAccessStatus(seat(role, null))).toBe('denied')
  })

  it.each([...PROVIDER_ROLES])('a %s seat with a provider org type but no organisation id is denied', (role) => {
    expect(providerAccessStatus(seat(role, 'provider', null))).toBe('denied')
  })

  it('every session the guard calls ok is one asProvider accepts (orgType provider + an organisation)', () => {
    for (const role of ALL_ROLES) {
      for (const orgType of Object.keys(ROLES_BY_ORG_TYPE)) {
        for (const org of [TENANT, null]) {
          if (providerAccessStatus(seat(role, orgType, org)) !== 'ok') continue
          expect(orgType).toBe('provider')
          expect(org).toBe(TENANT)
        }
      }
    }
  })
})

describe('PROVIDER_VISIBLE_ROLES', () => {
  it('is lib/auth/roles.ts PROVIDER_ROLES, not a second hand-written list', () => {
    expect([...PROVIDER_VISIBLE_ROLES].sort()).toEqual([...PROVIDER_ROLES].sort())
  })
})
