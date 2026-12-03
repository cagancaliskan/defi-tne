/* The Buy and Ask-for-prices sheets' steps (BUILD-SPEC §3.5, §3.10 W2-L5; AM-W2-12).

   What these pin:
     · `buyGates` order: blocked (below T1, then no provider account) before any step; then
       pay → pledge → nda → confirm for Buy, pay → pledge → request for Ask;
     · the NDA step exists iff the offer's total per unit is redacted for this reader (R6), and
       never for Ask;
     · a step names the verb its action asserts, so a seat without it is told who can — the
       step is still the current one, `mayAct` is false;
     · `currentStep` takes `?step=` only while it names an unmet step of this flow;
     · the total next to Buy is the server's product for the same units (lib/fmt/total.ts is the
       one function the browser and the server both call);
     · `buyOffer` answers a malformed id before any session opens.

   The database modules are replaced wholesale: no connection string is needed. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { dec } from '@/domain/decimal'
import { PERMS, type Permission, type Role } from '@/lib/auth/roles'
import type { TenantContext } from '@/lib/auth/session'

const calls: string[] = []
vi.mock('@/lib/queries/market-buyer/sql', () => ({
  asMarketReader: async (fn: (tx: unknown) => unknown) => {
    calls.push('asMarketReader')
    return fn({})
  },
  raw: (s: TemplateStringsArray) => s.join('?'),
  rows: async () => [],
}))
vi.mock('@/lib/queries/market-buyer/browse', () => ({ listBrowse: async () => [] }))
vi.mock('@/lib/queries/market-buyer/eligibility', () => ({ eligibilityFor: async () => ({}) }))
vi.mock('@/lib/queries/market-buyer/rfq', () => ({ rfqInstruments: async () => [] }))
// SEAMS item 5: the offer's processor is read as the platform before the reader's session (lib/payments/route.ts).
vi.mock('@/lib/payments/route', () => ({ offerRoute: async () => ({ ok: false, code: 'not_found' }) }))

const { buyGates, currentStep, stepPosition, buyTotal, buyOffer, STEP_VERB } = await import('@/lib/queries/market/buy')
const { totalFor, maxTotalFor } = await import('@/lib/fmt/total')

const ALL = { kybTierOk: true, hasProviderAccount: true, paymentMethodVerified: true, mirrorAckSigned: true, ndaAccepted: true }
const NONE = { kybTierOk: true, hasProviderAccount: true, paymentMethodVerified: false, mirrorAckSigned: false, ndaAccepted: false }
const mayFor = (role: Role) => (p: Permission) => PERMS[role].includes(p)
const buyer = mayFor('buyer_officer')

beforeEach(() => {
  calls.length = 0
})

describe('buyGates — blocked before any step', () => {
  it('below T1 → blocked on the tier, whatever else is missing', () => {
    expect(buyGates({ ...NONE, kybTierOk: false, hasProviderAccount: false }, buyer, { totalRedacted: true })).toEqual({ kind: 'blocked', reason: 'kyb_tier' })
  })
  it('T1 without a provider account → blocked on the account', () => {
    expect(buyGates({ ...ALL, hasProviderAccount: false }, buyer, { totalRedacted: false })).toEqual({ kind: 'blocked', reason: 'provider_account' })
  })
  it('the same for Ask', () => {
    expect(buyGates({ ...ALL, kybTierOk: false }, buyer, { totalRedacted: false, flow: 'ask' })).toEqual({ kind: 'blocked', reason: 'kyb_tier' })
  })
})

describe('buyGates — the steps, in order', () => {
  it('Buy with a redacted total: pay → pledge → nda → confirm', () => {
    const g = buyGates(NONE, buyer, { totalRedacted: true })
    expect(g.kind === 'steps' && g.steps.map((s) => s.step)).toEqual(['pay', 'pledge', 'nda', 'confirm'])
  })
  it('Buy with the total shown: no NDA step at all', () => {
    const g = buyGates(NONE, buyer, { totalRedacted: false })
    expect(g.kind === 'steps' && g.steps.map((s) => s.step)).toEqual(['pay', 'pledge', 'confirm'])
  })
  it('Ask never has the NDA step, redacted or not', () => {
    for (const totalRedacted of [true, false]) {
      const g = buyGates(NONE, buyer, { totalRedacted, flow: 'ask' })
      expect(g.kind === 'steps' && g.steps.map((s) => s.step)).toEqual(['pay', 'pledge', 'request'])
    }
  })
  it('met follows the eligibility; the act itself is never met', () => {
    const g = buyGates({ ...ALL, mirrorAckSigned: false }, buyer, { totalRedacted: false })
    expect(g.kind === 'steps' && g.steps.map((s) => [s.step, s.met])).toEqual([['pay', true], ['pledge', false], ['confirm', false]])
  })
  it('each step names the verb its action asserts', () => {
    // SECURITY-R2 SEC2-039 (hand-off H-11): the pledge is the buying seat's, as the action asks.
    expect(STEP_VERB).toEqual({ pay: 'payment_method.write', pledge: 'quote.accept', nda: 'nda.accept', confirm: 'quote.accept', request: 'rfq.create' })
  })
})

describe('a step whose verb the seat lacks — still the step, not a form', () => {
  it('an admin (no buy verbs) meets the payment step with mayAct false', () => {
    const g = buyGates(NONE, mayFor('admin'), { totalRedacted: false })
    if (g.kind !== 'steps') throw new Error('expected steps')
    const s = currentStep(null, g.steps)
    expect(s.step).toBe('pay')
    expect(s.mayAct).toBe(false)
  })
  it('a signing officer neither signs the buyer\'s pledge nor confirms a purchase (SEC2-039: the pledge is the buying seat\'s)', () => {
    const g = buyGates({ ...ALL, mirrorAckSigned: false }, mayFor('signing_officer'), { totalRedacted: false })
    if (g.kind !== 'steps') throw new Error('expected steps')
    expect(g.steps.find((s) => s.step === 'pledge')?.mayAct).toBe(false)
    expect(g.steps.find((s) => s.step === 'confirm')?.mayAct).toBe(false)
  })
  it('the buyer officer may take every step', () => {
    const g = buyGates(NONE, buyer, { totalRedacted: true })
    expect(g.kind === 'steps' && g.steps.every((s) => s.mayAct)).toBe(true)
  })
})

describe('currentStep', () => {
  const g = buyGates({ ...ALL, paymentMethodVerified: false, mirrorAckSigned: false, ndaAccepted: false }, buyer, { totalRedacted: true })
  const steps = g.kind === 'steps' ? g.steps : []
  it('no ?step= → the first unmet', () => {
    expect(currentStep(null, steps).step).toBe('pay')
  })
  it('?step= naming an unmet step → that step', () => {
    expect(currentStep('nda', steps).step).toBe('nda')
  })
  it('?step= naming a MET step is ignored', () => {
    const met = buyGates({ ...ALL, mirrorAckSigned: false }, buyer, { totalRedacted: false })
    expect(currentStep('pay', met.kind === 'steps' ? met.steps : []).step).toBe('pledge')
  })
  it('?step= naming a step this flow does not have is ignored', () => {
    const noNda = buyGates(NONE, buyer, { totalRedacted: false })
    expect(currentStep('nda', noNda.kind === 'steps' ? noNda.steps : []).step).toBe('pay')
    expect(currentStep('bogus', steps).step).toBe('pay')
  })
  it('everything met → the act', () => {
    const done = buyGates(ALL, buyer, { totalRedacted: false })
    expect(currentStep('pay', done.kind === 'steps' ? done.steps : []).step).toBe('confirm')
  })
})

describe('stepPosition — "Before you buy · step {n} of {total}"', () => {
  it('counts the steps before the act, met ones included', () => {
    const g = buyGates({ ...ALL, mirrorAckSigned: false, ndaAccepted: false }, buyer, { totalRedacted: true })
    const steps = g.kind === 'steps' ? g.steps : []
    expect(stepPosition(currentStep(null, steps), steps)).toEqual({ n: 2, total: 3 })
  })
  it('null once only the act is left', () => {
    const g = buyGates(ALL, buyer, { totalRedacted: false })
    const steps = g.kind === 'steps' ? g.steps : []
    expect(stepPosition(currentStep(null, steps), steps)).toBeNull()
  })
})

describe('the total follows the units (AM-W2-12)', () => {
  const row = { effectiveAllInPerUnit: '118.4521000000' }
  for (const units of ['1', '3', '12.5', '0.000001', '99999']) {
    it(`the preview for ${units} units is the server's total for ${units}`, () => {
      const server = buyTotal(row, units)
      expect(server).toBe(totalFor(units, row.effectiveAllInPerUnit))
      expect(server).toBe(dec(units).times(row.effectiveAllInPerUnit).toString())
    })
  }
  it('no total while the total per unit is withheld, or the field holds no units', () => {
    expect(buyTotal({ effectiveAllInPerUnit: null }, '10')).toBeNull()
    for (const u of ['', '0', 'abc', '-1', '1e3']) expect(buyTotal(row, u)).toBeNull()
  })
  it('maxTotal is units × ask, rounded up to ten places, in the shape the door reads', () => {
    expect(maxTotalFor('3', '55.0000000001')).toBe('165.0000000003')
    // A product Decimal would write in exponent form is not sent: the lift is still bound by
    // `expectedAsk`, and the door never meets a value it cannot read.
    expect(maxTotalFor('0.333333', '0.0000000003')).toBeNull()
    expect(maxTotalFor('', '55')).toBeNull()
  })
})

describe('buyOffer', () => {
  const ctx: TenantContext = { tenantId: '11111111-1111-4111-8111-111111111111', orgType: 'customer', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, role: 'buyer_officer', kybTier: 'T1', userId: 'u1' }
  for (const id of ['not-a-uuid', '', undefined, null, ['a']]) {
    it(`a malformed id (${JSON.stringify(id)}) → none, before any session opens`, async () => {
      await expect(buyOffer(ctx, id, '2026-09-25T09:00:00.000Z')).resolves.toEqual({ kind: 'none' })
      expect(calls).toEqual([])
    })
  }
  it('an id that names no listed offer → none', async () => {
    await expect(buyOffer(ctx, '22222222-2222-4222-8222-222222222222', '2026-09-25T09:00:00.000Z')).resolves.toEqual({ kind: 'none' })
  })
})
