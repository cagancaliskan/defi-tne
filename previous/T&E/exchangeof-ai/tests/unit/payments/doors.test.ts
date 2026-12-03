/* The payment doors' rules that need no database (Round 4 · Part 3 · Stage A, lane L3b; lib/payments/doors.ts,
   lib/payments/payee.ts, lib/vendor-nav/registry.ts). The trips themselves — the intent row, the processor's page, the
   way back — run on a clone in tests/db/payment-method-v2.test.ts.

     · the three purposes are registered both ways (GO and BACK), lazily;
     · a door refuses BEFORE it reads or writes anything: a seat without the verb, a stale confirmation for the payout
       account (SEC-011), an id that is not one;
     · the payout writer's two pure rules: TM4 against the organisation (or the person, J30), and what "the same
       destination" means (the values 0902's four-eyes payload binds).
   `dotenv/config`: lib/auth/server.ts builds its (lazy) pool from DATABASE_URL at import; no query is ever sent. */
import 'dotenv/config'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({ getPathname: ({ locale, href }: { locale: string; href: string }) => `/${locale}${href}` }))
/* Nothing below may reach the database: every door must refuse first. */
vi.mock('@/lib/queries/auth/sql', () => ({
  asStaff: async () => {
    throw new Error('the door read the database before refusing')
  },
  raw: () => ({}),
  rows: async () => [],
  toIso: (v: unknown) => v,
}))

import { BACK, GO } from '@/lib/vendor-nav/registry'
import { goPaymentAction, goPaymentMethod, goPayoutAccount, paymentMethodWayBack } from '@/lib/payments/doors'
import { sameDestination, tm4Of } from '@/lib/payments/payee'

const ORIGIN = 'http://localhost:3100'
const session = (over: Record<string, unknown> = {}) =>
  ({
    sessionId: 's1', userId: 'u1', name: 'Person', email: 'p@example.com', status: 'active', locale: 'en',
    organizationId: '00000000-0000-4000-8000-00000000aa01', organizationName: 'Northwind', role: 'owner', orgType: 'customer', kybTier: 'T2',
    grants: [], accountKind: 'company', activeMembers: 1, memberships: [], impersonatedBy: null, ip: null, stepUpAt: null,
    ...over,
  }) as never
const ctx = (s: never, purpose: string, id: string | null = null) => ({ session: s, locale: 'en' as const, id, origin: ORIGIN, backUrl: `${ORIGIN}/en/back/${purpose}` })

describe('the registry (lib/vendor-nav/registry.ts)', () => {
  it('payout-account, payment-method and payment-action have a door and a way back', () => {
    for (const p of ['payout-account', 'payment-method', 'payment-action'] as const) {
      expect(GO[p], p).toBeTypeOf('function')
      expect(BACK[p], p).toBeTypeOf('function')
    }
  })
})

describe('a door refuses before it reads anything', () => {
  it('payment method: only a seat that buys for the organisation', async () => {
    expect(await goPaymentMethod()(ctx(session({ role: 'viewer' }), 'payment-method'))).toEqual({ refused: 'permission_denied' })
    expect(await goPaymentMethod()(ctx(session({ orgType: 'provider', role: 'account_owner' }), 'payment-method'))).toEqual({ refused: 'permission_denied' })
    // An impersonation reads, and never opens a processor session.
    expect(await goPaymentMethod()(ctx(session({ role: 'buyer_officer', impersonatedBy: 'admin-1' }), 'payment-method'))).toEqual({ refused: 'permission_denied' })
    expect(await goPaymentMethod()(ctx(session({ role: 'buyer_officer' }), 'payment-method', 'listing-not-a-uuid'))).toEqual({ refused: 'not_found' })
  })

  it('payout account: the keeper of the payout account, confirmed in the last ten minutes (SEC-011)', async () => {
    expect(await goPayoutAccount()(ctx(session({ role: 'buyer_officer' }), 'payout-account'))).toEqual({ refused: 'permission_denied' })
    expect(await goPayoutAccount()(ctx(session({ stepUpAt: null }), 'payout-account'))).toEqual({ refused: 'step_up_required' })
    expect(await goPayoutAccount()(ctx(session({ stepUpAt: '2020-01-01T00:00:00.000Z' }), 'payout-account'))).toEqual({ refused: 'step_up_required' })
  })

  it('payment action: a slice id, and a seat that buys', async () => {
    expect(await goPaymentAction()(ctx(session({ role: 'buyer_officer' }), 'payment-action'))).toEqual({ refused: 'not_found' })
    expect(await goPaymentAction()(ctx(session({ role: 'buyer_officer' }), 'payment-action', 'x'))).toEqual({ refused: 'not_found' })
    expect(await goPaymentAction()(ctx(session({ role: 'viewer' }), 'payment-action', '00000000-0000-4000-8000-00000000bb01'))).toEqual({ refused: 'permission_denied' })
  })
})

