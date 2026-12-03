/* SECURITY-R1 SEC-020a (fix round, verifier 2 #3): the revealed quotes handed to the buyer's
   client component carry a per-request seller handle, never the seller's tenant id. */
import { describe, expect, it, vi } from 'vitest'

const SELLER_A = '11111111-aaaa-4aaa-8aaa-111111111111'
const SELLER_B = '22222222-bbbb-4bbb-8bbb-222222222222'

vi.mock('@/lib/queries/market-buyer/sql', () => ({
  raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?'), values }),
  rows: async () => [
    { id: 'q1', seller_id: SELLER_A, seller_kyb_tier: 'T2', price_per_unit: '55.0000000000', currency: 'USD', units: '10.000000', submitted_at: '2026-09-10T09:00:00.000Z', valid_until: '2026-09-14T09:00:00.000Z', state: 'revealed' },
    { id: 'q2', seller_id: SELLER_B, seller_kyb_tier: 'T1', price_per_unit: '56.0000000000', currency: 'USD', units: '10.000000', submitted_at: '2026-09-10T10:00:00.000Z', valid_until: '2026-09-14T09:00:00.000Z', state: 'revealed' },
    { id: 'q3', seller_id: SELLER_A, seller_kyb_tier: 'T2', price_per_unit: '54.0000000000', currency: 'USD', units: '5.000000', submitted_at: '2026-09-10T11:00:00.000Z', valid_until: '2026-09-14T09:00:00.000Z', state: 'revealed' },
  ],
  toIso: (v: unknown) => (v == null ? null : String(v)),
  toIsoDate: (v: unknown) => (v == null ? null : String(v).slice(0, 10)),
}))
vi.mock('@/lib/clock', async (orig) => {
  const real = await orig<typeof import('@/lib/clock')>()
  return { ...real, clock: () => new real.FixedClock('2026-09-13T00:00:00.000Z') }
})

const { quotesFor } = await import('@/lib/queries/market-buyer/rfq')

describe('quotesFor — revealed rows name no tenant', () => {
  it('hands each seller a per-request handle in order of first quote, and no tenant id anywhere', async () => {
    const view = await quotesFor({} as never, {
      id: 'rfq-1', tenantId: 'buyer', instrument: 'azure_ptu', provider: 'azure', units: '10', unit: 'PTU-month', region: 'westeurope',
      dataClass: 'D2', transferBy: null, deadlineAt: '2026-09-12T00:00:00.000Z', state: 'open', openedAt: '2026-09-09T00:00:00.000Z', closedAt: null, instrumentRuleId: 'rule',
    } as never)
    expect(view.sealed).toBe(false)
    if (view.sealed) return
    expect(view.quotes.map((q) => [q.id, q.sellerRef])).toEqual([['q1', 'seller-1'], ['q2', 'seller-2'], ['q3', 'seller-1']])
    // SEC-020's test line: no key that reads as an organisation id (the field was `sellerId`
    // until the UI hand-off renamed it `sellerRef`, 25 Sep 2026).
    for (const q of view.quotes) for (const k of Object.keys(q)) expect(k).not.toMatch(/tenant|seller(Id)?$/i)
    const wire = JSON.stringify(view)
    expect(wire).not.toContain(SELLER_A)
    expect(wire).not.toContain(SELLER_B)
  })
})
