/* lib/auth/access.ts `providerAreaStatus` — the provider area's whole answer, the hold included
   (SECURITY-R2 SEC2-013).

   The provider portal's predicate never read `session.hold`, so a provider owner who had not yet
   turned on two-step sign-in read every provider page and downloaded the briefing PDF while every
   other area refused the same session. This holds the predicate on its own, over every role,
   organisation type and hold:
     · signed out is `signed_out`, never `denied` (no audit row is owed a stranger);
     · a provider role in a provider organisation is `ok`, and `held` under either hold;
     · anything else is `denied`, held or not — the hold is named only when it is the whole reason
       (customer-gate's `holdIsTheReason`), so the refusal can point to /account/security;
     · `held` always has a refusal code to name (`holdRefusal`), and `ok` never does.
   The frame and the PDF route switch to it in hand-off H-1 (tests/perimeter/area-gates.test.ts,
   tests/actions/provider/wiring.test.ts). */
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/auth/session', () => ({ NotPermitted: class extends Error {}, getSession: async () => null }))
vi.mock('@/lib/queries/auth/sql', () => ({ asStaff: () => null, raw: () => null, readOrNull: () => null, rows: () => [] }))

const { holdRefusal, mayEnterArea, providerAreaStatus } = await import('@/lib/auth/access')
const { ALL_ROLES, PROVIDER_ROLES, ROLES_BY_ORG_TYPE } = await import('@/lib/auth/roles')

type Hold = 'mfa_enrolment' | 'trading_prohibition' | null
const HOLDS: Hold[] = [null, 'mfa_enrolment', 'trading_prohibition']
const ORG_TYPES = Object.keys(ROLES_BY_ORG_TYPE)
const TENANT = '00000000-0000-4000-8000-0000000000aa'

const seat = (role: string | null, orgType: string | null, hold: Hold = null, organizationId: string | null = TENANT) => ({ role, orgType, organizationId, hold })
const isProviderRole = (r: string | null) => r !== null && (PROVIDER_ROLES as readonly string[]).includes(r)

describe('providerAreaStatus', () => {
  it('a signed-out visitor is signed_out', () => {
    expect(providerAreaStatus(null)).toBe('signed_out')
  })

  it.each([...PROVIDER_ROLES])('a %s seat in a provider organisation: ok, and held under either hold', (role) => {
    expect(providerAreaStatus(seat(role, 'provider'))).toBe('ok')
    expect(providerAreaStatus(seat(role, 'provider', 'mfa_enrolment'))).toBe('held')
    expect(providerAreaStatus(seat(role, 'provider', 'trading_prohibition'))).toBe('held')
  })

  it('over every role × organisation type × hold, exactly the rule above', () => {
    let compared = 0
    for (const role of [...ALL_ROLES, null]) {
      for (const orgType of [...ORG_TYPES, null]) {
        for (const hold of HOLDS) {
          for (const organizationId of [TENANT, null]) {
            const s = seat(role, orgType, hold, organizationId)
            const provider = isProviderRole(role) && orgType === 'provider' && organizationId !== null
            const expected = !provider ? 'denied' : hold ? 'held' : 'ok'
            expect(providerAreaStatus(s), `${role}@${orgType} hold=${hold} org=${organizationId}`).toBe(expected)
            compared++
          }
        }
      }
    }
    expect(compared).toBe((ALL_ROLES.length + 1) * (ORG_TYPES.length + 1) * HOLDS.length * 2)
  })

  it('a held seat that could not enter anyway is denied, never held: a customer owner, a desk seat, an orphan provider seat', () => {
    expect(providerAreaStatus(seat('owner', 'customer', 'mfa_enrolment'))).toBe('denied')
    expect(providerAreaStatus(seat('desk', 'te_staff', 'trading_prohibition'))).toBe('denied')
    expect(providerAreaStatus(seat('account_owner', 'customer', 'mfa_enrolment'))).toBe('denied')
    expect(providerAreaStatus(seat('provider_viewer', 'provider', 'mfa_enrolment', null))).toBe('denied')
  })

  it('held names its refusal; ok and denied are not a hold', () => {
    for (const role of PROVIDER_ROLES) {
      expect(holdRefusal(seat(role, 'provider', 'mfa_enrolment'))).toBe('mfa_required')
      expect(holdRefusal(seat(role, 'provider', 'trading_prohibition'))).toBe('trading_prohibition_stale')
      expect(holdRefusal(seat(role, 'provider'))).toBeNull()
    }
  })

  it('agrees with the area matrix it is stricter than: ok only where the provider area admits the seat', () => {
    for (const role of ALL_ROLES) {
      for (const orgType of ORG_TYPES) {
        for (const hold of HOLDS) {
          const s = { ...seat(role, orgType, hold), memberships: [], impersonatedBy: null } as never
          if (providerAreaStatus(s) === 'ok') expect(mayEnterArea(s, 'provider'), `${role}@${orgType}`).toBe(true)
          // Every other area refuses a held session (SEC-011); so does this one now.
          if (hold && providerAreaStatus(s) !== 'denied') expect(providerAreaStatus(s)).toBe('held')
        }
      }
    }
  })
})