describe('the payout writer\'s pure rules (lib/payments/payee.ts)', () => {
  const ext = { ref: 'ba_1', last4: '6789', holderName: 'Northwind Systems Inc', country: 'us', bankName: 'Mock Bank' }

  it('TM4: the organisation\'s own name (folded) and country — else the reason', () => {
    expect(tm4Of(ext, { display_name: 'NORTHWIND SYSTEMS INC', jurisdiction: 'US' }, null)).toBeNull()
    expect(tm4Of({ ...ext, holderName: 'Someone Else LLC' }, { display_name: 'Northwind Systems Inc', jurisdiction: 'US' }, null)).toBe('holder_name_mismatch')
    expect(tm4Of({ ...ext, country: 'GB' }, { display_name: 'Northwind Systems Inc', jurisdiction: 'US' }, null)).toBe('jurisdiction_mismatch')
  })

  it('TM4 for a personal account: the person\'s legal name and residence (J30); a joint account is not the person', () => {
    const tenant = { display_name: 'ignored', jurisdiction: 'US' }
    const person = { legalName: 'Ayşe Yılmaz', residence: 'TR' }
    expect(tm4Of({ ...ext, holderName: 'AYŞE YILMAZ', country: 'TR' }, tenant, person)).toBeNull()
    expect(tm4Of({ ...ext, holderName: 'Ayşe Yılmaz & Mehmet Yılmaz', country: 'TR' }, tenant, person)).toBe('holder_name_mismatch')
    expect(tm4Of({ ...ext, holderName: 'Ayşe Yılmaz', country: 'US' }, tenant, person)).toBe('jurisdiction_mismatch')
  })

  it('the same destination is the same reference, holder and country — anything else is a change', () => {
    expect(sameDestination(ext, { ref: 'ba_1', holder: 'Northwind Systems Inc', jurisdiction: 'US ' })).toBe(true)
    expect(sameDestination(ext, { ref: 'ba_2', holder: 'Northwind Systems Inc', jurisdiction: 'US' })).toBe(false)
    expect(sameDestination(ext, { ref: 'ba_1', holder: 'Northwind Inc', jurisdiction: 'US' })).toBe(false)
    expect(sameDestination(ext, { ref: 'ba_1', holder: 'Northwind Systems Inc', jurisdiction: null })).toBe(false)
  })
})

describe('the way back from the payment-method hop (SEAMS item 4, 0504)', () => {
  it('lands on the Buy sheet of the offer, the Ask sheet of the instrument, or Settings (null)', () => {
    expect(paymentMethodWayBack('00000000-0000-4000-8000-0000000000b1', null)).toBe('/market?sheet=buy&id=00000000-0000-4000-8000-0000000000b1')
    expect(paymentMethodWayBack(null, 'azure_ptu')).toBe('/market?i=azure_ptu&sheet=ask')
    expect(paymentMethodWayBack(null, 'not_an_instrument')).toBeNull()
    expect(paymentMethodWayBack(null, null)).toBeNull()
  })

  it('a word that is no instrument opens nothing, before anything is read', async () => {
    expect(await goPaymentMethod()(ctx(session({ role: 'buyer_officer' }), 'payment-method', 'gpu_rental'))).toEqual({ refused: 'not_found' })
  })
})
